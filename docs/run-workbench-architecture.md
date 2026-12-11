# 全自动评估工作台 UI/UX 架构设计

2026-12-11 · 设计已定稿（10 项决策已由 cz 确定），等待 cz 确认后进入 M0

> 在线版（可评论）：https://claude.ai/artifact/F9UNYGTf2wkgYJz9wpnPQg

**基线说明**

| 项 | 值 |
| --- | --- |
| 本仓库 main | `da8907a`（Phase 18） |
| 工作台代码基线 | `feature/infoarch-wave0` = `e2b15d3`（cz Mac 本地分支 `infoarch-wave5-sse` 同一提交） |
| 两者关系 | `da8907a` 是 `e2b15d3` 的祖先，`e2b15d3` 比 main 多 44 个提交，**尚未合入 main** |
| 本文引用的代码路径 | 全部指 `e2b15d3`（`workbench/`、`engine/EnginePage.tsx` 等），不是 main 的现状 |
| PR #9（d711656） | **已关闭**，不合并、不移植、不重新打开 |

本文只是设计，不含代码；M0–M6 都在 `feature/infoarch-wave0` 之上实现。

结论：把工作台改成“一份运行状态投影 + 一条阶段时间线 + 一个当前步骤工作区”，所有启停与审批只在一处出现；引擎降为运行页里的抽屉。依据是代码基线 e2b15d3 和已关闭的 PR #9（d711656）。

## 1. 问题诊断

根因只有两个：运行状态没有唯一的投影函数，同一件事有多个操作入口。八个现象都能追到具体代码。

### 1.1 八个现象的代码根因

| # | 现象 | 根因（文件:位置） |
| --- | --- | --- |
| 1 | 空态、运行态、完成态三套布局 | `TraceSurface.tsx` 的 `body` 分四个分支：没有已开始阶段时渲染一段说明文字 + 阶段 `<ol>` + 启动按钮；有数据时渲染 RunStrip + 筛选条 + StageStack。完成态只是所有阶段折叠成摘要行。 |
| 2 | 顶部阶段条和下方阶段列表重复 | 同一组阶段被画了三次：`RunStrip`（轨迹顶部）、`StageStack` 的阶段标题行、检查器“进度”页的 `StageList`；概览页还有第四个 `RunStrip`。 |
| 3 | 只有阶段摘要，看不到当前决策、工具、证据、下一步 | 已完成阶段默认折叠（`isOpen` 只打开 `autoOpen` 一个阶段）；没有“当前步骤”这一层，行是按阶段平铺的。 |
| 4 | 已完成会话显示“未开始”，阶段却是 7/7 | `model.ts` 的 `taskStatus()`：没读到 autopilot status，或 `state` 不在 running/paused/completed/failed/stopped/waiting\_login 之内，一律返回 `idle`，`statusLabel` 再译成“未开始”。阶段完成数来自另一份数据（`phases[].done/total`），两者从不互相校验。 |
| 5 | timeline 某步 error，阶段仍是绿色完成 | `buildStages()` 先判 `allDone = done >= total` 就给 `done`；`done` 计数把 `error` 当作“已结束”。`failed` 只在整次运行 failed 且是当前阶段时才出现。`RunStrip` 对 past 阶段固定画 `done` 图标。 |
| 6 | 引擎表单不共享“当前运行”模型 | `EnginePage` 自带一套状态（engagement.status：created/running/paused/stopped/done/failed）、自己的 1.5 s 轮询、自己的启动/停止、自己的审批列表（engagement approvals），和会话 autopilot 的 `RunStatus` 无任何映射。 |
| 7 | 62 行事件折叠在阶段摘要里，主区空白 | 同 3；另外 StageStack 只在当前阶段展开，完成态没有“当前阶段”，于是所有行都折叠。 |
| 8 | PR #9 区块与页头启动/审批重复 | PR #9 的 `EvaluationProgress` 自带 启动/暂停/继续 和“打开复核队列”，文档第 9 节自己也写了“与仓库规则的出入”。 |

另外两处同类问题：`paused` 时当前阶段被投影成 `skipped`（`buildStages` 末行），`waiting_login` 时页头主按钮落到 `start` 分支，显示“启动”（`SessionHeader` 的 `primary` 只认 running/paused/interrupted）。

### 1.2 重复入口清单

| 动作 | 现在出现的位置 | 新设计保留的唯一位置 |
| --- | --- | --- |
| 启动 / 暂停 / 继续 / 重新运行 | 页头主按钮；轨迹空态“启动评估”；概览“启动评估 / 继续运行”；输入框 `/启动 /暂停 /继续`；PR #9 区块 | RunHeader 主按钮 |
| 停止 | 页头“更多”；输入框 `/停止` | RunHeader“更多”（带确认） |
| 设备探索 / 回放盘点 | 页头“更多”；输入框 `/设备探索 /回放盘点` | RunHeader“更多” |
| 审批决定 | 轨迹审批行内按钮；检查器“审批”页；（引擎）待审批主动测试 | ApprovalPanel，一个组件，放在检查器“待处理”页 |
| 待审批数量 | 页头“待处理”；主 tab 徽标；概览“待处理”；检查器 | RunHeader“待处理”（点击打开 ApprovalPanel） |
| 阶段进度 | RunStrip ×2、StageStack 标题行、检查器 StageList | PhaseTimeline |

### 1.3 可以保留的部分

- 数据层：`useWorkbenchData` 的 6 个源、8 s 单定时器、`degraded / denied / forbidden` 三元区分，原样保留。
- 轨迹行模型：`trace.ts` 的五类行（判断/工具/风险发现/审批/结果）和“不合成行”的原则；`TraceRow`、虚拟列表、跟随/固定逻辑（`useFollow`）。
- `useElapsed` 的计时口径（事件流优先、步骤耗时合计次之、都没有就显示 —）。
- 概览的“引擎评估覆盖”区块（973fbae / fe31b90，cz 已验收）：设计、文案、位置、动作都不动。
- 检查器的三种形态（docked / drawer / sheet）与 Ctrl/⌘+. 快捷键。

### 1.4 PR #9 的结论

PR #9 基于旧 main（`SessionOverview` 三卡片），本地从未合入，本地概览已经由“引擎评估覆盖”区块取代它的位置和职责。PR #9 已关闭，不合并、不移植。下面三条约定已经由本地 EngineCoverageSection 继承，本设计沿用，组件本身不复用：

