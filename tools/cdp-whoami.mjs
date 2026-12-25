// 抓《我是谁》的画布：首屏 → 点选项 → 揭示 → 结算
const previewUrl = process.argv[2];
const outDir = process.argv[3] || '.';
const frag = previewUrl.split('#')[1] || '';
const cliParam = decodeURIComponent((frag.split('&')[0] || '').replace(/^cli=/, ''));
const siteOrigin = previewUrl.split('#')[0].replace(/\/$/, '');
const zipRes = await fetch(cliParam + 'package.zip', { headers: { Origin: siteOrigin, Referer: siteOrigin + '/' } });
if (!zipRes.ok) { console.error('zip fetch failed', zipRes.status); process.exit(1); }
const zipBuf = Buffer.from(await zipRes.arrayBuffer());
console.log('zip bytes:', zipBuf.length, 'site:', siteOrigin);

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

async function grab(name) {
  const expr = `(function(){
    var f = document.querySelector('iframe');
    if (!f) return JSON.stringify({err:'no iframe'});
    var d = f.contentDocument;
    if (!d) return JSON.stringify({err:'no doc'});
    var c = d.querySelector('canvas');
    if (!c) return JSON.stringify({err:'no canvas'});
    return JSON.stringify({w:c.width,h:c.height,url:c.toDataURL('image/png')});
  })()`;
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true }, sessionId);
  const val = r.result && r.result.result && r.result.result.value;
  if (!val) { console.log(name, 'no value'); return; }
  const p = JSON.parse(val);
  if (p.err) { console.log(name, 'ERR', p.err); return; }
  fs.writeFileSync(outDir + '/' + name, Buffer.from(p.url.split(',')[1], 'base64'));
  console.log('canvas:', name, p.w + 'x' + p.h);
}
async function tap(x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }, sessionId);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }, sessionId);
}

await sleep(6000);
await grab('w1-first.png');

// 先点「开始挑战」（实测红色按钮中心 CSS 174,445）
await tap(174, 445);
await sleep(1200);
await grab('w2-question.png');

// 选项区：画面下半部分，四个按钮。逐个点，覆盖正确/错误两种路径
for (let i = 0; i < 6; i++) {
  await tap(195, 480 + (i % 4) * 90);
  await sleep(900);
  if (i === 1) await grab('w3-answer.png');
}
await grab('w4-mid.png');
await sleep(4000);
await grab('w5-late.png');

await send('Target.closeTarget', { targetId });
ws.close();
process.exit(0);
