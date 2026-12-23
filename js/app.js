// SEE Color Studio · app shell: routing, screens, sheets.
import { tr, isEn, setLang, localizeDb } from './i18n.js'; // first, so English mode is ready before anything is drawn
import { ColorDB, FAMILIES } from './db.js';
import { rgbToLab, labToHex, hexToRgb, isLight, matchQuality, whiteBalanceGains, applyGains, exposureGains, harmonyTargets, lch, rgbToCmyk } from './color.js';
import { Painter, areaOfGrey } from './visualizer.js';
import { saveProject, listProjects, deleteProject, updateProject, listFolders, saveFolder, deleteFolder, groupByFolder, prefs } from './store.js';
import { bestCans, netArea, litresNeeded } from './calc.js';
import { FINISHES, customFinishes, finish, drawPreview, addCustomFinish, removeCustomFinish, setFinishGain, finishGain } from './textures.js';
import { SEE_CONTACT } from './contact.js';
import { ROOM_CATS, ROOMS, roomSrc, roomThumb, roomAreasSrc } from './rooms.js';
// rooms marked hide were replaced by better photos: kept only so saved projects still open (ℂ 2026-12-21)
const SHOWN = ROOMS.filter(r => !r.hide);
import { PAINT_GROUPS, PAINT_MODELS, DEFAULT_PAINT, isPlainPaint, shadeAllowed, toneOf, toneMatches, TONES, MOODS, moodsFor, isOutside, paintFits, useLabel, placeOfRoom, PLACE } from './paint.js';
import { LIGHTS, lightById, kelvinHex, sceneOp, findLamps, wallWash, seatFixture, hasEaves, metreOf, FIXTURES, NIGHT_FROM, DAY, dayName } from './light.js';
import { STEPS, TRAY_MAX, traySet, trayAdd, wallShades } from './flow.js';
import { inApp, appShare } from './native.js';
import { canShoot, setupShoot } from './shoot.js';
import { hostApp, wayOut, refusedText } from './outside.js';
import { readPhoto, askWall, wallMaskOf, finds, canFind } from './autowall.js';
import { SYSTEMS, PREP, PRIMERS, COATS, SOLUTIONS, GUIDE_SOURCE } from './guide.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
// replaceChildren would print null/false as text; skip them
const put = (el, ...kids) => el.replaceChildren(...kids.flat().filter(k => k != null && k !== false));
// A paint shade is drawn on a canvas, not as a CSS background: some phone browsers (Samsung Internet, Chrome's
// "dark theme for websites") recolour backgrounds, so ivory turned brown. They leave canvases alone.
const shadeOf = hex => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; cv.className = 'shade';
  const x = cv.getContext('2d', { willReadFrequently: true }); x.fillStyle = hex; x.fillRect(0, 0, 1, 1);
  return cv;
};
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'shade') { if (v) { el.dataset.shade = v; el.append(shadeOf(v)); } }
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : String(kid));
  return el;
};

let db;
const state = {
  deck: prefs.get('deck', null),
  family: 'all',
  vizColors: prefs.get('vizColors', []),
  vizTex: prefs.get('vizTex', {}),       // colour key -> finish id (สีสร้างลาย)
  vizIndex: 0,
  tool: 'fill', paintTab: 'colour',
  match: { n: prefs.get('matchN', 5), decks: prefs.get('matchDecks', null), radius: prefs.get('matchRadius', 6), excludeTextured: false, gains: null, ev: 0, calibrating: false, frozen: false },
  projTab: 'all', folder: undefined,     // project open on the projects page: undefined = the list, null = ไม่ระบุโปรเจกต์
  room: null,                            // library photo now in the editor (pre-drawn wall areas)
  // steps ① → ④: pick = photo being prepared { room | url, place, tray, set, … } · open = the pick now in the editor
  pick: null, open: null, lightStep: false, carry: null, // carry = shades picked before any photo was chosen
  roomCat: prefs.get('roomCat', 'living'),
  product: prefs.get('product', null),   // paint type (ชนิดสี) for new shades: SEE product model id
  vizProd: prefs.get('vizProd', {}),     // colour key -> paint type it was picked in
  tone: prefs.get('tone', 'warm'),       // โทนอุ่น / โทนเย็น for suggestions
  toneLock: prefs.get('toneLock', true), // picker shows only the suggested tone (true) or every shade (false)
  place: prefs.get('place', 'in'),       // งานภายใน / งานภายนอก: interior-only paints are hidden for outside work
  // light tool (จำลองแสง): day null = as photographed, 0 morning … 3 night · bulb = LIGHTS id · points = lights on the photo
  light: { day: null, bulb: null, points: [], power: 0.6, auto: false, fixture: 'down' }, kelvin: prefs.get('kelvin', 4000), lamps: null,
  guideModel: null,                      // paint type shown in ขั้นตอนการทำสี
};

// ---------- tiny UI helpers ----------
// msg = text or nodes; action = [label, what to do]
function toast(msg, ms = 2200, action) {
  const t = $('#toast'); t.replaceChildren(...[msg].flat()); t.hidden = false;
  if (action) t.append(h('button', { class: 'toast-act', onclick: () => { t.hidden = true; action[1](); } }, action[0]));
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), ms);
}

function openSheet(content) {
  const body = $('#sheetBody'); body.replaceChildren(content);
  $('#sheet').hidden = false; $('#sheetBackdrop').hidden = false;
  $('#sheet').scrollTop = 0;
}
function closeSheet() { $('#sheet').hidden = true; $('#sheetBackdrop').hidden = true; }
$('#sheetBackdrop').addEventListener('click', closeSheet);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

const qColor = lvl => ['#b33', '#c9772b', '#c9a52b', '#6aa84f', '#3f7d4f', '#2e6b40'][lvl];

function deBadge(dE) {
  const q = matchQuality(dE);
  return h('span', { class: 'de', style: { '--q': qColor(q.level) } }, h('i'), `ΔE ${dE.toFixed(1)} · ${q.th}`);
}

// ---------- routing ----------
const FLOW = ['visualize', 'rooms', 'photo', 'colours']; // pages with the step bar
const TABS = ['home', 'fandex', 'match', 'visualize', 'projects'];
let current = null;
function go(name) {
  if (!$(`.screen[data-screen="${name}"]`)) name = 'home';
  if (name !== current) closeSheet(); // a sheet belongs to the screen it was opened on
  if (current === 'match' && name !== 'match') stopCamera();
  if (name !== current && !$('#shoot').hidden) shoot.close();
  if (name === 'projects' && current === 'projects') state.folder = undefined; // tapping the tab again = back to all projects
  if (name === 'match' && !prefs.get('matchTipsSeen', false)) { prefs.set('matchTipsSeen', true); setTimeout(showMatchTips, 400); }
  if (name === 'rooms' && current !== 'photo') state.roomsFrom = current;
  current = name;
  $$('.screen').forEach(s => s.classList.toggle('active', s.dataset.screen === name));
  $$('.tabbar button').forEach(b => b.classList.toggle('on', b.dataset.tab === (FLOW.includes(name) ? 'visualize' : name)));
  document.body.dataset.screen = name;
  $('#screenTitle').textContent = $(`.screen[data-screen="${name}"]`).dataset.title || ''; // .screen: the body carries data-screen too
  $('#backBtn').hidden = TABS.includes(name);
  if (location.hash !== '#/' + name) history.replaceState(null, '', '#/' + name);
  window.scrollTo(0, 0);
  ({ fandex: renderFandex, match: startMatch, projects: renderProjects, calc: renderCalc, more: renderMore, contact: renderContact, rooms: renderRooms, guide: renderGuide, photo: renderPhoto, colours: renderColours, visualize: renderVisualize })[name]?.();
  renderSteps();
}
$$('.tabbar button').forEach(b => b.addEventListener('click', () => go(b.dataset.tab)));
document.addEventListener('click', e => {
  const g = e.target.closest('[data-go]'); if (g) go(g.dataset.go);
  if (e.target.closest('[data-start]')) startFlow();
});
$('#backBtn').addEventListener('click', () => {
  if (current === 'colours') go('photo');
  else if (current === 'photo') state.pick?.room ? go('rooms') : startFlow();
  else if (current === 'rooms' && state.roomsFrom === 'visualize') startFlow();
  else go('home');
});
$('#menuBtn').addEventListener('click', () => go('more'));
// Thai / English: a button in the top bar (easy to spot for visitors) and a choice in "More"
$('#langBtn').addEventListener('click', () => setLang(isEn ? 'th' : 'en'));
document.querySelectorAll('[data-lang]').forEach(b => { b.classList.toggle('on', (b.dataset.lang === 'en') === isEn); b.addEventListener('click', () => setLang(b.dataset.lang)); });
$('#langBtn').textContent = isEn ? 'ไทย' : 'EN';
window.addEventListener('hashchange', () => go(location.hash.replace('#/', '')));

// ---------- colour detail sheet ----------
function showColor(c) {
  const dark = !isLight(c.hex);
  const [r, g, b] = hexToRgb(c.hex);
  const lrv = Math.round(Math.pow((c.lab[0] + 16) / 116, 3) * 100);
  const deck = c.products.find(p => p.model === state.deck) || c.products.find(p => db.fandecks.includes(p));
  const pos = deck && c.pos?.[deck.model];
  const near = db.nearest(c.lab, { n: 7 }).filter(x => x.color !== c).slice(0, 6);
  const isSee = c.brand === 'SEE';
  const [L, C, hue] = lch(c.lab);
  const cmyk = c.cmyk || rgbToCmyk([r, g, b]);
  const valueNote = { ncs: 'ค่าสีตามมาตรฐาน NCS', web: 'ค่าสีประมาณจากภาพบนเว็บไซต์', toa: 'ค่าสีจากเว็บไซต์ TOA' }[c.valueSource];
  // cross-brand matching: other brands -> closest SEE colours to buy; SEE -> its NCS / TOA equivalents
  const crossRow = list => h('div', { class: 'xlist' }, list.map(x => h('button', { class: 'xrow', onclick: () => showColor(x.color) },
    h('span', { class: 'sw', shade: x.color.hex }),
    h('span', { class: 't' }, h('b', {}, db.label(x.color)), h('small', {}, `${x.color.products.map(p => p.short).join(', ')}`)),
    deBadge(x.dE))));
  const cross = isSee
    ? h('div', { class: 'harmony' }, h('h4', {}, 'เทียบรหัสมาตรฐาน / ยี่ห้ออื่น'),
      crossRow([...db.nearest(c.lab, { n: 1, models: ['ncs2050'] }), ...db.nearest(c.lab, { n: 1, models: ['toa-expert'] }), ...db.nearest(c.lab, { n: 1, models: ['toa-world'] })]))
    : h('div', { class: 'harmony' }, h('h4', {}, 'เฉด SEE Jorakay ที่ใกล้ที่สุด'), crossRow(db.nearest(c.lab, { n: 5, excludeTextured: true })));

  const harmonies = [['complementary', 'สีตัดกัน'], ['analogous', 'สีข้างเคียง'], ['triadic', 'สามเส้า'], ['tonal', 'โทนเดียวกัน อ่อน-เข้ม']].map(([k, label]) => {
    const picks = harmonyTargets(c.lab, k).map(t => db.nearest(t, { n: 1, models: deck ? [deck.model] : null })[0]?.color).filter(Boolean);
    return h('div', {}, h('h4', {}, label), h('div', { class: 'hrow' }, [c, ...picks].map(x =>
      h('button', { onclick: () => showColor(x) }, h('div', { class: 'sw', shade: x.hex }), h('div', { class: 't' }, db.label(x))))));
  });

  openSheet(h('div', {},
    h('div', { class: 'detail-sw' + (dark ? ' dark' : ''), shade: c.hex },
      h('div', {}, h('span', { class: 'brand-tag' }, db.brandLabel(c)), h('h2', { class: 'on-shade' }, db.label(c)), h('p', { class: 'on-shade' }, db.sublabel(c) || FAMILIES[c.family]))),
    c.textured ? h('p', { class: 'note' }, 'สีนี้มีผิวสัมผัส/ลวดลาย ค่าสีเป็นค่าเฉลี่ยโดยประมาณ') : null,
    !isSee ? h('div', { class: 'cross-hero' }, cross) : null,
    h('div', { class: 'kv' },
      h('div', {}, 'HEX', h('b', {}, c.hex.toUpperCase())),
      h('div', {}, 'RGB', h('b', {}, `${r}, ${g}, ${b}`)),
      h('div', {}, 'CMYK', h('b', {}, cmyk.join(', '))),
      h('div', {}, 'L*a*b*', h('b', {}, c.lab.map(v => v.toFixed(1)).join(', '))),
      h('div', {}, 'L*C*h°', h('b', {}, `${L.toFixed(1)}, ${C.toFixed(1)}, ${hue.toFixed(0)}°`)),
      h('div', {}, 'ค่าสะท้อนแสง', h('b', {}, `~${lrv}%`)),
      deck ? h('div', { style: { gridColumn: 'span 3' } }, 'ตำแหน่งในพัดสี', h('b', {}, `${deck.short}${pos ? ` · แถบ ${pos.strip} ช่อง ${pos.slot}` : ''}`)) : null),
    h('p', { class: 'small muted', style: { margin: '-6px 0 10px' } }, valueNote + (c.cmyk ? '' : ' · CMYK คำนวณโดยประมาณ ไม่ใช่ค่าสำหรับงานพิมพ์')),
    h('div', { class: 'prod-chips' }, c.products.map(p => h('span', {}, p.short))),
    finishSection(c),
    h('div', { class: 'actions' },
      h('button', { class: 'btn primary', onclick: () => { addVizColor(c); toPaint([c]); } }, 'ลองทาในภาพ'),
      h('button', { class: 'btn ghost', onclick: () => savePalette([c], db.label(c)) }, 'บันทึกสีนี้'),
      h('button', { class: 'btn ghost', onclick: () => shareText(`${db.brandLabel(c)} ${db.label(c)} ${db.sublabel(c)} (${c.hex})`) }, 'แชร์'),
      isSee ? h('a', { class: 'btn ghost', href: 'https://www.seejorakay.com/color-chart', target: '_blank', rel: 'noopener' }, 'สั่งซื้อ') : null),
    isSee ? cross : null,
    h('div', { class: 'harmony' }, harmonies,
      isSee ? h('h4', {}, 'เฉด SEE Jorakay ใกล้เคียง') : null,
      isSee ? h('div', { class: 'hrow' }, near.slice(0, 5).map(x => h('button', { onclick: () => showColor(x.color) },
        h('div', { class: 'sw', shade: x.color.hex }), h('div', { class: 't' }, db.label(x.color))))) : null)
  ));
}

async function shareText(text) {
  text = tr(text);
  try { if (await appShare({ text })) return; if (navigator.share) { await navigator.share({ text }); return; } } catch { return; }
  try { await navigator.clipboard.writeText(text); toast('คัดลอกแล้ว'); } catch { toast(text); }
}

function savePalette(colors, title) { openSaveSheet({ type: 'palette', title, colors: colors.map(c => c.key) }); }

// ---------- home ----------
const CURATED = [
  ['มินิมอลอบอุ่น', ['0502-Y50R', '1002-Y50R', '2002-Y50R', '3020-Y20R']],
  ['ธรรมชาติสงบ', ['0502-Y', '1005-G30Y', '2010-G30Y', '3010-G50Y']],
  ['ทะเลยามเช้า', ['0500-N', '1010-R90B', '2010-B', '4020-B10G']],
  ['ดินเผาร่วมสมัย', ['1002-Y', '1010-Y50R', '3030-Y50R', '4040-Y60R']],
  ['หน้าบ้านโมเดิร์น', ['EXT001', 'EXT 013', 'EXT 043', 'EXT 071']],
  ['พาสเทลห้องนอน', ['1005-R90B', '1010-Y60R', '1005-G90Y', '0510-Y20R']],
];

function renderHome() {
  $('#quickFanCount').textContent = `SEE ${db.seeColors.length} เฉด · เทียบ NCS และ TOA ได้`;
  drawFanCard();
  const row = $('#curated'); row.replaceChildren();
  for (const [title, codes] of CURATED) {
    const colors = codes.map(code => db.seeColors.find(c => c.code === code)).filter(Boolean);
    if (colors.length < 3) continue;
    row.append(h('button', { class: 'palette-card', onclick: () => openPaletteSheet(title, colors) },
      h('div', { class: 'bars' }, colors.map(c => h('span', { shade: c.hex }))),
      h('div', { class: 'meta' }, h('b', {}, title), h('small', {}, colors.map(c => db.label(c)).join(' · ')))));
  }
  $('#heroCard').addEventListener('click', e => { if (!e.target.closest('button')) { const r = ROOMS.find(x => x.id === 'living-1') || ROOMS[0]; r ? pickRoom(r) : startFlow(); } });
  renderRoomStrips();
}

function openPaletteSheet(title, colors) {
  openSheet(h('div', {},
    h('h3', {}, title),
    h('div', { class: 'search-grid' }, colors.map(c => swatchCard(c))),
    h('div', { class: 'actions' },
      h('button', { class: 'btn primary', onclick: () => { [...colors].reverse().forEach(c => addVizColor(c)); toPaint(colors); } }, 'ลองชุดนี้ในภาพ'),
      h('button', { class: 'btn ghost', onclick: () => savePalette(colors, title) }, 'บันทึกชุดสี'))));
}

const swatchCard = (c, onClick) => h('button', { class: 'swatch-card', onclick: () => (onClick ? onClick(c) : showColor(c)) },
  h('div', { class: 'sw', shade: c.hex }),
  h('div', { class: 't' }, db.label(c), h('small', {}, db.sublabel(c) || c.products[0]?.short || '')));