- `null / undefined` 显示 —，0 只代表读到的 0，缺失段附一句原因；
- 任何计数缺失时 `data-state="partial"`；
- 画廊 + 截图检查脚本的做法（`app/dev/*.html` + `capture-*.mjs`）。

要丢掉的是区块内的启停按钮、“打开复核队列”按钮，以及在概览上再放一次运行状态胶囊。

## 2. 目标架构

路由不变，主 tab 不变，变的是“运行”tab 的内部结构和引擎的位置：运行页成为默认落点，由一个状态投影驱动页头、时间线、中间区和检查器。

### 2.1 架构图

```text
/projects/:pid/sessions/:sid?view=…            （路由与 ?view= 深链全部保留）
│
├─ RunHeader ──────────── 唯一的状态与操作区
│    状态 · 当前阶段 · 当前步骤 · 用时 · 待处理(n) · [唯一主操作] · 更多 · 检查器开关
│
├─ 主 tab：概览 │ 运行(默认) │ 风险发现 │ 证据 │ 产物 │ 报告
│
└─ 运行 tab
     ├─ 次级：执行(默认) │ 取证轨迹 │ 推理记录 │ 终端 │ 接口与请求
     │                         （“引擎”不再是次级 tab）
     └─ 执行 = RunLayout（每个状态骨架相同）
          ┌──────────────┬─────────────────────────────┬──────────────┐
          │ PhaseTimeline│ 中间工作区                  │ Inspector    │
          │ 唯一的阶段   │  StatusBand（状态条，一行） │  待处理      │
          │ 时间线，含   │  CurrentStepPanel           │  （ApprovalPanel）
          │ 步骤与错误   │   或 CompletionSummary      │  上下文      │
          │              │   或 FailureSummary         │  简报        │
          │              │  DecisionStream（全部行）   │  日志        │
          │              │  GuidanceComposer（底部）   │              │
          └──────────────┴─────────────────────────────┴──────────────┘
                                  │
                                  └─ EngineDrawer（从右侧滑出，覆盖中间+检查器）
                                       引擎评估：同一套状态词汇、同一个 ApprovalPanel

数据：useWorkbenchData（6 源 / 8 s，不变）
        └─ projectRun()  ← 新增的纯函数，唯一的状态投影
             → RunVM { state, source, phases[], currentStep, pending, actions }
             → RunHeader / PhaseTimeline / StatusBand / CurrentStepPanel / 概览 全部只读 RunVM
```

### 2.2 路由与深链

- 路由仍是 `/projects/:pid/sessions/:sid`，不新增路由；旧 `/native-pentest` 继续重定向到工作台。
- `?view=stream&tab=conversation` → 运行 › 执行；`tab=trajectory` → 运行 › 取证轨迹；`ai` / `raw` / `apitree` / `burp` 不变。
- `?view=engine[&engagement=]` → 运行 › 执行，EngineDrawer 打开并载入该评估。不新增查询参数，也不新增存储键。
- 其余 `?view=` 值（findings、graph、coverage、artifacts、report……）不变。

### 2.3 主 tab

| tab | 职责 | 变化 |
| --- | --- | --- |
| 概览 | 会话事实：应用、环境、模型用量、发现分布、任务指令、引擎评估覆盖 | 去掉概览里的 RunStrip 和“启动评估/继续运行”按钮；运行陈述改为只读一句 + “打开运行”链接 |
| 运行 | 看与引导这次运行 | 内部重排，见 2.4；默认 tab |
| 风险发现 / 证据 / 产物 / 报告 | 结果的浏览与复核 | 不变；主 tab 上的待审批徽标去掉，发现数保留 |

### 2.4 运行页内部

- **PhaseTimeline**（左列）：页面上唯一一处画阶段。每个阶段一行，展开后是它的步骤；错误、等待登录、审批都在这里有标记。点阶段或步骤 = 选中它，中间区随之切换。
- **中间工作区**：顶部一行 StatusBand（只陈述，不放按钮）；下面是按状态切换的“焦点面板”（CurrentStepPanel / CompletionSummary / FailureSummary / 空闲说明）；再下面是 DecisionStream，列出所选范围（默认全部）的所有行，不折叠成摘要；最底部是引导输入。
- **Inspector**（右列）：四个 tab 改为 待处理 / 上下文 / 简报 / 日志。“进度”tab 去掉（阶段列表与时间线重复），五轮复核移到“简报”底部。

### 2.5 检查器

| tab | 内容 | 来源 |
| --- | --- | --- |
| 待处理 | ApprovalPanel：会话审批（批准/拒绝）；EngineDrawer 打开时追加该评估的待审批，带来源标签 | approvals；引擎审批只在抽屉打开时由抽屉自己的读取提供 |
| 上下文 | 时间线或决策流里选中项的详情：步骤（工具、输入、输出、耗时、产出）、发现（跳转到风险发现）、证据 | timeline、events、findings |
| 简报 | 任务简报、模型路由、探索运行状态、五轮复核 | session、mission/status、security-rounds（均为现有读取） |
| 日志 | 最近 20 条事件 | events |

### 2.6 引擎的位置

引擎是“这次评估里的一类运行”，不是一个页面。它以 EngineDrawer 的形式挂在运行页上：

- 入口三处，都只是“打开抽屉”，不是操作：RunHeader“更多 › 引擎评估”；概览“引擎评估覆盖”区块的“打开覆盖明细”；`?view=engine` 深链。
- 抽屉内部沿用 EnginePage 的读取（graph / approvals / coverage）与写入，不改请求；外观换成和运行页一致的 状态条 + 时间线 + 审批 形状，状态词汇走同一张映射表（见 3.5）。
- 抽屉的启动/停止只作用于引擎评估，放在抽屉自己的标题行。RunHeader 的主操作始终只作用于会话的自动编排运行，两者文案上用“会话运行 / 引擎评估”区分。

## 3. 状态模型

页面只认七个运行状态，外加一条与之正交的“读取状态”轴；两条轴都由一个纯函数 `projectRun()` 算出，任何组件不再自己判断。

### 3.1 两条轴

