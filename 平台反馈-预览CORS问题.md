# 反馈：`preview` 本地模拟器在 Windows 上无法加载互动内容包（CORS / Origin 缺失）

## 一、问题概述

在 Windows 上执行 `douyin-interact-bridge-cli preview <工程目录>` 后，模拟器页面能打开，但始终无法加载互动内容包，报以下两种错误之一：

- `invalid zip data（最后进度：解压 ZIP）`
- `无法读取 CLI 准备的互动内容包。请确认预览命令仍在运行，并在浏览器提示时允许访问本机。（最后进度：下载互动内容包）`

**该问题与互动内容工程本身无关**：用 CLI 自带的参考模板复现，报错完全一致。

## 二、环境

| 项 | 值 |
|---|---|
| 操作系统 | Windows 10/11（Windows NT 10.0; Win64; x64） |
| CLI 版本 | `douyin-interact-bridge-cli` 1.2.1（release 渠道），1.2.0 同样复现 |
| 浏览器 | Google Chrome 159.0.8154.108；Microsoft Edge 159 同样复现 |
| 复现工程 | CLI 生成的 Canvas 2D 参考模板（`_template/ref`），非自定义工程 |

## 三、复现步骤

```powershell
# 1. 生成参考模板
douyin-interact-bridge-cli template ./ref --name 测试 --json

# 2. 校验
douyin-interact-bridge-cli check ./ref --json

# 3. 启动预览
douyin-interact-bridge-cli preview ./ref --no-open

# 4. 在浏览器打开 CLI 输出的「模拟器：」链接
```

**实际结果**：页面打开后约 200–700 ms 内报错，互动内容包加载失败，`report.errors` 非空，`started: false`。

**期望结果**：模拟器正常下载并解压互动内容包，进入 Feed 场景出画。

## 四、根因

预览会话服务器**只在请求携带 `Origin: http://127.0.0.1:8784` 时才返回 `package.zip`**，否则返回 404。而 Chrome / Edge 对该跨域 GET 请求**不发送 `Origin` 头**，于是服务器回 404，模拟器报下载/解压失败。

### 4.1 服务端行为（curl 对照）

同一个会话地址，三种请求头：

```text
=== A) 不带 Origin ===
HTTP/1.1 404 Not Found
Content-Type: text/plain; charset=utf-8
Content-Length: 19

=== B) Origin: http://127.0.0.1:8784 ===
HTTP/1.1 200 OK
Accept-Ranges: bytes
Access-Control-Allow-Origin: http://127.0.0.1:8784
Cache-Control: no-store
Content-Length: 182901
Content-Type: application/zip
Vary: Origin

=== C) Origin: null ===
HTTP/1.1 404 Not Found
Content-Type: text/plain; charset=utf-8
Content-Length: 19
```

结论：`Origin` 缺失或不为模拟器站点源时，服务端直接 404，且不返回任何 CORS 头。

### 4.2 浏览器实际请求（Chrome DevTools Protocol 抓包）

通过 `--remote-debugging-port=9222` 抓 `Network.requestWillBeSent`：

```json
GET http://127.0.0.1:51554/__sim/session/<session-id>/package.zip
{
  "sec-ch-ua-platform": "\"Windows\"",
  "Referer": "http://127.0.0.1:8784/",
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36",
  "sec-ch-ua": "\"Google Chrome\";v=\"159\", \"Not/A)Brand\";v=\"8\", \"Chromium\";v=\"159\"",
  "sec-ch-ua-mobile": "?0"
}
```

请求头中**没有 `Origin`**。

对应的失败事件：

```json
{
  "errorText": "net::ERR_FAILED",
  "type": "Fetch",
  "corsErrorStatus": { "corsError": "MissingAllowOriginHeader", "failedParameter": "" }
}
```

浏览器控制台：

```text
Access to fetch at 'http://127.0.0.1:51554/__sim/session/<session-id>/package.zip'
from origin 'http://127.0.0.1:8784' has been blocked by CORS policy:
No 'Access-Control-Allow-Origin' header is present on the requested resource.
```

## 五、排除项（证明不是工程或 ZIP 的问题）

| 检查 | 结果 |
|---|---|
| `check --json` | `ok: true`，`errors: []` |
| `pack` 产出的 ZIP | 17 个条目，`PK\x03\x04`，.NET `ZipFile.OpenRead` 正常打开 |
| 服务端返回的 ZIP | `Content-Type: application/zip`，无 `Content-Encoding`，原始字节 magic `50 4B 03 04` |
| ZIP 结构 | EOCD 位于 `cd_offset + cd_size`（181783 + 1096 = 182879），无 ZIP64，deflate，17 条目 |
| fflate（模拟器所用库）在 Node 中解同一份 ZIP | `unzipSync` 成功，解出 17 个条目 |
| 参考模板对照 | 同样报错，与工程内容无关 |
| 换浏览器 | Edge 159 同样失败 |
| 退出第三方下载工具（迅雷）后 | 仍然失败，排除下载劫持 |

## 六、影响

1. **Windows 上完全无法使用本地模拟器预览**，包括 CLI 自带的参考模板。
2. 由于预览不可用，**无法完成 Skill 要求的「完整无头自检」前置验收**（无头自检本身还另有 macOS/Linux 限制）。
3. 开发者只能绕过本地模拟器，直接上传后走真机扫码预览，调试成本显著上升。

## 七、建议修复方向

任选其一即可：

1. **服务端**：预览会话服务器对 `package.zip` 等静态资源，在 `Origin` 缺失或非预期值时不要直接 404；至少对模拟器站点源（`http://127.0.0.1:<site-port>`）无条件返回 `Access-Control-Allow-Origin`。
2. **模拟器页面**：改用会携带 `Origin` 的请求方式（例如 `XMLHttpRequest` 或显式 `mode: 'cors'`），或改为同源代理路径（由 8784 站点代理到会话服务器），避免跨端口请求。
3. **文档**：若该限制是有意的，请在 Skill 与 CLI 帮助中明确说明 Windows 上 `preview` 的可用性与替代方案。

## 八、附：一个次要问题

`version --json` 返回的 `latest` 字段与自动更新结果不一致：

```json
{ "version": "1.2.1", "latest": "1.2.0" }
```

CLI 启动日志：

```text
auto-update: local build is newer than latest, no downgrade local=1.2.1 latest=1.2.0
```

实际已自动升级到 1.2.1，但 `version` 仍把 `latest` 报为 1.2.0，`upgrade --check` 也返回 `update_available: false`。建议核对版本元数据的更新时机。

---

**采集时间**：2026-12-22（Asia/Shanghai）
**采集方式**：CLI 1.2.1 + Chrome 159（CDP `--remote-debugging-port=9222`）+ curl 对照