// ---------- fandex ----------
function renderFandex() {
  if (!state.deck || !db.product(state.deck)) state.deck = db.fandecks[0].model;
  const chips = $('#deckChips'); chips.replaceChildren(
    ...db.fandecks.map(p => h('button', {
      class: 'chip' + (p.brand !== 'SEE' ? ' ref' : '') + (p.model === state.deck ? ' on' : ''), role: 'tab',
      onclick: () => { state.deck = p.model; prefs.set('deck', p.model); state.family = 'all'; $('#search').value = ''; renderFandex(); },
    }, p.short, h('small', { class: 'muted' }, p.colors.length))));
  const deck = db.product(state.deck);
  const fams = [...new Set(deck.colors.map(c => c.family))];
  $('#familyChips').replaceChildren(
    h('button', { class: 'chip' + (state.family === 'all' ? ' on' : ''), onclick: () => { state.family = 'all'; renderFandex(); } }, 'ทุกกลุ่มสี'),
    ...fams.map(f => {
      const sample = deck.colors.find(c => c.family === f);
      return h('button', { class: 'chip' + (state.family === f ? ' on' : ''), onclick: () => { state.family = f; renderFandex(); } },
        h('i', { shade: sample.hex }), FAMILIES[f]);
    }));
  const q = $('#search').value;
  if (q.trim()) return renderSearch(q);

  const colors = deck.colors.filter(c => state.family === 'all' || c.family === state.family);
  const strips = [];
  for (let i = 0; i < colors.length; i += 6) strips.push(colors.slice(i, i + 6));
  // fan hero: one blade per strip, spread like a real fan deck
  const blades = strips.slice(0, 24);
  const spread = Math.min(150, blades.length * 9);
  $('#fanHero').replaceChildren(...blades.map((s, i) => {
    const ang = blades.length > 1 ? -spread / 2 + (spread * i) / (blades.length - 1) : 0;
    const b = h('div', { class: 'fan-blade', style: { transform: `rotate(0deg)` } }, s.map(c => h('span', { shade: c.hex })));
    requestAnimationFrame(() => requestAnimationFrame(() => (b.style.transform = `rotate(${ang}deg)`)));
    return b;
  }));
  const where = [deck.interior && 'ภายใน', deck.exterior && 'ภายนอก'].filter(Boolean).join(' / ');
  $('#deckInfo').textContent = `${deck.en} · ${colors.length} เฉด${where ? ' · ' + where : ''}${deck.price ? ' · ราคาเริ่มต้น ' + deck.price : deck.brand !== 'SEE' ? ' · แตะสีเพื่อดูเฉด SEE ที่ใกล้ที่สุด' : ''}`;
  $('#strips').replaceChildren(...strips.map((s, i) => h('div', { class: 'strip' },
    h('header', {}, h('span', {}, `แถบ ${i + 1}`), h('span', {}, FAMILIES[s[0].family])),
    h('div', { class: 'cells' }, s.map(c => h('button', {
      class: 'cell' + (isLight(c.hex) ? '' : ' dark'), shade: c.hex, onclick: () => showColor(c), title: db.label(c),
    }, h('span', { class: 'on-shade' }, db.label(c)), c.textured ? h('span', { class: 'tx on-shade' }, 'ลาย') : null))))));
}

function renderSearch(q) {
  const res = db.search(q);
  $('#fanHero').replaceChildren(); $('#deckInfo').textContent = `พบ ${res.length} เฉด จากทุกพัดสี`;
  $('#strips').replaceChildren(res.length
    ? h('div', { class: 'search-grid', style: { gridColumn: '1 / -1' } }, res.slice(0, 120).map(c => swatchCard(c)))
    : h('p', { class: 'empty' }, 'ไม่พบสีที่ค้นหา ลองพิมพ์รหัสบางส่วน เช่น Y50R หรือ EXT'));
}
let searchT;
$('#search').addEventListener('input', () => { clearTimeout(searchT); searchT = setTimeout(renderFandex, 150); });

// ---------- camera colour match ----------
const cam = { stream: null, timer: 0, work: document.createElement('canvas') };
const video = $('#camVideo'), still = $('#camStill');

async function startMatch() {
  renderWbButton(); renderEv();
  if (state.match.frozen) { sampleStillAt(); return; }
  const refused = () => { const r = refusedHere('match'); if (r) camMessage(r.text, h('div', { class: 'way-out' }, r.link ? h('a', { class: 'btn', href: r.link }, 'เปิดในเบราว์เซอร์') : null, h('button', { class: 'btn', onclick: copyLink }, 'คัดลอกลิงก์'))); return !!r; };
  if (!navigator.mediaDevices?.getUserMedia) {
    if (refused()) return;
    camMessage('เบราว์เซอร์นี้เปิดกล้องสดไม่ได้ กดปุ่มรูปภาพด้านซ้ายเพื่อถ่ายหรือเลือกรูปแทน');
    return;
  }
  try {
    camMessage('กำลังเปิดกล้อง…');
    cam.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    if (current !== 'match') return stopCamera();
    video.srcObject = cam.stream; await video.play();
    camMessage('');
    video.hidden = false; still.hidden = true;
    clearInterval(cam.timer); cam.timer = setInterval(liveSample, 280);
  } catch (err) {
    if (refused()) return;
    camMessage(err.name === 'NotAllowedError'
      ? 'ยังไม่ได้อนุญาตใช้กล้อง เปิดสิทธิ์กล้องให้เว็บนี้ หรือกดปุ่มรูปภาพเพื่อเลือกรูปแทน'
      : 'เปิดกล้องไม่ได้ กดปุ่มรูปภาพด้านซ้ายเพื่อถ่ายหรือเลือกรูปแทน');
  }
}

function stopCamera() {
  clearInterval(cam.timer);
  cam.stream?.getTracks().forEach(t => t.stop());
  cam.stream = null;
}

function camMessage(t, ...more) { put($('#camMsg'), t, more); }
// inside another app (LINE, Facebook …) the camera may be refused whatever the user allows: { text, link out of there } (js/outside.js)
function refusedHere(screen) {
  const host = inApp ? null : hostApp(navigator.userAgent); if (!host) return null;
  const link = wayOut(navigator.userAgent, location.href, screen);
  return { link, text: refusedText(host.name, link) };
}
async function copyLink() {
  const url = location.origin + location.pathname;
  try { await navigator.clipboard.writeText(url); toast('คัดลอกลิงก์แล้ว'); } catch { toast(url, 8000); }
}

function averageRgb(ctx, cx, cy, r) {
  const x0 = Math.max(0, Math.round(cx - r)), y0 = Math.max(0, Math.round(cy - r));
  const w = Math.max(1, Math.min(ctx.canvas.width - x0, Math.round(r * 2))), hh = Math.max(1, Math.min(ctx.canvas.height - y0, Math.round(r * 2)));
  const d = ctx.getImageData(x0, y0, w, hh).data;
  // average in linear light is more faithful than averaging gamma-encoded values
  let R = 0, G = 0, B = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) { R += d[i] * d[i]; G += d[i + 1] * d[i + 1]; B += d[i + 2] * d[i + 2]; n++; }
  return [Math.sqrt(R / n), Math.sqrt(G / n), Math.sqrt(B / n)];
}

function liveSample() {
  if (!video.videoWidth || state.match.frozen) return;
  const W = 480, H = Math.round(W * video.videoHeight / video.videoWidth);
  const c = cam.work; c.width = W; c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(video, 0, 0, W, H);
  // the video is shown with object-fit: cover, so the screen centre is the frame centre
  handleSample(averageRgb(ctx, W / 2, H / 2, state.match.radius * W / 480));
}

function handleSample(rgb) {
  // live camera: give the user ~2 s to aim at the white paper before calibrating
  if (state.match.calibrating && !state.match.frozen && Date.now() < state.match.calibrateAt) {
    $('#reticle').style.setProperty('--rc', 'rgba(255,255,255,.6)');
    return;
  }
  if (state.match.calibrating) {
    const lab = rgbToLab(rgb.map(Math.round));
    if (lab[0] < 35) { toast('จุดนี้มืดเกินไปสำหรับกระดาษขาว ลองส่องกระดาษขาวในที่สว่างขึ้น'); return; }
    state.match.gains = whiteBalanceGains(rgb);
    state.match.calibrating = false; renderWbButton();
    if (Math.max(...rgb) > 250) toast('กระดาษในภาพสว่างจ้าจนเต็ม สีอาจยังคลาดได้ ถ้าเป็นไปได้ถ่ายใหม่ให้กระดาษไม่สว่างจ้า', 4200);
    else toast(state.match.frozen ? 'เทียบแสงแล้ว ✓ ตอนนี้แตะที่ผนังหรือสีที่ต้องการ' : 'เทียบแสงแล้ว ✓ ตอนนี้ส่องสีที่ต้องการได้เลย', 3200);
    if (state.match.frozen) $('#reticle').style.setProperty('--rc', 'rgba(255,255,255,.25)');
    return;
  }
  const corrected = applyGains(rgb.map(Math.round), exposureGains(state.match.gains, state.match.ev));
  const lab = rgbToLab(corrected);
  const hex = labToHex(lab);
  $('#reticle').style.setProperty('--rc', hex);
  const models = state.match.decks?.length ? state.match.decks : null;
  const res = db.nearest(lab, { n: state.match.n, models, excludeTextured: state.match.excludeTextured });
  state.match.last = { hex, lab, res };
  renderMatchResults();
}

function renderMatchResults() {
  const { hex, res } = state.match.last || {};
  if (!res) return;
  $('#matchResults').replaceChildren(
    h('div', { class: 'mcard sample-card' }, h('div', { class: 'sw', shade: hex }),
      h('div', { class: 't' }, h('b', {}, 'สีที่ส่อง'), h('small', {}, hex.toUpperCase()),
        h('small', { class: state.match.gains ? 'cal ok' : 'cal' }, state.match.gains ? 'เทียบแสงแล้ว' : 'ยังไม่เทียบแสง'),
        state.match.frozen ? h('button', { class: 'pill', style: { marginTop: '4px' }, onclick: saveMatch }, 'บันทึก') : null)),
    ...res.map((r, i) => h('button', { class: 'mcard', onclick: () => showColor(r.color) },
      h('div', { class: 'sw', shade: r.color.hex }, h('span', { class: 'rank' }, `#${i + 1}`)),
      h('div', { class: 't' }, h('b', {}, db.label(r.color)), h('small', {}, r.color.products.map(p => p.short).join(', ')), deBadge(r.dE)))));
}

function saveMatch() {
  const m = state.match.last; if (!m) return;
  openSaveSheet({ type: 'match', title: 'จับคู่สี ' + m.hex.toUpperCase(), sample: m.hex, colors: m.res.map(r => r.color.key), dE: m.res.map(r => +r.dE.toFixed(2)) });
}

function freezeFrame() {
  if (!video.videoWidth) return;
  still.width = video.videoWidth; still.height = video.videoHeight;
  still.getContext('2d').drawImage(video, 0, 0);
  // keep the same framing the user saw (cover) by switching the still to cover too
  still.style.objectFit = 'cover';
  state.match.frozen = true; stopCamera();
  video.hidden = true; still.hidden = false;
  $('#camShutter').classList.add('frozen');
  state.match.pt = { x: still.width / 2, y: still.height / 2 };
  sampleStillAt();
  $('#reticle').style.left = '50%'; $('#reticle').style.top = '50%';
  toast('แตะบนภาพเพื่อเลือกจุดสีที่ต้องการ');
}

function unfreeze() {
  state.match.frozen = false; $('#camShutter').classList.remove('frozen');
  still.style.objectFit = '';
  $('#reticle').style.left = '50%'; $('#reticle').style.top = '50%';
  startMatch();
}

function sampleStillAt() {
  if (!state.match.pt || still.hidden) return;
  const ctx = still.getContext('2d', { willReadFrequently: true });
  const r = state.match.radius * still.width / 480;
  handleSample(averageRgb(ctx, state.match.pt.x, state.match.pt.y, r));
}

// screen point -> canvas pixel for a canvas drawn with object-fit cover/contain
function toCanvasPoint(canvas, clientX, clientY, fit) {
  const rect = canvas.getBoundingClientRect();
  const s = fit === 'cover' ? Math.max(rect.width / canvas.width, rect.height / canvas.height) : Math.min(rect.width / canvas.width, rect.height / canvas.height);
  const ox = (rect.width - canvas.width * s) / 2, oy = (rect.height - canvas.height * s) / 2;
  return { x: (clientX - rect.left - ox) / s, y: (clientY - rect.top - oy) / s, scale: s };
}

$('#camWrap').addEventListener('pointerdown', e => {
  if (!state.match.frozen || e.target.closest('button, .match-results')) return;
  const p = toCanvasPoint(still, e.clientX, e.clientY, still.style.objectFit || 'contain');
  if (p.x < 0 || p.y < 0 || p.x >= still.width || p.y >= still.height) return;
  state.match.pt = p;
  const rect = $('#camWrap').getBoundingClientRect();
  $('#reticle').style.left = `${e.clientX - rect.left}px`; $('#reticle').style.top = `${e.clientY - rect.top}px`;
  sampleStillAt();
});

$('#camShutter').addEventListener('click', () => (state.match.frozen ? unfreeze() : freezeFrame()));
$('#camGallery').addEventListener('click', () => $('#matchFile').click());
$('#matchFile').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  const img = await loadImage(URL.createObjectURL(f));
  stopCamera();
  const k = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
  still.width = Math.round(img.naturalWidth * k); still.height = Math.round(img.naturalHeight * k);
  still.getContext('2d').drawImage(img, 0, 0, still.width, still.height);
  still.style.objectFit = 'contain';
  video.hidden = true; still.hidden = false; camMessage('');
  state.match.frozen = true; $('#camShutter').classList.add('frozen');
  // every photo is exposed differently, so a calibration from an earlier photo no longer applies
  state.match.gains = null; state.match.calibrating = false; renderWbButton();
  state.match.pt = { x: still.width / 2, y: still.height / 2 };
  $('#reticle').style.left = '50%'; $('#reticle').style.top = '50%';
  sampleStillAt();
  toast('ให้สีตรงขึ้น: กด "เทียบกระดาษขาว" แล้วแตะกระดาษขาวในภาพ จากนั้นแตะผนัง', 4200);
});

function renderWbButton() {
  const b = $('#wbBtn');
  b.classList.toggle('on', state.match.calibrating || !!state.match.gains);
  b.classList.toggle('hint', !state.match.calibrating && !state.match.gains);
  b.textContent = state.match.calibrating ? (state.match.frozen ? 'แตะกระดาษขาวในภาพ…' : 'เล็งกระดาษขาว…')
    : state.match.gains ? 'เทียบแสงแล้ว ✓' : 'เทียบกระดาษขาว';
}
$('#wbBtn').addEventListener('click', () => {
  if (state.match.gains) { state.match.gains = null; toast('ล้างการปรับเทียบแสงแล้ว'); }
  else {
    state.match.calibrating = true;
    state.match.calibrateAt = Date.now() + 2000;
    // frozen photo: the next tap on the image calibrates
    toast(state.match.frozen ? 'แตะที่กระดาษขาวในภาพ' : 'เล็งวงกลมไปที่กระดาษขาว ระบบจะปรับเทียบใน 2 วินาที', 3200);
  }
  renderWbButton();
});

// manual lightness: for when the result still looks darker / lighter than the eye sees
function renderEv() {
  const ev = state.match.ev;
  $('#evVal').textContent = ev === 0 ? 'ความสว่าง' : `ความสว่าง ${ev > 0 ? '+' : ''}${ev.toFixed(1)}`;
  $('#evVal').classList.toggle('on', ev !== 0);
}
function stepEv(d) {
  state.match.ev = Math.max(-1.5, Math.min(1.5, Math.round((state.match.ev + d) * 10) / 10));
  renderEv();
  if (state.match.frozen) sampleStillAt();
}
$('#evMinus').addEventListener('click', () => stepEv(-0.1));
$('#evPlus').addEventListener('click', () => stepEv(0.1));
$('#evVal').addEventListener('click', () => { if (state.match.ev) { state.match.ev = 0; renderEv(); if (state.match.frozen) sampleStillAt(); toast('คืนค่าความสว่างเดิมแล้ว'); } });

function showMatchTips() {
  const li = t => h('li', {}, t);
  openSheet(h('div', {},
    h('h3', {}, 'วิธีถ่ายให้สีตรงกับที่ตาเห็น'),
    h('p', { class: 'small muted' }, 'กล้องมือถือปรับแสงและแต่งสีเองอัตโนมัติ ผนังสีอ่อนจึงมักออกมาเข้มกว่าจริง แก้ได้ด้วยกระดาษขาวหนึ่งแผ่น'),
    h('ol', { class: 'tips' },
      li('วางกระดาษ A4 สีขาวแนบผนังที่จะวัด ให้โดนแสงเดียวกัน'),
      li('ถ่ายรูปให้เห็นทั้งกระดาษและผนัง ไม่ถ่ายส่วนที่เป็นเงาหรือโดนแดดส่องตรง'),
      li('กด "เทียบกระดาษขาว" แล้วแตะที่กระดาษในภาพ'),
      li('แตะที่ผนัง แอปจะแก้สีให้แล้วเสนอเฉดที่ใกล้ที่สุด'),
      li('ถ้ายังดูเข้มหรืออ่อนกว่าที่ตาเห็น กด − / + ที่ "ความสว่าง" ปรับเพิ่มได้ (แตะคำว่าความสว่างเพื่อคืนค่า)')),
    h('p', { class: 'small muted' }, 'แสงธรรมชาติตอนกลางวันให้ผลตรงที่สุด · ไฟเหลืองหรือไฟสีทำให้คลาดได้มากแม้เทียบกระดาษแล้ว'),
    h('div', { class: 'actions' }, h('button', { class: 'btn primary', style: { gridColumn: 'span 2' }, onclick: closeSheet }, 'เข้าใจแล้ว'))));
}
$('#camTips').addEventListener('click', showMatchTips);