- **运行状态 RunState**：`idle` `running` `waiting_login` `paused` `interrupted` `completed` `failed`。
- **读取状态 ReadState**：`reading`（首次读取未返回）`ok` `stale`（上次读取失败，显示的是更早的数据）`unknown`（读取失败且没有更早的数据）`forbidden`（403）。
- 读取状态不是 unknown / forbidden 时才显示运行状态；否则状态格显示“正在读取…”“未读取（原因）”“无权限”，主操作禁用并说明原因。不允许把读不到说成 `idle`。
- 每个运行状态附带 `source`：`status`（autopilot status 直接给出）或 `derived`（由时间线和事件推断，见 3.3）。derived 时状态格旁显示一个“推断”标记，悬停说明依据。

### 3.2 状态矩阵

骨架在七个状态下完全相同：RunHeader、PhaseTimeline、StatusBand、焦点面板、DecisionStream、输入框、Inspector 都在原位，只换内容。

| 状态 | 状态色 | RunHeader 唯一主操作 | StatusBand 文案 | PhaseTimeline | 焦点面板 | DecisionStream | 输入框 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| idle | 中性 | 启动评估 | 评估尚未运行过 | 所有阶段为“未开始”，显示计划步数（来自 phases.total，读不到显示 —） | 一段说明：启动后这里显示当前步骤；不放按钮 | 空，行数 0，说明“尚无记录” | 可输入引导，提示“将在启动后读取” |
| running | 靛蓝 | 暂停 | 运行中 · 阶段 n/N · 步骤名 | 当前阶段展开，当前步骤有唯一的脉冲点 | CurrentStepPanel：当前步骤的决策、工具、结果、证据、下一步 | 全部行，跟随末尾 | 引导会追加到当前运行 |
| waiting\_login | 琥珀 | 已登录，继续（调用 `autopilot/login_done`，见 3.6） | 等待人工完成登录 · 阶段 LOGIN | LOGIN 阶段标“等待登录” | LoginWaitPanel：需要做什么、在哪台设备、等了多久；不重复按钮 | 全部行，停在等待处 | 可输入 |
| paused | 琥珀 | 继续 | 已暂停于 阶段 n · 步骤名 | 当前阶段标“已暂停”（不再是 skipped） | CurrentStepPanel，停在暂停时的步骤 | 全部行 | 可输入 |
| interrupted | 琥珀 | 继续 | 已中断 · 原因（note / 事件） | 当前阶段标“已中断” | CurrentStepPanel + 中断原因 | 全部行 | 可输入 |
| completed | 青绿 | 重新运行 | 已完成 · 总用时 · N 条发现 | 全部阶段结束；有错误的阶段为琥珀“完成·有错误”，未执行的阶段为“未执行” | CompletionSummary | 全部行，不自动折叠 | 可输入，提示“将在下次运行读取” |
| failed | 红 | 重试（= 重新运行） | 失败于 阶段 n · 步骤名 · 错误摘要 | 失败阶段红色，之后的阶段“未执行” | FailureSummary：失败阶段、错误原因、最后一次决策、可用的产物 | 全部行，定位到错误行 | 可输入 |

停止（更多菜单）、设备探索、回放盘点只在 RunHeader“更多”里，任何状态下都不出现在中间区或输入框命令里。

### 3.3 状态投影规则（projectRun）

按顺序判断，先命中先用：

1. autopilot status 读取 403 → ReadState=forbidden；读取失败且无旧值 → unknown；首次未返回 → reading。以上三种不输出 RunState。
2. `interrupted === true` → interrupted（source=status）。
3. `state`（或 `status`）为 running / waiting\_login / paused / completed / failed → 同名状态（source=status）。`stopped` → interrupted，原因写“已手动停止”（决策 2）。
4. `state` 为空、`idle` 或未识别的值时，看有没有运行历史（时间线有任一步骤状态不是 pending，或事件里有 `autopilot_start`）：
   1. 没有历史 → idle（source=status）。
   2. 有历史，最后一条运行事件是 `autopilot_done`，或全部阶段都已结束 → completed（source=derived）。
   3. 有历史，最后一个已执行步骤是 error 且之后没有进展 → failed（source=derived）。
   4. 其他 → interrupted（source=derived，原因“状态服务没有给出状态，但存在运行记录”）。
   5. 未识别的原始值在悬停说明里原样写出，例如“状态值 done 未识别”。

这一条直接修掉“已完成却显示未开始”：只要有运行历史，就不可能投影成 idle。

### 3.4 error 如何进入阶段状态

阶段状态 PhaseState：`pending` `running` `waiting_login` `paused` `interrupted` `done` `done_with_errors` `failed` `not_run`。

- 每个阶段计算三个数：`ok`、`error`（步骤 state=error，加上该阶段内错误类事件，不含 `error_triage`）、`ended`（ok + skipped + error）。
- 阶段已结束（ended = total，或运行已越过它）：error = 0 → done（青绿勾）；error > 0 且运行继续到了后面的阶段 → done\_with\_errors（琥珀，不用绿色）；error > 0 且这是运行停下的阶段、运行状态为 failed → failed（红）。
- 当前阶段跟随运行状态：running / waiting\_login / paused / interrupted。
- 运行已经 completed 或 failed，阶段一步未执行 → not\_run（中性虚线，文案“未执行”），不再显示成 pending。
- 计数展示从“7/7”改为“6 完成 · 1 错误 / 7”，错误数为 0 时省略。
- 红色只用于 failed（阻断性失败），遵守 CLAUDE.md。

### 3.5 completed 与 idle 的区分

| 依据 | idle | completed |
| --- | --- | --- |
| 运行历史 | 没有 | 有 |
| 主操作 | 启动评估 | 重新运行 |
| 焦点面板 | 计划说明 | CompletionSummary |
| 阶段 | 全部未开始 | 全部结束（done / done\_with\_errors / not\_run） |
| DecisionStream | 空 | 全部历史行 |

引擎评估的状态也映射到同一词汇，用于 EngineDrawer：created → idle；running → running；paused 且 error=waiting\_approval → paused（附“等待审批”）；paused → paused；stopped → interrupted（附原因：轮次上限 / 时间上限 / 手动）；done → completed；failed → failed。映射表与 `EngineCoverageSection.engineStatus()` 共用，保证概览与抽屉说法一致。

### 3.6 等待登录的确认（决策 1）

