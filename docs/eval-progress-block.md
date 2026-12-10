# 会话概览 · 评估进度区块

位置：`/v2/#/projects/:pid/sessions/:sid?view=overview`（工作台 `view=overview`），三张概览卡片下方。
组件：`app/src/features/pentest/EvaluationProgress.tsx`（纯展示，只收 props）。
接入：`SessionOverview` 新增可选 `footer` 插槽；`WorkbenchPage` 用本页已读到的数据组装 props 传入。
开发画廊：`app/dev/eval-progress.html?state=ready|partial|paused|completed|loading|error|empty&theme=dark`（不进生产构建）。
检查与截图：`app/scripts/capture-eval-progress.mjs`，截图在 `docs/screenshots/eval-progress/`。

## 1. 设计理由

评估进度是概览的辅助信息，不是第二个仪表盘。它放在三张卡片之下、占满概览网格整行，只有边框、没有 `shadow-card`，所以视觉重量低于上面三张卡片，也不会在窄屏上挤占或遮挡它们。区块内部只有一张卡，分段靠留白而不是内框。主信号只有四个：运行状态、覆盖百分比、未检查数、待复核数，其余计数都降为 28 px 的小胶囊。启停按钮在标题行右侧，与“查看覆盖详情 / 打开复核队列”这两个只打开现有视图的动作分开放置；启停用次要按钮样式，页头的启动按钮仍是页面唯一的主按钮。

## 2. 组件树（尺寸与层级）

```
section[data-eval-progress]            rounded-card · border-jz-border · bg-jz-surface · 无阴影
  │                                    padding 16（≥761 px 为 20）· min-height 120 · 高度由内容决定
  ├─ 标题行  flex wrap, gap 12
  │   ├─ h3 “评估进度”                  text-label 600 jz-ink                 ← 层级 1
  │   ├─ 状态胶囊                       text-meta 600, rounded-pill            ← 层级 1
  │   ├─ 开始于 / 暂停于                text-meta mono jz-muted
  │   └─ 启停按钮 Button sm secondary   32 px（≤760 px 整行、44 px）            ← 层级 5
  ├─ 主体 grid  gap 16；≥1200 px 两列（列间距 24）
  │   ├─ 覆盖段  space-y 12；≥1600 px 跨两行
  │   │   ├─ 覆盖环 60×60（描边 5）+ 百分比 text-label mono      ← 层级 2
  │   │   ├─ “未检查” text-title mono + 覆盖 已检查/总数 text-meta ← 层级 2
  │   │   ├─ 六项计数胶囊  h-7（28 px）gap 6                       ← 层级 3
  │   │   ├─ 缺失原因（仅缺失时）text-meta jz-muted
  │   │   └─ “查看覆盖详情” Button sm ghost                       ← 层级 5
  │   ├─ 需关注段  space-y 8
  │   │   ├─ 待复核行  min-h 36, bg-jz-surface-2/40, 数字 text-label 600 + “打开复核队列” ← 层级 4
  │   │   ├─ 未检查评估面行  min-h 36，最多 3 个中性标签 + “另 N 项”
  │   │   ├─ 未分类资产行  min-h 36
  │   │   └─ 缺失原因（仅缺失时）
  │   └─ 分类概览段  1200–1599 px 跨两列；≥1600 px 在右列
  │       └─ 模块胶囊 h-7 rounded-pill border，最多 8 个 + “另 N 个模块”   ← 层级 6
  └─ 说明行  text-meta jz-muted，mt 16                                     ← 层级 7
```

只用现有 token：`text-meta / label / title`、`rounded-card / control / pill`、`jz-surface / surface-2 / border / ink / ink-2 / muted / brand / teal / amber / red`，按钮与骨架用 `@/components/ui` 的 `Button` / `Skeleton`。没有新增 CSS 和 token。

## 3. 数据到界面的映射

| 输入 | 界面 | 缺失时 |
| --- | --- | --- |
| `engagement` 为空 | 空态：“当前会话还没有评估轮次……”，不显示任何按钮 | — |
| `engagement.status` | 状态胶囊：未开始/运行中/已暂停/等待输入/受阻/已中断/已完成/失败/已停止；环的颜色同色系（运行=indigo，完成=teal，暂停/中断/受阻=amber，失败=red，其余=muted） | 未知值按“未开始” |
| `engagement.startedAt / pausedAt` | “开始于 MM-DD HH:mm”；已暂停且有 `pausedAt` 时显示“暂停于” | 不显示 |
| `coverage.percent` | 环中百分比 | 无 percent 时，仅当 `checked` 与 `total>0` 都读到才按 checked/total 计算；否则环中为 `—`、不画弧 |
| `coverage.unchecked` | 主信号“未检查”大号数字 | `—` |
| `coverage.total / confirmed / negative / checked / unchecked / blocked` | 六个胶囊：总数/已确认/无发现/已检查/未检查/受阻（受阻用 amber） | 每项单独 `—`（灰色），`coverage` 整体为空时显示 `missing.coverage` 原因 |
| `attention.pendingReviews` | 待复核数（主信号） | `—` |
| `attention.uncheckedAreas` | 前 3 个中性标签 + “另 N 项”；空数组显示“无” | `null` 显示 `—` |
| `attention.unclassifiedAssets` | 数字 | `—`；任一项缺失时显示 `missing.attention` |
| `classification[]` | 前 8 个模块胶囊“标签 数量” + “另 N 个模块”；空数组“暂无已分类模块” | `null` 显示 `missing.classification` |
| `loading && !data` | 骨架（环 + 两行），不出现 0 | — |
| `error && !data` | “评估进度未能读取：原因” + 重试（仅当有 `onRetry`） | — |

