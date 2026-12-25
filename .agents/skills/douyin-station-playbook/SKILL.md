---
name: douyin-station-playbook
version: 1.0.0
display_name: 抖音小站互动内容策划与运营
display_name_en: Douyin Station Interactive Content Playbook
description_zh: >
  抖音小站互动内容的选题、策划与运营方法论：把“能点着玩的互动网页”做成推荐流里真有人停下来玩的作品。
  含五大高表现方向（拟物解压 / 魔性挑战 / 趣味测试小工具 / 互动剧场 / 整理科普节庆）、拼积木式选题公式、
  找未做烂点子的四个渠道、动手前四问自查、配合 AI 从想法到发布的四步流程，以及发布后的短视频引流与活动参与要点。
  当用户要策划抖音小站作品、判断一个点子值不值得做、找选题灵感、写需求交给 AI 做互动页、或优化发布与引流时使用。
description_en: >
  Content strategy and operations playbook for Douyin Station (抖音小站) interactive web pages: how to turn a
  tappable web page into something people actually stop and play in the recommendation feed. Covers five
  high-performing niches (tactile ASMR, tricky challenges, quizzes and lightweight tools, interactive theater,
  organizing/science/festival props), a building-block idea formula, four channels for finding unspoiled ideas,
  a four-question pre-flight check, a four-step workflow for briefing AI agents, and post-publish short-video
  promotion plus campaign guidance. Use when planning a Douyin Station piece, judging whether an idea is worth
  building, sourcing topics, writing a brief for an AI agent, or improving publishing and traffic.
description: >
  抖音小站互动内容的选题、策划与运营方法论：把"能点着玩的互动网页"做成推荐流里真有人停下来玩的作品。
  含五大高表现方向（拟物解压 / 魔性挑战 / 趣味测试小工具 / 互动剧场 / 整理科普节庆）、拼积木式选题公式、
  找未做烂点子的四个渠道、动手前四问自查、配合 AI 从想法到发布的四步流程，以及发布后的短视频引流与活动参与要点。
  当用户要策划抖音小站作品、判断一个点子值不值得做、找选题灵感、写需求交给 AI 做互动页、或优化发布与引流时使用。
  不用于具体 HTML 实现（用 douyin-game-html / douyin-project-html）或 CLI 打包上传（用 douyin-interact-bridge-skill）。
---

# 抖音小站内容策划与运营

目标：产出一个**外层三秒抓住人、内层能留人一分钟**的互动作品，并配好引流。

## 核心模型：双层体验

抖音小站 = **外层试玩**（推荐流里直接上手，不用下载不跳转）+ **内层详情页**（点"进入详情"切全屏）。
选题、描述需求、验收，永远按这两层分工来想，不要把两层混成一个页面。

## 五条硬规律

1. **外层不是游戏海报。** 第一屏正中央直接是主体，不要开始菜单、不要"开始游戏"按钮。路人 0.5 秒把它当推广广告就划走了。
2. **三秒内必须给反馈。** 看到变形/擦除、听到脆响、感到震动，至少占一样；只靠"再点一下"撑不住。
3. **给外层按钮留空位。** 竖屏右侧有点赞/评论/头像一列，底部有标题文案。可点按钮别放右下角和最底端。
4. **一局 20–40 秒**，结尾给显眼的"再来一局 / 下一个"。
5. **详情页没有点赞键。** 用户玩完不一定退出来点红心，作品发出去必须自己配短视频引流。

## 标准流程

| 步骤 | 做什么 | 详细 |
| --- | --- | --- |
| 1 选题 | 从五大方向挑一个，用拼积木公式组合成具体点子 | [references/niches.md](references/niches.md) |
| 2 找点子 | 按四个渠道扫灵感，别只搜"小游戏" | [references/idea-sourcing.md](references/idea-sourcing.md) |
| 3 自查 | 动手前过四问，答不上来就回炉 | [references/idea-sourcing.md](references/idea-sourcing.md) |
| 4 描述需求 | 把外层/内层/留空/手感四件事讲清楚再交给 AI | [references/ai-workflow.md](references/ai-workflow.md) |
| 5 自测发布 | 手机实测 → 打包上传 → 配短视频与活动 | [references/publish-ops.md](references/publish-ops.md) |

## 需求描述模板（可直接复制给 AI）

```text
【外层推荐流】第一屏正中就是 <主体>，不要开始菜单。单指<动作>两下立刻出爽感。
  进入详情按钮上方放一行提示：点进去能玩到 <内层更爽的内容>。
【内层详情页】全屏后放 <图鉴收集 / 自由调色加料 / 震动开关 / 完整关卡或结局>。
【留空】右侧有点赞评论头像、底部有标题文案，按钮不要放右下角和最底端。
【手感与时长】按下 <怎么变形>，声音 <脆/软>，接手机震动；一局 20–40 秒，结尾留"再来一局"。
【素材】统一用 <免费可商用素材站> 的素材，音效用开源轻量代码音效库，不要外链。
```

## 发布前必查（踩过的坑）

- 审核通过后**目前无法修改或更新版本**，任何手感微调都要当新作品重发 → 本地必须测透。
- 需要用户抖音升级到较新版本；**鸿蒙系统和平板设备玩不了**。
- 外层划快了容易误触切走视频。
- 文案画面避开抽奖、强制点赞转发、站外二维码。
- 活动规则、入口、奖励额度会变，**参与前以官方最新入口为准**，不要照抄历史额度。

## 与其他 Skill 的分工

- 本 Skill：**做什么、为什么有人玩、怎么描述需求、怎么引流**。
- `douyin-game-html` / `douyin-project-html`：具体单页 HTML 的实现与验收。
- `douyin-interact-bridge-skill`：打包、校验、预览、上传投稿的 CLI 操作。