- waiting_login 时 RunHeader 唯一主操作为 **已登录，继续**，调用已有接口 `POST /api/pentest/sessions/{sid}/autopilot/login_done`，无请求体。
- 调用成功后重新读取 `autopilot/status`（与启停后补读状态是同一个读取），页面状态以这次读取为准；不在前端预设“已继续”。
- 返回 404（后端没有运行中的 autopilot）时：
    1. 不重试 `login_done`；
    2. 立即刷新状态；
    3. 刷新后若为 interrupted，主操作按状态矩阵变为 **继续**，此时才由用户点击调用 `autopilot/resume`；
    4. 刷新后为其他状态，按状态矩阵显示，不额外提示成功。
- 其他失败：保留在 waiting_login，在 StatusBand 写明“确认未送达：原因”，主操作可再次点击；403 写“无权限”，主操作禁用且不提供重试。
- 不用 `autopilot/resume` 做登录确认；不把登录等待包装成审批；不新增后端接口。
- 这是本设计唯一新增的前端调用：用户点击触发的一次写入，使用已有接口，不进入任何轮询或首屏读取集合，所以“请求集合不变”的验收（9.5）不受影响。

## 4. 页面线框（1440，文字版）

六个线框共用同一骨架；只有标 ★ 的区域随状态变化。线框里的数字和名称是占位示意，实现时一律来自数据，读不到显示 —。

### 4.1 共用骨架

```text
┌ 全局侧栏 ┬──────────────────────────────────────────────────────────────────────────────┐
│          │ RunHeader  ← 返回  应用名 · 包名 · v1.2 · 设备                                 │
│          │   ★状态 │ 阶段 3/7 名称 │ 当前步骤 │ 用时 00:12:40 │ 待处理 2 │ [★主操作] ⋯ ▣      │
│          ├──────────────────────────────────────────────────────────────────────────────┤
│          │ 概览  运行  风险发现(14)  证据  产物  报告                                       │
│          │ 执行  取证轨迹  推理记录  终端  接口与请求            跟随 ☑  已更新 8 秒前 ⟳    │
│          ├────────────┬──────────────────────────────────────────────┬──────────────────┤
│          │ ★Phase     │ ★StatusBand（一行陈述，无按钮）                 │ 待处理│上下文│简报│日志│
│          │  Timeline  ├──────────────────────────────────────────────┤                  │
│          │  P0 ✓      │ ★焦点面板                                     │  （tab 内容）      │
│          │  P1 ✓      │                                              │                  │
│          │  P2 ◐ ▾    ├──────────────────────────────────────────────┤                  │
│          │   · 步骤a ✓│ DecisionStream  筛选▾  阶段▾        行数 62    │                  │
│          │   · 步骤b ●│  12:01 判断  …                                │                  │
│          │  LOGIN ○   │  12:02 工具  …  ✓ 1.2s                        │                  │
│          │  P3 ○      │  12:03 结果  …                                │                  │
│          │  …         ├──────────────────────────────────────────────┤                  │
│          │            │ 引导输入：输入引导…                             │                  │
└──────────┴────────────┴──────────────────────────────────────────────┴──────────────────┘
```

### 4.2 空闲 idle

```text
状态 ○ 未开始 │ 阶段 — │ 当前步骤 — │ 用时 — │ 待处理 0 │ [▶ 启动评估]
Timeline：P0…P5 全部 ○ 未开始，右侧显示计划步数（读不到显示 —）
StatusBand：评估尚未运行过。启动后会按阶段执行，需要人工确认的动作会出现在右侧“待处理”。
焦点面板：本次评估的范围（任务指令原文，来自 session.user_prompt；没有则写“未登记任务指令”）
DecisionStream：尚无记录（行数 0）
```

### 4.3 运行中 running

```text
状态 ● 运行中 │ 阶段 3/7 权限矩阵 │ 当前步骤 构建权限矩阵 │ 00:12:40 │ 待处理 0 │ [⏸ 暂停]
Timeline：P0 ✓  P1 ✓  P2 ◐（展开，当前步骤带唯一脉冲点）  其余 ○
StatusBand：运行中 · 阶段 3/7 · 第 4/9 步 · 本步已用 00:00:41
焦点面板 CurrentStepPanel：
  当前步骤  构建权限矩阵   工具 xxx   开始 12:01:03
  AI 决策    最近一条“判断”行的推理摘要（展开看全文）
  工具调用   输入 / 输出摘要（来自 step_start / step_done 的 detail）
  结果与证据 本步产出的发现数、关联证据类型
  下一步     本阶段尚未开始的步骤，最多 3 个（来自 timeline 的 pending 步骤）
DecisionStream：全部 62 行，跟随末尾；新行到达时不移动正在阅读的位置
```

### 4.4 等待登录 waiting\_login

```text
状态 ◆ 等待登录 │ 阶段 4/7 会话状态 │ 当前步骤 等待登录 │ 00:15:02 │ 待处理 0 │ [已登录，继续]
Timeline：LOGIN 阶段标 ◆ 等待登录，其余照常
StatusBand：评估停在登录步骤，需要人工在测试设备上完成登录。已等待 00:02:10。
焦点面板 LoginWaitPanel：
  需要做什么  在设备 <serial> 上完成目标应用的登录（文案来自事件 detail；没有则写“事件未给出说明”）
  完成之后    点击页头“已登录，继续”（调用 login_done）；评估会继续
  没有第二个按钮；登录等待不进入“待处理”审批列表
```

### 4.5 已暂停 paused（interrupted 同形，文案换成“已中断”+ 原因）

```text
状态 ⏸ 已暂停 │ 阶段 3/7 权限矩阵 │ 当前步骤 构建权限矩阵 │ 00:12:40 │ 待处理 1 │ [▶ 继续]
Timeline：P2 标 ⏸ 已暂停
StatusBand：已在“构建权限矩阵”完成后暂停。1 项审批等待处理（右侧）。
焦点面板：CurrentStepPanel，停在暂停时的步骤；若暂停原因是审批，显示一行“等待审批：xxx → 在右侧待处理中决定”（指引，不是按钮组）
```

### 4.6 已完成 completed

