// SEE Color Studio · colour database (Color Fandex)
// Loads data/colors-raw.json (scraped from seejorakay.com/color-chart) and turns it into
// fan decks (one per product line) plus a de-duplicated colour list for matching.
import { hexToLab, deltaE2000, parseNcs } from './color.js';

// Short Thai/English names for each product line (model id on seejorakay.com).
const PRODUCT_META = {
  5: { en: 'Biosphere Premium', short: 'ไบโอสเฟียร์', line: 'Natural Color' },
  6: { en: 'Ecosphere Premium', short: 'อีโคสเฟียร์', line: 'Natural Color' },
  7: { en: 'GrafClean Premium', short: 'กราฟคลีน', line: 'Natural Color' },
  25: { en: 'Easy Clean Premium', short: 'อีซี่คลีน', line: 'Natural Color' },
  40: { en: 'Silk Clean Premium', short: 'ซิลค์ คลีน', line: 'Natural Color' },
  8: { en: 'Color Cement', short: 'คัลเลอร์ ซีเมนต์', line: 'Art Color' },
  9: { en: 'Stuki Premium', short: 'สตุคกี้', line: 'Art Color' },
  32: { en: 'Metallic Loft', short: 'เมทัลลิค ลอฟท์', line: 'Art Color' },
  33: { en: 'Stone Decor', short: 'สโตน เดคคอร์', line: 'Art Color' },
  38: { en: 'Limora Premium', short: 'ลิโมร่า', line: 'Art Color' },
  13: { en: 'Color Stucco', short: 'คัลเลอร์ สตัคโค', line: 'Texture Color' },
  16: { en: 'Color Stucco Bond', short: 'สตัคโค บอนด์', line: 'Texture Color' },
  35: { en: 'Cement Barrier Paint', short: 'ซีเมนต์ แบริเออร์', line: 'Infra Color' },
};

// Map the site's mixed English/Thai family labels to one set of hue families.
const FAMILY_RULES = [
  [/white|ขาว/i, 'white'], [/gr[ae]y|เทา|n$/i, 'grey'], [/blue|ฟ้า/i, 'blue'],
  [/green|เขียว/i, 'green'], [/yellow|เหลือง/i, 'yellow'], [/brown|น้ำตาล/i, 'brown'],
  [/red|แดง|pink/i, 'red'], [/ทอง|gold/i, 'gold'], [/black|ดำ/i, 'black'], [/purple|ม่วง/i, 'purple'],
];

// Reference fan decks from other systems, used to cross-match to SEE Jorakay colours.
const REF_DECKS = [
  { model: 'ncs2050', brand: 'NCS', en: 'NCS Index 2050', short: 'NCS 2050', line: 'มาตรฐานสากล' },
  { model: 'toa-expert', brand: 'TOA', en: 'TOA Color World Expert', short: 'TOA Expert', line: 'เทียบยี่ห้ออื่น' },
  { model: 'toa-world', brand: 'TOA', en: 'TOA Color World (รุ่นเดิม)', short: 'TOA รุ่นเดิม', line: 'เทียบยี่ห้ออื่น' },
];
// TOA tone names that the generic rules would misread
const TOA_TONE = { 'Neutrals Cool': 'grey', 'Neutrals Warm': 'brown', 'Off-Whites': 'white', Oranges: 'yellow' };
export const FAMILIES = {
  white: 'ขาว', grey: 'เทา', blue: 'ฟ้า/น้ำเงิน', green: 'เขียว', yellow: 'เหลือง/ส้ม',
  brown: 'น้ำตาล/เบจ', red: 'แดง/ชมพู', purple: 'ม่วง', gold: 'ทอง/เมทัลลิค', black: 'ดำ', other: 'อื่น ๆ',
};

const CODE_RE = /^(\d{4}-[A-Z0-9]+|ML[G]?\d+|SD\d+|EXT\s?\d+)$/i;

function familyFromLab([L, a, b], label) {
  for (const [re, fam] of FAMILY_RULES) if (label && re.test(label)) return fam;
  const C = Math.hypot(a, b);
  if (L > 90 && C < 6) return 'white';
  if (C < 7) return L < 25 ? 'black' : 'grey';
  let h = Math.atan2(b, a) * 180 / Math.PI; if (h < 0) h += 360;
  if (h < 45) return 'red';
  if (h < 70) return L < 70 ? 'brown' : 'yellow';
  if (h < 105) return 'yellow';
  if (h < 190) return 'green';
  if (h < 280) return 'blue';
  if (h < 330) return 'purple';
  return 'red';
}

