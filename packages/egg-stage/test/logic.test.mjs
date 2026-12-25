// 《蛋仔主唱》节拍逻辑的 Node 回归测试。
// 用 esbuild 把 src/game.ts 打成一个可 import 的包（音频换成 no-op 桩），
// 直接在 Node 里驱动 tick/tap，验证 Phase 1 修的 5 个底座问题。
// 运行：node packages/egg-stage/test/logic.test.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';

const here = path.dirname(fileURLToPath(import.meta.url));
const pkg = path.join(here, '..');
const tmp = await mkdtemp(path.join(os.tmpdir(), 'egg-stage-logic-'));
const outfile = path.join(tmp, 'game.bundle.mjs');

await build({
  entryPoints: [path.join(pkg, 'src', 'game.ts')],
  outfile,
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  logLevel: 'warning',
  plugins: [
    {
      name: 'stub-audio',
      setup(b) {
        b.onResolve({ filter: /^\.\/audio$/ }, () => ({ path: 'audio-stub', namespace: 'stub' }));
        b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
          contents: [
            'export function play() {}',
            'export function stopAll() {}',
            'export function setMuted() {}',
            'export function isMuted() { return false; }',
          ].join('\n'),
        }));
      },
    },
  ],
});

const m = await import(pathToFileURL(outfile).href);
const { game, start, tap, tick, currentBeat, ROUND } = m;
const profile = {
  best: 0,
  record(n) {
    if (n > this.best) this.best = n;
  },
};

function advance(seconds, dt = 0.01) {
  let t = 0;
  while (t < seconds) {
    tick(dt, profile);
    t += dt;
  }
}

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log('  PASS ' + name);
}

// 1. 同一拍只能计分一次：命中后再连点，不再加分
check('同拍连点只计一次', () => {
  start();
  assert.equal(tap(profile), true, '起拍应命中');
  assert.equal(game.hits, 1);
  assert.equal(game.combo, 1);
  const points = game.points;
  advance(0.06); // 走完 45ms hitStop
  assert.equal(tap(profile), false, '同一拍第二下应被锁');
  assert.equal(game.hits, 1);
  assert.equal(game.points, points);
  // 同一拍里再点两次也不行
  advance(0.02);
  assert.equal(tap(profile), false);
  assert.equal(game.hits, 1);
});

// 2. 提前命中不会被跨拍结算清零连击
check('提前命中保住连击', () => {
  start();
  // 不点第 0 拍（start 后立即 tick 会先判 miss 0）；到第 1 拍前 0.05 拍点击
  while (game.beatPos < 0.94) tick(0.01, profile);
  assert.equal(tap(profile), true, '提前点在 GOOD 窗口内');
  assert.equal(game.combo, 1);
  const missesBefore = game.misses;
  advance(0.5); // 跨过第 1 拍的拍点与晚判窗口
  assert.equal(game.combo, 1, '跨拍后连击不应被清零');
  assert.equal(game.misses, missesBefore, '已命中的拍不应被算漏拍');
});

// 3. 不点才算漏拍：跨过晚判窗口后 misses +1、combo 清零
check('不点会判漏拍', () => {
  start();
  assert.equal(game.combo, 0);
  while (game.beatPos < 1.3) tick(0.01, profile);
  assert.ok(game.misses >= 1, '应已记至少一次漏拍');
  assert.equal(game.combo, 0);
});

// 4. 拍外乱点：不扣血、不计 emptyTaps、不结束
check('拍外乱点不计数也不扣血', () => {
  start();
  while (game.beatPos < 0.5) tick(0.01, profile); // 两拍正中间，δ≈0.31s，刚好超出 missWindow
  const hp = game.hp;
  for (let i = 0; i < 20; i++) tap(profile); // 靠墙连点，不推进时间
  assert.equal(game.emptyTaps, 0, '拍外乱点不计 emptyTaps');
  assert.equal(game.hp, hp, '拍外乱点不扣血');
  assert.equal(game.state, 'play');
});

// 5. 重开清空特效池与全部节拍字段
check('重开清空特效与节拍状态', () => {
  start();
  tap(profile);
  advance(0.02);
  assert.ok(game.effects.length > 0, '命中后应有粒子');
  advance(0.1);
  start();
  assert.equal(game.effects.length, 0, '重开后特效应清空');
  assert.equal(game.beatPos, 0);
  assert.equal(game.judgedBeat, -1);
  assert.equal(game.checkedBeat, -1);
  assert.equal(game.hits, 0);
  assert.equal(game.points, 0);
  assert.equal(game.combo, 0);
  assert.equal(game.hp, 100);
});