```text
状态 ✓ 已完成 │ 阶段 7/7 │ 当前步骤 — │ 总用时 01:42:10 │ 待处理 0 │ [↻ 重新运行]
Timeline：P0–P5 ✓，P3 为 ◇ 完成·有错误（琥珀），未执行的阶段为 ┄ 未执行
StatusBand：已完成 · 7 个阶段，1 个阶段有错误 · 14 条风险发现，9 条待复核
焦点面板 CompletionSummary：
  运行摘要   开始 / 结束时间、总用时、阶段完成情况（6 完成 · 1 有错误）
  结果       发现数（按优先级）、待复核数 → 打开风险发现
  证据覆盖   来自证据覆盖矩阵的计数 → 打开覆盖矩阵
  引擎覆盖   本页未读取 → 在概览查看（不新增请求，决策 6）
  产物/报告  打开产物 / 打开报告草稿（链接，不显示未读取的计数）
  有错误的步骤 列表，点击定位到 DecisionStream 对应行
DecisionStream：全部历史行，不折叠
```

### 4.7 失败 failed

```text
状态 ✕ 失败 │ 阶段 5/7 专项检查 │ 失败步骤 xxx │ 00:48:12 │ 待处理 0 │ [↻ 重试]
Timeline：P4 ✕ 失败（红），之后的阶段 ┄ 未执行
StatusBand：在“专项检查 · xxx”失败。之前阶段的发现与证据已保留。
焦点面板 FailureSummary：
  失败位置   阶段、步骤、时间
  错误原因   错误事件的 detail 原文（可复制）；没有则写“事件未给出原因”
  最后决策   失败前最后一条“判断”行
  已保留     已有发现数、证据；打开分析输出
DecisionStream：定位并高亮错误行
```

## 5. 组件树

所有组件只读 `RunVM`（由 `projectRun()` 产出）和已有 VM；只有 WorkbenchPage 持有数据和动作回调，子组件不发请求（EngineDrawer 除外，它沿用 EnginePage 现有读取）。

```text
WorkbenchPage                                数据：useWorkbenchData → projectRun() → RunVM
├─ Shell
│  ├─ RunHeader                             props: identity, run: RunVM, onPrimary, more[], inspector
│  │  ├─ Identity（返回、应用名、包名、版本、设备）
│  │  ├─ RunReadout（dl：状态 · 阶段 · 当前步骤 · 用时 · 待处理）
│  │  │    └─ PendingButton（待处理数，点击 = 打开检查器“待处理”）
│  │  ├─ PrimaryAction（状态 → 唯一动作，表见 3.2）
│  │  ├─ MoreMenu（停止→确认框 · 设备探索 · 回放盘点 · 引擎评估）
│  │  └─ InspectorToggle
│  ├─ WorkbenchTabs（主 tab，去掉待审批徽标）
│  └─ SurfaceBar（次级 tab、跟随开关、已更新时间、刷新、数据降级提示）
│
├─ RunSurface（运行 › 执行；替代 TraceSurface）
│  ├─ PhaseTimeline                         props: phases: PhaseVM[], selected, onSelect
│  │  ├─ PhaseRow ×N（图标 · id · 名称 · 完成/错误/总数 · 耗时）
│  │  │  └─ StepRow ×M（展开时；状态 · 名称 · 耗时 · 产出数）
│  │  └─ TimelineCompact（<1024：同一组件的横向/下拉形态，不是第二份时间线）
│  ├─ RunMain
│  │  ├─ StatusBand                           一句陈述 + 数据降级原因；无按钮
│  │  ├─ FocusPanel（按 RunState 选一个）
│  │  │  ├─ IdleBrief                         任务指令与范围说明
│  │  │  ├─ CurrentStepPanel                  running / paused / interrupted
│  │  │  │  ├─ StepHeading（步骤名 · 工具 · 开始时间 · 本步用时）
│  │  │  │  ├─ DecisionBlock（最近判断）
│  │  │  │  ├─ ToolBlock（输入 / 输出摘要）
│  │  │  │  ├─ EvidencePanel（本步产出的发现、证据类型）
│  │  │  │  ├─ ApprovalPointer（本步在等审批时一行指引，只聚焦到 ApprovalPanel）
│  │  │  │  └─ NextSteps（本阶段 pending 步骤，≤ 3）
│  │  │  ├─ LoginWaitPanel                    waiting_login
│  │  │  ├─ CompletionSummary                 completed
│  │  │  └─ FailureSummary                    failed
│  │  ├─ DecisionStream                       复用 trace.ts + TraceRow + 虚拟列表
│  │  │  ├─ StreamFilters（行类型、阶段、行数）
│  │  │  └─ TraceRow ×K（审批行只读，带“在待处理中决定”指引）
│  │  └─ GuidanceComposer                     共享 Composer；命令列表去掉启停与探索
│  └─ EngineDrawer（?view=engine 或菜单打开）
│     ├─ EngineHeader（引擎评估状态，同一词汇；引擎自己的 启动/停止）
│     ├─ EngineSetup（创建评估的表单；无评估时展示）
│     ├─ EngineTimeline（活动 → 同 PhaseTimeline 视觉的节点列表）
│     └─ EngineDetail（资产图、图节点、证据详情、审批历史；折叠分组）
│
├─ Inspector（docked / drawer / sheet）
│  ├─ 待处理：ApprovalPanel                 唯一的审批决定处
│  │  ├─ ApprovalItem（来源标签 会话/引擎 · 名称 · 原因 · 时间 · 批准 · 拒绝→确认）
│  │  └─ 已处理列表（折叠）
│  ├─ 上下文：ContextPanel                  选中步骤 / 行 / 发现的详情
│  ├─ 简报：BriefPanel + MissionStatus + RoundsSection
│  └─ 日志：LogPanel
│
└─ OverviewSurface（概览 tab）
   ├─ RunStatement（只读 RunVM，一句 + “打开运行”链接；无 RunStrip、无启停）
   ├─ 现有事实分段（应用 / 环境 / 最近活动 / 阶段耗时 / 模型用量 / 发现分布 / 任务指令）
   └─ EngineCoverageSection（不动；“打开覆盖明细”改为打开 EngineDrawer）
```

### 5.1 各组件契约要点

| 组件 | 输入 | 可触发的动作 | 不做的事 |
| --- | --- | --- | --- |
| RunHeader | RunVM、身份信息 | 主操作、更多菜单、打开待处理 | 不自己推算状态 |
| PhaseTimeline | PhaseVM\[\]、选中项 | 选中阶段/步骤 | 不启停、不审批 |
| CurrentStepPanel | 当前 StepVM 及其行 | 展开全文、跳到发现、聚焦审批 | 不显示启停按钮 |
| DecisionStream | StageTraceVM\[\] | 筛选、跟随、选中行（→ 上下文） | 审批行不带决定按钮 |
| EvidencePanel | 本步发现、evidenceTypes | 打开发现/证据 | 不合成证据 |
| ApprovalPanel | approvals（+ 引擎审批） | 批准、拒绝（确认） | 只在检查器一处渲染 |
| EngineDrawer | EnginePage 现有状态 | 引擎评估的创建、启动、停止及现有动作 | 不控制会话运行 |
| CompletionSummary | RunVM、counts、findings、覆盖矩阵计数 | 打开发现/覆盖/产物/报告、定位错误行 | 不显示未读取的数字 |