$('#camSettings').addEventListener('click', () => {
  const sel = new Set(state.match.decks || []);
  const deckBtns = db.fandecks.map(p => h('button', {
    class: 'chip' + (sel.has(p.model) ? ' on' : ''),
    onclick: e => { sel.has(p.model) ? sel.delete(p.model) : sel.add(p.model); e.currentTarget.classList.toggle('on'); },
  }, p.short));
  const seg = (opts, cur, set) => h('div', { class: 'seg' }, opts.map(([v, l]) => h('button', {
    class: v === cur ? 'on' : '', onclick: e => { set(v); $$('button', e.currentTarget.parentNode).forEach(x => x.classList.toggle('on', x === e.currentTarget)); },
  }, l)));
  openSheet(h('div', {},
    h('h3', {}, 'ตั้งค่าการจับคู่สี'),
    h('div', { class: 'opt-row' }, h('span', {}, 'จำนวนเฉดที่แนะนำ'), seg([[5, '5'], [8, '8'], [10, '10']], state.match.n, v => { state.match.n = v; prefs.set('matchN', v); })),
    h('div', { class: 'opt-row' }, h('span', {}, 'ขนาดจุดที่วัด'), seg([[3, 'เล็ก'], [6, 'กลาง'], [12, 'ใหญ่']], state.match.radius, v => { state.match.radius = v; prefs.set('matchRadius', v); })),
    h('div', { class: 'opt-row' }, h('span', {}, 'ไม่รวมสีผิวสัมผัส/ลวดลาย'), h('input', { type: 'checkbox', checked: state.match.excludeTextured, onchange: e => (state.match.excludeTextured = e.target.checked) })),
    h('h3', { style: { marginTop: '14px' } }, 'ค้นจากพัดสี'), h('p', { class: 'small muted' }, 'ไม่เลือก = ค้นทุกพัดสี'),
    h('div', { class: 'prod-chips', style: { gap: '8px' } }, deckBtns),
    h('div', { class: 'actions' }, h('button', { class: 'btn primary', style: { gridColumn: 'span 2' }, onclick: () => {
      state.match.decks = [...sel]; prefs.set('matchDecks', state.match.decks); closeSheet();
      if (state.match.frozen) sampleStillAt();
    } }, 'ใช้การตั้งค่านี้'))));
});

// ---------- visualizer ----------
const painter = new Painter($('#vizCanvas'));
setFinishGain(prefs.get('texGain', 1.6)); // finishes drawn 1.6× stronger so they read on a phone screen

function loadImage(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('เปิดรูปไม่ได้')); i.src = src; });
}

// ---------- paint type → shade → finish (ชนิดสี → เฉด → ลาย) ----------
const curProduct = () => (state.product && db.product(state.product) && PAINT_MODELS.includes(state.product) && paintFits(state.product, state.place) ? state.product : DEFAULT_PAINT);
const fitModels = () => PAINT_MODELS.filter(m => paintFits(m, state.place));
function setProduct(m) { if (PAINT_MODELS.includes(m)) { state.product = m; prefs.set('product', m); } }
const paintName = m => (db.product(m)?.en || '').replace(/ Premium$/, '');
// paint type of a shade in the palette: the type it was picked in, else the first type that sells it
function prodOf(c) {
  if (!c || c.brand !== 'SEE') return null;
  const m = state.vizProd[c.key];
  if (m && c.products.some(p => p.model === m)) return m;
  return c.products.find(p => PAINT_MODELS.includes(p.model))?.model ?? null;
}

function addVizColor(c, tex, model) {
  if (model && c.products.some(p => p.model === model)) { state.vizProd[c.key] = model; prefs.set('vizProd', state.vizProd); }
  // colours sold only as a finish (e.g. Stuki) start with that product's first finish
  if (tex !== undefined) setVizTex(c, tex);
  else if (!(c.key in state.vizTex)) {
    const d = model && !isPlainPaint(model) ? FINISHES.find(f => f.product === model)?.id : defaultFinish(c);
    if (d) setVizTex(c, d);
  }
  state.vizColors = [c.key, ...state.vizColors.filter(k => k !== c.key)].slice(0, TRAY_MAX);
  state.vizIndex = 0; prefs.set('vizColors', state.vizColors);
  setProduct(prodOf(c));
  renderVizPalette();
}

function vizColorObjs() { return state.vizColors.map(k => db.byKey(k)).filter(Boolean); }

// the tray under the photo: tap a shade to paint with it, × takes it out, an empty slot opens the colours
function renderVizPalette() {
  const colors = vizColorObjs();
  if (state.vizIndex >= colors.length) state.vizIndex = 0;
  put($('#vizPalette'), Array.from({ length: TRAY_MAX }, (_, i) => {
    const c = colors[i], on = i === state.vizIndex;
    if (!c) return h('button', { class: 'tslot', 'aria-label': 'เพิ่มสี', onclick: () => showTab('colour') }, h('div', { class: 'sw plus' }, '+'));
    const f = finish(state.vizTex[c.key]), m = prodOf(c), misfit = m && !paintFits(m, state.place); // e.g. a Stuki shade left over while painting outside
    return h('div', { class: 'tslot full' + (on ? ' on' : '') + (misfit ? ' dim' : '') },
      h('button', { class: 'tpick', 'aria-pressed': String(on), onclick: () => { if (on) showColor(c); state.vizIndex = i; setProduct(prodOf(c)); renderVizPalette(); if (!on) hint(`แตะผนังเพื่อทา ${db.label(c)}${f ? ' ลาย' + f.name : ''}`); } },
        traySwatch(c), h('small', {}, db.label(c)), misfit ? h('small', { class: 'warn' }, useLabel(m)) : null),
      on ? h('button', { class: 'tx', 'aria-label': 'เอาออกจากถาด', onclick: () => dropVizColor(c.key) }, '×') : null);
  }));
  renderPlace();
  panels[state.paintTab]?.refresh?.();
}
const traySwatch = c => {
  const f = finish(state.vizTex[c.key]);
  return f ? drawPreview(h('canvas', { class: 'sw', width: 44, height: 44 }), c.hex, f.id, 45) : h('div', { class: 'sw', shade: c.hex });
};
function dropVizColor(key) {
  state.vizColors = state.vizColors.filter(k => k !== key); state.vizIndex = 0; prefs.set('vizColors', state.vizColors);
  const c = vizColorObjs()[0]; if (c) setProduct(prodOf(c));
  renderVizPalette();
}

function setPlace(id) {
  if (!PLACE[id]) return;
  state.place = id; prefs.set('place', id);
  if (state.open) state.open.place = id;
  renderVizPalette();
  const m = prodOf(vizColorObjs()[state.vizIndex]);
  if (m && !paintFits(m, id)) toast(`${paintName(m)} ${useLabel(m)} · เลือกชนิดสีใหม่สำหรับ${PLACE[id].th}`, 3600);
}
function renderPlace() {
  $$('[data-place]', $('#panel-finish')).forEach(b => b.classList.toggle('on', b.dataset.place === state.place));
}

// shades of one paint type (or a reference deck), searched and filtered by tone
function shadesOf(deck, scope, q) {
  let list = q ? db.search(q).filter(c => c.products.some(p => p.model === deck)) : db.product(deck).colors;
  if (PAINT_MODELS.includes(deck)) list = list.filter(c => shadeAllowed(deck, c));
  return scope === 'all' ? list : list.filter(c => toneMatches(c.lab, scope));
}
const shadesNote = (n, deck, scope, use) => `${n.toLocaleString()} เฉด` + (scope !== 'all' ? ` · เฉพาะ${TONES[scope].th}และสีกลาง` : ' · ทุกสีในพัด')
  + (PAINT_MODELS.includes(deck) ? '' : ` · พัดอ้างอิง: เลือกแล้วแอปใช้เฉด ${paintName(use)} ที่ใกล้ที่สุด`);
// a reference shade (NCS/TOA) → the nearest shade this paint type is sold in
function shadeIn(m, c) {
  if (shadeAllowed(m, c)) return c;
  const n = db.nearest(c.lab, { n: 1, models: [m] })[0]; if (!n) return null;
  toast(`${db.label(c)} ไม่มีใน ${paintName(m)} · ใช้ ${db.label(n.color)} ที่ใกล้ที่สุดแทน (ΔE ${n.dE.toFixed(1)})`, 4200);
  return n.color;
}
// draws long lists in chunks so big decks open at once
function shadeGrid(onPick) {
  const grid = h('div', { class: 'search-grid' });
  let job = 0;
  grid.fill = list => {
    const my = ++job; grid.replaceChildren();
    let i = 0;
    const step = () => {
      if (my !== job || (i && !grid.isConnected)) return;
      grid.append(...list.slice(i, i + 160).map(c => { const b = swatchCard(c, onPick); b.dataset.key = c.key; return b; }));
      i += 160; grid.onchunk?.(); if (i < list.length) requestAnimationFrame(step);
    };
    step();
  };
  return grid;
}

