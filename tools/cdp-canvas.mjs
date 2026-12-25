// 取游戏 iframe 里的 canvas 本身，避开模拟器外壳
const previewUrl = process.argv[2];
const outDir = process.argv[3] || '.';
const frag = previewUrl.split('#')[1] || '';
const cliParam = decodeURIComponent((frag.split('&')[0] || '').replace(/^cli=/, ''));
// 预览站端口可能不是 8784（被占用时会换端口），从 URL 里取真实源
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
  if (!p.request.url.includes('package.zip')) {
    await send('Fetch.continueRequest', { requestId: p.requestId }, sessionId);
    return;
  }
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

async function grabCanvas(name) {
  const expr = `(function(){
    var f = document.querySelector('iframe');
    if (!f) return JSON.stringify({err:'no iframe'});
    var d = f.contentDocument;
    if (!d) return JSON.stringify({err:'no contentDocument'});
    var c = d.querySelector('canvas');
    if (!c) return JSON.stringify({err:'no canvas'});
    return JSON.stringify({w:c.width,h:c.height,url:c.toDataURL('image/png')});
  })()`;
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: false }, sessionId);
  const val = r.result && r.result.result && r.result.result.value;
  if (!val) { console.log(name, 'no value', JSON.stringify(r).slice(0, 300)); return; }
  const parsed = JSON.parse(val);
  if (parsed.err) { console.log(name, 'ERR', parsed.err); return; }
  const p = outDir + '/' + name;
  fs.writeFileSync(p, Buffer.from(parsed.url.split(',')[1], 'base64'));
  console.log('canvas:', p, parsed.w + 'x' + parsed.h);
}

async function tap(x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }, sessionId);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }, sessionId);
}

await sleep(6000);
await grabCanvas('c1-ready.png');
for (const [bx, by] of [[176, 420], [176, 440], [176, 400], [195, 430]]) { await tap(bx, by); await sleep(250); }
await sleep(800);
await grabCanvas('c2-start.png');
for (let i = 0; i < 30; i++) {
  await tap(50 + Math.random() * 290, 140 + Math.random() * 400);
  await sleep(180);
}
await grabCanvas('c3-playing.png');
await sleep(4000);
await grabCanvas('c4-late.png');
await send('Target.closeTarget', { targetId });
ws.close();
process.exit(0);
