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
const logs = [];
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  else if (msg.method === 'Runtime.consoleAPICalled') {
    logs.push(msg.params.type + ': ' + (msg.params.args || []).map(a => a.value ?? a.description ?? '').join(' '));
  }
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

const probe = `(function(){
  var out = {iframes: document.querySelectorAll('iframe').length, canvases: []};
  var all = document.querySelectorAll('canvas');
  for (var i=0;i<all.length;i++) out.canvases.push({where:'top', w:all[i].width, h:all[i].height});
  var f = document.querySelector('iframe');
  if (f && f.contentDocument) {
    var cs = f.contentDocument.querySelectorAll('canvas');
    for (var j=0;j<cs.length;j++) out.canvases.push({where:'iframe', w:cs[j].width, h:cs[j].height});
    out.iframeRect = (function(r){return {x:r.x,y:r.y,w:r.width,h:r.height};})(f.getBoundingClientRect());
  }
  return JSON.stringify(out);
})()`;
const r = await send('Runtime.evaluate', { expression: probe, returnByValue: true }, sessionId);
console.log('DOM:', r.result.result.value);
console.log('--- console ---');
for (const l of logs.slice(-25)) console.log(l);
await send('Target.closeTarget', { targetId });
ws.close();
process.exit(0);