// ---------- pieces shared by step ② and the tabs of step ④ ----------
const curTone = () => (state.toneLock ? state.tone : 'all');
function setTone(id) { state.toneLock = id !== 'all'; prefs.set('toneLock', state.toneLock); if (id !== 'all') { state.tone = id; prefs.set('tone', id); } }
const typesHere = () => fitModels().map(m => db.product(m)).filter(p => p && p.colors.length >= 10);
const finishesOf = m => [...FINISHES.filter(f => f.product === m), ...(isPlainPaint(m) ? [] : customFinishes())];
// paint types that fit the work, in groups, with a line about the chosen one
function typeBox(onPick) {
  const note = h('p', { class: 'small muted' });
  const el = h('div', { class: 'paint-groups' }, PAINT_GROUPS.map(g => {
    const ps = typesHere().filter(p => g.models.includes(p.model));
    return ps.length ? h('div', { class: 'pgroup' }, h('small', {}, g.th), h('div', { class: 'chips small' }, ps.map(p => h('button', { class: 'chip', 'data-m': p.model, onclick: () => onPick(p.model) }, paintName(p.model))))) : null;
  }), note);
  el.mark = model => {
    const p = db.product(model);
    $$('.chip', el).forEach(b => b.classList.toggle('on', String(b.dataset.m) === String(model)));
    note.textContent = p ? `${paintName(model)} · ${p.short} · ${useLabel(model)} · ${p.colors.length} เฉด` + (isPlainPaint(model) ? ' · ผิวเรียบ' : '') : '';
  };
  return el;
}
// finishes of one paint type as real previews, and the size slider. o: model() fin() hex() scale() onFin(id) onScale(k)
function finishBox(o) {
  const grid = h('div', { class: 'fgrid' }), out = h('b', {});
  const size = h('input', { type: 'range', min: '50', max: '200', step: '5', 'aria-label': 'ขนาดลาย' });
  const el = h('div', {}, h('h4', { class: 'step-h sub' }, 'ลายของชนิดสีนี้'), grid,
    h('div', { class: 'size-row' }, h('span', {}, 'ขนาดลาย'), h('small', {}, 'เล็ก'), size, h('small', {}, 'ใหญ่'), out));
  let key = '', tiles = [], raf = 0;
  const apply = () => { raf = 0; for (const [cv, id] of tiles) drawPreview(cv, o.hex(), id, 60 / o.scale()); };
  size.addEventListener('input', () => { o.onScale(size.value / 100); out.textContent = size.value + '%'; if (!raf) raf = requestAnimationFrame(apply); });
  el.draw = () => {
    const list = finishesOf(o.model()), now = [o.model(), o.fin(), o.hex(), list.length].join('|');
    el.hidden = !list.length; size.value = Math.round(o.scale() * 100); out.textContent = size.value + '%';
    if (now === key || !list.length) return; key = now;
    tiles = list.map(f => [h('canvas', { width: 132, height: 132 }), f.id]);
    put(grid, list.map((f, i) => h('div', { class: 'fcell' },
      h('button', { class: 'ftile' + (f.id === o.fin() ? ' on' : ''), 'aria-pressed': String(f.id === o.fin()), onclick: () => o.onFin(f.id) }, tiles[i][0], h('b', { 'data-user': f.product === 'custom' ? '' : null }, f.name)),
      f.product === 'custom' ? h('button', { class: 'fdel-x', 'aria-label': 'ลบลายนี้', onclick: () => { const was = o.fin() === f.id; removeCustomFinish(f.id); if (was) o.onFin(finishesOf(o.model())[0]?.id || null); else el.draw(); } }, '×') : null)));
    drawLater(tiles.map(([cv, id]) => [cv, o.hex(), id, 60 / o.scale()]));
  };
  return el;
}
// tone → suggested sets or the fan deck. o: model() cat() has(key) setId() onTone() onShade(c) onSet(set) · mem keeps the open tab and deck
function colourBox(o, mem) {
  const toneSeg = h('div', { class: 'seg tone-seg' }, [['warm', TONES.warm.th], ['cool', TONES.cool.th], ['all', 'ทุกโทน']].map(([id, t]) => h('button', { 'data-t': id, onclick: () => { setTone(id); o.onTone?.(); el.draw(); } }, t)));
  const toneHint = h('p', { class: 'small muted' });
  const tabs = h('div', { class: 'seg src-seg', role: 'tablist' }, [['sets', 'คู่สีแนะนำ'], ['fan', 'พัดสี']].map(([id, t]) => h('button', { role: 'tab', 'data-tab2': id, onclick: () => { mem.tab = id; el.draw(); } }, t)));
  const sets = h('div', { class: 'pal-list' }), fan = h('div', {});
  const grid = shadeGrid(c => o.onShade(c)); grid.onchunk = () => el.mark();
  const q = h('input', { type: 'search', placeholder: 'ค้นหารหัสหรือชื่อสี', oninput: () => drawFan() }), note = h('p', { class: 'small muted pick-note' }), deckRow = h('div', { class: 'chips small' });
  const drawSets = () => {
    const list = (curTone() === 'all' ? ['warm', 'cool'] : [curTone()]).flatMap(t => moodSets(o.cat(), o.model(), t));
    put(sets, o.first?.(), list.map(p => setButton(p.id, p.name, [...new Set([p.a, p.b])], () => o.onSet(p))), o.last?.());
  };
  const drawFan = () => {
    const deck = mem.deck || o.model(), list = shadesOf(deck, curTone(), q.value.trim());
    put(deckRow, [o.model(), ...db.fandecks.filter(p => p.brand !== 'SEE').map(p => p.model)].map(m => db.product(m)).filter(Boolean).map(p => h('button', {
      class: 'chip' + (p.brand !== 'SEE' ? ' ref' : '') + (p.model === deck ? ' on' : ''), onclick: () => { mem.deck = p.model === o.model() ? null : p.model; q.value = ''; drawFan(); } }, p.brand !== 'SEE' ? p.short : paintName(p.model))));
    note.textContent = shadesNote(list.length, deck, curTone(), o.model());
    grid.fill(list);
  };
  put(fan, h('div', { class: 'search' }, q), deckRow, note, grid);
  const el = h('div', { class: 'colour-box' }, h('h4', { class: 'step-h' }, 'โทนสี'), toneSeg, toneHint, h('h4', { class: 'step-h' }, 'เลือกสีใส่ถาด'), tabs, sets, fan);
  el.mark = () => {
    $$('.swatch-card', grid).forEach(b => b.classList.toggle('on', o.has(b.dataset.key)));
    $$('.pal-opt', sets).forEach(b => b.classList.toggle('on', b.dataset.id === o.setId()));
  };
  el.draw = () => {
    const tone = curTone(), src = mem.tab || 'sets';
    $$('button', toneSeg).forEach(b => b.classList.toggle('on', b.dataset.t === tone));
    $$('button', tabs).forEach(b => { const on = b.dataset.tab2 === src; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
    toneHint.textContent = tone === 'all' ? 'ทุกสีทั้งร้อนและเย็น' : TONES[tone].hint;
    sets.hidden = src !== 'sets'; fan.hidden = src !== 'fan';
    if (src === 'sets') drawSets(); else drawFan();
    el.mark();
  };
  return el;
}
const setButton = (id, name, cs, onclick) => h('button', { class: 'pal-opt', 'data-id': id, onclick },
  h('div', { class: 'bars' }, cs.map(c => h('span', { shade: c.hex }))), h('span', {}, h('b', {}, name), h('small', {}, cs.map(c => db.label(c)).join(' · '))));
const catOf = P => P?.room?.cat || (state.place === 'out' ? 'exterior' : 'living'); // which suggested sets suit the photo

// ---------- step bar and step ① photo (ᦔ 〶009): every photo goes the same way, ① → ② → ③ → ④ ----------
function stepNow() {
  if (current === 'colours') return 2;
  return current === 'visualize' && !$('#vizEditor').hidden ? (state.lightStep ? 3 : 4) : 1;
}
function renderSteps() {
  const nav = $('#steps'); nav.hidden = !FLOW.includes(current); if (nav.hidden) return;
  const now = stepNow(), opened = !!state.open && state.pick === state.open;
  const can = { 1: true, 2: !!state.pick?.place, 3: opened, 4: opened };
  const to = { 1: startFlow, 2: toColours, 3: () => showEditor(true), 4: () => showEditor(false) };
  put(nav, STEPS.map(s => h('button', { class: s.n === now ? 'on' : can[s.n] ? 'can' : '', disabled: !can[s.n], 'aria-current': s.n === now ? 'step' : null,
    onclick: () => { if (s.n !== now) to[s.n](); } }, h('i', {}, String(s.n)), h('span', {}, s.th))));
}
// ① the start page: camera, photo library or a sample photo
function startFlow() {
  $('#vizStart').hidden = false; $('#vizEditor').hidden = true;
  go('visualize');
}
// ③ or ④: the photo in the editor
function showEditor(light) {
  $('#vizStart').hidden = true; $('#vizEditor').hidden = false;
  state.lightStep = !!light; $('#vizEditor').classList.toggle('step-light', !!light);
  selectTool(light ? 'light' : 'fill');
  go('visualize');
  if (!light) showTab('colour');
}
function renderVisualize() {
  $('#vizResume').hidden = !state.open;
  if ($('#vizEditor').hidden || !state.open) return;
  state.pick = state.open; state.place = state.open.place; // back on the open photo: drop one that was only being prepared
  renderVizPalette();
  requestAnimationFrame(placeMarks);
}
// shades picked elsewhere in the app (fan deck, camera, saved sets): on the open photo, or through ① when there is none
function toPaint(colors) {
  closeSheet();
  if (state.open) { showEditor(false); return; }
  state.carry = colors.map(c => c.key); startFlow();
  toast('เลือกภาพก่อน แล้วสีที่เลือกไว้จะรออยู่ในถาดสี', 3600);
}
function setPick(p) {
  const old = state.pick; state.pick = p;
  if (old?.url && old !== state.open) URL.revokeObjectURL(old.url);
}
function pickRoom(r) { closeSheet(); state.roomCat = r.cat; setPick({ room: r, place: placeOfRoom(r) }); go('photo'); }
async function pickFile(file) {
  const url = URL.createObjectURL(file);
  try { await loadImage(url); } catch (e) { URL.revokeObjectURL(url); toast(e.message); return; }
  setPick({ room: null, url, place: null }); go('photo');
}
const AREA_TINTS = ['#d9772b', '#3f8f6b', '#4a74c9', '#b0508a', '#b59a1f', '#6a5acd'];
// look at the photo first; nothing is painted until colours are picked
function renderPhoto() {
  const P = state.pick, r = P?.room; if (!P) { startFlow(); return; }
  const other = h('button', { class: 'btn ghost', onclick: () => (r ? go('rooms') : startFlow()) }, 'เลือกภาพอื่น');
  if (!r) { // the user's own photo: one question
    put($('#photoBody'), h('img', { class: 'photo-hero', src: P.url, alt: '' }),
      h('h2', {}, 'ภาพนี้เป็นงานภายในหรือภายนอก?'),
      h('p', { class: 'muted small' }, 'แอปจะแสดงเฉพาะชนิดสีที่ใช้กับงานนั้นได้'),
      canFind() ? h('p', { class: 'muted small' }, 'แอปหาขอบผนังให้ในเครื่องนี้ ภาพไม่ถูกส่งออกไปไหน · ครั้งแรกบนเว็บโหลดตัวช่วยราว 21 MB') : null,
      h('div', { class: 'ask-place' }, Object.entries(PLACE).map(([id, t]) => h('button', { class: 'btn primary', onclick: () => usePick(id) }, t.th))),
      other);
    return;
  }
  const cv = h('canvas', { class: 'photo-hero', role: 'img', 'aria-label': 'ผนังที่แบ่งไว้' });
  put($('#photoBody'), cv,
    h('h2', {}, r.note || roomCatName(r)),
    h('p', { class: 'muted small' }, `${PLACE[P.place].th} · แบ่งผนังไว้แล้ว แตะทีเดียวทาได้ทั้งผนัง`),
    h('div', { class: 'area-list' }, r.areas.map((a, i) => h('span', {}, h('i', { shade: AREA_TINTS[i % AREA_TINTS.length] }), h('span', {}, a.name)))),
    r.ai ? null // ∆ 2026-12-21: no AI label in the app (the data still marks ai: true)
      : h('p', { class: 'credit' }, 'ภาพโดย ', h('a', { href: 'https://unsplash.com/photos/' + r.page, target: '_blank', rel: 'noopener' }, '@' + r.by), ' · Unsplash'),
    h('div', { class: 'step-foot' }, other, h('button', { class: 'btn primary', onclick: () => usePick(P.place) }, 'ใช้ภาพนี้ →')));
  drawAreas(cv, r).catch(() => toast('เปิดภาพไม่ได้ ลองใหม่อีกครั้ง'));
}
// the photo with its marked walls tinted
async function drawAreas(cv, r) {
  const [img, lab] = await Promise.all([loadImage(roomSrc(r)), loadImage(roomAreasSrc(r))]);
  const w = cv.width = Math.min(900, img.naturalWidth), hh = cv.height = Math.round(w * img.naturalHeight / img.naturalWidth);
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false; ctx.drawImage(lab, 0, 0, w, hh);
  const L = ctx.getImageData(0, 0, w, hh).data;
  ctx.imageSmoothingEnabled = true; ctx.drawImage(img, 0, 0, w, hh);
  const pic = ctx.getImageData(0, 0, w, hh), d = pic.data, tint = AREA_TINTS.map(hexToRgb);
  for (let i = 0; i < d.length; i += 4) {
    const k = areaOfGrey(L[i]); if (!k || k > r.areas.length) continue;
    const t = tint[(k - 1) % tint.length]; for (let c = 0; c < 3; c++) d[i + c] = d[i + c] * 0.62 + t[c] * 0.38;
  }
  ctx.putImageData(pic, 0, 0);
}
function usePick(place) {
  const P = state.pick; P.place = place; state.place = place; if (!P.room) prefs.set('place', place);
  if (!P.room) loadImage(P.url).then(img => { if (state.pick === P) readPhoto(P, img); }).catch(() => {}); // walls are looked for while colours are chosen
  if (P.auto) { P.tray = []; P.set = null; } // the app's own suggestion: suggest again for this kind of work
  else if (P.tray) P.tray = P.tray.filter(fitsPlace); // indoors → outdoors: shades of indoor-only paint go
  go('colours');
}
// can this shade be used for the photo's kind of work? If only its remembered paint type can't, use another type that sells it
function fitsPlace(key) {
  const c = db.byKey(key); if (!c) return false;
  const now = prodOf(c); if (!now || paintFits(now, state.place)) return true;
  const other = c.products.find(p => PAINT_MODELS.includes(p.model) && paintFits(p.model, state.place)); if (!other) return false;
  state.vizProd[key] = other.model; prefs.set('vizProd', state.vizProd);
  setVizTex(c, FINISHES.find(f => f.product === other.model)?.id || null);
  return true;
}

// ---------- step ② colours: paint type → finish and its size → tone → suggested sets or the fan deck ----------
function toColours() {
  const P = state.pick; if (!P) { startFlow(); return; }
  if (P === state.open) { // coming back from the photo: take over what was changed there
    P.tray = state.vizColors.slice(0, TRAY_MAX); P.auto = false; P.tab ||= 'sets'; P.scale = painter.texScale; P.model = curProduct(); P.fin = null;
  }
  go('colours');
}
function renderColours() {
  const P = state.pick; if (!P?.place) { P ? go('photo') : startFlow(); return; }
  state.place = P.place;
  if (!P.tray) {
    const carry = state.carry; state.carry = null;
    P.tray = (carry || []).filter(fitsPlace).slice(0, TRAY_MAX);
    P.prev = carry ? [] : state.vizColors.filter(fitsPlace).slice(0, TRAY_MAX);
    P.auto = !P.tray.length; P.scale = 1; P.tab = 'sets';
    P.model = (P.tray.length && prodOf(db.byKey(P.tray[0]))) || curProduct();
    if (P.tray.length) P.fin = state.vizTex[P.tray[0]] || null;
    if (carry?.length && !P.tray.length) toast(`สีที่เลือกไว้ใช้กับ${PLACE[P.place].th}ไม่ได้ · เลือกสีใหม่ได้ที่นี่`, 3600);
  }
  if (!typesHere().some(p => p.model === P.model)) { P.model = typesHere().some(p => p.model === curProduct()) ? curProduct() : DEFAULT_PAINT; P.fin = null; }
  const inType = c => c && prodOf(c) === P.model;
  const pickFin = () => { const l = finishesOf(P.model); if (!l.some(f => f.id === P.fin)) P.fin = l[0]?.id || null; };

  // ----- tray -----
  const tray = $('#tray');
  const drawTray = () => {
    const colors = P.tray.map(k => db.byKey(k)).filter(Boolean);
    put(tray, h('div', { class: 'tray-slots' }, Array.from({ length: TRAY_MAX }, (_, i) => {
      const c = colors[i]; if (!c) return h('div', { class: 'tslot' }, h('div', { class: 'sw' }));
      return h('button', { class: 'tslot full', onclick: () => drop(c.key) }, traySwatch(c), h('span', { class: 'tx', 'aria-hidden': 'true' }, '×'), h('small', {}, db.label(c)));
    })), h('button', { class: 'btn primary', disabled: !colors.length, onclick: () => openPicked() }, 'ถัดไป: เลือกแสง →'));
    cols.mark(); fins.draw();
  };
  const drop = key => { P.auto = false; P.tray = P.tray.filter(k => k !== key); drawTray(); };
  const takeSet = (p, byUser) => {
    P.tray = traySet(P.tray, [p.a.key, p.b.key], P.set ? [P.set.a, P.set.b] : []);
    P.set = { id: p.id, a: p.a.key, b: p.b.key }; P.repaint = true; if (byUser) P.auto = false;
    for (const c of [p.a, p.b]) useAs(c, P.model, P.fin);
  };
  // paint type or tone changed: the chosen set follows it
  const followSet = () => {
    if (P.set?.id === 'prev' || (!P.set && !P.auto)) return;
    const list = (curTone() === 'all' ? ['warm', 'cool'] : [curTone()]).flatMap(t => moodSets(catOf(P), P.model, t)); if (!list.length) return;
    takeSet(list.find(s => s.id === P.set?.id) || list[0]);
  };
  const types = typeBox(m => { P.model = m; P.fin = null; P.deck = null; pickFin(); followSet(); draw(); });
  const fins = finishBox({
    model: () => P.model, fin: () => P.fin, scale: () => P.scale, hex: () => P.tray.map(k => db.byKey(k)).find(inType)?.hex || '#d8cfc0',
    onScale: k => { P.scale = k; },
    onFin: id => {
      P.fin = id;
      for (const c of P.tray.map(k => db.byKey(k)).filter(inType)) {
        if (P === state.open) painter.setFinish(c.hex, state.vizTex[c.key] || null, id); // walls already painted change too
        setVizTex(c, id);
      }
      drawTray();
    },
  });
  const prev = (P.prev || []).map(k => db.byKey(k)).filter(Boolean);
  const cols = colourBox({
    model: () => P.model, cat: () => catOf(P), has: k => P.tray.includes(k), setId: () => P.set?.id, onTone: () => { followSet(); drawTray(); },
    onSet: p => { takeSet(p, true); drawTray(); },
    onShade: c => {
      const use = shadeIn(P.model, c); if (!use) return;
      if (P.tray.includes(use.key) && use === c) { drop(use.key); return; }
      if (P.auto) { P.tray = []; P.set = null; P.auto = false; } // the set the app put there makes way for the user's own choice
      const next = trayAdd(P.tray, use.key); if (!next) { trayFull(); return; }
      P.tray = next; useAs(use, P.model, P.fin); drawTray();
    },
    first: () => (prev.length ? setButton('prev', 'สีที่ใช้ครั้งก่อน', prev, () => { P.auto = false; P.set = { id: 'prev' }; P.repaint = true; P.tray = prev.map(c => c.key); drawTray(); }) : null),
    last: () => (P.room && P !== state.open ? h('button', { class: 'btn ghost', onclick: () => openPicked(true) }, 'เริ่มจากภาพเดิม') : null),
  }, P);
  const draw = () => { types.mark(P.model); cols.draw(); drawTray(); };
  put($('#colourBody'),
    h('div', { class: 'pick-head' }, h('img', { src: P.room ? roomThumb(P.room) : P.url, alt: '' }), h('span', {}, h('b', {}, 'เลือกสีให้ภาพนี้'), h('small', {}, PLACE[P.place].th)),
      h('button', { class: 'chip sm', onclick: () => go('photo') }, 'ดูภาพ')),
    h('h4', { class: 'step-h' }, 'ชนิดสี'), types, fins, cols);
  pickFin(); if (P.auto && !P.tray.length) followSet();
  draw();
}
const trayFull = () => toast(`ถาดสีเต็มแล้ว (${TRAY_MAX} สี) · กด × ที่สีในถาดเพื่อเอาออก`);
// remember the paint type and finish a shade is used in
function useAs(c, model, fin) { state.vizProd[c.key] = model; prefs.set('vizProd', state.vizProd); setVizTex(c, fin); }

// ---------- step ④ paint: สี · ลาย · แสง · เครื่องมือ, always at hand under the photo ----------
const panels = {};
function showTab(id) {
  if (!state.open) { startFlow(); return; }
  state.paintTab = id;
  $$('#paintTabs button').forEach(b => { const on = b.dataset.ptab2 === id; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
  for (const k of ['colour', 'finish', 'tools']) $('#panel-' + k).hidden = k !== id;
  if (id === 'light') selectTool('light'); else if (state.tool === 'light') selectTool('fill');
  if (id === 'colour') openColourPanel(); else if (id === 'finish') openFinishPanel();
}
function openColourPanel() {
  const key = () => [curProduct(), state.place, state.open.room?.id].join('|');
  let built = key(), setId = null;
  const mem = state.open.src ||= {};
  const box = colourBox({
    model: curProduct, cat: () => catOf(state.open), has: k => state.vizColors.includes(k), setId: () => setId,
    onShade: c => {
      const m = curProduct(), use = shadeIn(m, c); if (!use) return;
      if (!state.vizColors.includes(use.key)) {
        const next = trayAdd(state.vizColors, use.key); if (!next) { trayFull(); return; }
        state.vizColors = next; prefs.set('vizColors', next); useAs(use, m, finNow(m));
      }
      paintWith(use);
    },
    onSet: p => {
      const m = curProduct(), old = state.open.set; setId = p.id;
      state.vizColors = traySet(state.vizColors, [p.a.key, p.b.key], old?.a ? [old.a, old.b] : []); prefs.set('vizColors', state.vizColors);
      state.open.set = { id: p.id, a: p.a.key, b: p.b.key };
      for (const c of [p.a, p.b]) useAs(c, m, finNow(m));
      paintWith(p.a);
    },
  }, mem);
  put($('#panel-colour'), box); box.draw();
  panels.colour = { refresh: () => { if (key() !== built) { built = key(); mem.deck = null; box.draw(); } else box.mark(); } };
}
// finish for a new shade: the one in use now if this paint type makes it, else the type's first
function finNow(m) { const l = finishesOf(m), id = state.vizTex[state.vizColors[state.vizIndex]]; return (l.find(f => f.id === id) || l[0])?.id || null; }
// this shade is in the tray: make it the one to paint with
function paintWith(c) {
  state.vizIndex = Math.max(0, vizColorObjs().indexOf(c)); setProduct(prodOf(c)); renderVizPalette();
  const f = finish(state.vizTex[c.key]); hint(`แตะผนังเพื่อทา ${db.label(c)}${f ? ' ลาย' + f.name : ''}`);
}
// paint type, finish and finish size of the chosen shade; walls already painted with it change at once
function openFinishPanel() {
  const cur = () => vizColorObjs()[state.vizIndex], curFin = () => (cur() && state.vizTex[cur().key]) || null;
  const types = typeBox(m => {
    const c = cur(); if (!c) { setProduct(m); refresh(); return; }
    const use = shadeIn(m, c); if (!use) return;
    const from = curFin(), l = finishesOf(m), fin = (l.find(f => f.id === from) || l[0])?.id || null;
    const n = painter.recolour(c.hex, from, { hex: use.hex, tex: fin, key: use.key });
    useAs(use, m, fin); setProduct(m);
    state.vizColors = [...new Set(state.vizColors.map(k => (k === c.key ? use.key : k)))]; prefs.set('vizColors', state.vizColors);
    state.vizIndex = Math.max(0, vizColorObjs().indexOf(use));
    renderVizPalette(); renderAreaBar(); changed(n);
  });
  const changed = n => hint(n ? `เปลี่ยนลายผนังที่ทาไว้แล้ว ${n} ส่วน` : 'แตะผนังเพื่อทาสีที่เลือก');
  let raf = 0;
  const fins = finishBox({
    model: curProduct, fin: curFin, hex: () => cur()?.hex || '#d8cfc0', scale: () => painter.texScale,
    onScale: k => { painter.texScale = k; if (!raf) raf = requestAnimationFrame(() => { raf = 0; painter.render(); }); },
    onFin: id => {
      const c = cur(); if (!c) { showTab('colour'); return; }
      const n = painter.setFinish(c.hex, curFin(), id); setVizTex(c, id); renderVizPalette(); renderAreaBar(); changed(n);
    },
  });
  const plain = h('p', { class: 'small muted' }, 'ชนิดสีนี้ผิวเรียบ ไม่มีลาย · อยากได้ลาย เลือกสีสร้างลายหรือสีเท็กซ์เจอร์ด้านบน');
  const wall = h('input', { type: 'number', inputmode: 'decimal', min: '1', max: '30', step: '0.1', value: (painter.wallCm / 100).toFixed(1) });
  wall.addEventListener('change', () => { const v = parseFloat(wall.value); if (v > 0.5 && v < 40) painter.setWallHeight(v * 100); });
  const more = h('div', { class: 'fin-more' }, h('label', {}, 'ความสูงผนังในภาพ (เมตร)', wall),
    h('button', { class: 'btn ghost', onclick: () => openCloseUp() }, 'ดูผิวผนังใกล้ ๆ'),
    h('button', { class: 'btn ghost', onclick: () => openCustomFinishForm() }, '+ เพิ่มลายใหม่จากรูปตัวอย่างจริง'));
  const place = h('div', { class: 'seg place-seg', role: 'radiogroup', 'aria-label': 'งานภายในหรือภายนอก' }, Object.entries(PLACE).map(([id, t]) => h('button', { 'data-place': id, onclick: () => { setPlace(id); openFinishPanel(); } }, t.th)));
  const refresh = () => {
    const m = prodOf(cur()) || curProduct(); types.mark(m); fins.draw(); plain.hidden = !fins.hidden; more.hidden = fins.hidden;
  };
  put($('#panel-finish'), place, types, fins, plain, more,
    h('button', { class: 'btn ghost wide', onclick: () => openGuide(curProduct()) }, 'ดูขั้นตอนการทำสี'));
  renderPlace(); refresh();
  panels.finish = { refresh };
}
$$('#paintTabs button').forEach(b => b.addEventListener('click', () => showTab(b.dataset.ptab2)));
// hold "ก่อนทา" to see the photo as it was
{
  const b = $('#vizBefore'), show = on => { b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); painter.compare = on ? 0 : $('#vizCompare').value / 100; painter.render(); };
  b.addEventListener('pointerdown', e => { if (!painter.ready) return; try { b.setPointerCapture(e.pointerId); } catch { /* ignore */ } show(true); });
  for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => show(false));
  b.addEventListener('contextmenu', e => e.preventDefault()); // a long press must not open the phone's menu
  b.addEventListener('click', e => { if (!e.detail) show(!b.classList.contains('on')); }); // keyboard: press to switch
}

// the photo goes into the editor. Library photos start with the chosen colours on their walls (bare = as photographed)
async function openPicked(bare) {
  const P = state.pick, again = P === state.open;
  if (bare) { P.set = null; P.auto = false; }
  state.vizColors = [...P.tray]; state.vizIndex = 0; prefs.set('vizColors', state.vizColors); setProduct(P.model);
  if (!again && !(await loadPick(P))) return;
  if (painter.texScale !== P.scale) painter.setTexScale(P.scale);
  if (P.room && !bare && (!again || P.repaint)) {
    if (again) painter.pushUndo(); // one step back brings the old colours
    wallShades(P.room.areas, P.tray, P.set).forEach((k, i) => { const c = k && db.byKey(k); if (c) painter.paintArea(i + 1, c.hex, state.vizTex[k] || null, k, false); });
  }
  P.repaint = false;
  resetView(); renderAreaBar(); showEditor(true);
}
// load the photo of a pick into the editor, with nothing painted and the light as photographed
async function loadPick(P) {
  const r = P.room;
  try {
    const [img, lab] = await Promise.all([loadImage(r ? roomSrc(r) : P.url), r ? loadImage(roomAreasSrc(r)) : null]);
    painter.load(img); if (r) painter.loadAreas(lab, r.areas.map(a => a.name));
  } catch { toast('เปิดภาพไม่ได้ ลองใหม่อีกครั้ง'); return false; }
  if (!r) readPhoto(P, painter.orig);
  state.find = null; state.cutting = false;
  painter.wallCm = r?.wallCm || 260;
  const old = state.open; state.pick = state.open = P; if (old?.url && old !== P) URL.revokeObjectURL(old.url);
  state.room = r || null; state.place = P.place; renderPlace();
  Object.assign(state.light, { day: null, bulb: null, points: [], auto: false });
  lightNewPhoto(r || null);
  return true;
}

function hint(t, ms = 2600) { const el = $('#vizHint'); el.textContent = t; el.style.opacity = 1; clearTimeout(hint._t); hint._t = setTimeout(() => (el.style.opacity = 0), ms); }

for (const id of ['vizFile', 'vizCamFile']) $('#' + id).addEventListener('change', e => {
  const f = e.target.files[0]; e.target.value = '';
  if (f) pickFile(f);
});
$('#vizPick').addEventListener('click', () => $('#vizFile').click());
// the camera opens inside the app; browsers without live camera still get the device's own (ℂ 〶010)
const shoot = setupShoot({ page: $('#shoot'), video: $('#shootVideo'), msg: $('#shootMsg'), help: $('#shootHelp'), shutter: $('#shootShutter'), flip: $('#shootFlip'), retry: $('#shootRetry'), close: $('#shootClose'), native: $('#shootNative'), out: $('#shootOut'), copy: $('#shootCopy') }, pickFile, () => refusedHere('visualize'));
$('#shootCopy').addEventListener('click', copyLink);
$('#vizCamera').addEventListener('click', () => (canShoot() || refusedHere() ? shoot.open() : $('#vizCamFile').click()));
$('#shootNative').addEventListener('click', () => { shoot.close(); $('#vizCamFile').click(); });
$('#shootPick').addEventListener('click', () => { shoot.close(); $('#vizFile').click(); });
$('#vizNew').addEventListener('click', startFlow);
$('#vizSamples').addEventListener('click', () => go('rooms'));
$('#vizResume').addEventListener('click', () => showEditor(false));
$('#lightNext').addEventListener('click', () => showEditor(false));
$('#lightSkip').addEventListener('click', () => { Object.assign(state.light, { day: null, bulb: null, points: [], auto: false }); applyScene(true); showEditor(false); });
$('#vizUndo').addEventListener('click', () => { painter.undo(); renderAreaBar(); });
$('#vizRedo').addEventListener('click', () => { painter.redo(); renderAreaBar(); });
$('#vizCompare').addEventListener('input', e => { painter.compare = e.target.value / 100; painter.render(); });

function selectTool(tool) {
  state.tool = tool; $('#brushCursor').hidden = true;
  $$('[data-tool]').forEach(x => { const on = x.dataset.tool === tool; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); });
  renderFindBar();
  const light = tool === 'light';
  $('#lightPanel').hidden = !light;
  $('#canvasBox').classList.toggle('light-mode', light);
  if (light) { lampsFor(); renderLightPanel(); placeMarks(); hint('แตะบนภาพเพื่อวางโคมไฟ · แตะหลอดไฟในภาพเพื่อเปิด'); return; }
  placeMarks();
  $('#tolLabel').textContent = tool === 'fill' ? 'ความกว้างการเติม' : 'ขนาดแปรง';
  hint(tool === 'fill' ? 'แตะที่ผนังเพื่อเติมสี' : tool === 'brush' ? 'ลากนิ้วเพื่อทาสีเพิ่ม' : 'ลากนิ้วเพื่อลบสีออก');
}
$$('[data-tool]').forEach(b => b.addEventListener('click', () => selectTool(b.dataset.tool)));

// ---------- zoom: two fingers (or + / − buttons, trackpad pinch) · one finger paints ----------
const view = { z: 1, x: 0, y: 0 };
function applyView() {
  const cv = $('#vizCanvas'), W = cv.offsetWidth, H = cv.offsetHeight;
  view.z = Math.max(1, Math.min(6, view.z));
  if (view.z < 1.02) { view.z = 1; view.x = view.y = 0; } // snap back to the whole photo
  view.x = Math.min(0, Math.max(W - W * view.z, view.x));
  view.y = Math.min(0, Math.max(H - H * view.z, view.y));
  cv.style.transform = view.z === 1 ? '' : `translate(${view.x}px, ${view.y}px) scale(${view.z})`;
  $('#zoomOut').disabled = view.z <= 1;
  $('#zoomReset').hidden = view.z <= 1;
  $('#zoomLevel').textContent = view.z > 1 ? `${view.z.toFixed(1)}×` : '';
  $('#zoomBtn').classList.toggle('on', view.z > 1); $('#zoomBtn').setAttribute('aria-pressed', String(view.z > 1));
  placeMarks();
}
function zoomAt(f, cx, cy) { // cx, cy: point in the photo box that stays put
  const z0 = view.z, z1 = Math.max(1, Math.min(6, z0 * f));
  view.x = cx - (cx - view.x) * z1 / z0; view.y = cy - (cy - view.y) * z1 / z0; view.z = z1; applyView();
}
function resetView() { view.z = 1; view.x = view.y = 0; applyView(); }
const zoomCentre = f => { const cv = $('#vizCanvas'); zoomAt(f, cv.offsetWidth / 2, cv.offsetHeight / 2); };
const zoomHint = () => { if (view.z > 1) hint('ใช้สองนิ้วถ่างหรือหุบเพื่อซูม · ลากเพื่อเลื่อนภาพ'); };
$('#zoomIn').addEventListener('click', () => { zoomCentre(1.6); zoomHint(); });
$('#zoomOut').addEventListener('click', () => zoomCentre(1 / 1.6));
$('#zoomReset').addEventListener('click', resetView);
$('#zoomBtn').addEventListener('click', () => { if (view.z > 1) resetView(); else { zoomCentre(2); zoomHint(); } }); // the photo itself: in, then back to the whole
window.addEventListener('resize', () => applyView());

// ---------- wall finder on the user's own photo (ℂ 〶010) ----------
const finding = () => painter.ready && !painter.areaLabel && !!state.open && finds(state.open);
let findNo = 0;
async function findAt(p, c) {
  const P = state.open, me = ++findNo, cut = state.cutting;
  const tex = c && (state.vizTex[c.key] || null);
  if (!cut && painter.has(p.x, p.y, c.hex, tex)) { hint('ตรงนี้ทาสีนี้แล้ว · แตะช่องที่ยังไม่มีสี'); return; }
  if (!cut && painter.fillGap(p.x, p.y, c.hex, tex)) { state.find = null; renderAreaBar(); hint('เติมช่องที่เหลือแล้ว · กดย้อนกลับได้ถ้าไม่ชอบ'); return; }
  hint('กำลังหาขอบผนัง…', 45000);
  const got = await Promise.race([askWall(P, (p.x + 0.5) / painter.w, (p.y + 0.5) / painter.h), new Promise(r => setTimeout(r, 45000, null))]);
  if (me !== findNo || P !== state.open) return; // tapped again, or another photo
  if (!got) { // no finder on this device: fill by colour, as before
    state.cutting = false; renderFindBar(); selectTool('fill');
    if (cut) hint('หาขอบผนังไม่ได้ ใช้ "ยางลบ" แทน'); else fillByColour(p, c);
    return;
  }
  state.find = { P, cut, hex: c?.hex, tex: tex || null, key: c?.key, name: c && db.label(c), ...got, k: got.best, step: null };
  let k = got.best;
  if (cut) { // the largest answer that takes off some paint but not a whole wall of it; tapped on a wall itself: the likeliest
    const all = painter.paintIn(), least = painter.w * painter.h * 0.0002, had = [];
    for (let i = 0; i < got.sizes; i++) { const m = await wallMaskOf(i, true); if (me !== findNo || P !== state.open) return; had[i] = m ? painter.paintIn(m) : 0; }
    k = had.findLastIndex(c => c >= least && c < all * 0.25);
    if (k < 0) k = had[got.best] >= least ? got.best : had.findIndex(c => c >= least);
    if (k < 0) { state.find = null; renderFindBar(); hint('ตรงนี้ไม่มีสีให้เอาออก'); return; }
  }
  await applyFind(k);
}
// put answer k on the photo; another size replaces the one just painted
async function applyFind(k) {
  const F = state.find, me = findNo; if (!F) return;
  const mask = await wallMaskOf(k, F.cut);
  if (me !== findNo || F !== state.find || F.P !== state.open) return;
  if (!mask || mask.length !== painter.w * painter.h) { hint('หาขอบผนังไม่ได้ ลองแตะอีกครั้ง'); return; }
  if (F.step && painter.undoStack.at(-1) === F.step) painter.undo();
  F.k = k;
  if (F.cut) painter.cutMask(mask); else painter.paintMask(mask, F.hex, F.tex, F.key);
  F.step = painter.undoStack.at(-1);
  renderAreaBar();
  hint(F.cut ? 'เอาสีออกแล้ว · กดย้อนกลับได้ถ้าไม่ชอบ' : `${F.name}${F.tex ? ' · ' + finish(F.tex)?.name : ''} · กดย้อนกลับได้ถ้าไม่ชอบ`);
}
function renderFindBar() {
  const bar = $('#findBar'), on = finding() && state.tool === 'fill';
  bar.hidden = !on; $('#vizTol').parentElement.hidden = on;
  if (!on) return;
  const F = state.find, sizes = F?.step && painter.undoStack.at(-1) === F.step && F.sizes > 1 ? F.sizes : 0;
  const mode = (cut, t) => h('button', { class: state.cutting === cut ? 'on' : '', role: 'radio', 'aria-checked': String(state.cutting === cut), onclick: () => { state.cutting = cut; renderFindBar(); hint(cut ? 'แตะส่วนที่สีเกิน' : 'แตะที่ผนังเพื่อเติมสี'); } }, t);
  put(bar, h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'แตะเพื่อ' }, mode(false, 'ทาสี'), mode(true, 'เอาส่วนเกินออก')),
    sizes ? h('div', { class: 'find-size' }, h('span', {}, 'ขอบเขต'), h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'ขอบเขต' },
      (sizes === 2 ? ['เล็ก', 'ใหญ่'] : ['เล็ก', 'กลาง', 'ใหญ่']).map((t, k) => h('button', { class: F.k === k ? 'on' : '', role: 'radio', 'aria-checked': String(F.k === k), onclick: () => applyFind(k) }, t)))) : null);
}