## 6. 数据契约

运行页只用工作台已在读的 6 个源（会话、运行状态、阶段时间线、进度事件、发现、审批，8 s 一轮）；coverage、artifacts、report 只在已经读它们的视图里使用，运行页对它们只给链接或写“本页未读取”。不新增接口、请求、权限、存储键。

### 6.1 源与读取时机（均为现状，不改）

| 源 | 接口 | 何时读 |
| --- | --- | --- |
| session | `GET /api/pentest/sessions/{sid}` | 工作台每 8 s |
| autopilot status | `GET …/autopilot/status` | 工作台每 8 s；启停后补读一次 |
| timeline | `GET …/timeline` | 工作台每 8 s |
| events | `GET …/events?source=progress&limit=300` | 工作台每 8 s |
| findings | `GET …/vulns/grouped` | 工作台每 8 s |
| approvals | `GET …/approvals` | 工作台每 8 s；决定后补读一次 |
| coverage（引擎） | `GET /api/pentest/engagements?session_id=` + `…/engagements/{eid}/coverage` | 仅概览；EngineDrawer 内由 EnginePage 自己读 |
| coverage（证据矩阵） | 无请求，由 findings + status + stages 计算 | 任何视图 |
| artifacts | `GET /api/tasks/{task_id}/artifacts?prefix=…` ×3 | 仅产物视图 |
| report | 报告草稿为工作台投影，无请求；`report/summary` 仅概览 | — |

### 6.2 RunVM 字段

| 字段 | 来源 | 缺失 / 失败时显示 |
| --- | --- | --- |
| `read` | 6 源的读取结果（degraded / denied） | — |
| `state`, `source` | autopilot status（state / status / interrupted），必要时 timeline + events（3.3） | “未读取：运行状态读取失败”或“无权限”，不显示任何状态词 |
| `reason` | autopilot status `note`；中断/失败时取最近错误事件 detail | “未给出原因” |
| `phases[]` | autopilot `phases[]`（phase、name、done、total）；没有时按 timeline 的 phase 分组 | 时间线显示“阶段数据未读取”，不画空阶段 |
| `phases[].ok/error/ended` | timeline 步骤 state + events 错误类型 | 计数显示 — |
| `phases[].durationMs` | step\_start / step\_done 事件时间差之和 | — |
| `currentPhase` | 第一个未结束的阶段；autopilot `current` / `current_name` 优先 | “—” |
| `currentStep` | timeline 中 state=running 的步骤；没有时取 autopilot `last_step` | “当前步骤未读取”（运行中）或 — |
| `currentStep.decision` | 该步骤时间窗内最后一条 `react_decision` 事件 | “本步暂无决策记录” |
| `currentStep.tool` | step\_start / step\_done 的 tool、detail | “工具输入输出未记录” |
| `currentStep.evidence` | findings 中 phases 包含当前阶段的项；step.findings 计数 | “本步没有产出发现”（仅在发现读到时），发现未读到则“发现未读取” |
| `nextSteps` | timeline 当前阶段 state=pending 的步骤 | 不显示该块 |
| `elapsed` | useElapsed（事件流 → 步骤耗时合计）；autopilot `elapsed` 另列“引擎计时” | —，悬停说明原因 |
| `pending` | approvals 中 state=pending 的数量 | —（审批未读到），不显示 0 |
| `actions.primary` | state 的函数（3.2） | 读取中禁用；forbidden 禁用并说明 |
| `loginWait` | waiting\_login 时最近一条登录相关事件的 detail、设备号（session.device）、等待起点 | “事件未给出说明” |
| `failure` | failed 时：失败阶段、步骤、最近错误事件 detail、最后一条判断 | 各项单独写“未记录” |
| `summary.findings` | counts（非降噪发现数、实例数）、按优先级 | 发现未读到则 — |
| `summary.coverage` | 证据覆盖矩阵的计算结果 | — |
| `summary.engineCoverage` | 运行页不读 | 固定文案“本页未读取，在概览查看” |
| `summary.artifacts` / `report` | 运行页不读 | 只给链接，不显示数字 |

### 6.3 规则

- 一个计数是对已读数据的陈述：没读到就是 —，绝不写 0 或“没有 X”。
- 403 写“无权限”，不提供重试；其他失败写“未读取”并提供重试。
- 上一轮失败、更早的数据仍在屏上时，StatusBand 标“数据可能过时 · 最后更新 hh:mm:ss”。
- 任何推断值带 source=derived 与依据说明。

## 7. 响应式与可访问性

任何宽度都只有一份时间线、一个主操作、一个审批处；变的只是它们的形态。宽度为视口宽度，工作区 = 视口 − 全局侧栏（248 px，按现有 V3 视觉）。

### 7.1 断点矩阵

| 视口 | RunHeader | PhaseTimeline | 中间区 | Inspector | 输入框 |
| --- | --- | --- | --- | --- | --- |
| 1680 | 一行 | 左列 264 px，步骤可展开 | 约 800 px，正文行宽上限沿用 jz-prose | docked 340 px | 中间区底部 |
| 1440 | 一行 | 左列 248 px | 约 620 px | docked 320 px | 同上 |
| 1280 | 一行，“当前步骤”格收进状态格悬停 | 左列 224 px | 约 800 px | drawer（决策 3：1440 起 docked） | 同上 |
| 1024 | 两行：身份 + 操作 / 读数 | 横向紧凑条（同一组件），在中间区上方；点阶段弹出步骤列表 | 整宽 | drawer | 同上 |
| 760 | 两行；读数只留 状态 · 阶段 · 待处理 | 横向滚动条，当前阶段始终在视口内 | 单列；焦点面板内各块竖排 | bottom sheet | 底部固定 |
| 390 | 三行：标题 / 状态+待处理 / 主操作整宽（≥44 px） | 一个“阶段 3/7 名称 ▾”按钮，打开阶段列表 sheet | 单列；DecisionStream 行收成两行 | bottom sheet | 底部固定，命令菜单不覆盖主操作 |

