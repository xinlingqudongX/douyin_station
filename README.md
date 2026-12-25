# douyin_station

抖音小站互动内容工作区。蛋仔派对 × 抖音小站「百万筑梦计划」参赛作品，以及若干存量作品。

## 架构

pnpm workspace + TypeScript + esbuild 内联打包。

```
douyin_station/
├── packages/
│   ├── shared/                    公共模块（不发布，构建时内联进各作品）
│   │   └── src/
│   │       ├── audio.ts           音效轮转 / 静音开关 / 首手势解锁
│   │       ├── cloud-progress.ts  云存档（节流保存 + 指数退避重试）
│   │       ├── safe-layout.ts     安全区 / 避让区布局
│   │       ├── layer-cache.ts     离屏静态层缓存
│   │       ├── pointer-coordinates.ts  点按坐标换算
│   │       └── dy.d.ts            dy 能力声明
│   ├── egg-rescue/                拯救蛋仔（射气球救蛋仔）
│   └── egg-stage/                 蛋仔主唱（按节拍点击）
├── assets/                        公共素材（多作品共用）
│   ├── common/fonts/              中文字体
│   ├── common/audio/              通用音效
│   ├── eggs/characters/           蛋仔六小只立绘
│   ├── eggs/voice/                蛋仔官方语音
│   ├── cats/                      猫角色
│   └── stage/                     舞台元素
├── danzai/                        蛋仔素材整理 + 世界书文档 + 工具脚本
├── tools/                         素材生成 / 音频转换 / 校验脚本
├── egg-rescue/                    迁移前的原始工程（保留作参照）
├── egg-stage/                     同上
└── cat-feed/ cat-balloon/ ...     存量作品
```

**为什么用 esbuild 内联而不是 workspace 依赖**：抖音小站 CLI 的 check 直接读工程目录的文件，不处理 node_modules。所以 @douyin-station/shared 由 esbuild 在构建时内联进产物，运行时零依赖。

## 快速开始

```powershell
pnpm install

# 构建 + 校验
pnpm --filter egg-rescue build
douyin-interact-bridge-cli check packages/egg-rescue/dist --json

pnpm --filter egg-stage build
douyin-interact-bridge-cli check packages/egg-stage/dist --json

# 本地预览
douyin-interact-bridge-cli preview packages/egg-rescue/dist --scene feed --no-open

# 无头自检（双 DPR + 详情冷启动）
douyin-interact-bridge-cli preview packages/egg-rescue/dist --selftest-browser auto --actions <用例.json> --dpr both
```

## 新增作品

```powershell
# 1. 建目录
mkdir packages/my-game/src/scenes

# 2. 复制 package.json / tsconfig.json / build.mjs（改名字）
cp packages/egg-stage/package.json packages/my-game/
cp packages/egg-stage/tsconfig.json packages/my-game/
cp packages/egg-stage/build.mjs packages/my-game/

# 3. 写 src/main.ts、src/game.ts、src/scenes/*.ts
#    公共能力从 @douyin-station/shared 导入

# 4. 独有素材放 packages/my-game/assets/
#    多作品共用的放 assets/ 对应分类

# 5. 构建 + 校验
pnpm --filter my-game build
douyin-interact-bridge-cli check packages/my-game/dist --json
```

## 素材归置规则

| 素材 | 放哪 |
| --- | --- |
| 两个以上作品会用到 | assets/ 对应分类（common / eggs / cats / stage） |
| 只有一个作品用 | packages/<作品>/assets/ |
| 官方 IP 素材（蛋仔、猫） | assets/eggs/、assets/cats/ |
| 构建时 | 公共素材自动平铺进 dist/assets/，作品自带的同名素材优先 |

构建脚本会把 assets/ 下的公共素材平铺进 dist/assets/，所以代码里统一写 assets/xxx，不用改路径。

## 作品状态

| 作品 | 玩法 | 赛道 | 状态 |
| --- | --- | --- | --- |
| egg-rescue 拯救蛋仔 | 点按射爆气球救蛋仔 | 赛道二 | v0.0.6 已上传，真机调试中 |
| egg-stage 蛋仔主唱 | 按节拍频率点击，蛋仔主唱 + 机械猫打拍子 | 赛道二 | v0.0.4 已上传，真机调试中 |
| cat-feed 橘猫求喂粮 | 投喂 + 表情变化 | — | 存量 |
| cat-balloon 拯救猫猫 | 射气球救猫 | — | 存量 |

## 合规要点

- 蛋仔 IP 主体内容占有效时长 >50%，且是关键角色而非挂件
- 官方素材必须做包边 / 修订 / 二创
- 形象不出现大面积恶搞魔改
- 赛道二话题：#蛋仔百宝箱 #蛋仔派对 #蛋仔百万筑梦计划
- 同一作品只能投一条赛道，单账号单阶段最多 5 条

完整规则见 蛋仔派对_抖音小站百万筑梦计划/。