// tap with the fill tool (runs on release, so a drag can move a zoomed photo instead)
function fillAt(clientX, clientY) {
  const canvas = $('#vizCanvas'), c = vizColorObjs()[state.vizIndex];
  const p = toCanvasPoint(canvas, clientX, clientY, 'contain');
  if (p.x < 0 || p.y < 0 || p.x >= canvas.width || p.y >= canvas.height) return;
  if (!c && !state.cutting) { showTab('colour'); return; }
  if (finding()) { findAt(p, c); return; } // the user's own photo: find the whole wall under the finger
  const k = painter.areaAt(p.x, p.y);
  if (k) { paintAreaWith(k, c); return; } // library photo: paint the whole pre-drawn wall
  if (painter.areaLabel) { hint('ตรงนี้ไม่ใช่ผนังที่แบ่งไว้ · แตะบนผนัง หรือใช้ "แปรง" ทาเพิ่มเอง'); return; }
  fillByColour(p, c);
}
function fillByColour(p, c) {
  const tex = state.vizTex[c.key] || null;
  const area = painter.fill(p.x, p.y, c.hex, { tolerance: +$('#vizTol').value, tex });
  hint(area < 0.002 ? 'พื้นที่เล็กมาก ลองเพิ่ม "ความกว้างการเติม"' : area > 0.6 ? 'สีลามเกินไป? กดย้อนกลับแล้วลด "ความกว้างการเติม"' : `${db.label(c)}${tex ? ' · ' + finish(tex)?.name : ''} · กดย้อนกลับได้ถ้าไม่ชอบ`);
}

{
  const box = $('#canvasBox'), canvas = $('#vizCanvas'), cursor = $('#brushCursor');
  const pts = new Map();
  let drawing = false, gesture = null, tap = null;
  const brushRadius = scale => (6 + $('#vizTol').value * 1.2) / scale;
  const local = e => { const r = box.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const pair = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; };
  box.addEventListener('pointerdown', e => {
    if (!painter.ready || e.target.closest('.zoom-ctl')) return;
    pts.set(e.pointerId, local(e));
    try { box.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    if (pts.size === 2) { // second finger: zoom / move, and take back what the first finger started
      if (drawing) { drawing = false; painter.endStroke(); painter.undo(); renderAreaBar(); }
      tap = null; const p = pair(); gesture = { ...p, z: view.z, x: view.x, y: view.y }; return;
    }
    if (pts.size > 2 || gesture) return;
    const c = vizColorObjs()[state.vizIndex];
    if (state.tool === 'fill' || state.tool === 'light') {
      tap = { ...local(e), cx: e.clientX, cy: e.clientY, vx: view.x, vy: view.y, moved: false, drag: state.tool === 'light' ? lightPointNear(e.clientX, e.clientY) : -1 };
      return;
    }
    if (state.tool === 'brush' && !c) { showTab('colour'); return; }
    const p = toCanvasPoint(canvas, e.clientX, e.clientY, 'contain');
    if (p.x < 0 || p.y < 0 || p.x >= canvas.width || p.y >= canvas.height) return;
    drawing = true;
    painter.beginStroke(c?.hex, state.tool === 'erase', c ? state.vizTex[c.key] || null : null);
    painter.stroke(p.x, p.y, brushRadius(p.scale), state.tool === 'erase');
  });
  box.addEventListener('pointermove', e => {
    if (state.tool !== 'fill' && state.tool !== 'light' && painter.ready && !gesture) {
      const q = local(e), d = (6 + $('#vizTol').value * 1.2) * 2;
      Object.assign(cursor.style, { left: `${q.x}px`, top: `${q.y}px`, width: `${d}px`, height: `${d}px` });
      cursor.hidden = false;
    }
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, local(e));
    if (gesture) {
      if (pts.size < 2) return;
      const p = pair(), z1 = Math.max(1, Math.min(6, gesture.z * p.d / gesture.d));
      view.x = p.cx - (gesture.cx - gesture.x) * z1 / gesture.z; view.y = p.cy - (gesture.cy - gesture.y) * z1 / gesture.z; view.z = z1;
      applyView(); return;
    }
    if (tap) {
      const q = local(e), dx = q.x - tap.x, dy = q.y - tap.y;
      if (Math.hypot(dx, dy) > 8) tap.moved = true;
      if (tap.moved && tap.drag >= 0) { moveLightPoint(tap.drag, e.clientX, e.clientY); return; }
      if (tap.moved && view.z > 1) { view.x = tap.vx + dx; view.y = tap.vy + dy; applyView(); }
      return;
    }
    if (!drawing) return;
    const p = toCanvasPoint(canvas, e.clientX, e.clientY, 'contain');
    painter.stroke(p.x, p.y, brushRadius(p.scale), state.tool === 'erase');
  });
  const up = e => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (gesture) { if (!pts.size) gesture = null; return; }
    if (tap && !tap.moved && e.type === 'pointerup') (state.tool === 'light' ? lightTapAt : fillAt)(tap.cx, tap.cy);
    tap = null;
    if (drawing) { drawing = false; painter.endStroke(); renderAreaBar(); }
  };
  box.addEventListener('pointerup', up);
  box.addEventListener('pointercancel', up);
  box.addEventListener('pointerleave', () => (cursor.hidden = true));
  // trackpad pinch (sent as ctrl + wheel) zooms; a plain wheel moves a zoomed photo, else scrolls the page
  box.addEventListener('wheel', e => {
    if (!painter.ready || (!e.ctrlKey && view.z === 1)) return;
    e.preventDefault();
    const q = local(e);
    if (e.ctrlKey) zoomAt(Math.exp(-e.deltaY * 0.01), q.x, q.y);
    else { view.x -= e.deltaX; view.y -= e.deltaY; applyView(); }
  }, { passive: false });
}