约束：

- 760 / 1024 / 1280 / 1440 / 1680 与 390 无横向溢出；只有时间线紧凑条允许在自身内部横向滚动。
- 不出现窄居中页面；中间区占满剩余宽度，正文段落才受 prose 行宽限制。
- 不以大片空白结束：DecisionStream 始终填满剩余高度，空时写明原因。

### 7.2 亮色与暗色

- 只用 `jz` token，不新增硬编码颜色、字号、圆角、阴影。
- 状态色：运行靛蓝（brand）、完成青绿（teal）、等待登录/暂停/中断/完成·有错误 琥珀（amber）、失败红（red）、空闲与未执行中性。风险发现行仍保留橙色身份线（V3 既定规则）。
- 状态不只靠颜色：每个状态有独立图形（○ ● ◆ ⏸ ▲ ✓ ✕ ◇ ┄）和文字。
- 整页只有一个循环动画：运行中当前步骤的脉冲点；`prefers-reduced-motion` 时为静态。

### 7.3 键盘与焦点

- Tab 顺序：返回 → 待处理 → 主操作 → 更多 → 检查器开关 → 主 tab → 次级 tab → 时间线 → 焦点面板 → 决策流 → 输入框 → 检查器。
- PhaseTimeline 是一个 tree（`role=tree`）：↑↓ 在阶段与步骤间移动，→ 展开、← 收起，Enter 选中，Home / End 到首尾；当前阶段 `aria-current=step`。
- DecisionStream 是一个列表，一个入口焦点，↑↓ 在行间移动；新行到达时焦点不动，“N 条新事件”按钮可聚焦。
- 状态变化用一个 `aria-live=polite` 区域播报（只播报运行状态和待处理数变化，不播报每一行）。
- 抽屉与 sheet（Inspector、EngineDrawer、阶段列表）锁焦点、Esc 关闭并把焦点还给打开它的控件；Ctrl/⌘+. 切换检查器不变。
- 每个可交互控件有可见焦点环；文字与控件对比度达 WCAG AA；触控目标在 ≤760 时 ≥ 44 px。
- 拒绝审批、停止运行、引擎停止都经过确认框，并写明后果（已有发现和证据保留）。

## 8. 迁移步骤

分七步（M0–M6），每步一个提交、应用可运行、请求集合不变，每步停下等 cz 验收后再进下一步。先修状态一致性（M1），再收敛入口（M2），最后才换布局。

1. **M0 基线与夹具**（只加测试，不改界面）
   1. 新增状态夹具：七个状态 × 读取状态（ok / stale / unknown / forbidden），加三个问题夹具：“状态为空但时间线 7/7”“阶段内某步 error 但运行继续”“waiting\_login”。
   2. 新增检查脚本 `check-run-architecture.mjs`，对 e2b15d3 跑一遍，记录预期失败项作为基线。
   3. 记录各 `?view=` 的首屏请求清单，作为后续“请求集合不变”的对照。
2. **M1 状态投影**（修现象 4、5）
   1. 新增 `workbench/run/projectRun.ts`：RunState、ReadState、PhaseState、RunVM，纯函数。
   2. `taskStatus()` / `buildStages()` 改为调用它的适配层，现有组件先不动；SessionHeader、RunStrip、StageStack 自动得到正确的状态词和颜色。
   3. 可见变化只有：完成会话不再显示“未开始”，有错误的阶段不再是绿色，暂停不再是 skipped，等待登录不再显示“启动”。
3. **M2 入口收敛**（修现象 8 和 1.2 表）
   1. SessionHeader → RunHeader：加“当前步骤”格，待处理变成按钮，主操作按 3.2 取值，“更多”加“引擎评估”。
   2. 删除：概览的启动/继续按钮与 RunStrip；轨迹空态的“启动评估”；输入框的 6 个运行命令；主 tab 的待审批徽标。
   3. 轨迹审批行的批准/拒绝按钮改为“在待处理中决定”指引；检查器“审批”更名“待处理”，成为唯一决定处。
4. **M3 运行页布局**（修现象 1、2、3、7）
   1. 新增 RunSurface（PhaseTimeline + StatusBand + FocusPanel + DecisionStream + Composer），在 `view=stream&tab=conversation` 替换 TraceSurface。
   2. DecisionStream 复用 `trace.ts`、`TraceRow`、虚拟列表和 `useFollow`；StageStack 保留虚拟化部分，去掉阶段标题行和自动折叠。
   3. 删除：RunStrip（其紧凑形态并入 PhaseTimeline）、TraceSurface 的 idle 分支、Inspector 的“进度”tab 与 StageList（五轮复核移到“简报”）。
5. **M4 终态面板**：CompletionSummary、FailureSummary、LoginWaitPanel；全部只读 RunVM 与已有计数。
6. **M5 引擎抽屉**
   1. EnginePage 的 `embedded` 模式包进 EngineDrawer；读取、写入、`?engagement=` 跟随、navSeq 保护、定时器规则全部保持。
   2. `ia.ts` 去掉“引擎”次级 tab；`view=engine` 解析为 运行 › 执行 + 抽屉打开；概览“打开覆盖明细”改为打开抽屉。
   3. 引擎状态走 3.5 的映射；引擎待审批在抽屉打开时进入 ApprovalPanel，带“引擎”来源标签。
7. **M6 收尾**：响应式与焦点修整、截图（6 宽 × 2 主题 × 7 状态）、文档（page-matrix、page-specs、request-map 声明不变、CHANGELOG）。

### 8.1 PR #9 的处理

不合入，不移植 `EvaluationProgress.tsx`。它的“缺失即 — + 原因”约定已由本地 EngineCoverageSection 和本设计 6.3 继承；它的画廊 + 截图脚本做法用在 M0 的状态夹具上。PR #9 已在 GitHub 关闭。

### 8.2 删除清单

