# 星尘果冻 · 抖音小站上传说明

1. 成品包：`.douyin-interact-bridge-cli/uploads/douyin-interact-bridge-4187375766.zip`（376 KB，已含 22 个离线烘焙音效）
2. 已上传：task_id `7722107931854064411`，版本 `0.0.1`，标题「星尘果冻」，平台处理通过
3. 作品链接：https://creator.douyin.com/doubridge/?task_id=7722107931854064411
4. 真机预览：抖音 41.1.5+ 扫描 `preview-qr.png`（仅供本人预览，二维码 2026-12-24 前有效）
5. 投稿：在作品页确认标题封面后点发布；每个互动内容只能投稿一次，投稿后不能再换包
6. 重新上传：`douyin-interact-bridge-cli upload . --json`（改标题/封面时加 `--title`、`--cover`）
7. 工程结构：`index.html` + `main.ts` + `scenes/feed.ts` + `scenes/detail.ts` + `game.ts` + `platform.ts` + `audio.ts`
8. 音效烘焙：`python tools/make_sfx.py`（numpy + lameenc → 44.1 kHz 单声道 MP3，输出 `assets/sfx/`）
9. 封面生成：`python tools/make_cover.py`（900×1600，输出 `slime-pop-cover.png`）
10. 校验命令：`douyin-interact-bridge-cli check . --json`（当前 `ok: true`，0 错误）