// close look at the surface: the chosen shade + finish at real size, larger than any phone photo can show
function openCloseUp() {
  const c = vizColorObjs()[state.vizIndex];
  if (!c) { showTab('colour'); return; }
  const f = finish(state.vizTex[c.key]), m = prodOf(c);
  const wall = h('canvas', { class: 'closeup', width: 560, height: 560 }), near = h('canvas', { class: 'closeup', width: 560, height: 560 });
  const gainOut = h('span', {}, `${Math.round(finishGain() * 100)}%`);
  const gainIn = h('input', { type: 'range', min: '50', max: '300', step: '10', value: String(Math.round(finishGain() * 100)) });
  const draw = () => { drawPreview(wall, c.hex, f?.id || null, 120); drawPreview(near, c.hex, f?.id || null, 30); };
  gainIn.addEventListener('input', () => { gainOut.textContent = gainIn.value + '%'; });
  gainIn.addEventListener('change', () => { setGain(gainIn.value / 100); draw(); });
  openSheet(h('div', { class: 'closeup-sheet' },
    h('h3', {}, `${db.label(c)} · ${f ? 'ลาย' + f.name : 'ผิวเรียบ'}`),
    h('p', { class: 'small muted' }, `${m ? paintName(m) + ' · ' : ''}ภาพจำลองผิวผนังขนาดจริง`),
    h('figure', {}, wall, h('figcaption', {}, 'ผนัง 1.2 × 1.2 ม. (มองจากระยะ 2–3 ม.)')),
    h('figure', {}, near, h('figcaption', {}, 'ใกล้ ๆ 30 × 30 ซม. (มองจากระยะครึ่งเมตร)')),
    f ? h('div', { class: 'card form fset' }, h('label', {}, h('span', {}, 'ความชัดของลาย ', gainOut), gainIn),
      h('p', { class: 'small muted' }, 'ค่าเริ่มต้น 160% เพื่อให้เห็นลายบนจอมือถือ · 100% = ตามลายที่วาดไว้')) : null,
    h('p', { class: 'small muted' }, 'อยากดูบนภาพห้อง: ใช้สองนิ้วถ่างบนภาพ หรือกดปุ่มซูมบนภาพ')));
  setTimeout(draw, 30);
}
function setGain(g) {
  setFinishGain(g); prefs.set('texGain', finishGain());
  painter.render(); renderVizPalette(); renderAreaBar();
}

$('#vizSave').addEventListener('click', () => {
  if (!painter.ready) return;
  const used = usedFinishes(), room = state.room;
  openSaveSheet({ type: 'image', title: `${room ? roomCatName(room) : 'ภาพของฉัน'} · ${new Date().toLocaleDateString('th-TH')}`,
    colors: used.map(u => u.c.key), finishes: used.map(u => u.f?.id || null), room: room?.id || null,
    areas: room ? painter.areaColors().map(a => ({ k: a.k, key: a.key, tex: a.tex })) : null }, async () => ({ blob: await painter.toBlob(), recipe: await makeRecipe() }));
});
// everything needed to open the picture again and go on: photo, painted areas, finishes, light
async function makeRecipe() {
  return { v: 1, photo: state.room ? null : await painter.photoBlob(), layers: await painter.exportLayers(), place: state.place,
    wallCm: painter.wallCm, texScale: painter.texScale, kelvin: state.kelvin, light: { ...state.light, points: state.light.points.map(p => ({ ...p })) } };
}

$('#vizShare').addEventListener('click', async () => {
  if (!painter.ready) return;
  shareImage(await painter.toBlob(), usedFinishes().map(u => `${db.label(u.c)}${u.f ? ' ลาย' + u.f.name : ''}`).join(', '));
});
async function shareImage(blob, names) {
  const file = new File([blob], 'see-color-studio.jpg', { type: 'image/jpeg' });
  try {
    if (await appShare({ blob, name: file.name, text: names ? tr(`ลองทาสี ${names} · SEE Jorakay`) : 'SEE Jorakay' })) return;
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text: names ? tr(`ลองทาสี ${names} · SEE Jorakay`) : 'SEE Jorakay' }); return; }
  } catch { return; }
  const a = h('a', { href: URL.createObjectURL(blob), download: 'see-color-studio.jpg' }); a.click();
  toast('บันทึกรูปลงเครื่องแล้ว');
}


// ---------- finishes (สีสร้างลาย) ----------
const FINISH_PRODUCTS = new Set(FINISHES.map(f => f.product).filter(Boolean));
function defaultFinish(c) {
  if (!c.products.length || !c.products.every(p => FINISH_PRODUCTS.has(p.model))) return null;
  return FINISHES.find(f => f.product === c.products[0].model)?.id || null;
}
function setVizTex(c, id) {
  if (id) state.vizTex[c.key] = id; else state.vizTex[c.key] = null;
  prefs.set('vizTex', state.vizTex);
}
function usedFinishes() {
  const seen = new Set();
  return painter.usedFinishes().map(({ hex, tex }) => {
    const c = vizColorObjs().find(x => x.hex === hex) || db.colors.find(x => x.hex === hex);
    const k = hex + '|' + tex; if (!c || seen.has(k)) return null; seen.add(k);
    return { c, f: finish(tex) };
  }).filter(Boolean);
}

// previews are drawn one by one so the sheet opens at once, even on slow phones
function drawLater(jobs) {
  let i = 0;
  const step = () => {
    while (i < jobs.length && !jobs[i][0].isConnected) i++;
    if (i >= jobs.length) return;
    const [cv, hex, id, cm] = jobs[i++];
    drawPreview(cv, hex, id, cm); cv.classList.add('ready');
    setTimeout(step, 0);
  };
  setTimeout(step, 30);
}

// ---------- light tool on the photo (จำลองแสง · ∆ 2026-12-20 · flow ᦔ 〶009 ขั้น ③) ----------
// No sheet to open and close: pick "แสง" next to แตะเติมสี / แปรง / ยางลบ and change the light right on the photo.
const BULB_IDS = ['warmwhite', 'coolwhite', 'daylight', 'incandescent', 'halogen', 'fluorescent', 'led', 'candle', 'sodium'];
const MAX_LIGHTS = 6; // a café row of pendant globes needs more than 4
let sceneRaf = 0;
function applyScene(now) {
  const run = () => { sceneRaf = 0; painter.setLight(sceneOp({ ...state.light, kelvin: state.kelvin, metre: state.metre, wall: painter.wallMask, outside: state.place === 'out' })); placeMarks(); };
  if (now) { cancelAnimationFrame(sceneRaf); run(); } else if (!sceneRaf) sceneRaf = requestAnimationFrame(run);
}
function lightNewPhoto(r) {
  state.tapWall = null; state.metre = painter.ready ? metreOf(painter.areaLabel, painter.w, painter.h, painter.wallCm) : 0;
  state.light.points = []; state.light.auto = false; state.lamps = r?.lamps ?? null; // [] = photo marked as having no lamps
  if (state.light.auto === false && state.light.day != null && state.light.day >= NIGHT_FROM) autoLights(null, state.light.day);
  if (state.tool === 'light') { lampsFor(); renderLightPanel(); }
  applyScene(true);
}
// lamps in the picture: marked in the photo data, else found by brightness (small near-white spots)
function lampsFor() {
  if (!state.lamps && painter.ready) state.lamps = findLamps(painter.orig.data, painter.w, painter.h);
  return state.lamps || [];
}
// ∆ 2026-12-20: by day the lights stay off; from late evening the lamps in the photo come on by themselves
// (no lamp in the photo → light the main wall from above). Back to daytime → the lights the app switched on go off.
// Lights the user switches on or off by hand stay as the user left them.
function autoLights(before, now) {
  const L = state.light, dark = t => t != null && t >= NIGHT_FROM;
  if (dark(now) && !dark(before) && !L.points.length) {
    const lamps = lampsFor(), pts = lamps.length ? lamps.slice(0, MAX_LIGHTS) : wallWash(painter.areaLabel, painter.w, painter.h, L.fixture);
    L.points = pts.map(p => ({ x: p.x, y: p.y, kind: p.kind || 'lamp', mount: mountOf(p) })); if (!L.bulb) L.bulb = 'warmwhite'; L.auto = true;
    hint(L.points.length ? 'ค่ำแล้ว เปิดไฟให้อัตโนมัติ · แตะไฟเพื่อปิด' : 'ค่ำแล้ว เปิดไฟในห้องให้อัตโนมัติ');
    return true;
  }
  if (!dark(now) && dark(before) && L.auto) {
    L.points = []; L.bulb = null; L.auto = false; hint('กลางวันไม่ต้องเปิดไฟ · ปิดไฟให้แล้ว');
    return true;
  }
  return false;
}
function renderLightPanel() {
  const L = state.light, panel = $('#lightPanel'); if (!panel) return;
  const day = h('input', { type: 'range', min: '0', max: '300', step: '1', value: String(Math.round((L.day ?? 1) * 100)), class: L.day == null ? 'idle' : '', 'aria-label': 'ช่วงเวลา' });
  let redraw = false; // the panel is drawn again when the finger lets go, so the slider is not pulled away mid-drag
  day.addEventListener('input', () => { const before = L.day; L.day = day.value / 100; day.classList.remove('idle'); photoBtn.classList.remove('on'); dayOut.textContent = dayName(L.day).th; if (autoLights(before, L.day)) redraw = true; applyScene(); });
  day.addEventListener('change', () => { if (redraw) { redraw = false; renderLightPanel(); } });
  const photoBtn = h('button', { class: 'chip sm' + (L.day == null ? ' on' : ''), onclick: () => { autoLights(L.day, null); L.day = null; renderLightPanel(); applyScene(true); } }, 'ตามภาพจริง');
  const dayOut = h('b', { class: 'lp-now' }, L.day == null ? 'ตามภาพจริง' : dayName(L.day).th);
  const bulbBtn = (id, label, hex, sub) => h('button', { class: 'lp-bulb' + ((L.bulb || null) === id ? ' on' : ''), onclick: () => setBulb(id) },
    h('span', { class: 'lsw', shade: hex }), h('span', {}, h('b', {}, label), sub ? h('small', {}, sub) : null));
  const bulbs = [bulbBtn(null, 'ไม่เปิดไฟ', '#3a3a38', null), ...BULB_IDS.map(id => {
    const B = lightById(id), K = B.tunable ? state.kelvin : B.K;
    return bulbBtn(id, B.th, kelvinHex(K), B.tunable ? '2,200–6,500K' : `${K.toLocaleString()}K`);
  })];
  const ledOut = h('span', {}, `${state.kelvin.toLocaleString()}K`);
  const led = h('input', { type: 'range', min: '2200', max: '6500', step: '100', value: String(state.kelvin), 'aria-label': 'LED ปรับอุณหภูมิสี' });
  led.addEventListener('input', () => { state.kelvin = +led.value; ledOut.textContent = state.kelvin.toLocaleString() + 'K'; applyScene(); });
  led.addEventListener('change', () => { prefs.set('kelvin', state.kelvin); renderLightPanel(); });
  const power = h('input', { type: 'range', min: '0', max: '100', value: String(Math.round(L.power * 100)), 'aria-label': 'ความแรงไฟ' });
  power.addEventListener('input', () => { L.power = power.value / 100; applyScene(); });
  const lamps = lampsFor().length;
  put(panel,
    h('div', { class: 'lp-row' }, h('span', { class: 'lp-h' }, 'ช่วงเวลา'), dayOut, photoBtn),
    day, h('div', { class: 'lp-ticks' }, DAY.map(d => h('span', {}, d.th))),
    h('div', { class: 'lp-h' }, 'หลอดไฟในห้อง'),
    h('div', { class: 'lp-bulbs' }, bulbs),
    L.bulb === 'led' ? h('label', { class: 'lp-row lp-led' }, h('span', { class: 'lp-h' }, 'LED ปรับอุณหภูมิสี'), ledOut, led) : null,
    h('div', { class: 'lp-h' }, 'ชนิดโคม'),
    h('div', { class: 'lp-fixtures' }, FIXTURES.map(f => h('button', { class: 'chip sm' + (L.fixture === f.id ? ' on' : ''), 'aria-pressed': String(L.fixture === f.id), onclick: () => setFixture(f.id) }, h('i', { class: 'fx fx-' + f.id }), f.th))),
    h('div', { class: 'lp-row' }, h('span', { class: 'lp-h' }, 'ความแรงไฟ'), power,
      L.points.length ? h('button', { class: 'chip sm', onclick: () => { L.points = []; renderLightPanel(); applyScene(true); } }, 'ปิดไฟทุกดวง') : null),
    h('p', { class: 'small muted lp-help' }, lamps ? 'แตะหลอดไฟในภาพเพื่อเปิด · แตะที่อื่นเพื่อวางโคมไฟเพิ่ม · ลากเพื่อย้าย · แตะซ้ำเพื่อปิด'
      : 'แตะบนภาพเพื่อวางโคมไฟ (ได้ถึง 6 ดวง) · ลากเพื่อย้าย · แตะซ้ำเพื่อปิด'),
    h('p', { class: 'small muted' }, 'เป็นการจำลองโดยประมาณ ภาพถ่ายมีแสงเดิมอยู่แล้ว ก่อนตัดสินใจควรดูแผ่นตัวอย่างสีจริงใต้แสงจริงหน้างาน'));
}
// the kind of fixture for new lights; lights already placed change with it, lamps in the photo stay as they are
function setFixture(id) {
  const L = state.light; L.fixture = id;
  // lights the app placed: place them again for this fixture · lights the user placed: keep them where they are
  const again = L.auto && L.points.length && L.points.every(p => p.kind !== 'lamp') ? wallWash(painter.areaLabel, painter.w, painter.h, id) : [];
  if (again.length) L.points = again.map(p => ({ ...p, mount: mountOf(p) }));
  else for (const p of L.points) if (p.kind !== 'lamp') { p.y = seatFixture(id, p.x, null, wallAt(p), painter.w, painter.h) ?? p.y; p.kind = id; p.mount = mountOf(p); }
  renderLightPanel(); applyScene(true);
}
// outside, a wall with nothing above it has no eaves to recess a downlight in: fix a small spot to the wall instead
const mountOf = p => (p.kind === 'down' && state.place === 'out' && painter.ready && !hasEaves(painter.orig.data, painter.w, painter.h, [p]) ? 'wall' : undefined);
// the wall a fixture is attached to: pre-drawn in library photos; in the user's own photo, the surface under the finger
function wallAt(p) {
  if (painter.areaLabel) return painter.areaLabel;
  const { w, h } = painter, x = Math.max(0, Math.min(w - 1, Math.round(p.x * w))), y = Math.max(0, Math.min(h - 1, Math.round(p.y * h)));
  if (!state.tapWall?.[y * w + x]) state.tapWall = painter.smartMask(x, y).map(v => (v > 127 ? 1 : 0));
  return state.tapWall;
}
function setBulb(id) {
  const L = state.light; L.bulb = id; L.auto = false;
  if (!id) L.points = []; // ไม่เปิดไฟ = every light on the photo off too
  renderLightPanel(); applyScene(true);
}
// photo point under the finger (0..1), and its spot on screen inside the photo box
function photoPoint(clientX, clientY) {
  const cv = $('#vizCanvas'), p = toCanvasPoint(cv, clientX, clientY, 'contain');
  return { x: p.x / cv.width, y: p.y / cv.height, inside: p.x >= 0 && p.y >= 0 && p.x < cv.width && p.y < cv.height };
}
function screenOf(pt) {
  const cv = $('#vizCanvas'), r = cv.getBoundingClientRect(), box = $('#canvasBox').getBoundingClientRect();
  const s = Math.min(r.width / cv.width, r.height / cv.height), ox = (r.width - cv.width * s) / 2, oy = (r.height - cv.height * s) / 2;
  return { x: r.left - box.left + ox + pt.x * cv.width * s, y: r.top - box.top + oy + pt.y * cv.height * s };
}
const NEAR_PX = 26;
function nearest(list, clientX, clientY) {
  const box = $('#canvasBox').getBoundingClientRect(), qx = clientX - box.left, qy = clientY - box.top;
  let best = -1, bd = NEAR_PX;
  list.forEach((pt, i) => { const s = screenOf(pt), d = Math.hypot(s.x - qx, s.y - qy); if (d < bd) { bd = d; best = i; } });
  return best;
}
function lightPointNear(clientX, clientY) { return nearest(state.light.points, clientX, clientY); }
function lightTapAt(clientX, clientY) {
  const L = state.light, on = lightPointNear(clientX, clientY);
  L.auto = false; // the user takes over the lights
  if (on >= 0) { L.points.splice(on, 1); renderLightPanel(); applyScene(true); hint('ปิดไฟดวงนี้แล้ว'); return; }
  const lamp = nearest(lampsFor(), clientX, clientY);
  const p = lamp >= 0 ? { ...lampsFor()[lamp], kind: 'lamp' } : { ...photoPoint(clientX, clientY), kind: L.fixture };
  if (lamp < 0 && !p.inside) return;
  if (lamp < 0) p.y = seatFixture(p.kind, p.x, p.y, wallAt(p), painter.w, painter.h);
  L.points.push({ x: p.x, y: p.y, kind: p.kind, mount: mountOf(p) }); if (L.points.length > MAX_LIGHTS) L.points.shift();
  if (!L.bulb) L.bulb = 'warmwhite';
  renderLightPanel(); applyScene(true);
  hint(lamp >= 0 ? 'เปิดไฟจากโคมนี้แล้ว · ลองเลื่อนช่วงเวลาไป "กลางคืน"' : L.fixture === 'down' ? 'ติดดาวน์ไลท์ที่ขอบบนของผนังแล้ว · ลากเพื่อย้าย' : L.fixture === 'up' ? 'วางไฟส่องขึ้นที่โคนผนังแล้ว · ลากเพื่อย้าย' : 'ติดโคมกิ่งบนผนังแล้ว · ลากเพื่อย้าย');
}
function moveLightPoint(i, clientX, clientY) {
  const p = photoPoint(clientX, clientY), q = state.light.points[i]; if (!q) return;
  q.x = Math.max(0, Math.min(1, p.x)); const y = Math.max(0, Math.min(1, p.y));
  const wall = q.kind === 'lamp' ? null : painter.areaLabel || state.tapWall || wallAt(q); // while dragging, stay on the same wall
  q.y = seatFixture(q.kind, q.x, y, wall, painter.w, painter.h) ?? q.y; q.mount = mountOf(q); applyScene();
}
// marks over the photo: found lamps (dashed, tap to switch on) and lights that are on
function placeMarks() {
  const layer = $('#lightMarks'); if (!layer) return;
  if (state.tool !== 'light' || !painter.ready) { layer.replaceChildren(); return; }
  const on = state.light.points, lamps = lampsFor().filter(l => !on.some(p => Math.hypot(p.x - l.x, p.y - l.y) < 0.01));
  const mark = (pt, cls) => { const s = screenOf(pt); return h('i', { class: 'lm ' + cls, style: { left: `${s.x}px`, top: `${s.y}px` } }); };
  layer.replaceChildren(...lamps.map(l => mark(l, 'sug')), ...on.map(p => mark(p, 'on lm-' + (p.kind || 'lamp'))));
}
window.addEventListener('resize', () => placeMarks());

