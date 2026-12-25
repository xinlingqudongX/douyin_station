// 用 CDP 打开预览页，抓取网络、控制台和 package.zip 的实际响应体
const url = process.argv[2];
if (!url) { console.error('usage: node cdp-capture.mjs <preview-url>'); process.exit(1); }

const version = await (await fetch('http://127.0.0.1:9222/json/version')).json();
const ws = new WebSocket(version.webSocketDebuggerUrl);
let nextId = 0;
const pending = new Map();
const events = [];

ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  } else if (msg.method) {
    events.push(msg);
  }
});
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve);
  ws.addEventListener('error', reject);
});

function send(method, params = {}, sessionId) {
  return new Promise((resolve) => {
    const id = ++nextId;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
}

const created = await send('Target.createTarget', { url });
const targetId = created.result.targetId;
const attached = await send('Target.attachToTarget', { targetId, flatten: true });
const sessionId = attached.result.sessionId;

await send('Network.enable', { maxResourceBufferSize: 10 * 1024 * 1024, maxTotalBufferSize: 50 * 1024 * 1024 }, sessionId);
await send('Runtime.enable', {}, sessionId);
await send('Log.enable', {}, sessionId);
await send('Page.enable', {}, sessionId);

await new Promise((r) => setTimeout(r, 25000));

const requests = new Map();
const consoleLines = [];
const exceptions = [];
const logEntries = [];
const failed = [];

for (const e of events) {
  if (e.sessionId !== sessionId) continue;
  const p = e.params || {};
  switch (e.method) {
    case 'Network.requestWillBeSent':
      requests.set(p.requestId, { url: p.request.url, method: p.request.method });
      break;
    case 'Network.responseReceived': {
      const r = requests.get(p.requestId) || {};
      r.status = p.response.status;
      r.mime = p.response.mimeType;
      r.encoded = p.response.encodedDataLength;
      requests.set(p.requestId, r);
      break;
    }
    case 'Network.loadingFinished':
      requests.get(p.requestId) && (requests.get(p.requestId).finished = true);
      break;
    case 'Network.loadingFailed':
      failed.push({ url: (requests.get(p.requestId) || {}).url, error: p.errorText, canceled: p.canceled });
      break;
    case 'Runtime.consoleAPICalled':
      consoleLines.push(p.type + ': ' + (p.args || []).map(a => a.value ?? a.description ?? a.type).join(' '));
      break;
    case 'Runtime.exceptionThrown':
      exceptions.push((p.exceptionDetails && (p.exceptionDetails.exception?.description || p.exceptionDetails.text)) || 'unknown');
      break;
    case 'Log.entryAdded':
      logEntries.push(p.entry.level + ': ' + p.entry.text);
      break;
  }
}

console.log('=== 网络请求（本地会话） ===');
for (const [id, r] of requests) {
  if (!r.url || !r.url.includes('__sim/session')) continue;
  console.log(`${r.status ?? '-'} ${r.mime ?? ''} ${r.encoded ?? ''}B ${r.url}`);
  if (r.url.endsWith('package.zip') && r.finished) {
    const body = await send('Network.getResponseBody', { requestId: id }, sessionId);
    if (body.result && body.result.body) {
      const buf = Buffer.from(body.result.body, body.result.base64Encoded ? 'base64' : 'utf8');
      console.log(`   package.zip body: ${buf.length} bytes, magic=${buf.subarray(0, 4).toString('hex')}`);
    } else {
      console.log('   package.zip body: ' + JSON.stringify(body).slice(0, 300));
    }
  }
}
console.log('=== 失败请求 ===');
for (const f of failed) console.log(JSON.stringify(f));
console.log('=== 控制台 ===');
for (const c of consoleLines.slice(-40)) console.log(c);
console.log('=== 异常 ===');
for (const x of exceptions.slice(-20)) console.log(x);
console.log('=== 日志 ===');
for (const l of logEntries.slice(-30)) console.log(l);

await send('Target.closeTarget', { targetId });
ws.close();
process.exit(0);
