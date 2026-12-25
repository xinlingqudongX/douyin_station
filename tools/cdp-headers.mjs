const url = process.argv[2];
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
const created = await send('Target.createTarget', { url });
const targetId = created.result.targetId;
const attached = await send('Target.attachToTarget', { targetId, flatten: true });
const sessionId = attached.result.sessionId;
await send('Network.enable', { maxResourceBufferSize: 10 * 1024 * 1024 }, sessionId);
await send('Runtime.enable', {}, sessionId);
await new Promise((r) => setTimeout(r, 15000));

for (const e of events) {
  if (e.sessionId !== sessionId) continue;
  if (e.method === 'Network.requestWillBeSent' && e.params.request.url.includes('package.zip')) {
    console.log('=== REQUEST ===');
    console.log(e.params.request.method, e.params.request.url);
    console.log(JSON.stringify(e.params.request.headers, null, 2));
  }
  if (e.method === 'Network.responseReceived' && e.params.response.url.includes('package.zip')) {
    console.log('=== RESPONSE ===');
    console.log('status', e.params.response.status);
    console.log(JSON.stringify(e.params.response.headers, null, 2));
  }
  if (e.method === 'Network.loadingFailed' && (e.params.requestId)) {
    console.log('=== FAILED ===', JSON.stringify(e.params));
  }
}
await send('Target.closeTarget', { targetId });
ws.close();
process.exit(0);