| 删除项 | 步骤 | 替代 |
| --- | --- | --- |
| `shell/SessionHeader.tsx` | M2 | RunHeader |
| `surfaces/runtime/RunStrip.tsx` | M3 | PhaseTimeline（紧凑形态） |
| StageStack 的阶段标题行、未来阶段占位行 | M3 | PhaseTimeline |
| TraceSurface 的 idle / 轨迹为空分支 | M3 | IdleBrief + DecisionStream 空态 |
| Inspector “进度”tab、StageList | M3 | PhaseTimeline；五轮复核移到“简报” |
| OverviewSurface 的 RunStrip、启动/继续按钮 | M2 | RunHeader、“打开运行”链接 |
| Composer 的 6 个运行命令 | M2 | RunHeader 主操作与“更多” |
| `ia.ts` 的“引擎”次级 tab | M5 | EngineDrawer |
| `model.ts` 的 `taskStatus` / `buildStages` 判定逻辑 | M1（保留导出名作适配） | `projectRun()` |

### 8.3 避免一次改崩

- M1 之前不动布局；M1 的对外导出保持签名，现有检查脚本的断言只因状态词修正而变，变化项逐条写进 CHANGELOG。
- M3 用 `?view=stream&tab=conversation` 整体替换，旧 TraceSurface 在 M3 提交里删除，不并存两套。
- EngineDrawer 不重写引擎读写，只换外壳与状态词汇；引擎验收脚本 check-engine-coverage 全组保持通过。
- 每步前确认 Mac HEAD（可能在变），不碰 cz 未提交的 CandidatesTab / ModelConsole / DevicesTab / pnpm-workspace.yaml。

## 9. 验收清单

每一步都按下表验收；M6 时全量。检查脚本只用夹具，不连真实后端、不部署。

### 9.1 状态矩阵（7 状态 × 4 读取状态）

- [ ] 七个运行状态下，RunHeader、PhaseTimeline、StatusBand、焦点面板、DecisionStream、输入框、Inspector 的位置和尺寸一致（DOM 区域的包围盒在各状态间不变）。
- [ ] 每个状态的主操作恰好一个，文案与 3.2 表一致；页面其他位置不出现启动、暂停、继续、停止按钮。
- [ ] 批准/拒绝按钮在整页只出现在 ApprovalPanel。
- [ ] 夹具“状态为空但时间线 7/7”显示 已完成（推断），不显示 未开始。
- [ ] 夹具“阶段内某步 error 但运行继续”该阶段为 完成·有错误（琥珀），不是绿色；“failed 停在该阶段”为红色。
- [ ] paused 的当前阶段显示 已暂停；waiting\_login 不显示 启动。
- [ ] completed 显示 CompletionSummary，failed 显示 FailureSummary（含失败阶段、错误原文、重试）。
- [ ] ReadState 为 reading / unknown / forbidden 时不出现任何运行状态词；forbidden 无重试按钮。
- [ ] stale 时 StatusBand 显示最后更新时间，屏上数据不被清空。

### 9.2 部分数据

- [ ] 6 个源逐一失败（共 6 个夹具）：失败源对应的字段显示 —（或“未读取”）与原因，其余照常；没有任何“0”来自未读数据。
- [ ] 发现读到 0 条时显示 0；发现未读到时显示 —。
- [ ] 审批未读到时待处理为 —，不是 0。

### 9.3 断点矩阵

- [ ] 390 / 760 / 1024 / 1280 / 1440 / 1680 × 亮 / 暗 × 7 状态 = 84 张截图，无横向溢出（`scrollWidth <= clientWidth`，时间线紧凑条除外）。
- [ ] 每个宽度只有一份时间线渲染、一个主操作。
- [ ] 页面底部无大块未解释的空白；DecisionStream 填满剩余高度。
- [ ] ≤760 触控目标 ≥ 44 px。

### 9.4 键盘与焦点

- [ ] Tab 顺序与 7.3 一致，所有控件焦点环可见。
- [ ] PhaseTimeline 方向键、Home/End、Enter 行为正确；`aria-current=step` 在当前阶段。
- [ ] 抽屉与 sheet 锁焦点、Esc 关闭、焦点回到触发控件。
- [ ] 运行状态变化被 live region 播报一次。
- [ ] 文字与控件对比度达 AA（亮暗各一遍）。

### 9.5 请求集合不变

- [ ] 每个 `?view=` 的首屏请求与 M0 记录逐条相同；`view=engine` 打开抽屉时的请求与 e2b15d3 的 `view=engine` 相同。
- [ ] 8 s 工作台读取的 6 个请求不变；概览的引擎覆盖读取节奏不变（check-engine-coverage 全组通过）。
- [ ] 无新路由、无新权限、无新存储键（`localStorage` 键集合对比）。

### 9.6 构建

- [ ] `tsc --noEmit` 与生产构建通过；token lint 0、对比度检查 0。
- [ ] 首屏 JS 与 CSS 体积变化写进 CHANGELOG。

## 10. 已确定的决策（cz，2026-12-11）

全部 10 项已确定，没有剩余开放问题。

| # | 决策 | 落点 |
| --- | --- | --- |
| 1 | 等待登录的主操作“已登录，继续”调用 `autopilot/login_done`；404 不重试，刷新状态，为 interrupted 时主操作变“继续”再调用 `autopilot/resume`；不用 resume 做登录确认，不包装成审批，不加接口 | 3.2 状态矩阵、3.6、4.4、9.1 |
| 2 | `stopped` 并入 interrupted，原因“已手动停止” | 3.3 第 3 条 |
| 3 | 检查器 1280–1439 为 drawer，1440 起 docked | 7.1 断点矩阵；M3/M6 改写现有“1280 起 docked”断言并写入 CHANGELOG |
| 4 | 概览 tab 保留为会话事实页，去掉运行控制 | 2.3、5 组件树 OverviewSurface、8.2 |
| 5 | RunHeader 不显示引擎状态，不在各视图多读 engagements | 2.6、6.2 |
| 6 | 完成摘要不额外读取引擎覆盖、产物数、报告摘要，只给链接和“本页未读取” | 4.6、6.2 |
| 7 | 状态未知但时间线已完成时允许推断，必须标“推断”及依据 | 3.1、3.3 第 4 条 |
| 8 | 运行次级结构：执行 / 取证轨迹 / 推理记录 / 终端 / 接口与请求 | 2.1、2.2、4.1 |
| 9 | PR #9 已关闭，不合并、不移植、不重新打开 | 开头基线说明、1.4、8.1 |
| 10 | 设备探索 / 回放盘点本次不纳入统一状态，入口只留在“更多” | 1.2、3.2、5 组件树 MoreMenu |

确认后从 M0 开始；M0、M1 各一个提交，每步跑完停下等验收，不提前做 M2–M6。