// 6. 节拍相位连续、不随 BPM 插值跳变
check('节拍相位连续递增', () => {
  start();
  let prev = game.beatPos;
  let maxStep = 0;
  for (let i = 0; i < 4520 && game.state === 'play'; i++) {
    tick(0.01, profile);
    const step = game.beatPos - prev;
    assert.ok(step > 0, '相位应单调递增');
    maxStep = Math.max(maxStep, step);
    prev = game.beatPos;
  }
  // 最快 140BPM 时每 10ms 拍约 0.0233 拍；允许少量插值波动
  assert.ok(maxStep < 0.03, '单步相位增量不应跳变，max=' + maxStep);
  assert.equal(game.state, 'over', '45 秒后应结算');
});

// 7. 整局自动 Perfect 通关：全部拍都点上 → 0 漏拍、连击 = 命中数
check('整局自动跟拍：0 漏拍、满连击', () => {
  start();
  assert.equal(tap(profile), true, '起拍命中');
  let lastTap = 0;
  let guard = 0;
  while (game.state === 'play' && guard++ < 200000) {
    tick(0.005, profile);
    if (game.state !== 'play') break;
    const k = Math.round(game.beatPos);
    if (k > lastTap && Math.abs(game.beatPos - k) < 0.035) {
      if (tap(profile)) lastTap = k;
    }
  }
  assert.equal(game.state, 'over', '45 秒应结算');
  assert.equal(game.misses, 0, '自动跟拍不应漏拍，实际 misses=' + game.misses);
  assert.equal(game.hits, game.maxCombo, '连击应等于命中数');
  assert.ok(game.hits >= 70, '整局拍数应不少于 70，实际 ' + game.hits);
  assert.ok(game.hp <= 100 && game.hp > 0);
});

// 8. 45 秒倒计时不被顿帧拉长
check('倒计时不被 hitStop 拉长', () => {
  start();
  let t = 0;
  const dt = 0.05;
  while (game.state === 'play' && t < 60) {
    tick(dt, profile);
    if (game.state === 'play') t += dt;
    // 中间做一次命中制造 hitStop
    if (t > 0.5 && game.hits === 0) tap(profile);
  }
  assert.equal(game.state, 'over');
  assert.ok(t <= 45.3, '实测总时长 ' + t + 's，不应明显超过 45s');
});

// 9. 难度表不再有死配置
check('难度表只保留 BPM', () => {
  const b = currentBeat();
  assert.ok(b.bpm >= 96 && b.bpm <= 140);
  assert.equal(b.taps, undefined);
  assert.equal(b.offbeat, undefined);
  assert.ok(Math.abs(b.period - 60 / b.bpm) < 1e-9);
});

// 10. Phase 2：顿帧只给 PERFECT（20ms），GOOD 不顿帧
check('顿帧只给 PERFECT', () => {
  start();
  assert.equal(tap(profile), true);
  assert.equal(game.perfects, 1);
  assert.equal(game.hitStop, 0.02, 'PERFECT 应触发 20ms 顿帧');

  start();
  while (game.beatPos < 0.85) tick(0.01, profile); // 偏早约 0.09s → GOOD 窗
  assert.equal(tap(profile), true, 'GOOD 窗应命中');
  assert.equal(game.perfects, 0);
  assert.equal(game.hits, 1);
  assert.equal(game.hitStop, 0, 'GOOD 不触发顿帧');
});

// 11. Phase 2：飘字走 ease-out 曲线（前快后慢），不再是匀速
check('飘字 ease-out 上飘', () => {
  start();
  tap(profile);
  const popup = game.effects.find((e) => e.kind === 'text');
  assert.ok(popup, '命中应生成飘字');
  assert.equal(popup.y0, popup.y, '飘字记录起点');
  advance(0.06);
  const afterHitStop = popup.y;
  assert.ok(afterHitStop < popup.y0, '飘字应向上飘');
  // 走完 80% 生命周期：位移应已超过匀速的 80%（ease-out：1-(1-.8)^3 = .992）
  advance(0.5);
  const moved = popup.y0 - popup.y;
  assert.ok(moved > 0.9 * 96, 'ease-out 应大部分位移在前段完成，实际位移 ' + moved.toFixed(1));
});

await rm(tmp, { recursive: true, force: true });
console.log(`\n${passed} 项逻辑断言全部通过`);
