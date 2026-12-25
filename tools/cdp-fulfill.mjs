// 绕过 CLI 预览服务器的 Origin 缺陷：拦截 package.zip 请求，用带 ACAO 的响应直接满足
const previewUrl = process.argv[2];
const shotPath = process.argv[3] || 'shot.png';
if (!previewUrl) { console.error('usage: node cdp-fulfill.mjs <preview-url> [shot.png]'); process.exit(1); }

// 从 fragment 里解出会话基址
const frag = previewUrl.split('#')[1] || '';
const cliParam = decodeURIComponent((frag.split('&')[0] || '').replace(/^cli=/, ''));
const siteOrigin = 'http://127.0.0.1:8784';
const zipUrl = cliParam + 'package.zip';
console.log('zip url:', zipUrl);

const zipRes = await fetch(zipUrl, { headers: { Origin: siteOrigin, Referer: siteOrigin + '/' } });
if (!zipRes.ok) { console.error('fetch zip failed:', zipRes.status); process.exit(1); }
const zipBuf = Buffer.from(await zipRes.arrayBuffer());
console.log('zip bytes:', zipBuf.length, 'magic:', zipBuf.subarray(0, 4).toString('hex'));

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

let fulfilled = 0;
ws.addEventListener('message', async (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.sessionId !== sessionId || msg.method !== 'Fetch.requestPaused') return;
  const p = msg.params;
  if (!p.request.url.includes('package.zip')) {
    await send('Fetch.continueRequest', { requestId: p.requestId }, sessionId);
    return;
  }
  fulfilled++;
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

await new Promise((r) => setTimeout(r, 18000));

const shot = await send('Page.captureScreenshot', { format: 'png' }, sessionId);
if (shot.result && shot.result.data) {
  const fs = await import('node:fs');
  fs.writeFileSync(shotPath, Buffer.from(shot.result.data, 'base64'));
  console.log('screenshot:', shotPath);
}

console.log('fulfilled package.zip requests:', fulfilled);
for (const e of events) {
  if (e.sessionId !== sessionId) continue;
  if (e.method === 'Runtime.consoleAPICalled') {
    const text = (e.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
    console.log('console[' + e.params.type + ']:', text.slice(0, 300));
  }
  if (e.method === 'Runtime.exceptionThrown') {
    const d = e.params.exceptionDetails || {};
    console.log('exception:', (d.exception && d.exception.description) || d.text);
  }
  if (e.method === 'Network.loadingFailed') {
    console.log('net failed:', e.params.errorText);
  }
}
await send('Target.closeTarget', { targetId });
ws.close();
process.exit(0);
