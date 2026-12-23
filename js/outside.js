// SEE Color Studio · the page opened inside another app (a link tapped in LINE, Facebook …).
// On Android those apps show the page in a window of their own that may refuse the camera even after the user allows it.
// The way out is the phone's real browser.

const HOSTS = [
  [/\bLine\//, 'LINE'], [/\b(MessengerForiOS|MessengerLite)|FB_IAB\/(MESSENGER|Orca)/i, 'Messenger'], [/FBAN|FBAV|FB_IAB/, 'Facebook'],
  [/Instagram/, 'Instagram'], [/musical_ly|BytedanceWebview|TikTok/i, 'TikTok'], [/KAKAOTALK/i, 'KakaoTalk'], [/MicroMessenger/, 'WeChat'],
  [/; wv\)/, ''], // some other Android app: no name to show
];
// null = a normal browser · { name } = inside that app
export function hostApp(ua) {
  const hit = HOSTS.find(([re]) => re.test(ua));
  return hit ? { name: hit[1] } : null;
}

const TRIED = 'openExternalBrowser'; // LINE's own switch: a link with openExternalBrowser=1 opens in the phone's browser
// a link that leaves the app, or null when there is none (or it was tried and the page is still inside)
export function wayOut(ua, href, screen = 'visualize') {
  const u = new URL(href);
  if (!hostApp(ua) || u.searchParams.has(TRIED)) return null;
  u.searchParams.set(TRIED, '1'); u.hash = '/' + screen;
  if (/\bLine\//.test(ua)) return u.href;
  // other apps on Android: only those known to pass such a link on (elsewhere it may end in an error page)
  if (!/Android/.test(ua) || !/FBAN|FBAV|FB_IAB|Instagram/.test(ua) || u.protocol !== 'https:') return null;
  // hand the address to the phone, which opens its browser. '#' starts the intent part, so the page opens on its first screen
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;S.browser_fallback_url=${encodeURIComponent(u.href)};end`;
}

export const refusedText = (name, link) => (link
  ? `หน้านี้เปิดอยู่ใน${name ? 'แอป ' + name : 'แอปอื่น'} ซึ่งไม่ให้เว็บใช้กล้อง เปิดในเบราว์เซอร์แล้วถ่ายรูปได้เลย`
  : `หน้านี้เปิดอยู่ใน${name ? 'แอป ' + name : 'แอปอื่น'} ซึ่งไม่ให้เว็บใช้กล้อง กดเมนูของแอปนั้นแล้วเลือกเปิดในเบราว์เซอร์ หรือคัดลอกลิงก์ไปวางในเบราว์เซอร์`);
