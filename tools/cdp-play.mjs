// 绕过 CLI 预览服务器的 Origin 缺陷，并模拟一整局：开始 → 放箭 → 结算
const previewUrl = process.argv[2];
const outDir = process.argv[3] || '.';
if (!previewUrl) { console.error('usage: node cdp-play.mjs <preview-url> <outDir>'); process.exit(1); }

const frag = previewUrl.split('#')[1] || '';
const cliParam = decodeURIComponent((frag.split('&')[0] || '').replace(/^cli=/, ''));
const siteOrigin = 'http://127.0.0.1:8784';
const zipRes = await fetch(cliParam + 'package.zip', { headers: { Origin: siteOrigin, Referer: siteOrigin + '/' } });
if (!zipRes.ok) { console.error('fetch zip failed:', zipRes.status); process.exit(1); }
const zipBuf = Buffer.from(await zipRes.arrayBuffer());
console.log('zip bytes:', zipBuf.length);

const version = await (await fetch('http://127.0.0.1:9222/json/version')).json();
const ws = new WebSocket(version.webSocketDebuggerUrl);
let nextId = 0;
const pending = new Map();
const events = [];
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  else if (msg.method) events.push(msg);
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
  if (!p.request.url.includes('package.zip')) {
    await send('Fetch.continueRequest', { requestId: p.requestId }, sessionId);
    return;
  }
  await send('Fetch.fulfillRequest', {
    requestId: p.requestId,
    responseCode: 200,
    responseHeaders: [
      { name: 'Content-Type', value: 'application/zip' },
      { name: 'Access-Control-Allow-Origin', value: siteOrigin },
      { name: 'Cache-Control', value: 'no-store' },
    ],
    body: zipBuf.toString('base64'),
  }, sessionId);
});

await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] }, sessionId);
await send('Network.enable', {}, sessionId);
await send('Runtime.enable', {}, sessionId);
await send('Page.enable', {}, sessionId);
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sessionId);
await send('Page.navigate', { url: previewUrl }, sessionId);

const fs = await import('node:fs');
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' }, sessionId);
  if (r.result && r.result.data) {
    const p = outDir + '/' + name;
    fs.writeFileSync(p, Buffer.from(r.result.data, 'base64'));
    console.log('shot:', p);
  }
}
async function tap(x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }, sessionId);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }, sessionId);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await sleep(6000);
await shot('01-ready.png');

// 开始按钮：实测红色按钮中心在 CSS (176, 420)，多试几个点防止安全区差异
for (const [bx, by] of [[176, 420], [176, 440], [176, 400], [195, 430]]) {
  await tap(bx, by);
  await sleep(300);
}
await sleep(1000);
await shot('02-start.png');

// 连点放箭，覆盖场上不同位置
for (let i = 0; i < 26; i++) {
  const x = 60 + Math.random() * 270;
  const y = 150 + Math.random() * 380;
  await tap(x, y);
  await sleep(220);
}
await shot('03-playing.png');

// 等这一局结束（10 秒）
await sleep(9000);
await shot('04-over.png');

const errs = events.filter((e) => e.sessionId === sessionId && e.method === 'Runtime.exceptionThrown');
console.log('exceptions:', errs.length);
for (const e of errs.slice(0, 5)) {
  const d = e.params.exceptionDetails || {};
  console.log('  ', (d.exception && d.exception.description) || d.text);
}
await send('Target.closeTarget', { targetId });
ws.close();
process.exit(0);
