// SEE Color Studio · paint types (ชนิดสี) and colour tone (โทนอุ่น/เย็น) — 〶008 ปรับตามที่ ∆ ลองใช้
// Flow ∆ asked for: choose the paint type first → then a shade that type is sold in → then only the
// finishes that type can make. Room photos also ask warm or cool tone before suggesting palettes.

// Paint types offered in the app, grouped the way a customer thinks about them.
// models = SEE Jorakay product ids in data/colors-raw.json. Stucco Bond (16) is a primer: left out.
export const PAINT_GROUPS = [
  { id: 'plain', th: 'สีทาผนังทั่วไป (ผิวเรียบ)', en: 'Wall paint (smooth)', models: [7, 25, 6, 40, 5, 35] },
  { id: 'art', th: 'สีสร้างลาย', en: 'Decorative finishes', models: [8, 9, 33, 32, 38] },
  { id: 'texture', th: 'สีเท็กซ์เจอร์ (ผิวทราย/ลายนูน)', en: 'Textured coatings', models: [13] },
];
export const PAINT_MODELS = PAINT_GROUPS.flatMap(g => g.models);

// Where each type may be used, as seejorakay.com states on each product page (checked 2026-12-20).
// ∆: interior-only types (Stuki, Limora, Stone Decor, Metallic Loft …) must never be offered for outside work.
export const PAINT_USE = {
  5: 'out', 40: 'out',                         // Biosphere, Silk Clean
  6: 'in', 25: 'in', 9: 'in', 32: 'in', 33: 'in', 38: 'in', // Ecosphere, EasyClean, Stuki, Metallic Loft, Stone Decor, Limora
  7: 'both', 8: 'both', 13: 'both', 35: 'both', // GrafClean, Color Cement, Color Stucco, Cement Barrier
};
export const PLACE = { in: { th: 'งานภายใน', en: 'Interior' }, out: { th: 'งานภายนอก', en: 'Exterior' } };
export const useOf = model => PAINT_USE[model] || 'both';
export const paintFits = (model, place) => !place || useOf(model) === 'both' || useOf(model) === place;
export const useLabel = model => ({ in: 'ภายในเท่านั้น', out: 'ภายนอก', both: 'ภายในและภายนอก' })[useOf(model)];
export const DEFAULT_PAINT = 7; // GrafClean: the widest shade range, inside and outside
export const paintGroupOf = model => PAINT_GROUPS.find(g => g.models.includes(model)) || null;
export const isPlainPaint = model => paintGroupOf(model)?.id === 'plain';

// Which shades each paint type can be ordered in. 'deck' = only the shades on that product's own
// colour chart (seejorakay.com). ∆ will later mark shades a type cannot make; put them in `except`.
export const SHADE_RULES = {
  // example for later: 8: { except: ['ML1234'] },
};
export function shadeAllowed(model, c) {
  const rule = SHADE_RULES[model];
  if (rule?.except?.includes(c.code || c.name)) return false;
  return c.products.some(p => p.model === model);
}

// ---------- warm / cool ----------
// Warm = reds, oranges, yellows, warm browns; cool = greens, blues, violets. Near-greys (chroma < 4)
// count as neutral and are offered with both.
export function toneOf(lab) {
  const [, a, b] = lab, C = Math.hypot(a, b);
  if (C < 4) return 'neutral';
  let hdeg = Math.atan2(b, a) * 180 / Math.PI; if (hdeg < 0) hdeg += 360;
  return hdeg < 100 || hdeg >= 330 ? 'warm' : 'cool';
}
export const toneMatches = (lab, tone) => !tone || toneOf(lab) === 'neutral' || toneOf(lab) === tone;
export const TONES = {
  warm: { th: 'โทนอุ่น', en: 'Warm tone', hint: 'ครีม เบจ ส้มอิฐ ชมพู น้ำตาล', hintEn: 'cream, beige, terracotta, pink, brown' },
  cool: { th: 'โทนเย็น', en: 'Cool tone', hint: 'ฟ้า เขียวเสจ มิ้นต์ เทาเย็น น้ำเงิน', hintEn: 'blue, sage, mint, cool grey, navy' },
};