export class ColorDB {
  // raw = data/colors-raw.json (SEE Jorakay) · ref = data/decks-ref.json (NCS 2050 + TOA), optional
  constructor(raw, ref = null) {
    this.source = raw.source;
    this.fetched = raw.fetched;
    this.interior = new Set(raw.interior);
    this.exterior = new Set(raw.exterior);
    this.products = [];
    this.colors = [];
    this.keyMap = new Map();
    const byKey = this.keyMap;
    // NCS reference values by code, so SEE colours with an NCS code get the standard's value
    const ncsRef = new Map((ref?.ncs.rows || []).map(([code, L, a, b, hex]) => [code.slice(2), { lab: [L, a, b], hex: '#' + hex }]));

    raw.P.forEach((p, idx) => {
      const meta = PRODUCT_META[p.m];
      this.products.push({
        idx, model: p.m, brand: 'SEE', category: p.c, name: p.n, price: p.p, sizes: p.s,
        en: meta?.en || p.n, short: meta?.short || p.n.replace(/^สีจระเข้\s*/, ''), line: meta?.line || 'อื่น ๆ',
        interior: this.interior.has(p.m), exterior: this.exterior.has(p.m), colors: [],
      });
    });

    for (const [siteId, pIdx, famLabel, first, alt, webHex, textured] of raw.rows) {
      const isCode = CODE_RE.test(first) || /\d{4}-[A-Z]/.test(first);
      const code = isCode ? first.replace(/^สีขาว\s*/, '') : '';
      const name = isCode ? (first.startsWith('สีขาว') ? 'สีขาว' : '') : first;
      const key = (code || name) + '|' + webHex;   // keys stay stable for saved projects
      let c = byKey.get(key);
      if (!c) {
        const std = !textured && ncsRef.get(code);
        const lab = std ? std.lab : hexToLab(webHex);
        c = {
          key, siteId, brand: 'SEE', code, name, en: alt || '', hex: std ? std.hex : webHex, webHex, lab,
          valueSource: std ? 'ncs' : 'web', textured: !!textured,
          family: familyFromLab(lab, famLabel), ncs: code ? parseNcs(code) : null, products: [],
        };
        byKey.set(key, c);
        this.colors.push(c);
      }
      const prod = this.products[pIdx];
      if (!c.products.includes(prod)) c.products.push(prod);
      if (!prod.colors.includes(c)) prod.colors.push(c);
    }

    // Fan decks = product lines that actually offer a colour range (coatings/primers have one tint).
    this.fandecks = this.products.filter(p => p.colors.length >= 5);
    // Order inside each deck: by family, then light -> dark, like a physical fan deck.
    const famOrder = Object.keys(FAMILIES);
    for (const p of this.fandecks) {
      p.colors.sort((a, b) => famOrder.indexOf(a.family) - famOrder.indexOf(b.family) || b.lab[0] - a.lab[0]);
    }
    if (ref) this.addReference(ref);
    // strip/slot positions: 6 colours per strip, in deck order (reference decks keep their own order)
    for (const p of this.fandecks) p.colors.forEach((c, i) => { (c.pos ||= {})[p.model] = { strip: Math.floor(i / 6) + 1, slot: (i % 6) + 1 }; });
    this.seeColors = this.colors.filter(c => c.brand === 'SEE');
  }

  addReference(ref) {
    this.refSources = ref.sources; this.refNote = ref.note;
    const deck = model => {
      const p = { ...REF_DECKS.find(d => d.model === model), sizes: [], colors: [], interior: false, exterior: false };
      this.products.push(p); this.fandecks.push(p); return p;
    };
    const add = (p, c) => { c.products = [p]; p.colors.push(c); this.colors.push(c); this.keyMap.set(c.key, c); };

    const ncs = deck('ncs2050');
    for (const [code, L, a, b, hex, isNew] of ref.ncs.rows) {
      const lab = [L, a, b];
      add(ncs, { key: 'NCS|' + code, brand: 'NCS', code, name: isNew ? 'สีใหม่ใน NCS 2050' : '', en: '', hex: '#' + hex, lab,
        valueSource: 'ncs', textured: false, family: familyFromLab(lab), ncs: parseNcs(code.slice(2)) });
    }
    for (const [model, rows] of [['toa-expert', ref.toa.expert], ['toa-world', ref.toa.world]]) {
      const p = deck(model);
      for (const [code, name, tone, hex, c, m, y, k] of rows) {
        const lab = hexToLab('#' + hex);
        add(p, { key: 'TOA|' + model + '|' + code, brand: 'TOA', code, name: '', en: name, hex: '#' + hex, lab, cmyk: [c, m, y, k],
          valueSource: 'toa', textured: false, family: TOA_TONE[tone] || familyFromLab(lab, tone), ncs: null });
      }
    }
  }

  static async load(url = 'data/colors-raw.json', refUrl = url.replace('colors-raw.json', 'decks-ref.json')) {
    const [res, refRes] = await Promise.all([fetch(url), fetch(refUrl).catch(() => null)]);
    if (!res.ok) throw new Error(`โหลดฐานข้อมูลสีไม่ได้ (${res.status})`);
    const ref = refRes?.ok ? await refRes.json() : null;
    return new ColorDB(await res.json(), ref);
  }

  label(c) { return c.code || c.name || c.en; }
  sublabel(c) { return c.code ? (c.name || c.en) : c.en; }
  brandLabel(c) { return { SEE: 'SEE Jorakay', NCS: 'NCS', TOA: 'TOA' }[c.brand]; }

  // Nearest colours by CIEDE2000. Default pool = SEE Jorakay colours only (what the user can buy);
  // `models` picks fan decks instead (SEE products and/or 'ncs2050', 'toa-expert', 'toa-world').
  nearest(lab, { n = 5, models = null, excludeTextured = false, brand = 'SEE' } = {}) {
    const base = models ? this.colors : brand ? this.colors.filter(c => c.brand === brand) : this.colors;
    const pool = base.filter(c =>
      (!models || c.products.some(p => models.includes(p.model))) && (!excludeTextured || !c.textured));
    return pool
      .map(c => ({ color: c, dE: deltaE2000(lab, c.lab) }))
      .sort((a, b) => a.dE - b.dE)
      .slice(0, n);
  }

  search(q) {
    const s = q.trim().toLowerCase().replace(/\s+/g, '').replace(/^(ncs)?s(?=\d{4}-)/, '');
    if (!s) return [];
    return this.colors.filter(c =>
      [c.code.replace(/^S /, ''), c.name, c.en, c.hex, ...c.products.map(p => p.en + p.short)]
        .some(v => v && v.toLowerCase().replace(/\s+/g, '').includes(s)));
  }

  byKey(key) { return this.keyMap.get(key); }
  product(model) { return this.products.find(p => p.model === model); }
}