0 只代表读到的 0；`null / undefined` 一律是 `—`。任何计数或分段缺失时 `data-state="partial"`。

**本次接入的真实取值（工作台，未新增请求）**：`engagement.status` 取自已在轮询的运行状态；`pendingReviews` 取自已读到的发现（与页头“待复核”同口径；发现读取失败且无旧数据时为 `—`）。现有前端数据里没有评估面覆盖计数、未检查评估面、未分类资产和模块分类，所以这些字段传 `null`，界面显示 `—` 和原因“当前会话数据未提供……”。后端提供这些字段后，只需在 `WorkbenchPage` 的 `evalProgress` 中填入，组件不用改。

## 4. 回调与忙碌

| 动作 | 回调（工作台接入） | 行为 |
| --- | --- | --- |
| 启动 / 继续 / 重新运行 | `onStart` / `onResume`（无则 `onStart`） → 现有 `act('start'|'resume')` | 回调返回 Promise 时按钮显示 spinner、“处理中…”、`aria-busy`，三个动作全部禁用，直到 Promise 结束；区块本身从不显示“成功”文案，状态以父组件下次数据为准 |
| 暂停 | `onPause` → `act('pause')` | 同上 |
| 查看覆盖详情 | `onOpenCoverage` → 切到现有 `view=coverage` | 组件不导航 |
| 打开复核队列 | `onOpenReviews` → 打开现有检查器（与页头“N 项待复核”同一入口） | 组件不导航 |
| 重试 | `onRetry` → 现有 `data.refresh` | 仅错误态 |

父组件的 `busy`（页头正在启停）也会禁用区块的启停按钮。区块不自动聚焦、不自动启动。

## 5. CSS / token 变更

无。

## 6. 响应式

| 宽度 | 布局 |
| --- | --- |
| 1722 | 两列：左覆盖（跨两行），右需关注 + 分类概览；标题行按钮靠右 |
| 1440 | 两列：左覆盖，右需关注；分类概览跨两列在下方 |
| 1280 | 同 1440（覆盖与需关注并排，分类在下） |
| 1024 | 单列：覆盖 → 需关注 → 分类；按钮保持可见 |
| 760 | 单列；全部按钮整行、≥44 px 高；内边距 16 |
| 390 | 同 760；计数胶囊换行，标签截断不溢出 |

断点按视口：两列 ≥1200 px，分类并入右列 ≥1600 px，手机按钮 ≤760 px。工作台主列宽度约为视口减侧栏，1280 时主列约 1080 px，两列仍各有约 500 px。

## 7. 状态验收清单

- [x] 加载：骨架，无 0（检查：加载态文本不含 0）
- [x] 空 / 无评估轮次：中性说明，不显示按钮
- [x] 错误：简短原因 + 父组件重试
- [x] 部分数据：读到的值照常显示，缺失项 `—` + 原因（检查：部分态四项计数为 `—`）
- [x] 已暂停：状态胶囊 + “暂停于” + “继续”按钮
- [x] 忙碌：spinner、禁用、`aria-busy`，无成功文案；回调结束后恢复
- [x] 键盘：Tab 顺序 启停 → 覆盖详情 → 复核队列，每个都有焦点环；Enter/Space 触发
- [x] 窄屏：按钮 ≥44 px，不遮挡、不挤占三张卡片（检查：区块顶部在三张卡片底部之下）
- [x] 明暗主题、六个宽度无横向溢出（文档与区块内部）

`node scripts/capture-eval-progress.mjs --baseline <上一版本预览>`：473/473 通过（画廊 7 种状态 × 6 宽 × 2 主题，真实概览页 6 宽 × 2 主题，概览首屏请求与上一版本逐条相同）。

## 8. 考虑过的三种排布

- **A 整行条带（选用，内部两列）**：位于三张卡片下方，不改变三张卡片的位置和层级，窄屏自然排在最后；内部两列可以承载覆盖、需关注、分类三段而不显得拥挤。
- **B 独立两列块并入网格**：把区块拆成网格中的两格，会和三张卡片争抢同一行，1280 以下需要重新排布三张卡片，违背“不位移现有卡片”。
- **C 单行紧凑条**：环、计数、待复核、启停、链接挤在一行，1440 以下必然换行成不规则的两三行，且无法容纳分类胶囊和缺失原因。

## 9. 未改动的部分

- 路由、导航、侧栏、工作台分区：未改（`view=overview` 仍是原来的概览面）。
- 请求与轮询：`useWorkbenchData` 与 `SessionOverview` 的请求未改；概览首屏请求列表与上一版本逐条相同（`requests.json`）。
- 权限、存储键：未新增、未修改。
- 三张概览卡片：DOM、样式、数据未改；`SessionOverview` 只多了一个可选 `footer` 插槽，不传时渲染结果与之前相同。
- 启停逻辑：复用页头同一个 `act`，没有新的接口调用。
- 可独立回退：删除 `EvaluationProgress.tsx`、`WorkbenchPage` 中的 `evalProgress` 与 `footer` 传参即可恢复。

## 与仓库规则的出入

`CLAUDE.md` 要求“同一件事不出现重复的操作入口”。本需求明确要求区块内有启停和打开复核队列，而页头已有同样的启动/暂停按钮和“N 项待复核”按钮。本次按需求实现，并做了两点收敛：区块的启停用次要按钮，页头保持唯一主按钮；两处调用同一个 `act` 和同一个检查器入口，忙碌状态互相同步。是否保留区块中的启停，需要 cz 决定。