// ---------- suggested palettes for room photos ----------
// Mood targets in LCh [L, C, h°], resolved to the nearest shade of the chosen paint type.
// a = feature wall (inside) / body (outside) · b = base / accent
export const MOODS = {
  // inside · warm
  warm: { th: 'อบอุ่นมินิมอล', en: 'Warm minimal', tone: 'warm', a: [74, 9, 70], b: [93, 3, 80] },
  clay: { th: 'ดินเผาร่วมสมัย', en: 'Terracotta', tone: 'warm', a: [60, 28, 50], b: [91, 6, 70] },
  blush: { th: 'ชมพูพาสเทล', en: 'Pastel blush', tone: 'warm', a: [82, 13, 20], b: [94, 4, 50] },
  sand: { th: 'เบจทราย', en: 'Sand beige', tone: 'warm', a: [80, 12, 75], b: [94, 4, 85] },
  honey: { th: 'เหลืองน้ำผึ้ง', en: 'Honey', tone: 'warm', a: [82, 30, 85], b: [94, 5, 85] },
  // inside · cool
  sage: { th: 'เขียวเสจธรรมชาติ', en: 'Natural sage', tone: 'cool', a: [68, 13, 125], b: [93, 2, 200] },
  sky: { th: 'ฟ้าสงบ', en: 'Calm sky', tone: 'cool', a: [70, 14, 235], b: [93, 3, 220] },
  grey: { th: 'เทาเย็นโมเดิร์น', en: 'Cool modern grey', tone: 'cool', a: [58, 3, 250], b: [92, 2, 240] },
  mint: { th: 'มิ้นต์สดชื่น', en: 'Fresh mint', tone: 'cool', a: [84, 14, 170], b: [94, 3, 200] },
  navy: { th: 'น้ำเงินลึก', en: 'Deep navy', tone: 'cool', a: [40, 20, 265], b: [92, 2, 240] },
  // outside · warm
  exCream: { th: 'ครีม · น้ำตาล', en: 'Cream · brown', tone: 'warm', a: [88, 10, 85], b: [46, 16, 60] },
  exWarm: { th: 'ขาวอุ่น · เทาอุ่น', en: 'Warm white · taupe', tone: 'warm', a: [93, 4, 85], b: [55, 6, 70] },
  exTerra: { th: 'ส้มอิฐ · ครีม', en: 'Brick · cream', tone: 'warm', a: [62, 30, 50], b: [90, 8, 80] },
  exSand: { th: 'เบจทราย · น้ำตาลเข้ม', en: 'Sand · dark brown', tone: 'warm', a: [80, 12, 75], b: [38, 10, 60] },
  // outside · cool
  exWhite: { th: 'ขาว · เทาเข้ม', en: 'White · charcoal', tone: 'cool', a: [92, 2, 240], b: [42, 3, 250] },
  exGrey: { th: 'เทาอ่อน · ขาว', en: 'Light grey · white', tone: 'cool', a: [76, 3, 250], b: [94, 2, 220] },
  exSage: { th: 'เขียวเสจ · ขาว', en: 'Sage · white', tone: 'cool', a: [78, 8, 125], b: [93, 2, 200] },
  exBlue: { th: 'ฟ้าเทา · ขาว', en: 'Grey blue · white', tone: 'cool', a: [70, 10, 240], b: [93, 2, 220] },
};
const INSIDE = { warm: ['warm', 'sand', 'clay', 'blush'], cool: ['sage', 'sky', 'grey', 'mint'] };
const OUTSIDE = { warm: ['exCream', 'exWarm', 'exSand', 'exTerra'], cool: ['exWhite', 'exGrey', 'exSage', 'exBlue'] };
export const MOODS_FOR = {
  exterior: OUTSIDE, highrise: OUTSIDE,
  kids: { warm: ['blush', 'honey', 'sand', 'warm'], cool: ['sky', 'mint', 'sage', 'grey'] },
  cafe: { warm: ['clay', 'warm', 'sand', 'honey'], cool: ['sage', 'grey', 'navy', 'mint'] },
  commercial: { warm: ['clay', 'warm', 'sand', 'honey'], cool: ['grey', 'sage', 'navy', 'sky'] },
  showroom: { warm: ['warm', 'clay', 'sand', 'blush'], cool: ['grey', 'navy', 'sky', 'sage'] },
  hotel: { warm: ['warm', 'sand', 'clay', 'honey'], cool: ['grey', 'sage', 'navy', 'sky'] },
  spa: { warm: ['sand', 'warm', 'clay', 'honey'], cool: ['sage', 'mint', 'grey', 'sky'] },
};
// photos of outside walls in categories that are mostly inside (shops, cafés, hotels)
const OUTSIDE_ROOMS = new Set(['commercial-6', 'commercial-7', 'hotel-5', 'hotel-7', 'hotel-8', 'hotel-16', 'hotel-18', 'commercial-9']);
export const isOutside = cat => cat === 'exterior' || cat === 'highrise';
export const placeOfRoom = r => (isOutside(r.cat) || OUTSIDE_ROOMS.has(r.id) ? 'out' : 'in');
export const moodsFor = (cat, tone) => (MOODS_FOR[cat] || (isOutside(cat) ? OUTSIDE : INSIDE))[tone];
