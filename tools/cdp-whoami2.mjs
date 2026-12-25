const previewUrl = process.argv[2];
const outDir = process.argv[3] || '.';
const frag = previewUrl.split('#')[1] || '';
const cliParam = decodeURIComponent((frag.split('&')[0] || '').replace(/^cli=/, ''));
const siteOrigin = previewUrl.split('#')[0].replace(/\/$/, '');
const zipRes = await fetch(cliParam + 'package.zip', { headers: { Origin: siteOrigin, Referer: siteOrigin + '/' } });
const zipBuf = Buffer.from(await zipRes.arrayBuffer());
const version = await (await fetch('http://127.0.0.1:9222/json/version')).json();
const ws = new WebSocket(version.webSocketDebuggerUrl);
let nextId = 0;
const pending = new Map();
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
});
await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
function send(method, params = {}, sessionId) {
  return new Promise((resolve) => { const id = ++nextId; pending.set(id, resolve); ws.send(JSON.stringify({ id, method, params, sessionId })); });
}
const created = await send('Target.createTarget', { url: 'about:blank' });
const targetId = created.result.targetId;
const attached = await send('Target.attachToTarget', { targetId, flatten: true });
const sessionId = attached.result.sessionId;
ws.addEventListener('message', async (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.sessionId !== sessionId || msg.method !== 'Fetch.requestPaused') return;
  const p = msg.params;
  if (!p.request.url.includes('package.zip')) { await send('Fetch.continueRequest', { requestId: p.requestId }, sessionId); return; }
  await send('Fetch.fulfillRequest', {
    requestId: p.requestId, responseCode: 200,
    responseHeaders: [
      { name: 'Content-Type', value: 'application/zip' },
      { name: 'Access-Control-Allow-Origin', value: siteOrigin },
      { name: 'Cache-Control', value: 'no-store' },
    ],
    body: zipBuf.toString('base64'),
  }, sessionId);
});
await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] }, sessionId);
await send('Runtime.enable', {}, sessionId);
await send('Page.enable', {}, sessionId);
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sessionId);
await send('Page.navigate', { url: previewUrl }, sessionId);
const fs = await import('node:fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function grab(name) {
  const r = await send('Runtime.evaluate', {
    expression: `(function(){var f=document.querySelector('iframe');var c=f.contentDocument.querySelector('canvas');return c.toDataURL('image/png');})()`,
    returnByValue: true,
  }, sessionId);
  const url = r.result && r.result.result ? r.result.result.value : null;
  if (!url) { console.log(name, 'no canvas'); return; }
  fs.writeFileSync(outDir + '/' + name, Buffer.from(url.split(',')[1], 'base64'));
  console.log('shot:', name);
}
async function tap(x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }, sessionId);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }, sessionId);
}

await sleep(7000);
await grab('p1-ready.png');
await tap(190, 400);      // 开始挑战
await sleep(1000);
await grab('p2-question.png');
await tap(120, 430);      // 左上选项
await sleep(400);
await grab('p3-reveal.png');
await sleep(1200);
await grab('p4-next.png');
// 连续答题，尽快走到结算
for (let i = 0; i < 12; i++) {
  await tap(120 + (i % 2) * 150, 430 + (Math.floor(i / 2) % 2) * 200);
  await sleep(700);
}
await grab('p5-late.png');
await send('Target.closeTarget', { targetId });
ws.close();
process.exit(0);