// ---------- painting steps and solutions (ขั้นตอนการทำสี) ----------
function openGuide(m) { if (m) state.guideModel = m; closeSheet(); go('guide'); }
function renderGuide() {
  const models = PAINT_MODELS.filter(m => SYSTEMS[m] && db.product(m));
  if (!models.includes(state.guideModel)) state.guideModel = prodOf(vizColorObjs()[state.vizIndex]) || curProduct();
  const m = state.guideModel, S = SYSTEMS[m], p = db.product(m);
  const ext = { target: '_blank', rel: 'noopener' };
  const line = x => {
    if (typeof x === 'string') { const c = COATS[x]; return c ? h('li', {}, h('b', {}, c.name), ' · ', c.what, ' ', h('a', { href: c.url, ...ext }, 'ดูสินค้า')) : null; }
    return h('li', {}, x.t, x.gen ? h('span', { class: 'gen' }, 'แนวทางทั่วไป') : null);
  };
  const step = (n, title, items) => h('div', { class: 'gstep' }, h('h4', { class: 'step-h' }, h('i', {}, n), title), h('ul', {}, items.map(line)));
  const list = (title, rows) => h('div', { class: 'card' }, h('h3', {}, title), h('ul', { class: 'glist' }, rows));
  put($('#guideBody'),
    h('p', { class: 'small muted' }, 'เลือกชนิดสี แล้วดูขั้นตอนตั้งแต่เตรียมผนังจนถึงเคลือบปกป้องผิว'),
    h('div', { class: 'paint-groups' }, PAINT_GROUPS.map(g => {
      const ms = g.models.filter(x => models.includes(x));
      return ms.length ? h('div', { class: 'pgroup' }, h('small', {}, g.th), h('div', { class: 'chips small' }, ms.map(x => h('button', { class: 'chip' + (x === m ? ' on' : ''), onclick: () => { state.guideModel = x; renderGuide(); } }, paintName(x))))) : null;
    })),
    h('div', { class: 'card guide-card' },
      h('h3', {}, `${paintName(m)} · ${p.short}`),
      h('p', { class: 'small' }, `${useLabel(m)} · ${S.surface}`),
      step('1', 'เตรียมผนัง', PREP),
      step('2', 'รองพื้น', S.primer),
      step('3', isPlainPaint(m) ? 'ทาสี' : 'ทาสีและทำลาย', S.apply),
      step('4', 'ทับหน้า · ปกป้องผิว', S.coat),
      S.time ? h('p', { class: 'small muted' }, S.time) : null,
      h('a', { class: 'btn ghost', href: S.url, ...ext }, 'ดูหน้าสินค้าบน seejorakay.com')),
    list('เลือกรองพื้นให้ตรงกับผนัง', PRIMERS.map(x => h('li', {}, h('b', {}, x.name), h('small', {}, x.when)))),
    list('สารเคลือบปกป้องผิว', Object.values(COATS).map(x => h('li', {}, h('b', {}, x.name), h('small', {}, x.what)))),
    list('ปัญหาผนังที่เจอบ่อย · ใช้อะไรดี', SOLUTIONS.map(x => h('li', {}, h('b', {}, x.q), h('small', {}, x.a)))),
    h('p', { class: 'credit' }, GUIDE_SOURCE));
}

function openCustomFinishForm() {
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true });
  const name = h('input', { type: 'text', placeholder: 'เช่น ฉาบเกรียงหยาบ', maxlength: '30' });
  const size = h('input', { type: 'number', inputmode: 'decimal', min: '5', max: '300', value: '30' });
  const prev = h('canvas', { width: 160, height: 160, class: 'fprev' });
  let img = null;
  file.addEventListener('change', async () => {
    const f = file.files[0]; if (!f) return;
    img = await loadImage(URL.createObjectURL(f));
    const s = Math.min(img.naturalWidth, img.naturalHeight);
    prev.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, 160, 160);
  });
  openSheet(h('div', {},
    h('h3', {}, 'เพิ่มลายจากรูปตัวอย่างจริง'),
    h('p', { class: 'small' }, 'ถ่ายรูปแผ่นตัวอย่างหรือผนังจริงตรง ๆ แสงสม่ำเสมอ แอปจะเก็บเฉพาะลวดลาย (ไม่เก็บสี) แล้วนำไปใช้กับทุกเฉดในพัดสีได้ · เก็บในเครื่องนี้เท่านั้น'),
    h('button', { class: 'btn ghost', onclick: () => file.click() }, 'เลือกหรือถ่ายรูป'), file, prev,
    h('div', { class: 'card form' },
      h('label', {}, 'ชื่อลาย', name),
      h('label', {}, 'ความกว้างจริงของส่วนที่ถ่าย (ซม.)', size)),
    h('div', { class: 'actions' },
      h('button', { class: 'btn primary', onclick: () => {
        if (!img) { toast('เลือกรูปตัวอย่างก่อน'); return; }
        const cm = Math.max(5, Math.min(300, parseFloat(size.value) || 30));
        const id = addCustomFinish(img, name.value.trim() || 'ลายของฉัน', cm);
        const c = vizColorObjs()[state.vizIndex];
        if (c) { painter.setFinish(c.hex, state.vizTex[c.key] || null, id); setVizTex(c, id); renderVizPalette(); renderAreaBar(); }
        toast('เพิ่มลายแล้ว'); closeSheet(); showTab('finish');
      } }, 'บันทึกลายนี้'),
      h('button', { class: 'btn ghost', onclick: closeSheet }, 'ยกเลิก'))));
}

// colour detail: which finishes this SEE colour comes in, previewed in this colour
function finishSection(c) {
  const models = c.products.map(p => p.model).filter(m => FINISH_PRODUCTS.has(m));
  if (!models.length) return null;
  const list = FINISHES.filter(f => models.includes(f.product)), jobs = [];
  const sec = h('div', { class: 'harmony' }, h('h4', {}, 'ลายที่ทำได้กับสีนี้'),
    h('div', { class: 'fgrid small' }, list.map(f => {
      const cv = h('canvas', { width: 104, height: 104 }); jobs.push([cv, c.hex, f.id, 60]);
      return h('button', { class: 'ftile', onclick: () => { addVizColor(c, f.id); toPaint([c]); } }, cv, h('b', {}, f.name), h('small', {}, 'แตะเพื่อลองทาลายนี้'));
    })));
  drawLater(jobs);
  return sec;
}

// ---------- contact ----------
const ICON = {
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a1 1 0 01-1 1A16 16 0 014 5a1 1 0 011-1z"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
  fb: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M15 8h-2a2 2 0 00-2 2v11M9 13h6"/>',
  ig: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".8"/>',
  tt: '<path d="M14 3v11a4 4 0 11-4-4M14 3c.5 3 2.5 5 5 5"/>',
  yt: '<rect x="2" y="5" width="20" height="14" rx="4"/><path d="M10 9l5 3-5 3z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  pin: '<path d="M12 21s7-6.5 7-12a7 7 0 10-14 0c0 5.5 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  shop: '<path d="M4 9l1-5h14l1 5M4 9h16v11H4zM9 20v-6h6v6"/>',
};
const icon = k => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.innerHTML = ICON[k]; return s; };

function renderContact() {
  const C = SEE_CONTACT, ext = { target: '_blank', rel: 'noopener' };
  const row = (k, label, value, href, extra = ext) => href ? h('a', { class: 'crow', href, ...extra }, h('span', { class: 'ci' }, icon(k)), h('span', { class: 't' }, h('small', {}, label), h('b', {}, value)), h('span', { class: 'chev' }, '›')) : null;
  const handle = u => decodeURIComponent(u.replace(/\/$/, '').split('/').pop().replace(/^@/, '').replace(/\?.*/, ''));
  put($('#contactBody'),
    h('div', { class: 'contact-hero' },
      h('p', { class: 'eyebrow' }, 'SEE Jorakay · สีจระเข้'),
      h('h2', {}, 'ปรึกษาเรื่องสี เราพร้อมช่วย'),
      h('p', {}, 'สอบถามเฉดสี สีสร้างลาย การเลือกรุ่นสี หรือหาร้านใกล้บ้าน'),
      h('div', { class: 'contact-cta' },
        h('a', { class: 'btn primary', href: 'tel:' + C.phone.replace(/-/g, '') }, icon('phone'), `โทร ${C.phone}`),
        h('a', { class: 'btn ghost', href: C.line, ...ext }, icon('chat'), 'แชต LINE'))),
    h('div', { class: 'card list contact-list' },
      row('globe', 'เว็บไซต์', C.web.replace(/^https?:\/\//, ''), C.web),
      row('fb', 'Facebook', handle(C.facebook), C.facebook),
      row('ig', 'Instagram', '@' + handle(C.instagram), C.instagram),
      row('tt', 'TikTok', C.tiktok ? '@' + handle(C.tiktok) : '', C.tiktok),
      row('yt', 'YouTube', C.youtube ? handle(C.youtube) : '', C.youtube),
      row('mail', 'อีเมล', C.email, 'mailto:' + C.email, {})),
    h('div', { class: 'card list contact-list' },
      row('shop', 'หาร้านค้า SEE SHOP ใกล้คุณ', 'ค้นหาร้าน', C.shop),
      row('globe', 'สั่งซื้อสีออนไลน์', 'seejorakay.com', C.order),
      row('pin', C.company, C.address, 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(C.address))),
    h('p', { class: 'small muted', style: { textAlign: 'center' } }, 'ข้อมูลติดต่อจากเว็บไซต์ทางการของ SEE Jorakay'));
}

// home "พัดสี" card: a small fan deck drawn from real SEE shades, used as the card's picture
function drawFanCard() {
  const card = $('#quickFan'); if (!card) return;
  const cols = db.seeColors.filter(c => !c.textured && c.lab[0] > 25 && c.lab[0] < 92 && Math.hypot(c.lab[1], c.lab[2]) > 12);
  if (cols.length < 40) return;
  const hue = c => (Math.atan2(c.lab[2], c.lab[1]) * 180 / Math.PI + 360) % 360;
  const N = 11, W = 640, H = 420, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#3a3833'); g.addColorStop(1, '#1f1e1b'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  const sorted = [...cols].sort((a, b) => hue(a) - hue(b));
  const ox = W * 0.62, oy = H * 1.02, len = H * 0.92, bw = 58;
  for (let i = 0; i < N; i++) {
    const slice = sorted.slice(Math.floor(i * sorted.length / N), Math.floor((i + 1) * sorted.length / N)).sort((a, b) => b.lab[0] - a.lab[0]);
    const pick = [0, .2, .4, .6, .8, 1].map(t => slice[Math.round(t * (slice.length - 1))]);
    x.save(); x.translate(ox, oy); x.rotate((-70 + 140 * i / (N - 1)) * Math.PI / 180);
    x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 8;
    pick.forEach((c, k) => { x.fillStyle = c.hex; x.fillRect(-bw / 2, -len + k * (len - 40) / 6, bw, (len - 40) / 6 + 0.5); });
    x.shadowBlur = 0; x.fillStyle = 'rgba(255,255,255,.9)'; x.fillRect(-bw / 2, -40, bw, 40);
    x.restore();
  }
  x.fillStyle = '#c9c6b8'; x.beginPath(); x.arc(ox, oy - 18, 9, 0, Math.PI * 2); x.fill();
  card.style.backgroundImage = `url(${cv.toDataURL('image/jpeg', 0.85)})`;
}

// ---------- paintable photo library (ภาพห้องพร้อมทา · 〶008 ช่วง 2) ----------
const roomCatName = r => ROOM_CATS.find(c => c.id === r.cat)?.th || '';
const lchLab = ([L, C, hdeg]) => [L, C * Math.cos(hdeg * Math.PI / 180), C * Math.sin(hdeg * Math.PI / 180)];
// suggested palettes: mood targets (js/paint.js) resolved to the nearest shades of the chosen paint type
const moodCache = new Map();
function moodSets(cat, model, tone) {
  const plain = isPlainPaint(model);
  return moodsFor(cat, tone).map(id => {
    const key = id + '|' + model;
    if (!moodCache.has(key)) {
      const M = MOODS[id];
      const pick = t => db.nearest(lchLab(t), { n: 1, models: [model], excludeTextured: plain }).map(x => x.color).find(c => shadeAllowed(model, c));
      const a = pick(M.a); moodCache.set(key, { id, name: M.th, a, b: pick(M.b) || a });
    }
    return moodCache.get(key);
  }).filter(p => p.a);
}
function roomCard(r, label) {
  return h('button', { class: 'room-card', onclick: () => pickRoom(r) },
    h('img', { src: roomThumb(r), alt: '', loading: 'lazy' }), label ? h('span', {}, label) : null,
    r.note ? h('em', { class: 'room-note' }, r.note) : null);
}

// home + "เปลี่ยนสีภาพ": every category as a tile; one tap opens that category's photos
function renderRoomStrips() {
  const cats = ROOM_CATS.filter(c => SHOWN.some(r => r.cat === c.id));
  for (const id of ['homeRooms', 'vizRooms']) {
    const grid = $('#' + id); if (!grid) continue;
    put(grid, cats.map(c => {
      const list = SHOWN.filter(x => x.cat === c.id);
      return h('button', { class: 'cat-tile', onclick: () => openRoomCat(c.id) },
        h('img', { src: roomThumb(list[0]), alt: '', loading: 'lazy' }), h('b', {}, c.th), h('small', {}, `${list.length} ภาพ`));
    }));
  }
}
function openRoomCat(id) { state.roomCat = id; prefs.set('roomCat', id); go('rooms'); }

function renderRooms() {
  const cats = ROOM_CATS.filter(c => SHOWN.some(r => r.cat === c.id));
  if (!cats.some(c => c.id === state.roomCat)) state.roomCat = cats[0]?.id;
  $('#screenTitle').textContent = cats.find(c => c.id === state.roomCat)?.th || 'ภาพห้องพร้อมทาสี';
  put($('#roomCats'), cats.map(c => h('button', { class: 'chip' + (c.id === state.roomCat ? ' on' : ''),
    onclick: () => { state.roomCat = c.id; prefs.set('roomCat', c.id); renderRooms(); } }, c.th)));
  $('#roomCats .chip.on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  put($('#roomGrid'), SHOWN.filter(r => r.cat === state.roomCat).map(r => roomCard(r, r.areas.length + ' พื้นที่')));
}

async function reopenProject(p) {
  if (!p.recipe) return reopenRoomProject(p); // saved before 2026-12-20: wall colours only
  const R = p.recipe, r = p.room && ROOMS.find(x => x.id === p.room);
  const P = { room: r || null, url: r ? null : URL.createObjectURL(R.photo), place: R.place, auto: false, tab: 'sets', scale: R.texScale };
  if (!(await loadPick(P))) return;
  try {
    painter.wallCm = R.wallCm; painter.texScale = R.texScale;
    (p.colors || []).map((k, i) => [db.byKey(k), p.finishes?.[i] || null]).reverse().forEach(([c, f]) => c && addVizColor(c, f));
    await painter.importLayers(R.layers.map(l => ({ ...l, tex: finish(l.tex) ? l.tex : null })));
    Object.assign(state.light, R.light, { points: R.light.points.map(q => ({ ...q })) }); state.kelvin = R.kelvin;
    resetView(); renderAreaBar(); showEditor(false);
    applyScene(true); hint('เปิดภาพเดิมแล้ว สี ลาย และแสงอยู่ครบ');
  } catch (e) { toast('เปิดภาพนี้แก้ต่อไม่ได้'); }
}

async function reopenRoomProject(p) {
  const r = ROOMS.find(x => x.id === p.room); if (!r) return;
  if (!(await loadPick({ room: r, place: placeOfRoom(r), auto: false, tab: 'sets', scale: painter.texScale }))) return;
  for (const a of p.areas || []) {
    const c = a.key && db.byKey(a.key); if (!c) continue;
    addVizColor(c, a.tex || null); painter.paintArea(a.k, c.hex, a.tex || null, a.key, false);
  }
  resetView(); renderAreaBar(); showEditor(false); hint('แตะผนังเพื่อเปลี่ยนเป็นสีที่เลือก');
}

function paintAreaWith(k, c) {
  const tex = state.vizTex[c.key] || null;
  painter.paintArea(k, c.hex, tex, c.key);
  renderAreaBar();
  hint(`${painter.areaNames[k - 1]} · ${db.label(c)}${tex ? ' · ' + finish(tex)?.name : ''}`);
}

function renderAreaBar() {
  renderFindBar();
  const bar = $('#vizAreas');
  if (!painter.areaLabel) { bar.hidden = true; return; }
  bar.hidden = false;
  put(bar, painter.areaColors().map(a => {
    const c = a.key ? db.byKey(a.key) : null, f = finish(a.tex);
    return h('button', { class: 'achip', onclick: () => { const cur = vizColorObjs()[state.vizIndex]; cur ? paintAreaWith(a.k, cur) : showTab('colour'); } },
      f && a.hex ? drawPreview(h('canvas', { class: 'sw', width: 28, height: 28 }), a.hex, f.id, 45) : h('i', { class: 'sw' + (a.hex ? '' : ' none'), shade: a.hex }),
      h('span', {}, h('b', {}, a.name), h('small', {}, c ? db.label(c) + (f ? ' · ' + f.name : '') : a.hex ? 'ทาแล้ว' : 'สีเดิม')));
  }));
}

// ---------- projects (โปรเจกต์ = โฟลเดอร์ · ᦔ 〶009 ขั้น ⑤) ----------
const typed = (name, tag = 'span') => h(tag, { 'data-user': '' }, name); // the user's own words: never translated
const folderName = f => (f ? typed(f.name) : 'ไม่ระบุโปรเจกต์');
const itemTitle = p => (p.named ? typed(p.title) : p.title);
const byLine = t => new Date(t).toLocaleDateString('th-TH');

// pick a project, or make one · onPick(folder | null)
function folderPicker(folders, createLabel, onPick, current) {
  const name = h('input', { type: 'text', maxlength: '60', placeholder: 'เช่น บ้านคุณแม่', 'aria-label': 'ชื่อโปรเจกต์' });
  const create = async () => { if (!name.value.trim()) { toast('ใส่ชื่อโปรเจกต์ก่อน'); name.focus(); return; } onPick(await saveFolder(name.value)); };
  name.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); create(); } });
  const form = h('div', { class: 'form fnew', hidden: folders.length > 0 }, h('label', {}, 'ชื่อโปรเจกต์', name), h('button', { class: 'btn primary', onclick: create }, createLabel));
  const row = f => h('button', { class: 'frow', disabled: current !== undefined && (f?.id || null) === current, onclick: () => onPick(f) }, h('i', { class: 'fico' }), h('span', {}, folderName(f)), h('span', { class: 'chev' }, '›'));
  return h('div', { class: 'fpick' },
    folders.length ? h('button', { class: 'frow new', onclick: e => { e.currentTarget.hidden = true; form.hidden = false; name.focus(); } }, h('i', { class: 'fico plus' }, '+'), h('span', {}, 'โปรเจกต์ใหม่')) : null,
    form, folders.map(row), row(null));
}

