const previewUrl = process.argv[2];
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(7000);

async function evalJs(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true }, sessionId);
  return r.result && r.result.result ? r.result.result.value : null;
}
async function canvasHash() {
  return evalJs(`(function(){
    var f=document.querySelector('iframe'); if(!f||!f.contentDocument) return 'noframe';
    var c=f.contentDocument.querySelector('canvas'); if(!c) return 'nocanvas';
    var d=c.toDataURL('image/png');
    var h=0; for (var i=0;i<d.length;i+=97) h=(h*31+d.charCodeAt(i))>>>0;
    return h+':'+d.length;
  })()`);
}
async function tap(x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }, sessionId);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }, sessionId);
}

console.log('elementFromPoint(190,456):', await evalJs(`(function(){var e=document.elementFromPoint(190,456); return e? e.tagName+'.'+e.className : 'null';})()`));
console.log('hash before:', await canvasHash());
for (const [x, y] of [[190, 456], [195, 360], [195, 300], [190, 500]]) {
  await tap(x, y);
  await sleep(700);
  console.log('tap(' + x + ',' + y + ') -> hash:', await canvasHash());
}
await send('Target.closeTarget', { targetId });
ws.close();
process.exit(0);
