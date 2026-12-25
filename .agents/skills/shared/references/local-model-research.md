# 本地小模型长代码生成：调研结论与设计依据

检索日期：2026-12-23。下面的结论是用于解释本 Skill 为什么改成“JSON 规格 → 已验证模板”，不是让小模型自由写整份 HTML。

## 1. 重复/复读：采样层有专门解法，但只解决采样问题

- llama.cpp 已内置 **DRY（Don't Repeat Yourself）** 相关参数：`dry_multiplier`、`dry_base`、`dry_allowed_length`、`dry_penalty_last_n`、`dry_sequence_breaker`；同时提供 `repeat_penalty` / `presence_penalty` / `frequency_penalty` 等传统惩罚项。参数说明见 [llama.cpp server README](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md)。
- DRY 论文（arXiv:2608.22761）报告它通过惩罚“当前后缀延伸为先前出现过的片段”来减少逐字复读，而不是只按 token 频次惩罚；[论文页面](https://arxiv.org/abs/2608.22761)。
- **本地实测**：打开 DRY（`dry_multiplier=1.0`）并配合较低温度后，旧问题中反复生成 `SHOOT_DURATION_VERY...` 的现象消失，输出从 399 行未闭合变成 124 行正常闭合；但同一份 HTML 仍有 `exponentialRampToValue AtTime` 拼写错误、重复 `const`、未定义变量。  
  → 结论：**可行的免费开关，但只能解决复读，不能保证代码正确。**

## 2. 结构/语法约束：解码时强制合法

- llama.cpp 支持 OpenAI 风格 `response_format: {"type":"json_schema", ...}`，会把 JSON Schema 转成解码时语法，只允许符合结构的结果；见 [llama.cpp server README](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md)。
- SynCode（arXiv:2403.01632）用上下文无关文法约束代码生成，论文报告 JSON 语法错误全消、Python/Go 语法错误减少 96.07%；但它约束的是**语法**，不保证语义/运行正确：[论文页面](https://arxiv.org/abs/2403.01632)。
- 本 Skill 只让本地小模型输出短 JSON 规格，不使用它自由写 JS；规格还额外检查取值范围、颜色对比度等 Schema 之外的问题。

## 3. 不要一次性生成 300 行：拆分、模板、槽位填充

- 工程上常见路线：先固定接口和数据结构，再分函数/分块生成、每块单独校验；或由模型只填参数，模板/生成器负责重复代码。
- 对于本任务，默认可靠模板是 `tap` 反应点击游戏和 `checkin` 打卡计数器：小模型只决定标题、目标、数值、文案和配色，HTML 由已验证模板产出。
- 这比“让 7.9B 模型一次自由写 300 行”牺牲一些自由度，但显著减少重复声明、漏函数、截断等整段失败的代价。

## 4. 验证反馈闭环：编译器、单测、浏览器测试

- Self-Refine（arXiv:2303.17651）证明“生成 → 反馈 → 修改”的迭代能改善输出：[论文页面](https://arxiv.org/abs/2303.17651)。
- Self-Debug（arXiv:2304.05128）强调把执行结果/解释反馈给模型；CodeRL（arXiv:2207.01780）也使用单元测试反馈来重采样程序：[Self-Debug](https://arxiv.org/abs/2304.05128)、[CodeRL](https://arxiv.org/abs/2207.01780)。
- *How Many Tries Does It Take?*（arXiv:2604.10508）在包括 Llama 3.1 8B 的模型上报告：最多五次执行反馈修复普遍提升通过率，但**语法/名称错误比逻辑错误好修**：[论文页面](https://arxiv.org/abs/2604.10508)。
- 本 Skill 已经实现：规格校验失败时把短错误列表反馈给小模型重试；最终 HTML 再用 Node 语法检查 + Playwright 真实交互测试。建议重试上限保持较小（2~3 次），避免小模型在错误里越修越糟。

## 5. 上下文与截断

- `n_ctx=65536` 只是容量上限，不代表模型会正确利用 64K；不要把不相关的旧 HTML、整轮长回复反复塞回上下文。
- 旧失败中第二轮把第一轮很长回答继续带入，模型出现了复读/重复输出。现在的做法是：按需只加载当前 Skill、规格卡和 Schema，让模型只输出 JSON。
- 需要同时关注请求的 `max_tokens` 和输入+输出是否超过上下文，检查 `finish_reason == "length"`；但即使调大 `max_tokens`，复读/语义错误仍可能发生，不能只靠加 token 解决。

## 6. 如果坚持让模型直接写代码：考虑代码专用模型

- Qwen2.5-Coder 系列（0.5B~32B）是在 5.5T 代码相关 token 上继续预训练的代码模型，技术报告称在代码生成/补全/修复等任务上优于同规模通用模型：[论文页面](https://arxiv.org/abs/2409.12186)。
- Qwen3-Coder-30B-A3B-Instruct 也面向 Agentic Coding：[模型卡](https://huggingface.co/Qwen/Qwen3-Coder-30B-A3B-Instruct)。
- 对于“直接自由生成代码”的目标，换/加一个代码专用模型通常比只把采样参数调到极端更有效；若继续用当前 7.9B 通用小模型，模板化路线更稳。

## 对本 Skill 的取舍

1. 默认路线：小模型出 JSON 规格（`response_format` 约束）→ 模板生成 → 静态校验 → Playwright 测试。
2. 不把 DRY/重复惩罚作为正确性的保证；它们只适合作为未来允许自由代码生成时的兜底采样设置。
3. 如需扩展到其他游戏/项目玩法：优先新增“小规格 + 模板 + 检查”的组合；若必须让小模型自由写 JS，则先试代码专用模型，并保留语法约束、短错误反馈和重试上限。