// item = what to save · extra = slow parts (the picture itself), made when the user has chosen a project
async function openSaveSheet(item, extra) {
  let folders = []; try { folders = await listFolders(); } catch { /* saving will tell */ }
  const start = tr(item.title), name = h('input', { type: 'text', maxlength: '80', value: start });
  let busy = false;
  const save = async f => {
    if (busy) return; busy = true;
    try {
      const title = name.value.trim(), named = !!title && title !== start;
      await saveProject({ ...item, ...(extra ? await extra() : {}), title: named ? title : item.title, named, folder: f?.id || null });
      if (f) await updateProject(f.id, { used: Date.now() });
      closeSheet();
      toast(['บันทึกแล้ว', ' · ', folderName(f)], 4500, ['ดูโปรเจกต์', () => { state.folder = f?.id || null; state.projTab = 'all'; go('projects'); }]);
    } catch { busy = false; toast('บันทึกไม่ได้ พื้นที่ในเครื่องอาจเต็ม', 4000); }
  };
  openSheet(h('div', {}, h('h3', {}, 'บันทึกลงโปรเจกต์'),
    h('div', { class: 'form' }, h('label', {}, item.type === 'image' ? 'ชื่อภาพ' : 'ชื่อที่บันทึก', name)),
    folders.length ? h('p', { class: 'small muted' }, 'แตะโปรเจกต์เพื่อบันทึก') : null,
    folderPicker(folders, 'สร้างและบันทึก', save)));
}

// first tap asks, second tap does it
function sureButton(label, cls, run) {
  let armed = false;
  return h('button', { class: cls, onclick: e => { if (armed) { run(); return; } armed = true; e.currentTarget.textContent = 'แตะอีกครั้งเพื่อลบ'; e.currentTarget.classList.add('danger'); } }, label);
}

function itemThumb(p) {
  const colors = (p.colors || []).map(k => db.byKey(k)).filter(Boolean);
  return p.blob ? h('img', { src: URL.createObjectURL(p.blob), alt: '', onload: e => URL.revokeObjectURL(e.target.src) })
    : h('div', { class: 'bars' }, (p.sample ? [{ hex: p.sample }, ...colors] : colors).slice(0, 6).map(c => h('span', { shade: c.hex })));
}

async function renderProjects() {
  const list = $('#projList'), head = $('#projHead'), tabs = $('#projTabs');
  let items = [], folders = [];
  try { [items, folders] = await Promise.all([listProjects(), listFolders()]); } catch { tabs.hidden = true; put(head); list.replaceChildren(h('p', { class: 'empty' }, 'อุปกรณ์นี้บันทึกข้อมูลไม่ได้ (อาจอยู่ในโหมดส่วนตัว)')); return; }
  const groups = groupByFolder(items, folders);
  let open = state.folder === undefined ? null : groups.find(g => (g.folder?.id || null) === state.folder);
  if (!open) state.folder = undefined; // the project is gone, or nothing is left in ไม่ระบุโปรเจกต์
  if (open) return renderFolder(open);
  tabs.hidden = true; put(head);
  if (!groups.length) {
    list.replaceChildren(h('div', { class: 'empty', style: { gridColumn: '1 / -1' } },
      h('p', {}, 'ยังไม่มีโปรเจกต์'), h('p', { class: 'small' }, 'บันทึกภาพที่ทาสี ชุดสี หรือผลจับคู่สีไว้ที่นี่ ข้อมูลอยู่ในเครื่องนี้เท่านั้น'),
      h('button', { class: 'btn primary', onclick: () => go('visualize') }, 'เริ่มเปลี่ยนสีภาพ')));
    return;
  }
  list.replaceChildren(...groups.map(g => {
    const cover = g.items.find(p => p.blob) || g.items[0], last = Math.max(g.folder?.used || 0, ...g.items.map(p => p.created));
    return h('button', { class: 'proj', onclick: () => { state.folder = g.folder?.id || null; state.projTab = 'all'; renderProjects(); window.scrollTo(0, 0); } },
      cover ? itemThumb(cover) : h('div', { class: 'bars blank' }),
      h('div', { class: 't' }, h('b', {}, folderName(g.folder)), h('small', {}, `${g.items.length} รายการ`, ' · ', byLine(last))));
  }), h('button', { class: 'proj add', onclick: newFolderSheet }, h('span', {}, '+'), h('b', {}, 'โปรเจกต์ใหม่')));
}

function renderFolder({ folder, items }) {
  const types = new Set(items.map(p => p.type)), shown = items.filter(p => state.projTab === 'all' || p.type === state.projTab);
  $('#projTabs').hidden = types.size < 2;
  $$('[data-ptab]').forEach(b => b.classList.toggle('on', b.dataset.ptab === state.projTab));
  put($('#projHead'),
    h('button', { class: 'chip', onclick: () => { state.folder = undefined; renderProjects(); } }, '‹ ', h('span', {}, 'โปรเจกต์ทั้งหมด')),
    h('h2', {}, folderName(folder)),
    folder ? h('div', { class: 'proj-acts' }, h('button', { class: 'chip sm', onclick: () => renameSheet(folder) }, 'เปลี่ยนชื่อ'), h('button', { class: 'chip sm', onclick: () => deleteFolderSheet(folder, items.length) }, 'ลบโปรเจกต์')) : null);
  if (!shown.length) { $('#projList').replaceChildren(h('p', { class: 'empty', style: { gridColumn: '1 / -1' } }, 'ยังไม่มีอะไรในโปรเจกต์นี้')); return; }
  const label = { image: 'ภาพที่ทาสี', palette: 'ชุดสี', match: 'ผลจับคู่สี' };
  $('#projList').replaceChildren(...shown.map(p => h('button', { class: 'proj', onclick: () => openProject(p) }, itemThumb(p),
    h('div', { class: 't' }, itemTitle(p), h('small', {}, `${label[p.type]} · ${byLine(p.created)}`)))));
}
$$('[data-ptab]').forEach(b => b.addEventListener('click', () => { state.projTab = b.dataset.ptab; renderProjects(); }));

function newFolderSheet() {
  openSheet(h('div', {}, h('h3', {}, 'โปรเจกต์ใหม่'), nameForm('', 'สร้างโปรเจกต์', async v => { const f = await saveFolder(v); state.folder = f.id; })));
}
function renameSheet(f) {
  openSheet(h('div', {}, h('h3', {}, 'เปลี่ยนชื่อโปรเจกต์'), nameForm(f.name, 'เปลี่ยนชื่อ', v => updateProject(f.id, { name: v }))));
}
function nameForm(value, label, run) {
  const name = h('input', { type: 'text', maxlength: '60', value, placeholder: 'เช่น บ้านคุณแม่' });
  const ok = async () => { const v = name.value.trim(); if (!v) { toast('ใส่ชื่อโปรเจกต์ก่อน'); name.focus(); return; } await run(v); closeSheet(); renderProjects(); };
  name.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ok(); } });
  return h('div', { class: 'form' }, h('label', {}, 'ชื่อโปรเจกต์', name), h('button', { class: 'btn primary', onclick: ok }, label));
}
function deleteFolderSheet(f, n) {
  const run = withItems => async () => { await deleteFolder(f.id, withItems); state.folder = undefined; closeSheet(); renderProjects(); toast('ลบแล้ว'); };
  openSheet(h('div', { class: 'fdel' }, h('h3', {}, 'ลบโปรเจกต์'), h('p', {}, typed(f.name), ' · ', h('span', {}, `${n} รายการ`)),
    n ? h('p', { class: 'small muted' }, 'ของข้างในจะย้ายไปอยู่ที่ "ไม่ระบุโปรเจกต์"') : null,
    h('button', { class: 'btn primary', onclick: run(false) }, n ? 'ลบโปรเจกต์ เก็บของข้างในไว้' : 'ลบโปรเจกต์'),
    n ? h('p', { class: 'small muted' }, 'ลบแล้วเอากลับมาไม่ได้') : null,
    n ? sureButton('ลบโปรเจกต์และของข้างในทั้งหมด', 'btn ghost', run(true)) : null));
}

async function moveSheet(p) {
  openSheet(h('div', {}, h('h3', {}, 'ย้ายไปโปรเจกต์'), folderPicker(await listFolders(), 'สร้างโปรเจกต์', async f => {
    await updateProject(p.id, { folder: f?.id || null }); closeSheet(); renderProjects(); toast(['ย้ายแล้ว', ' · ', folderName(f)]);
  }, p.folder || null)));
}

function openProject(p) {
  const colors = (p.colors || []).map(k => db.byKey(k)).filter(Boolean), canEdit = p.recipe || (p.room && ROOMS.some(r => r.id === p.room));
  openSheet(h('div', {},
    h('h3', {}, itemTitle(p)),
    p.blob ? h('img', { src: URL.createObjectURL(p.blob), alt: '', style: { width: '100%', borderRadius: '14px', marginBottom: '10px' } }) : null,
    p.sample ? h('p', { class: 'small' }, 'สีที่ส่อง ', h('b', {}, p.sample.toUpperCase())) : null,
    h('div', { class: 'search-grid' }, colors.map((c, i) => {
      const card = swatchCard(c);
      if (p.dE) card.querySelector('.t').append(deBadge(p.dE[i]));
      const f = finish(p.finishes?.[i]);
      if (f) card.querySelector('.t').append(h('small', {}, 'ลาย ' + f.name));
      return card;
    })),
    h('div', { class: 'actions' },
      canEdit ? h('button', { class: 'btn primary', onclick: () => { closeSheet(); reopenProject(p); } }, 'แก้ต่อ') : null,
      colors.length ? h('button', { class: 'btn ' + (canEdit ? 'ghost' : 'primary'), onclick: () => { colors.forEach((c, i) => addVizColor(c, p.finishes ? p.finishes[i] || null : undefined)); toPaint(colors); } }, 'ใช้สีชุดนี้ทาภาพ') : null,
      p.blob ? h('button', { class: 'btn ghost', onclick: () => shareImage(p.blob, '') }, 'แชร์') : null,
      h('button', { class: 'btn ghost', onclick: () => moveSheet(p) }, 'ย้ายโปรเจกต์'),
      sureButton('ลบ', 'btn ghost', async () => { await deleteProject(p.id); closeSheet(); renderProjects(); toast('ลบแล้ว'); }))));
}

// ---------- calculator ----------
function renderCalc() {
  const sel = $('#calcProduct');
  if (!sel.options.length) {
    for (const p of db.products.filter(p => p.sizes.length)) sel.append(h('option', { value: p.model }, `${p.short} (${p.sizes.join(', ')})`));
    sel.value = state.deck || db.fandecks[0].model;
    $('#calcForm').addEventListener('input', calc);
  }
  calc();
}

function calc() {
  const p = db.product(+$('#calcProduct').value);
  const num = id => Math.max(0, parseFloat($(id).value) || 0);
  const area = netArea(num('#calcW'), num('#calcH'), num('#calcDoors'), num('#calcWins'));
  const coats = Math.max(1, num('#calcCoats'));
  const need = litresNeeded(area, coats, num('#calcCov'));
  const unit = /กก/.test(p.sizes[0]) ? 'กก.' : 'ลิตร';
  const cans = bestCans(need, p.sizes.map(s => parseFloat(s)));
  put($('#calcResult'),
    h('p', { class: 'muted small' }, `พื้นที่ทาสุทธิ ${area.toFixed(1)} ตร.ม. × ${coats} รอบ`),
    h('div', { class: 'big' }, `${need.toFixed(1)} ${unit}`),
    cans?.length ? h('div', {}, h('p', {}, 'แนะนำให้ซื้อ'), h('ul', {}, cans.map(c => h('li', {}, `${p.short} ขนาด ${c.size} ${unit} × ${c.n}`)))) : null,
    unit === 'กก.' ? h('p', { class: 'note' }, 'สินค้านี้ขายเป็นกิโลกรัม ใส่อัตราทาเป็น ตร.ม./กก. ตามฉลาก') : null,
    h('p', { class: 'small muted' }, `ราคาเริ่มต้นบนเว็บไซต์ ${p.price} (ขนาดเล็กสุด) · ประตูคิด 1.89 ตร.ม. หน้าต่างคิด 1.44 ตร.ม.`));
}

// ---------- more ----------
function renderMore() {
  $('#aboutData').textContent = `พัดสี SEE Jorakay ${db.seeColors.length} เฉด จาก ${db.products.filter(p => p.brand === 'SEE').length} รุ่นสี ดึงจาก ${db.source} เมื่อ ${db.fetched} · สีที่ใช้รหัส NCS (${db.seeColors.filter(c => c.valueSource === 'ncs').length} เฉด) ใช้ค่ามาตรฐาน NCS · สีอื่นใช้ค่าประมาณจากภาพบนเว็บไซต์ · พัดอ้างอิงสำหรับเทียบ: NCS 2050 (${db.product('ncs2050')?.colors.length || 0} เฉด) และ TOA (${(db.product('toa-expert')?.colors.length || 0) + (db.product('toa-world')?.colors.length || 0)} เฉด) เป็นค่าอ้างอิง ไม่ใช่ค่าที่ผู้ผลิตรับรอง · เมื่อได้ค่าวัดจริงจากฝ่ายผลิต นำเข้าแทนได้ทันที`;
}
let installEvt;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; $('#installBtn').hidden = false; });
$('#installBtn').addEventListener('click', async () => { if (!installEvt) return; installEvt.prompt(); installEvt = null; $('#installBtn').hidden = true; });

// ---------- boot ----------
(async function boot() {
  try {
    db = await ColorDB.load();
    localizeDb(db);
  } catch (e) {
    document.body.append(h('p', { class: 'empty' }, e.message));
    return;
  }
  window.__scs = { db, painter, state }; // handy for debugging/tests
  renderHome();
  go(location.hash.replace('#/', '') || 'home');
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
