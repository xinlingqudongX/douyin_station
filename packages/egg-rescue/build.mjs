// 拯救蛋仔构建脚本：
//   1. esbuild 把 src/main.ts 打成单文件 dist/main.js（shared 内联，不产生 node_modules 依赖）
//   2. 拷贝 index.html / openplay.json / assets / fonts / SDK / .dy 到 dist
//   3. 产物目录 dist 才是 CLI check / preview / upload 的输入
import { build } from 'esbuild';
import { cp, mkdir, rm, readdir, copyFile, access } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(here, 'dist');
const shared = path.join(here, '..', 'shared');

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });

// 1) 打包 JS（shared 走 tsconfig paths，esbuild 直接内联）
//    detail 作为独立入口输出到 scenes/detail.js，openplay.json 才能找到它；
//    splitting 让两个入口共用的 shared 代码拆成公共 chunk，不重复打包
await build({
  entryPoints: {
    main: path.join(here, 'src', 'main.ts'),
    'scenes/detail': path.join(here, 'src', 'scenes', 'detail.ts'),
  },
  outdir: dist,
  bundle: true,
  splitting: true,
  format: 'esm',
  target: 'es2020',
  platform: 'browser',
  sourcemap: false,
  legalComments: 'none',
  tsconfig: path.join(here, 'tsconfig.json'),
  alias: {
    '@douyin-station/shared': path.join(shared, 'src', 'index.ts'),
  },
  logLevel: 'warning',
});

// 2) 拷贝静态资源
const copyJobs = [
  ['index.html', 'index.html'],
  ['openplay.json', 'openplay.json'],
  ['assets', 'assets'],
  ['fonts', 'fonts'],
  ['douyin-interact-bridge-sdk.js', 'douyin-interact-bridge-sdk.js'],
  ['.dy', '.dy'],
];
for (const [from, to] of copyJobs) {
  const src = path.join(here, from);
  if (!existsSync(src)) continue;
  await cp(src, path.join(dist, to), { recursive: true });
}

// 3) 公共素材从仓库根 assets/ 平铺进 dist/assets/（代码里仍写 assets/xxx，不用改路径）
const repoAssets = path.join(here, '..', '..', 'assets');
if (existsSync(repoAssets)) {
  const walk = async (dir, prefix) => {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        await walk(full, prefix + e.name + '/');
      } else if (e.name !== '.gitkeep') {
        // 平铺到 dist/assets/：代码里统一写 assets/xxx，不带子目录
        const target = path.join(dist, 'assets', e.name);
        // 作品自带的同名素材优先，公共素材只在缺失时补位
        try {
          await access(target);
          continue;
        } catch {
          /* 目标不存在，继续拷贝 */
        }
        await mkdir(path.dirname(target), { recursive: true });
        await copyFile(full, target);
      }
    }
  };
  await walk(repoAssets, '');
}

console.log('[egg-rescue] 构建完成 ->', path.relative(process.cwd(), dist));