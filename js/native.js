// SEE Color Studio · inside the Android or iOS app (Capacitor) the browser's share sheet is missing: use the phone's own.
// On the web and in the desktop app this does nothing and the usual web sharing is used.
const cap = globalThis.Capacitor;
export const inApp = !!cap?.isNativePlatform?.();

const base64 = blob => new Promise((ok, fail) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = fail;
  r.readAsDataURL(blob);
});

// true when the phone's share sheet was used
export async function appShare({ text, blob, name }) {
  const { Share, Filesystem } = cap?.Plugins || {};
  if (!inApp || !Share) return false;
  const files = [];
  if (blob && Filesystem) files.push((await Filesystem.writeFile({ path: name, data: await base64(blob), directory: 'CACHE' })).uri);
  await Share.share({ text, files: files.length ? files : undefined });
  return true;
}
