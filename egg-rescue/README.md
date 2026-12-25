# 拯救蛋仔 · 抖音小站互动内容

把《拯救猫猫》的「射爆气球救角色」玩法搬到蛋仔派对上：蛋仔被气球带上天，点一下放箭射爆气球，蛋仔掉回岛上就算救到。

- 赛道：蛋仔百万筑梦计划 · 赛道二（小游戏 / 学习工具 / 电子宠物）
- 形态：Canvas 2D 竖屏 720×1560，Feed + 详情页双场景
- 角色：蛋仔六小只（蛋小黄、蛋小粉、蛋小蓝、蛋小绿、蛋小黑、蛋小红），官方渲染图
- 图鉴文案：抖音百科世界书「角色档案」维度的官方词条（`danzai/世界书-六小只.md`）

## 玩法

| 项 | 数值 |
| --- | --- |
| 一局时长 | 10 秒 |
| 核心动作 | 点一下放箭，箭从右下角的弓射向点击位置 |
| 命中 | 气球爆开，挂在下面的蛋仔掉出来 |
| 计分 | 蛋仔掉出屏幕底部算救到，+1 只 |
| 金色气球 | 一次掉 2 只蛋仔 |
| 炸弹气球 | -2 秒，断连击 |
| 连击奖励 | 每 5 连击多送 1 只 |
| 难度 | 气球下落速度与生成密度随时间递增，后期特殊气球变多 |

### Feed（推荐流）

第一屏正中就是「蛋仔挂在气球下飘」，没有开始菜单。第一次点按立刻开局并出箭，三秒内必有「气球爆 + 蛋仔掉 + 震动」反馈。
进详情页用平台主按钮，画面底部留了一行「点进去能点亮 6 只蛋仔图鉴」的提示。

### 详情页

接着 Feed 这一局继续（同一个互动内容实例）。支持按住拖动瞄准，松手前随时改方向。
结算页显示本局只数、各品种统计、六小只图鉴（点亮的画彩色 + 名字，没点亮的画暗盘 + 问号）和最高纪录。

### 云存档

`dy.saveArchive` 存 `{ best, codex }`：最高分 + 点亮过的蛋仔。读档时逐项校验，坏数据直接忽略。

## 文件

```
egg-rescue/
├── index.html            入口，只挂 canvas
├── main.js               场景切换、安全区布局、首屏 Ready、生命周期
├── game.js               共享规则、数值、画法（Feed 和详情页共用）
├── codex.js              六小只图鉴数据 + 档案（最高分 / 点亮记录）
├── audio.js              包内 MP3 音效轮转播放
├── cloud-progress.js     云存档封装
├── safe-layout.js        安全区 / 避让区布局助手
├── layer-cache.js        离屏静态层缓存
├── pointer-coordinates.js 点按坐标换算
├── scenes/feed.js        Feed 场景（只用点按）
├── scenes/detail.js      详情页场景（可拖动瞄准）
├── assets/               蛋仔立绘 PNG、气球 / 箭 / 弓、音效 MP3
├── fonts/                随包中文字体
└── .dy/dy.d.ts           dy 能力声明
```

素材再生成脚本在仓库根 `tools/egg_build_assets.py`：

```powershell
python tools\egg_build_assets.py
```

它做三件事：把 `danzai/20260313六小只渲染图片` 里的官方渲染图裁边、缩到 360px 高、量化到 256 色导出 PNG；
从 `cat-balloon/assets` 复制气球 / 箭 / 弓精灵图；用 numpy + lameenc 离线合成「救到蛋仔」和「连击」音效。

世界书词条是调接口拉的，不是从抓包里抠的：

```powershell
python danzai\tools\fetch_worldbook.py tree        # 拉词条树，存 danzai/世界书-树.json
python danzai\tools\fetch_docs.py                  # 拉六小只正文，存 danzai/世界书-六小只.md
```

`fetch_worldbook.py` / `fetch_docs.py` 从 `danzai/世界书请求.md` 里解析出接口地址和请求头（含登录 cookie），
直接请求 `baike.douyin.com/webcast/ip/wiki/get_community_published_doc_tree` 和 `get_doc_page`。
词条正文在 `data.doc_page_module.body_module.doc_content.body_content_json`，是 blocks 结构，需要按 type 递归取文本。

## 为什么不用 webp

平台打包会剔除 `.webp`（`references/resources.md`），所以蛋仔立绘统一导出 PNG。
量化到 256 色后 6 张合计约 315 KB，比原图小一个数量级。

## 验收记录

| 项 | 结果 |
| --- | --- |
| `check --json` | 通过，0 error，产物 801 KB / 40 文件 |
| 无头自检 · 双 DPR 操作用例 | 通过（开始 → 连射 → 等结算 → 往返） |
| 无头自检 · 详情冷启动 | 通过 |
| 首屏就绪 | 78 ms |
| 运行错误 | 0 |

证据在仓库根 `egg-rescue-evidence/`（`accept/` 双 DPR 截图、`accept-detail/` 详情冷启动）。

### 已知限制

- 模拟器和抖音真机的能力尚未完全对齐，安全区、震动、音频和性能仍需真机验证。
- 图鉴点亮依赖云存档，首次进入时六只都是暗盘，需要实际救到才点亮。
- `perf.three-lifecycle-pause-no-resume` 是模板 `onLifecycleChange` 的静态扫描误报（回调里已调用 `invalidate()` 重启帧循环）。

## 本地预览

```powershell
douyin-interact-bridge-cli preview egg-rescue --scene feed --no-open
```

## 上传

```powershell
douyin-interact-bridge-cli upload egg-rescue --title "拯救蛋仔" --cover <封面.png> --json
```