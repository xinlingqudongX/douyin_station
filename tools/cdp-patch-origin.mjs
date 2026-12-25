// 用 CDP Fetch 域拦截 package.zip 请求，补上 Origin 头后再放行
const url = process.argv[2];
const siteOrigin = process.argv[3] || 'http://127.0.0.1:8784';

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

let patched = 0;
ws.addEventListener('message', async (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.sessionId !== sessionId || msg.method !== 'Fetch.requestPaused') return;
  const p = msg.params;
  if (p.request.url.includes('package.zip')) {
    patched++;
    const headers = Object.entries(p.request.headers || {}).map(([name, value]) => ({ name, value }));
    headers.push({ name: 'Origin', value: siteOrigin });
    headers.push({ name: 'Referer', value: siteOrigin + '/' });
    await send('Fetch.continueRequest', { requestId: p.requestId, headers }, sessionId);
  } else {
    await send('Fetch.continueRequest', { requestId: p.requestId }, sessionId);
  }
});

await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] }, sessionId);
await send('Network.enable', {}, sessionId);
await send('Runtime.enable', {}, sessionId);
await send('Page.navigate', { url }, sessionId);

await new Promise((r) => setTimeout(r, 30000));

console.log('patched package.zip requests:', patched);
for (const e of events) {
  if (e.sessionId !== sessionId) continue;
  if (e.method === 'Network.responseReceived' && e.params.response.url.includes('package.zip')) {
    console.log('package.zip status:', e.params.response.status);
  }
  if (e.method === 'Network.loadingFailed') {
    console.log('failed:', e.params.errorText, e.params.corsErrorStatus ? JSON.stringify(e.params.corsErrorStatus) : '');
  }
  if (e.method === 'Runtime.consoleAPICalled') {
    console.log('console:', e.params.type, (e.params.args || []).map(a => a.value ?? a.description ?? '').join(' ').slice(0, 300));
  }
}
await send('Target.closeTarget', { targetId });
ws.close();
process.exit(0);
