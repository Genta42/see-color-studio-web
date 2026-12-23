// SEE Color Studio · take a photo of the room inside the app (ℂ 〶010).
// The old button only asked the browser for a file with `capture`: phones may open their camera, but computers
// and some in-app browsers open a file window instead. Here the camera is live on the page, on every device.
// When it cannot start, the same page offers the device's own camera and the photo library.

const FAIL = {
  NotAllowedError: 'ยังไม่ได้อนุญาตให้แอปใช้กล้อง เปิดสิทธิ์กล้องในการตั้งค่า แล้วกดลองอีกครั้ง',
  NotFoundError: 'ไม่พบกล้องในเครื่องนี้ เลือกรูปที่มีอยู่แทนได้',
  NotReadableError: 'กล้องถูกแอปอื่นใช้อยู่ ปิดแอปนั้นก่อน แล้วกดลองอีกครั้ง',
};
export const failText = name => FAIL[name] || FAIL[{ SecurityError: 'NotAllowedError', OverconstrainedError: 'NotFoundError', AbortError: 'NotReadableError' }[name]] || 'เปิดกล้องไม่ได้ กดลองอีกครั้ง หรือเลือกรูปที่มีอยู่แทน';
export const canShoot = () => !!navigator.mediaDevices?.getUserMedia;

// the picture on screen as a JPEG file, at the camera's full size
export function grab(video) {
  const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight;
  c.getContext('2d').drawImage(video, 0, 0);
  return new Promise((ok, no) => c.toBlob(b => (b ? ok(new File([b], 'room.jpg', { type: 'image/jpeg' })) : no(new Error('empty photo'))), 'image/jpeg', 0.95));
}

// ui = the elements of the camera page (see index.html) · onPhoto(file) gets the picture
// refused() = { text, link } when another app holds the page and keeps the camera from it (js/outside.js), else null
export function setupShoot(ui, onPhoto, refused = () => null) {
  let stream = null, facing = 'environment', turn = 0; // turn: a start that was closed or replaced meanwhile must not leave the camera on
  const stop = () => { turn++; stream?.getTracks().forEach(t => t.stop()); stream = null; ui.video.srcObject = null; };
  const message = (text, failed) => {
    ui.msg.textContent = text; ui.msg.parentElement.hidden = !text; ui.help.hidden = !failed; ui.shutter.disabled = !!text;
  };
  // trying again, or the device's camera (a photo list in there), would not help inside another app: show the way out instead
  const fail = name => {
    const r = refused();
    message(r ? r.text : failText(name), true);
    ui.retry.hidden = ui.native.hidden = !!r; ui.out.hidden = !r?.link; ui.copy.hidden = !r;
    if (r?.link) ui.out.href = r.link;
  };
  async function start() {
    stop(); const mine = turn;
    message('กำลังเปิดกล้อง…'); ui.flip.hidden = true;
    let s;
    try {
      s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 2560 }, height: { ideal: 1440 } }, audio: false });
      if (mine !== turn) { s.getTracks().forEach(t => t.stop()); return; }
      stream = s; ui.video.srcObject = s; await ui.video.play();
      if (mine !== turn) return;
      s.getVideoTracks()[0].addEventListener('ended', () => { if (stream === s) { stop(); fail('NotReadableError'); } });
      message('');
      const cams = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
      if (mine === turn) ui.flip.hidden = cams.length < 2;
    } catch (e) {
      s?.getTracks().forEach(t => t.stop());
      if (mine === turn) { stop(); fail(e.name); }
    }
  }
  function close() { stop(); ui.page.hidden = true; document.body.classList.remove('shooting'); }
  function open() { ui.page.hidden = false; document.body.classList.add('shooting'); ui.close.focus(); return start(); }

  ui.close.addEventListener('click', close);
  ui.retry.addEventListener('click', start);
  ui.flip.addEventListener('click', () => { facing = facing === 'user' ? 'environment' : 'user'; start(); });
  ui.shutter.addEventListener('click', async () => {
    if (!stream || !ui.video.videoWidth) return;
    ui.shutter.disabled = true;
    try { const f = await grab(ui.video); close(); onPhoto(f); } catch { fail(); }
  });
  // leaving the app frees the camera; coming back opens it again
  document.addEventListener('visibilitychange', () => {
    if (ui.page.hidden) return;
    if (document.hidden) stop(); else if (!stream) start();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !ui.page.hidden) close(); });
  return { open, close };
}
