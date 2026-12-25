# 橘猫求喂粮 · 抖音小站单页

一只戴圆框眼镜、眼睛带科幻发光的橘猫，会自己换表情；饥饿条涨满它就走了。
投喂 8 次猫粮把它喂饱，结算后可以直接再来一局。

## 玩法

- 三态闭环：`ready`（开始卡片）→ `playing`（投喂）→ `over`（结算）
- 猫粮 8 份，每次投喂消耗 1 份，饥饿值立即下降
- 饥饿值随时间上涨，超过 70% 猫开始讨饭，满 100% 停留约 2.4 秒后生气离开
- 投喂 8 次即胜利，结算页显示本局次数与历史最多
- 点「逗一逗」或直接点猫，会随机切换惊讶 / 喜欢 / 生气 / 开心
- 右上角静音开关，音效全部用 Web Audio 合成，无外部音频文件

## 表情与动作

| 帧 | 文件 | 表情 / 动作 |
| --- | --- | --- |
| 01 | `01-idle` | 待机，站立，尾巴绕身 |
| 02 | `02-blink` | 眨眼，眯眼笑 |
| 03 | `03-beg` | 站立举爪求喂 |
| 04 | `04-hungry` | 坐着看向空碗，张嘴喵 |
| 05 | `05-eat` | 低头吃粮 |
| 06 | `06-happy` | 开心眯眼，飘爱心 |
| 07 | `07-angry` | 生气抱臂 |
| 08 | `08-sleepy` | 蜷缩睡觉，Zzz |
| 09 | `09-surprise` | 惊讶张手 |
| 10 | `10-love` | 爱心眼，手捂脸 |

## 文件

- `index.html`：单文件成品，零外链，图片以 base64 内嵌，可直接上传抖音小站
- `assets/cat-sprite.webp`：1800×720 精灵表，5 列 × 2 行，每格 360×360
- `assets/frames/*.webp`：10 张透明单帧
- `assets/cat-moods.gif`：表情循环预览
- `assets/contact-sheet.jpg`：10 帧总览
- `prompts.json`：生图提示词（基础设定 + 每个动作）
- `tools/gen_minimax_image.py`：单张生图（antd MaaS MiniMax 图像模型）
- `tools/gen_batch.py`：按编号批量生图
- `tools/build_assets.py`：去白底、统一缩放、拼精灵表
- `tools/build_page.py`：把精灵表内嵌进单文件 HTML
- `tools/qc_vision.py`：用视觉模型做图片质检
- `tools/test_cat_feed.py`：Playwright 真浏览器验收
- `shots/`：手机竖屏、窄屏、桌面、结算页截图

## 重新生成

```powershell
cd D:\project\douyin_station\cat-feed
python tools\gen_batch.py --ids "01,02,03" --workers 2
python tools\build_assets.py
python tools\build_page.py
```

模型走 `https://maas-api.antdigital.com/v1/images/generations`，模型 id
`minimax-h3-image-highspeed`，密钥从环境变量 `ANTD_API_KEY` 或
`~/.dsh/.credentials.yaml` 读取。

## 验收

- 静态校验：`validate_html.py` 通过，无外链、无弹窗、无自由文本输入、JS 语法正确
- 浏览器实测：`test_cat_feed.py` 全部通过
  - 390×844 / 320×568 / 1280×720 均无横向溢出
  - ready → playing → 投喂 8 次 → over → 再来一局 完整闭环
  - 10 秒内自动切换出多种表情
  - 全程无 console.error、无未捕获异常

## 上传抖音小站

`index.html` 已满足零外链单文件要求，可在抖音小站后台直接作为互动内容上传；
如需本地打包，可参考同仓库 `cat-balloon` 的 `openplay.json` 与
`.douyin-interact-bridge-cli` 结构。