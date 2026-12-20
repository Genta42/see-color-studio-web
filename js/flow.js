// SEE Color Studio · the steps of "เปลี่ยนสีภาพ" (ᦔ 〶009): ① photo → ② colours → ③ light → ④ paint.
// Rules of the colour tray (ถาดสี), kept apart from the page so they can be tested. A tray is a list of colour keys.
export const STEPS = [{ n: 1, th: 'ภาพ', en: 'Photo' }, { n: 2, th: 'สี', en: 'Colours' }, { n: 3, th: 'แสง', en: 'Light' }, { n: 4, th: 'ทา', en: 'Paint' }];
export const TRAY_MAX = 5;

// put a suggested set in front; `old` = the set it replaces. Shades picked one by one stay.
export const traySet = (tray, set, old = []) => [...new Set([...set, ...tray.filter(k => !old.includes(k))])].slice(0, TRAY_MAX);
// add one shade at the end; null = the tray is full
export const trayAdd = (tray, key) => (tray.includes(key) ? tray : tray.length < TRAY_MAX ? [...tray, key] : null);

// which shade each pre-drawn wall starts with: its part of the set (a = main, b = second) while that shade is
// still in the tray, else the tray's shades in turn
export const wallShades = (areas, tray, set) => areas.map((ar, i) => {
  const k = set && (set[ar.use] || set.a);
  return k && tray.includes(k) ? k : tray.length ? tray[i % tray.length] : null;
});
