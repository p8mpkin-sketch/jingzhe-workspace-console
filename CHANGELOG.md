# Changelog

## V3 (Jingzhe 1.0) — direction A+ "Living Instrument Panel"

Plan: `docs/v3-plan.md` (Chinese). API contracts, permissions, task and report behavior are unchanged; no backend
endpoint is added. Every result below was measured on fixtures (`app/scripts/fixtures/api.mjs`) against a production
preview build in a cloud container. Nothing has been deployed: the canary on port 8108 and production on port 8099
are untouched.

### Run workbench M2: one run action, one login confirmation, one place to decide approvals (on 9a08a99)

- **Header primary action from the projection.** `RunVM.actions` now carries `primary`, its words and the write it
  sends; SessionHeader keeps no status → action logic. idle 启动评估 · running 暂停 · waiting_login 已登录，继续 ·
  paused / interrupted 继续 · completed 重新运行 · failed 重试 (rerun and retry send autopilot/start). With no readable
  state (reading / failed / 403) the button stays in place, off, and its label and hover say why.
- **已登录，继续.** One POST `autopilot/login_done` (existing endpoint, no body), only on that click; then the status is
  read again and the page follows it. 404: no retry, status read again (an interrupted run then shows 继续, which
  alone calls resume), no success message. 403: 无权限, the action is off. Other failures keep waiting_login and say
  确认未送达：<reason> (toast and the state hover); the action can be clicked again. Never polled, never in a first load.
- **Approvals are decided in Inspector › 待处理 only.** The inspector tab 审批 is renamed 待处理 and holds the
  ApprovalPanel (批准 / 拒绝, source label 会话); trace approval rows show a pointer 在待处理中决定 instead of their own
  buttons; the header's 待处理 count is a button that opens it; the overview's 去处理 opens it too. Engine evaluation
  approvals join the panel with the engine drawer (M5): nothing new is read for them here.
- **Duplicate run controls removed.** The trace's empty-state 启动评估, the overview's 启动评估 / 继续运行, the
  composer's /启动 /暂停 /继续 /停止 commands and the workbench composer's stop button (Composer's `onStop` is now
  optional; the agent page keeps its stop). 停止, 设备探索 and 回放盘点 stay in the header's 更多 menu; 停止 still asks first.
- No layout, tab, request, permission, route or storage key change; no backend change.
- **Checks** (fixtures). `check-run-architecture` 125 / 154 (RS 7/7, RP 8/8, RG 8/8, RA 10/36 with every M2 item
  green, RD 4/5, RK 2/3, M0 89/89, RQ 15/15; against the e2b15d3 baseline 19 now pass, 0 newly fail).
  `check-workbench-shell` 99 / 99 with two assertions rewritten to the M2 rules (idle action reads 启动评估; a failed
  status read turns the action off with a reason). `check-trace` 219 checks: T6, T10, T11 and the composer group
  rewritten to the M2 rules (approve through 待处理, rows carry a pointer only, no 启动评估 in the trace, no composer
  stop, no run commands, 停止 from 更多), one check added (focus stays in the inspector after a decision).
  `tsc --noEmit` 0; token lint 0.

### Run workbench M1: one run-state projection (on 1c3924f)

- New `app/src/features/pentest/workbench/run/projectRun.ts`: `RunState` (7), `ReadState` (5), `PhaseState` (9),
  `RunVM` and the pure `projectRun()` of design §3.3–3.4. `taskStatus()` and `buildStages()` in `model.ts` are now
  adapters over it; `useWorkbenchData` builds one `RunVM` per read round and exposes it as `run`.
- Visible changes only in status words and state colors: a run whose status is empty/idle/unknown but has history is
  no longer 未开始 (completed / failed / interrupted, marked 推断 with its evidence in the hover); 等待输入 → 等待登录;
  `stopped` → 已中断 (hover 已手动停止); a phase that ended with an error step is amber 完成·有错误, never the green
  check; the current phase of a paused / interrupted run is 已暂停 / 已中断 (was skipped / reached); phases a finished
  run never reached are 未执行; the progress rule of a failed stage is red.
- No layout, request, permission, route or storage key change; the header's primary action is unchanged (M2).
  Because `stopped` now projects to interrupted, its existing primary action reads 继续 (state matrix §3.2).
- Checks (fixtures): `check-run-architecture` 110 / 154 (RS 7/7, RP 8/8, M0 89/89; against the e2b15d3 baseline
  8 now pass, 0 newly fail; RQ request sets unchanged); `check-workbench-shell` 99 / 99 (e2b15d3 99 / 99);
  `tsc --noEmit` 0; token lint 0; first-load chunks unchanged, SessionShell 497.19 → 497.98 kB.

### Run workbench M0: fixtures and architecture check (on e2b15d3, tests only)

- Adds `app/scripts/fixtures/run-states.mjs` (seven run states, three problem fixtures, six supporting scenarios for
  session 41) and `app/scripts/check-run-architecture.mjs` (154 checks, each tagged with the step M0–M4 meant to make
  it pass), plus the recorded request baseline (`run-requests-baseline.json`, 13 views) and the failure baseline of
  `e2b15d3` (`run-architecture-baseline.json`). See `docs/run-workbench-m0.md`; design in
  `docs/run-workbench-architecture.md` (PR #10).
- No file under `app/src` changed: no UI, request, permission, route or storage key change. On `e2b15d3`:
  102 / 154 pass; every [M0] check passes (89 / 89); the 52 failures are the baseline for M1–M4.

### Merge: native engine into the session workbench (on b2d24c1)

- The native engine is now one work surface inside the session workbench: `运行 › 引擎` (`?view=engine`, optional `?engagement=`). The old header button and more-menu item are removed because the session itself is already the automated assessment; the coverage detail link still switches to the engine surface. `/native-pentest?session=…` remains only as a compatibility redirect to `/projects/{pid}/sessions/{sid}?view=engine…`; no duplicate top-level navigation, header action or second session picker. No API, scope, approval or storage contract changed.

### Navigation: remove the duplicate 自主渗透 rail item (on 9d462a9)

- The rail no longer lists 自主渗透; the engine page remains at `/native-pentest` and is still opened from the session header and the workbench more menu. The command palette drops the duplicate destination too. No route, interaction or storage key changed.

### Copy: 引擎评估 #N and the inspector's 审批 tab (on 94443c6)

Two wording changes from cz's wrap-up review on 2026-12-10; no interaction, layout, request, route, permission or
storage key changed. Earlier screenshots and logs keep the old wording.

- **Engine coverage section.** The meta line reads 引擎评估 #N (was 评估 #N), and a missing evaluation reads
  引擎评估 #N 已不存在。, so the engine's evaluation is not read as the session's own run (评估尚未启动 above it).
  `check-engine-coverage.mjs` ES6, ES10 and ES23 expect the new wording; the plan stays 82.
- **Inspector.** The tab 复核队列 is now 审批: it lists approvals waiting and the current inspection target, while
  复核 elsewhere means confirming or excluding findings. Tab id `inspector`, its content and the storage key are
  unchanged. The header's 待处理 hint reads 在检查器的‘审批’标签里列出.
- **Checks** (fixtures). `tsc --noEmit` 0; build passes, first-load JS 321,027 B unchanged, SessionShell +12 B;
  check-engine-coverage 82 / 82 (the `94443c6` build fails ES6, ES10 and ES23 under the new wording);
  check-workbench-shell 99 / 99 (inspector tabs read 审批 简报 进度 日志); check-tokens 0; check-contrast 0.

### Overview engine coverage section (on 226cde3)

From `226cde3`; design and integration plan https://claude.ai/artifact/LBkcVxLgFxrz4vewNH32JN, implementation task from
cz on 2026-12-10. Notes and deviations: `docs/v3-plan.md` §13; requests: `docs/request-map.md` (Overview engine
coverage); report (Chinese): `docs/v3-acceptance.md` §17. Not Phase 11; nothing deployed; backend unchanged. No
route, page, dialog, navigation, permission, storage key or timer added.

- **Section.** 引擎评估覆盖 is the last section of the overview, inside its scroll container after 任务指令, a hairline
  section like 应用 / 环境. Engine status word (状态未知 for anything not known), evaluation id with start and finish
  time, the backend's `coverage_pct`, 已覆盖 X / 共 N 个单元, a 4 px share rule, five counts (有发现 / 未见问题 / 已测试 /
  受阻 / 未测试), at most three attention lines (top three untested check classes, blocked by reason, unclassified
  assets or 资产还没有分类), modules (six, then 另 N 类), one note, and one action 打开覆盖明细. No start, pause, review or
  approval action; no link to `view=coverage` (the evidence matrix). States: reading, no evaluation, list not read
  (重试), 403 (no retry), 404, coverage not read (重试), no cells (never 0 %), stale (时间 of the shown result).
- **Reads.** `useEngineCoverage` follows the workbench's `lastUpdated`, only on `?view=overview`: the session's newest
  evaluation from `GET /api/pentest/engagements?session_id=`, then `GET …/{eid}/coverage` only when not read yet,
  running, or its status or error changed. No new timer; an engine read in flight is not stacked; memory only.
- **Slot.** `OverviewSurface` gains optional `after`; `Share` is exported. Without `after` nothing changes; with it the
  sections above are unchanged (markup and pixels equal `226cde3`).
- **Engine page.** `/native-pentest?engagement={eid}` opens that existing evaluation through the page's own
  `loadGraph`, and follows later changes of the value while the page stays mounted (`fe31b90`, completed in round 4): another id clears the
  previous evaluation's 1.5 s timer, drops its graph, approvals, coverage and error, and loads the new one; an empty
  or invalid value clears the timer and loads nothing. `loadGraph`'s four reads are unchanged; results of reads for an
  evaluation no longer shown are dropped. Without the parameter the page reads what it read before.
- **Checks.** New `check-engine-coverage.mjs` (82: ES 36, ER 13, EL 15, EP 7, EE 11; round 4 widened it from 75:
  ER13 and EE6–EE11): 82 / 82; the same script gives EE 6 / 11 on the round-3 build and EE 9 / 11 on `fe31b90`.
  Regressions on fixtures: check-workbench-shell 99 / 99; check-workbench `--only overview` sessions 40 and 41:
  overflow 0, errors 0, focus 40 + 72 checked, 0 without ring, 0 covered; check-tokens 0; check-contrast 0;
  check-requests against `226cde3`: 49 of 50 entries equal, `?view=overview` + the list read (no evaluation);
  check-polling: 13 pages repeat the same reads at the same cadence as `226cde3`; check-v3: the same failures as
  `226cde3` (task list and task detail: S stale 18 cells, K 4, T 5, P 7) plus Q `session-overview` (the accepted list
  read; Q baseline `226cde3`, the ae1d954 build is not available).
- **First-load requests** (accepted by cz), `?view=overview` against `226cde3`: no evaluation +1
  (`GET /api/pentest/engagements?session_id=41`, ER12); with an evaluation +2 (that list read and
  `GET /api/pentest/engagements/7/coverage`, ER13). Stream, findings and coverage views equal. Fixtures plus a
  read-only real check on 2026-12-10 (local 5173 dev → 8099; evaluation #27 done, 24.4%,
  147/602; 403/404 and 30 s stay not covered): `docs/v3-acceptance.md` §17.5.
- **Size.** First-load JS 320,907 → 321,027 B (+120 B); CSS 93,771 → 94,029 B (+0.28 %). Lazy: SessionShell
  492,520 → 504,627 B (+12,107 B, gzip +3,849 B), EnginePage 19,909 → 20,498 B (+589 B, gzip +262 B; `fe31b90`: 20,189 B).

### V3 Agent composer and session rail (on the high-density rework)

From `d896976`; plan https://claude.ai/artifact/SDcFfrRyWpWsAZY8MmQkCA, confirmed by cz on 2026-12-02. Notes and
deviations: `docs/v3-plan.md` §12. Full report (Chinese): `docs/v3-acceptance.md` §16. Not Phase 11; nothing deployed.
No route, endpoint, field, permission or storage key added; the message body is still `{text, model}`.

- **Decisions (cz, 2026-12-02).** The inspector is pinned only from 1680; below it is a drawer (1440 composer 840 px).
  The session rail pages instead of virtualising. Three assertions change meaning, totals unchanged:
  `check-knowledge-agent-evidence` A1 (three panes from 1680) and the D8–D10 opening width (1440 → 1680, where the
  inspector is pinned), and one `check-v3` P assertion (jump to the last page shows v1999).
- **Composer.** The shared `Composer` gains optional `variant="panel"`, `minRows` / `maxRows`, `autoFocus` and
  `refocusAfterSend`; the workbench passes none of them and is pixel-identical at 1440 / 760. Panel: radius 22 (18 at
  ≤ 480), 108 px by default, 240 px at 8 lines then scrolls inside, 44 px round send / stop at the bottom right, one tool
  row, caption 会话 · 标题 · 任务 #id above it, one hint or blocking-reason line below, focus back after a send, no
  autofocus on touch. New tokens `--jz-radius-composer`, `--jz-text-compose` / `--jz-leading-compose`.
- **Centre column.** Start view: composer centred slightly low with the suggestions under it; in a session it is
  docked at the bottom; one width (max 960) for both.
- **Session rail.** 312 wide (280 at 1024–1279); 40 px 新建 Agent 会话; status filter 全部 / 进行中 / 已完成 / 未完成 /
  待继续·失败 with counts only after a read; 更多 row (grouping, 按风险, 只看高危, 批量). Rows ≥ 72 px: title 14/20, two-line
  summary 13/18, mono meta 12/16, glyph + word status; hairlines, no cards; current row on the selection tint with the
  bar. Pages of 20 / 50 with 第 x–y 条，共 n 条, previous / next / jump, back to page 1 on every change, the current
  session's page when it changes from outside. ↑ ↓ Home End Enter Space. Fix: 按风险 can be turned off again.
- **Not done.** Images: no agent attachment endpoint exists; the backend plan is in section 4 of the plan document.
- **Checks.** New `check-agent-ui.mjs` (94): 94 / 94 here, 17 / 94 on `d896976`. New `capture-agent-composer.mjs`.
  Regressions: check-visual 920 / 920, check-v3 2,032 / 2,032 + 14 N/A, check-knowledge-agent-evidence 686 / 686,
  check-trace 218, check-density 110, findings-evidence 340, artifacts-reports 282, workbench-shell 99, tasks 363,
  dashboard-reports 519, redirects 28, projects 43, findings-tab-count 46; check-tokens 0, check-contrast 0; requests of
  50 routes and views identical to `d896976`; the workbench composer pixel-identical at 1440 / 760. The rail tabs
  became 14 px after check-visual flagged them at 13 px.
- **Size.** First-load JS 319,530 → 319,527 B (−3 B); CSS 92,603 → 93,518 B (+0.99 %). Lazy: AgentPage +2,387 B,
  Composer chunk +7,791 B.
- **Screenshots.** `docs/screenshots/v3/agent-composer/` (116).

### V3 high-density visual rework (on the visual polish)

Presentation only, from `e930baa`; plan https://claude.ai/artifact/RXKecqMovjfNWfFoTnaPCG, confirmed by cz on
2026-12-02. Tokens and deviations: `docs/v3-plan.md` §11. Full report (Chinese): `docs/v3-acceptance.md` §15.
Not Phase 11; nothing deployed.

- **Decisions (cz, 2026-12-02).** P0 stays orange (findings are never red); P0 is the only priority on a ground
  (light orange). Selected rows and nodes use the selection tint with a 3 px brand bar (rows) or a 2 px brand outline
  (graph nodes). Four accepted assertions move from surface-2 to the selection tint, totals unchanged:
  `check-findings-evidence` F3, R2, S2 and `check-artifacts-reports` A5.
- **Tokens.** Text roles: ink for titles, names, messages, values, tabs and buttons; ink-2 for headers, keys and
  secondary lines; muted only for 12 px metadata. New `code` 12/18, `log` 13/18. Radii tag 4, card 10, panel 12.
  Warmer, deeper canvas and border, a `divider`, soft grounds for teal / amber / orange / red, two graph category
  colours (`node-entry`, `node-config`), `--jz-shadow-select` with `.jz-current`, `.jz-scroll-fade`.
- **Terminal.** A structured log: time, level, source, type, message, detail. Level is a glyph, a word and a colour.
  Runs of 8+ info / debug lines fold into counted groups; identical neighbours become one row ×n; errors, warnings and
  findings never fold. Long JSON folds to "详情 · N 个字段" and opens in a code panel beside the list. Six level
  switches with counts. Still virtualised (45 DOM rows for 6,000 lines). Columns fold at 1024 / 760; two-line rows at 390.
- **Findings.** Rows 40 → 64 with two lines: title 15/20 semibold ink, then the rule id (mono ink-2) and the surface
  (muted). Status 13 with its glyph; column headers 12 semibold ink-2; the detail uses `PaneHeader`, `PropertyList`,
  `Subhead` and `CodeBlock`. States keep the column header above them.
- **Evidence graph.** Nodes 208×48 r6 → 208×56 r10 with a 3 px category rule and a coloured type icon (entry plum,
  config slate blue, structure neutral, approval amber, finding orange). The selected node's relations are brand 2 px
  on top; the rest border-strong 1 px.
- **Shared.** `CodeBlock`, `PropertyList`, `PaneHeader` (not exported from `components/ui/index.ts`); five `pre` blocks
  move to `CodeBlock`. `DataTable`, `Tabs`, `Drawer`, `Dialog` text roles. `check-tokens` 1 → 0 (the table edge fade).
- **Checks.** New `check-density.mjs` (110): 110 / 110 here, 41 / 97 on `e930baa`. New `fixtures/density.mjs`
  (6,000 hook events, used only through route overrides) and `capture-density.mjs`. `check-contrast.mjs` gains the
  tint and category pairs.
- **Size.** First-load JS 319,530 → 319,530 B (+0 B, budget +30 B); CSS 91,431 → 92,603 B (+1.28 %, budget +2 %).
- **Screenshots.** `docs/screenshots/v3/density/` (before / after 50 each).

### V3 visual polish (on the visual-system rework)

Presentation only, from `234ed35`; plan https://claude.ai/artifact/B4AQUNsnjVTAzsq5toM8ZF, confirmed by cz on
2026-11-30. Full report (Chinese): `docs/v3-acceptance.md` §14.

- **Rail.** Three parts (brand and action, groups, footer). The groups shrink and scroll, never grow; the footer sits
  outside the scroll. The phone drawer is as tall as its content (no empty panel below the footer, which was 201 px
  at 390×844) and capped at the window. In a 520 px window the footer no longer covers the last two nav rows.
- **Project names.** Wrap in full (`.jz-wrap` in `design/tokens.css`) inside a 26rem column, instead of truncating.
  A long name no longer widens the table (1440: 1248 → 1142 in a 1192 box). Cards show the whole name.
- **Project filter counts.** No numbers before the list is read: 读取中… while loading, 无权限 on 403 (permission
  state, no retry), 未读取 on another failure. When the sessions read failed, no 没有会话 / 未识别 (N).
- **Reports table.** The type moves into the meta line under the name. The name column is capped at `max-w-60`;
  template and time do not wrap. At 1024 the table is 742 in a 742 box (was 853) and rows are 64 again. `DataTable`
  falls back to in-table scrolling with a hint and an edge fade, never page scrolling.
- **Checks.** `check-visual.mjs` group P (120): 120 / 120 here, 72 / 120 on `234ed35`. `capture-visual.mjs --polish`.
  One read in `check-dashboard-reports.mjs` F6 now finds the time column by its header. Regression unchanged in
  number; check-v3 2,032 / 2,032 + 14 N/A.
- **Size.** First-load JS 319,501 → 319,530 B (+2.99 % against `8472c39`), CSS 90,902 → 91,431 B.
- **Screenshots.** `docs/screenshots/v3/visual-polish/` (before / after 44 each).

### V3 visual-system rework (on Phase 10)

Presentation only, from `8472c39`: no route, endpoint, field, permission, storage key, filter field, URL parameter,
polling or delete flow was added or changed. Decided with cz on 2026-11-30 (audit and plan:
https://claude.ai/artifact/TksDGWw1zEKB6tVrfKc9hk). Full report (Chinese): `docs/v3-acceptance.md` §13.

- **Tokens.** Names kept, values changed, hue unchanged; added nav 14, name 15, tiny 11, metric 28 / 32, rail 248 / 64,
  nav row 44, controls 28 / 32 / 40, table head 36, rows 40 / 56 / 64, icons 16 / 18 / 20, glyph 14. `ink-2` and `muted`
  one step stronger so 12 px meta keeps AA.
- **Shell.** Rail 248 (collapsed 64) with groups 工作区 / 智能, 44 px rows, 20 px icons, a 3 px bar on the current page,
  the footer right after the groups (sticky only on overflow), the version in the top bar. The top bar shows parent
  breadcrumbs only. The slow-read notice counts the page's first reads, names them (正在读取：项目列表) and leaves when
  they answer; polls and streams are not counted.
- **Components.** `FilterBar` (tabs, search, ≤ 3 filters, 更多筛选 popover, removable chips, 清除全部) shared by projects,
  tasks, reports, evidence and knowledge; one pager (第 x–y 条，共 n 条 · 每页 · 页码 · 跳至); `Metric` with a 20 px
  icon and a 28 / 32 value; buttons 28 / 32 / 40, disabled without opacity; status as glyph + word everywhere (no bare
  dots, no tinted capsules); table head 12 semibold, names 15, meta 12 mono, rows 56 / 64 (evidence and workbench 40).
- **Checks.** New `app/scripts/check-visual.mjs` (F type, N rail, G glyphs, W row actions, MF more-filters popover, SL
  slow reads): 800 / 800 here, 682 / 784 on `8472c39`; each group turns red under its `--inject` fault. Existing checks
  adapted in 4 places (rail widths, two task toggles now in 更多筛选, new overview labels); `check-v3.mjs` unchanged and
  2,032 / 2,032 + 14 N/A. Full regression unchanged in number.
- **Size.** First-load JS 310,258 → 319,501 B (+2.98 %), CSS 90,350 → 90,902 B (+0.61 %).
- **Screenshots.** `docs/screenshots/v3/visual-rework/` (before / after 112 each, 42 scenes).

### V3 Phase 10 — Site-wide acceptance, accessibility, responsive, performance, cleanup

No feature, route, endpoint, field, permission or storage key was added or changed. E1–E6 of the plan were confirmed
with their defaults. Full report (Chinese): `docs/v3-acceptance.md`.

- **One acceptance check.** `app/scripts/routes-v3.mjs` (14 pages, 36 views, the login entry: 51; state applicability
  table; `capture.mjs` uses it) and `app/scripts/check-v3.mjs`: R layout 612, S states 1080 (14 cells N/A), K keyboard
  67, A semantics 51, M motion 52, T tables 44, L long text 28, P performance 43, PR print 4, Q requests 65. Six states
  run at 1440 / 390 in both themes on all 38 surfaces that read data of their own, and at 1024 / 760 in light on the 14
  pages only. Every group has a fault injection (`--inject`) that turns it red.
- **Before / after.** The same check on `ae1d954`: 1,747 / 1,967 (Q not run against itself). This build: 2,032 / 2,032,
  plus 14 N/A cells (stale on finished task detail and the report reader, which read once without refresh or polling).
- **Performance.** First-load JS 671,801 B → 310,258 B (gzip 204,973 → 92,399): `manualChunks` keeps only `react` and
  `vendor` (lucide-react, zustand). ECharts loads only with `KnowledgeGraph`. Every page loads less JS than on
  `ae1d954` (−14 % to −78 %). Task list virtualised at 100 / 200 per page (table and cards, keys, `?focus=`, return
  from detail); evidence and the Agent session rail virtualised above 100 rows (E4). A row kept rendered far from the
  window keeps its gap, so the scroll height never collapses.
- **States.** A shell line (仍在读取) when a GET `/api` read has been pending for 2 s and the page shows no slow note of
  its own (`services/pendingReads.ts` observes `fetch`, sends nothing). Device counts use three words everywhere: 未读取,
  无权限, 未连接 only when 0 devices were read (rail entry, tasks, projects, new assessment). New assessment separates a
  failed device read, 403 and a stale list. No 0 or “没有…” before a read on tasks and projects. Clusters 403 shows no
  retry. Agent says when the read list is empty.
- **Keyboard and semantics.** Menus, popovers, the model selector, notifications and the Agent inspector drawer move
  focus in on open and back to the trigger on Escape; dialogs skip hidden first candidates; Home / End on the workbench
  tab bar; the stage stack scrolls a focused row out from under its real sticky height; label ring for visually hidden
  inputs. Workbench credentials, clusters and both task timeline tables use `DataTable` (record cards at 760).
- **Cleanup.** Removed `services/websocketBridge.ts` and `components/ui/toast/index.ts` (unreachable from `main.tsx`),
  nine unused hand-written CSS classes, and the empty `dockview` chunk. Method and list in `docs/v3-acceptance.md` §8.

| Check (fixtures, this build) | Result |
| --- | --- |
| `check-v3.mjs` | 2,032 / 2,032 + 14 N/A: R 612, S 1,066, K 67, A 51, M 52, T 44, L 28, P 43, PR 4, Q 65 |
| artifacts-reports, tasks, dashboard-reports | 282/282, 363/363, 519/519 |
| findings-evidence, findings-tab-count, workbench-shell | 340/340, 46/46, 99/99 |
| projects, redirects, trace, knowledge-agent-evidence | 43/43, 28/28, 218/218, 686/686 |
| catalog fallback, legacy retirement | pass, pass |
| Workbench sessions 40 and 41 | overflow 0, page errors 0; focus 1132 and 1726 stops, 0 without indicator, 0 covered |
| Polling | 13 routes, same endpoints and cadence as `ae1d954` (event streams excluded) |
| Request set (`capture.mjs --views`) | 50 routes and views identical to `docs/screenshots/v3/phase-9/requests.json`; Q: 51 entries equal to `ae1d954` |
| Tokens, contrast, `tsc` + build | 0, 0, pass |

`check-tasks.mjs` reads the rows of a virtual page by scrolling it (its 363 checks and expectations are unchanged).

Chunks (bytes, gzip): main `index` 80,284 (26,162; `ae1d954` 75,342); `react` 164,788 (53,710); `vendor` 65,186
(12,527; was 431,671); `SessionShell` 479,688 (150,209; was 297,316, now holds the workbench-only libraries that were in
`vendor`); `TaskListPage` 30,209 (10,701); `EvidencePage` 15,500 (5,885); `AgentPage` 68,894 (21,826); `NewAuditPage`
58,373 (19,662).

Not done (debt, see the report): AI assistant session rail virtualisation; sticky task tabs and the 清理失败任务 position;
per-view slow notes for 24 views (the shell line covers them); six states at 1024 / 760 for the 24 views. Screenshots:
`docs/screenshots/v3/phase-10/` (280). Rollback: `git revert` of this commit returns to `ae1d954`.

### V3 Phase 9 acceptance fix — Device list states, Agent → 系统 › 运行, `useAgentSession` documented

cz did not accept `793b266`. This commit, on top of it, fixes the three points; no route, endpoint, request, API
contract, permission or storage key is added or changed.

- **系统 › 设备 has its own read states.** The shell's single 8 s device poll (`layout/useDevicePoll`) also writes a
  read-only display field `usePentest.devicesRead` (`settled`, `read`, `error`); its request, cadence and endpoint are
  unchanged and the tab sends no device request of its own (same count as `777f03e` in 9.4 s). Skeleton before the first
  answer and a slow note after 2 s; 设备列表未读取 with 重试 (re-runs the same poll once) on a failure; 无权限 without
  retry on 401/403; 没有已连接的设备 only for a list read with no rows; a later failure keeps the last list under
  最近一次刷新未成功. A failed or refused read never shows the empty state.
- **Agent inspector → 系统 › 运行.** A link to `/system?tab=runtime` (existing route) for the web setting and run state,
  reachable with Tab and with a visible focus ring. Before navigating, the Agent history entry records the open session
  (router state, not storage); Back reopens the inspector (pinned pane or drawer) on that session with focus on the link.
  The drawer now closes on Escape and returns focus to 运行详情.
- **`useAgentSession` (option A).** The two read-only display fields `listRead` and `webKnown` stay; plan and capability
  matrix now say so and drop the earlier “一行不改” statement. Request sets equal `777f03e` on first load and when the
  session list or the web setting fails.
- **Checks.** `check-knowledge-agent-evidence.mjs` gains group D (14: device failure, 403, slow, stale, read empty, no
  request of its own, link keyboard / target / focus back at 1440 and 1024, Escape, request sets with failing reads); the
  S devices cells now also require the device list's own state block. Against the `793b266` build D fails 11 of 12
  reached checks and S devices fails 32 of 48 cells.

| Check (fixtures, this build) | Result |
| --- | --- |
| `check-knowledge-agent-evidence.mjs` | 686/686: K 32, R 28, A 36, E 20, Y 26, C 16, T 12, Q 22, KB 12, V 84 (288), D 14, S 384 |
| artifacts-reports, tasks, dashboard-reports | 282/282, 363/363, 519/519 |
| findings-evidence, findings-tab-count, workbench-shell | 340/340, 46/46, 99/99 |
| projects, redirects, trace | 43/43, 28/28, 218/218 |
| catalog fallback, legacy retirement | pass, pass |
| Workbench sessions 40 and 41 | overflow 0, page errors 0; focus 1132 and 1726 stops, 0 without indicator, 0 covered |
| Request set (`capture.mjs --views`) | 50 routes and views identical to `docs/screenshots/v3/phase-9/requests.json` |
| Tokens, contrast, `tsc` + build | 0, 0, pass |

Chunks (bytes, gzip): main `index` 75,342 (24,242; `793b266` 74,956); `AgentPage` 66,418 (20,771; `777f03e` 71,206);
`AgentInspector` 8,107; `SystemPage` 48,467; `DevicesTab` 3,403.

Known gap: the rail's device entry still reads 未连接 when the poll fails (shell, outside Phase 9). Phase 7 virtual
scrolling is still open. Screenshots: `docs/screenshots/v3/phase-9-fix/`. Rollback: `git revert` of this commit
returns to `793b266`.

### V3 Phase 9 — Knowledge, Agent, evidence, system

`/knowledge` reviews candidates with their reasons, `/evidence` is its own page, the Agent uses the shared composer,
`/system` is seven tabs, and the AI assistant archive no longer uses browser dialogs. No route, endpoint, field,
payload, permission or storage key changed or was added (`apksec-skills-local` and `agent-inspector` unchanged);
`docs/capability-matrix.md` (“Knowledge, agent, evidence, system (V3 Phase 9)”) gives the owner of each of the 82
capabilities of the former pages. The six decisions of the plan (D1–D6) were confirmed with their defaults.

**`/knowledge` (`KnowledgePage`, `LibraryTab`, `SkillDetail`, `ReviewTab`, `CandidateRow`, `KnowledgeGraph`).**

- Two tabs on `?tab=` (D1): 技能库 and, for admins, 候选审核; a non-admin with `?tab=review` returns to the library
  and the parameter is removed. A readout row (条目, 蒸馏草案, 本地条目, 实战记录, 待审候选) counts what was read and
  says 未读取 / 无权限 otherwise.
- The library is a table (cards below 900 px) with category buttons, search, four sorts and paging; a row opens a
  drawer with the facts, the actions (enable, disable, promote, delete with an outcome per kind), mounting and the
  source text. Rescan, imports, a local entry and distill moved into the header's 更多 menu as dialogs.
- Every candidate row shows its reason and source: the pre-review verdict and reason from `note`, the evidence refs
  (copyable), the source, the task link and the session (D2: no admin reason is collected; missing fields say so).
  Filter by pre-review verdict; 预审 explains 429 and 403; single approve, reject and batch decisions go through
  confirms that repeat the reason and source; decided candidates stay listed with their decision time.
- The relation graph sits in a disclosure and loads ECharts only for a result.

**`/evidence` (`EvidencePage`).** The former discovery page: four counts (候选路径 is now 待证假设), the stages, the
source filter plus a search (D3), confirmed rows from the workbench's `EvidenceRow`, the detail beside the list from
1280 px (a drawer below) with 复制标识, coverage, and unresolved candidates by app.

**`/agent`.** The input is the Phase 4 `Composer` with three optional props (`modelPicker`, `modeControl`,
`sendWhileRunning`), all off in the workbench: model picker, mode locked to the session, `/新会话 /分支 /导出轨迹
/联网`, task and session chips, elapsed time from the moment of sending, and only 停止 while a reply runs (D5). 403
and 429 keep the text. After an approval, focus returns to the input. Deletes use the kit confirm. The session list
has loading, 未读取 + 重试, 无权限 and stale states, and an unread web setting is no longer shown as off.

**`/system`.** Seven tabs on `?tab=` (D4): 模型, 运行 (web switch, web service, concurrency), 设备 (devices from the
shell poll, nodes), 诊断 (resource use, suggestion feedback), 审计日志, 用户与权限, API Token. A tab reads its
endpoints the first time it is opened; non-admins get the page permission state. 模型与运行 is in the account
menu and every tab in the palette.

**AI assistant archive.** Run-once, delete, batch delete (still 不可恢复) and rename are kit dialogs (D6); the
session list has its own read states and a 刷新; the archive note links to the Agent.

**Retired.** `features/skills/*`, `features/discovery/DiscoveryPage.tsx`, `features/agent/components_agent/AgentComposer.tsx`.

**Fixtures (fields and entries only).** Candidates 1–6 with note, evidence refs, source and session (4 approved, 5
rejected); skills with scene, path, uses, wins, last verified; Agent session `a2` running and waiting on one
approval; `resource-stats` with `llm` and `slots`. `capture.mjs` also opens 候选审核 and the 运行 / 设备 / 诊断 tabs.

**Checks.** New: `scripts/check-knowledge-agent-evidence.mjs`, 672 checks in eleven groups (K knowledge 32, R review
28, A Agent 36, E evidence 20, Y system 26, C confirms 16, T retired 12, Q requests 22, KB keyboard 12, V widths and
themes 84, S states 384). Run against the `777f03e` build, the functional groups pass 17 of 204.

Writing it and reading its state screenshots found defects in this phase's own code, fixed here: the Agent's slash
menu was clipped by its wrapper (unclickable in the start view); the session delete buttons of the Agent and the
archive appeared only on hover, so keyboard users could not reach them and focus could not return after the
confirm; an unread library still showed “共 0 项”, the model health row showed 0 providers and 0/0 keys, and the
Agent session list showed “任务 0 / 测试 0” for a list that was not read; below 1024 px the Agent's 403 and loading
states left most of the column blank and the archive's list states were hidden in its drawer.

No existing check changed and no total dropped.

| Check (fixtures, build of this commit) | Result |
| --- | --- |
| `tsc --noEmit`; `npm run build` | pass |
| Main chunk 74.96 kB, 24.12 kB gzip (74.39 kB / 23.94 kB at `777f03e`; budget ±1 kB, cap 350 kB) | pass |
| `KnowledgePage` 49.84 kB, 16.39 kB gzip (was `SkillsPage` 55.27 kB with the graph); `KnowledgeGraph` 5.20 kB and ECharts load only for a graph result | pass (≤ 55 kB) |
| `EvidencePage` 13.53 kB, 4.98 kB gzip (was `DiscoveryPage` 8.57 kB) | pass (≤ 14 kB) |
| `AgentPage` 65.46 kB, 20.48 kB gzip (71.21 kB before); `AgentInspector` 7.45 kB lazy; `Composer` 15.67 kB is one shared chunk for the Agent and the workbench | pass (no increase) |
| `SystemPage` 48.45 kB, 15.24 kB gzip (45.82 kB before); `RuntimeTab` 4.06, `DevicesTab` 2.97, `DiagnosticsTab` 3.20 kB lazy | pass (≤ 50 kB) |
| `AiAssistantPage` 45.79 kB, 15.38 kB gzip (49.41 kB before); `ArchiveDialogs` 1.86 kB and `InspectorPanel` 6.58 kB lazy | pass (no increase) |
| Token lint | 0 |
| Contrast (`check-contrast.mjs`) | 0 failing pairs |
| Knowledge, Agent, evidence, system (`check-knowledge-agent-evidence.mjs`): K 32, R 28, A 36, E 20, Y 26, C 16, T 12, Q 22, KB 12, V 84, S 384 | 672 of 672 (functional groups on `777f03e`: 17 of 204) |
| Dashboard and reports (`check-dashboard-reports.mjs`) | 519 of 519 |
| Artifacts and reports (`check-artifacts-reports.mjs`) | 282 of 282 |
| Tasks (`check-tasks.mjs`) | 363 of 363 |
| Findings and evidence (`check-findings-evidence.mjs`) | 340 of 340 |
| Tab count (`check-findings-tab-count.mjs`) | 46 of 46 |
| Workbench shell (`check-workbench-shell.mjs`) | 99 of 99 |
| Projects (`check-projects.mjs`) | 43 of 43 |
| Redirects (`check-redirects.mjs`) | 28 of 28 |
| Trace (`check-trace.mjs`) | 218 of 218 |
| Catalog fallback, legacy retirement | pass, pass |
| Workbench, 20 surfaces × 4 widths × 2 themes, sessions 40 and 41 (`check-workbench.mjs`) | overflow 0, page errors 0; focus: 1132 and 1726 stops checked, 0 without an indicator, 0 covered |
| Polling (`check-polling.mjs`, 13 routes × 65 s) | same repeating requests as `777f03e` on every route; first-3 s duplicates differ only in the fixture SSE reconnect count |
| Request set per route (`capture.mjs --views`) | the 46 routes and views of the Phase 8 log identical; the four new tab views add only their own reads (`docs/request-map.md`) |

Known gaps (closed by the acceptance fix above): no Agent inspector link to 运行; no device list read state;
`useAgentSession` gained two read-state fields (requests unchanged). The Phase 7 virtual scrolling debt is still open.

Screenshots and reports: `docs/screenshots/v3/phase-9/`.

Rollback: `git revert` of this one commit restores the Phase 8 pages; `777f03e` stands on its own.

### V3 Phase 8 — Overview signal and scoped reports

`/dashboard` is rebuilt as a global signal of the workspace and `/reports` lists every report under one scope bar.
No endpoint, field, payload, permission, storage key or route changed or was added; `docs/capability-matrix.md`
(“Dashboard and reports (V3 Phase 8)”) gives the owner of each capability of both pages. The five decisions of the
plan (D1–D5) were confirmed with their defaults.

**`/dashboard` (`DashboardPage`, `GlobalSignal`, `RecentWork`, `useDashboardReads`, `readout`).**

- A conclusion sentence built only from numbers that were read; 现在需要处理 with one action per item (failed tasks →
  `/tasks?status=failed`, critical findings → the findings view of the session with most of them, offline nodes →
  查看节点, which expands the node list in place); a readout row (运行中, 排队, 失败, 已完成, 总数, 风险发现, 节点).
- Running work with the stage of each task and links to its task and session.
- Recent assessments: application with its packer, project name (D3: one `GET /api/pentest/projects`, linked to the
  project, or 未归属项目), risk score as the backend returns it (D4: no letter grades; 未读取 when the summary was not
  read), findings, session (open or 创建会话) and report. Session events beside it, with filters.
- Risk domains as a list sorted by count with orange bars (D2): no radar, no 合规均分, no ECharts on this page.
- The model readout left the page (D1); it stays on /system → 模型, reachable from the navigation and the account menu.
- Every number has five states: read, loading, 未读取 (failed, with 重试), 无权限 (no retry wording), and stale
  (最近一次刷新未成功, value kept). Nothing that was not read is shown as 0. Non-admins send no `/api/nodes`.

**`/reports` (`ReportsPage`, `ReportTable`, `reportScopes`).**

- Scopes 全部 / 会话报告 / 项目报告 / 单应用报告 (`?scope=`, omitted for 全部; an unknown value is removed). With no
  parameters the page opens on 全部, which now includes project and single-app reports (D5).
- Project reports are read from the existing `GET /api/pentest/projects/{pid}/reports`, four projects at a time, each
  once per load; the page says “x/y 个项目已读取” and names unread and refused projects; one failing project does not
  hide the others, and 重新读取 reads only those that did not answer.
- 会话报告 keeps the hub (preview, cards, table, risk filter, sort, batch export); its KPI band is gone and a summary
  that was refused or failed says 无权限 / 未读取 instead of “—”.
- `ReportTable` is the one row and action component for 全部, 项目报告, 单应用报告 and the project 报告 tab. Download is
  one menu (PDF, DOCX) with the same request and file name as before.
- Back from the reader restores the scope and the focus on the row that was opened.

**Fixtures.** `nodes` carries node ids, devices and heartbeats; `events/recent` has six events; `domain-summary`
has `by_session`; `severity-summary` has `by_severity`, `sessions_scanned`, `sessions_total`; project reports mix
the kinds project, portfolio and app, and project 2 has two reports. The empty variant now empties maps keyed by id
and zeroes maps of numbers (`emptied()` in `fixtures/api.mjs`). `capture.mjs` also opens the three report scopes.

**Checks.** New: `scripts/check-dashboard-reports.mjs`, 519 checks in ten groups (G overview 24, W recent work 21,
Z no false zero 30, F scope filters 36, L deep links 13, P project scope 13, X exports against the 470c6bf build 14,
K keyboard 8, V widths and themes 72, S states 288). Same rules as Phase 7: every wait has a limit, nothing is
skipped, the total is fixed by a plan table.

Writing it found two defects in this phase's own code, fixed here: paging in 全部 / 项目报告 / 单应用报告 was
clamped to the page count of 会话报告, and a `?taskId=` or `?sid=` deep link read every project's reports before
the reader opened (four requests the reader does not use).

No existing check changed and no total dropped.

| Check (fixtures, build of this commit) | Result |
| --- | --- |
| `tsc --noEmit`; `npm run build`; main chunk 72.46 kB, 24.08 kB gzip (72.40 kB before; budget 350 kB); `DashboardPage` 28.08 kB, 9.68 kB gzip, and it no longer loads the ECharts chunk (482.79 kB); `ReportCenterPage` 82.08 kB, 28.29 kB gzip | pass |
| Token lint | 0 |
| Contrast (`check-contrast.mjs`) | 0 failing pairs |
| Dashboard and reports (`check-dashboard-reports.mjs`): G 24, W 21, Z 30, F 36, L 13, P 13, X 14, K 8, V 72, S 288 | 519 of 519 |
| Artifacts and reports (`check-artifacts-reports.mjs`) | 282 of 282 |
| Tasks (`check-tasks.mjs`) | 363 of 363 |
| Tab count (`check-findings-tab-count.mjs`) | 46 of 46 |
| Findings and evidence (`check-findings-evidence.mjs`) | 340 of 340 |
| Workbench shell (`check-workbench-shell.mjs`) | 99 of 99 |
| Projects (`check-projects.mjs`) | 43 of 43 |
| Redirects (`check-redirects.mjs`) | 28 of 28 |
| Trace (`check-trace.mjs`) | 218 of 218 |
| Workbench, 20 surfaces × 4 widths × 2 themes, sessions 40 and 41 (`check-workbench.mjs`) | overflow 0, page errors 0; focus: 1132 and 1726 stops checked, 0 without an indicator, 0 covered |
| Polling (`check-polling.mjs`, 13 routes × 65 s) | same repeating requests and intervals as `470c6bf` on every route; no duplicate read in the first 3 s except the fixture SSE reconnects |
| `/dashboard`, `/reports` and its scopes, project 报告 tab at 1440 / 1024 / 760 / 390, light and dark (`capture.mjs`) | overflow 0, page errors 0 |
| Request set per route vs a `470c6bf` build on the same fixtures | 4 routes differ, as listed in `docs/request-map.md` (“V3 Phase 8”); every other route and view identical |

Known gaps: the Phase 7 virtual scrolling debt is not addressed; project reports are read per project because
there is no cross-project report endpoint, so 全部 costs one request per project (4 in parallel); the hub table view
of 会话报告 keeps its own columns rather than `ReportTable`, because its columns exist only for session reports.

Screenshots and reports: `docs/screenshots/v3/phase-8/`.

Rollback: `git revert` of this one commit restores the Phase 7 dashboard and report center; `470c6bf` stands on
its own.

### V3 Phase 7 — Task list and task detail

`/tasks` is rebuilt as the V3 task list and a task has its own page, `/tasks/:id`, the only route this phase adds.
The former task page (`TaskCenterPage.tsx`) and its detail drawer are retired; `docs/capability-matrix.md`
(“Tasks (V3 Phase 7)”) gives the owner of each of its 37 capabilities, plus one new filter. No endpoint, field,
payload, permission, storage key or backend change; no existing route changed. The Phase 6 artifact browser, report
reader and task dialog, the rule cards, the structure canvas and the 运行记录 tab of a project are untouched.

**`/tasks` (`TaskListPage`, `TaskTable`, `TaskRow`, `BatchUnpackSummary`).**

- Header: title, a readout (concurrency, running, queued, online devices), 刷新, 导出, 清理失败任务, 新建评估. Status
  tabs 全部 / 运行中 / 排队 / 失败 / 已完成. Toolbar: search, type (new, from `kind`), packer, owner, 仅部分完成,
  隐藏即时失败. Table with paging, selection across pages (the bulk bar states “跨 N 页”), select the page, and the
  four bulk actions. `?status=`, `?focus=`, `done&partial=1` and the old `degraded` open as before; a press on a
  status tab now also writes `?status=`.
- A task is two lines. The second holds the failure reason in full (selectable, with 复制, never only in a
  `title`), the live progress of a running task, or the reason of a partial result.
- Pressing a row (or Enter / Space on it) opens `/tasks/:id`. 会话 and 产物 are buttons in the row; 报告 is a button
  from 1440 and a menu item below; the row menu holds 详情, 重新运行, 向智能体提问, 删除. A failed task has 重新运行 in
  the row. The artifacts entry follows the rule of `766a717` (a finished audit or unpack, or a linked session) and
  does not ask the artifacts endpoint.
- Counts that were refused or failed say “未读取”; nothing unread is shown as 0. States: loading, slow, error with
  重试, forbidden without retry wording, empty, no match, stale.
- A table from 1024 (1280 before), cards below; between 1024 and 1279 the row buttons show their icon and keep
  their names.
- Removed panels, with their data still on the page: the fact row (now the header readout), the “running now” lanes
  (the 运行中 tab, each row with its progress) and the session rail (会话 in the row).

**`/tasks/:id` (`TaskDetailPage`, `TaskHeader`, `TaskOutput`, `TaskTimeline`).**

- Header: back, title, status, stage, duration, counts, owner; 打开会话, 重新运行, 更多 (向智能体提问, 删除任务).
- The workbench `RunStrip`, fed with the stages the task's progress text names; the failure reason on its own line
  under it, complete, with 复制.
- Tabs (a `tablist`): 输出, 产物, 时间线; the report is a link to `/reports?taskId=`.
- 输出 is the workbench `StageStack`: monospace, grouped by stage, with search and a hit count, copy, download,
  follow, pause on scrolling up, pin and wrap. A stage exists only if the progress text names it; text that names
  none is one stage called 输出 and the page says so. A `.log` file at the top of the task's artifact list (at most
  512 kB) and the unpack result of the task row are two more groups, each labelled with its source; they are not
  stages.
- 时间线: the task's own times; its stages with “未记录” for start, end and duration (the backend records none and
  nothing is worked out); and, for a task with a linked session, the steps of that session in a separate block that
  says they are the session's.
- 产物 embeds the Phase 6 `ArtifactBrowser`.
- States: loading, slow, forbidden (no retry), error (重试), not found (“在已读取的 2000 条任务里没有 #id，可能已删除。”),
  stale, no output. A refused counts read shows “未读取”.
- Polling: the full list (`GET /api/tasks?limit=2000`) every 10 s, only while the task is running or queued and the
  page is visible; one read when the page becomes visible again; it stops when the full list says the task ended.
  No status-filtered or `limit=50` list is requested.
- Escape returns to `/tasks?focus=<id>` and the focus lands on that row; with a menu or dialog open it closes that
  first.

**Shared code.** `RunStrip` is used as it is. `StageStack` has two new optional props, `renderRow` and
`stageSummary` (`StageHead` takes the matching optional `summary`); without them it renders exactly as before, which
the trace check and the workbench matrix below confirm.

**Checks.** New: `scripts/check-tasks.mjs`, 363 checks in seven groups (L list 87, R row entries 42, D detail 65,
S states 53, K keyboard 26, W widths and themes 64, Q requests and polling 26). Every wait has a limit; a missing
control fails at once with “entry missing”, a wrong result with “state rendering”; nothing is skipped; the total is
fixed by a plan table, so a group that stops early has its remaining checks recorded as failures. Filters are
checked by row count and row ids against a second implementation of the rules inside the script.

Writing it, and reading its state screenshots, found five defects, fixed in this commit: the log file of a task was
read as JSON and shown as `{}`; Escape with the 更多 menu open left the detail page; at 1024 the row buttons wrapped
onto three lines; one upward scroll of more than about 200 px did not pause following in a long output; and while
the list was loading, failed or refused, the two toolbar switches and 清理失败任务 printed “(0)” for a list that had
not been read (they now carry a number only once it has).

`check-artifacts-reports.mjs` keeps 282 checks; three of group T are reworded because what they pressed changed:

- “T1 a queued task without a session …” — it checked that pressing such a row opened nothing. A row now opens the
  task detail: the check asserts `/tasks/106` opens, with no dialog and no list read.
- “T7 the task detail keeps its 浏览产物 button …” — the drawer and that button are retired. The check now opens
  `/tasks/100` through 详情 and asserts the 产物 tab shows the permission state without retry wording.
- “T7 Escape closes it and focus is back on a control of the row” — now Escape returns from the detail to the list
  and the focus is on row 100.

No other check changed, and no total dropped.

| Check (fixtures, build of this commit) | Result |
| --- | --- |
| `tsc --noEmit`; `npm run build`; main chunk 72.40 kB, 24.05 kB gzip (71.97 kB before; budget 350 kB); `TaskListPage` 25.46 kB, 9.72 kB gzip; `TaskDetailPage` 27.91 kB, 10.51 kB gzip (`TaskCenterPage` was 38.60 kB) | pass |
| Token lint | 0 |
| Tasks (`check-tasks.mjs`): L 87, R 42, D 65, S 53, K 26, W 64, Q 26 | 363 of 363 |
| Artifacts and reports (`check-artifacts-reports.mjs`) | 282 of 282 |
| Tab count (`check-findings-tab-count.mjs`) | 46 of 46 |
| Findings and evidence (`check-findings-evidence.mjs`) | 340 of 340 |
| Workbench shell (`check-workbench-shell.mjs`) | 99 of 99 |
| Projects (`check-projects.mjs`) | 43 of 43 |
| Redirects (`check-redirects.mjs`) | 28 of 28 |
| Trace (`check-trace.mjs`) | 218 of 218 |
| Contrast (`check-contrast.mjs`) | 0 failing pairs |
| Workbench, 20 surfaces × 4 widths × 2 themes, sessions 40 and 41 (`check-workbench.mjs`) | overflow 0, page errors 0; focus: 1132 and 1726 stops checked, 0 without an indicator, 0 covered |
| All routes and views at 1440 / 1024 / 760 / 390, light and dark (`capture.mjs --views`) | overflow 0, page errors 0 |
| Request set per route vs `docs/screenshots/v3/phase-6/requests.json` | identical for all 37 routes; 6 new entries, all of `/tasks/:id` (`/tasks/100`, `/tasks/101`, `/tasks/102`, `/tasks/103`, `/tasks/100?tab=artifacts`, `/tasks/101?tab=timeline`) |

Two more chunks are shared: `useTasks` 20.84 kB (the task model and reads, used by both pages) and `useFollow`
24.45 kB (the stage stack, now shared by the workbench and the task detail; the workbench chunk `SessionShell` is
285.97 kB, 95.23 kB gzip for that reason, 309.82 kB before).

Known gaps: rows are not virtualised at 100 or 200 per page; tabs and toolbar are not sticky; `RerunTaskModal` keeps
its Phase 6 look; a task outside the newest 2000 is reported as not found, because the list is the only read there
is; there is still no task log, stage time or single-task endpoint, so output is the progress text plus a log file
when the artifacts hold one. The stage stack re-pins itself to the end when its rows are re-measured while it follows, so
an upward jump of a page at once could be undone before it was noticed; the task output pauses following itself on
an upward wheel or key (inside `TaskOutput`, the stack is not changed). Dragging the scrollbar far up in one move
can still be undone once; a wheel, a trackpad and the keyboard are not.

Screenshots and reports: `docs/screenshots/v3/phase-7/`.

Rollback: `git revert` of this one commit restores `TaskCenterPage` and removes `/tasks/:id`; `766a717` stands on
its own.

### V3 Phase 6 acceptance fix — The artifacts entry of a task, and checks that cannot hang

Acceptance of `144bd6a` found that the task-dialog states could not be confirmed: an independent run of
`check-artifacts-reports.mjs` stopped at the 403 case of group T and never returned, and `/tasks` had no
`[data-artifacts-btn]` in its rows. Both are fixed here; nothing else of Phase 6 is touched.

What was wrong:

- The entry was the first action of a row only when the row had no other; otherwise it was an item of the row's
  overflow menu, so it was not in the page until a menu was opened. On the fixtures that is every row: `/tasks` at
  `144bd6a` has 8 rows and 0 `[data-artifacts-btn]`, with or without a 403 on the artifacts endpoint.
- The check opened the overflow menu of the first row without knowing which task it was, then pressed a locator
  that might not exist, with no stated limit on any wait. The 247 of 247 of the Phase 6 entry below was measured
  in one container and did not hold elsewhere; it is withdrawn.

What changed (option A of the acceptance message):

- **Entry.** A task with a finished audit or unpack, or with a linked session, has a 产物 button in its row at every
  width (`data-artifacts-btn="{id}"`), and it is no longer repeated in the overflow menu. It is decided from the
  task's own `kind` and `status` and from the session list the page already reads; the artifacts endpoint is not
  asked before the dialog opens. A task with a linked session did not have the entry before unless it was finished.
- **Dialog.** Unchanged code, now reachable in every state: tree; “no files” with the endpoint's reason; 403 as a
  permission state with no retry, no “no data yet”, no empty list and no file count; 500 as a failed read with 重试;
  loading that can be closed; a stale notice after a failed refresh. Escape and the close button return focus to
  the entry.
- **Check helper.** Every page of `check-artifacts-reports.mjs` has an 8 s action limit and a 20 s navigation limit;
  text and attribute reads have 3 s; a group has 12 min and the run 45 min. A group that throws is one failed check
  with the reason and the next group still runs. The task-dialog helper looks for the entry of a given task and
  fails at once with “entry missing: row N has 0 artifacts entries …”; a dialog in the wrong state fails with
  “state rendering: expected …, the dialog shows …”. A check that needs a dialog that is not there fails with that
  reason instead of being skipped, so the total cannot drop.
- No endpoint, field, route, permission, storage key or backend change; the request set of every route is identical
  to the Phase 6 log.

The check has 282 checks (was 247): group T has 61 (was 26); the 221 checks of A, P, K, D, R and X are the same by
name. In group T, 21 of the 26 keep their names and 5 are replaced by stricter ones (focus returns to the entry
that opened the dialog, not merely “is not lost”; the 500, 403 and slow cases each became several assertions); 35
are new: the entry rule and its independence from the artifacts endpoint, download, bundle, manifest export and
upload from inside the dialog, Enter and the close button, the list still usable afterwards, the entry present in
every state, the entries inside the page at each width and theme, and the other ways in. None was removed.

Run against the build of `144bd6a`, the new group T ends in 65 s with exit code 1: 3 of 61, the others failing with
“entry missing: row 100 has 0 artifacts entries (rows that have one: none)”.

| Check (fixtures, build of this commit) | Result |
| --- | --- |
| `tsc --noEmit`; `npm run build`; main chunk 71.97 kB, 23.90 kB gzip; `TaskCenterPage` 38.60 kB, 14.17 kB gzip | pass |
| Token lint | 0 |
| Artifacts and reports (`check-artifacts-reports.mjs`): A 56, P 25, K 30, D 30, R 53, X 27, T 61 | 282 of 282 |
| Tab count (`check-findings-tab-count.mjs`) | 46 of 46 |
| Findings and evidence (`check-findings-evidence.mjs`) | 340 of 340 |
| Workbench shell (`check-workbench-shell.mjs`) | 99 of 99 |
| Projects (`check-projects.mjs`) | 43 of 43 |
| Redirects (`check-redirects.mjs`) | 28 of 28 |
| Trace (`check-trace.mjs`) | 218 of 218 |
| Contrast (`check-contrast.mjs`) | 0 failing pairs |
| `/tasks` at 1440 / 1024 / 760 / 390, light and dark; empty, error, forbidden, slow, stale | overflow 0, page errors 0 |
| Request set of all 37 routes vs `docs/screenshots/v3/phase-6/requests.json` | identical |

Screenshots and the check report: `docs/screenshots/v3/phase-6/acceptance-fix/`.

Rollback: `git revert` of this commit; `144bd6a` and `554621d` stand on their own.

### V3 Phase 6 — Artifacts and reports

Artifacts are browsed in one place and reports are read in one frame. No route, endpoint, API contract, permission,
task or report behaviour changed; no local-storage key changed; nothing was deployed.

- **Artifact browser.** New `features/artifacts/ArtifactBrowser.tsx` and `ArtifactPreview.tsx`. The workbench
  (`?view=artifacts`) shows the browser beside its preview; the task dialog (`tasks/ArtifactsModal.tsx`) keeps only
  the dialog shell and renders the same browser. Directory tree with counts, search, category and extension
  filters, and a preview of text, JSON (formatted / 原文), Markdown (rendered / 原文) and images; a binary file or
  one over 512 kB is not requested and the preview states its size, type and the reason. Each file states type,
  size, source and state. One download control, on the selected file. 打包下载 is the only primary action of the
  header; 上传到样本库 stays a visible secondary button; the manifest export and the source-APK and DEX bundle
  downloads are under 更多. 403 on the list, a file, a download or the upload is said as a permission matter,
  without retry wording.
- **Shared report reader.** New `features/reports/reader/{ReaderLayout,ChapterNav,ReportFindingsTable,ExportMenu}`
  and `styles/print.css`. The workbench draft (`workbench/surfaces/report/ReportSurface.tsx`, in place of
  `ReportView`) has a chapter list that marks the chapter in view, a 草稿 / 可发布 status, every valid finding in
  the table with the finding marks (25 per page on screen, 展开全部 for all), and one export menu: JSON, print /
  PDF and, for a session with a task, the report workspace. `/reports?taskId=` changed only its outer frame;
  sections, import, manual entry, matrix and the ten export items are what they were.
- **Print.** Everything is inside `@media print` and applies only to a page marked `data-reader-print` (the
  workbench draft): A4, the application frame hidden, every row printed whatever page was on screen, the table
  header repeated on each page, rows and headings not split.
- **Every record.** The report table and the exported `workbench-report.json` hold every valid finding; both
  stopped at six without saying so. The JSON keeps its file name, field names and structure.
- **加固信息 and 版本对比 in A+.** `PackerPanel` and `ReportDiffPanel` read what they read before; their
  presentation is hairline rows, glyph and word for status, finding marks on the differences, and loading, empty,
  error, forbidden and stale states of their own.
- **Retired.** The inline mode of `ArtifactsModal`, `ReportView` and `REPORT_SECTIONS` in `WorkbenchPage.tsx`, and
  22 `wb-report*` / `wb-section-title` rules in `workbench.css`. Every capability is listed with its new owner in
  `docs/capability-matrix.md` (“Artifacts and reports”).
- **Kit.** A `Popover` menu item that opens a dialog returns focus to the menu trigger first, so the dialog gives
  focus back to it on close (it fell to the document before).
- **Checks.** New `app/scripts/check-artifacts-reports.mjs`, seven groups: A artifact browser, P preview, K 加固信息,
  D 版本对比, R reader, X export and print (60-finding fixture, a printed PDF read back with `pdftotext`), T task
  dialog; each group runs empty, error, forbidden (no retry wording), slow and stale, and four widths in both themes.
  `capture.mjs` opens `?view=packer` and `?view=diff` as well. The artifact file fixture answers by extension.

Rollback: `git revert` of this commit. The pre-fix commit `554621d` stands on its own.

| Check (fixtures, build of this commit) | Result |
| --- | --- |
| `tsc --noEmit`; `npm run build`; main chunk 71.97 kB, 23.90 kB gzip (budget 350 kB); workbench chunk `SessionShell` 309.82 kB, 102.03 kB gzip; `MarkdownView` 2.01 kB (lazy) | pass |
| Token lint | 0 |
| Contrast (`check-contrast.mjs`) | 0 failing pairs |
| Artifacts and reports (`check-artifacts-reports.mjs`): A 56, P 25, K 30, D 30, R 53, X 27, T 26 | 247 of 247 in the container of this commit; not reproducible elsewhere (group T), see the acceptance fix above |
| Findings and evidence (`check-findings-evidence.mjs`), of which rule cards and structure canvas 117 of 117 | 340 of 340 |
| Tab count (`check-findings-tab-count.mjs`) | 46 of 46 |
| Trace (`check-trace.mjs`) | 218 of 218 |
| Workbench shell (`check-workbench-shell.mjs`) | 99 of 99 |
| Projects (`check-projects.mjs`) | 43 of 43 |
| Redirects (`check-redirects.mjs`) | 28 of 28 |
| Source slice (`check-source-slice.mjs`) | pass |
| 20 surfaces × 4 widths × 2 themes (`check-workbench.mjs`), sessions 41 and 40 | overflow 0, page errors 0; focus 1726 and 1132 stops, 0 without indicator, 0 covered |
| Capture of every route and view, 4 widths × 2 themes; empty, error, forbidden, slow and stale on the workbench views, `/tasks` and `/reports?taskId=100` | overflow 0, page errors 0 |
| Request set vs `docs/screenshots/v3/phase-5/requests.json` | identical, 35 routes |
| Request set of all 37 routes (with `?view=packer`, `?view=diff`) vs a build of `554621d` | identical |

Screenshots, the printed PDF (`report-draft-print.pdf`, A4, 3 pages, 60 findings) and the check reports are in
`docs/screenshots/v3/phase-6/` (`checks/` from the new check, `states/` the five states).

Remaining debt:

- `tasks/TaskCenterPage.tsx` itself is still the V2 page around the new dialog (Phase 7 rewrites the task list).
- The kit export menu of 版本对比 (`UniversalImportExportModal`'s `ExportMenu`) keeps its V2 look; it is shared with
  other pages and changes with them.
- The other `wb-*` views (fact graph, credentials, clusters, trajectory) still use `workbench.css`.
- Images in the preview are shown from the bytes of `/artifact`; there is no thumbnail endpoint, so a large image
  over 512 kB is offered for download only.
- The report draft prints from the browser (`window.print()`); there is no server-side PDF of the draft.
- `/reports` has no reload control of its own, so its stale state cannot be reached by the generic stale capture;
  the page body is unchanged in this phase and is rewritten in Phase 8.

### V3 Phase 6 pre-fix — The 风险发现 tab count only after a read that answered

The count on the 风险发现 tab of the workbench is shown only when the last read of the findings answered. Refused
(403), failed for any other reason (for example a 500) or still pending for the first time, the tab carries no
number: “0” would say there are none, and an earlier number would say it still holds. The number returns with the
next read that answers (the workbench reads every 8 s), also when a permission is granted later. An answered read
with no findings says 0. No permission, request or contract changed, and no fixture data stands in for a failed
read. This closes the case the acceptance fix below left open.

`app/scripts/check-findings-tab-count.mjs` now has 46 checks in nine groups: every read refused; only the findings
read refused; readable session; readable session without findings; first read pending; permission withdrawn after
a good read; first read failed, then recovered; read failed after a good read, then recovered; refused then allowed
(the findings read alone, and every read).

| Check (fixtures, build of this commit) | Result |
| --- | --- |
| `npm run build`; main chunk 71.85 kB, 23.87 kB gzip; workbench chunk 322.16 kB, 107.32 kB gzip | pass |
| Token lint | 0 |
| Tab count (`check-findings-tab-count.mjs`) | 46 of 46 |
| Findings and evidence (`check-findings-evidence.mjs`), of which rule cards and structure canvas 117 of 117 | 340 of 340 |
| Workbench shell (`check-workbench-shell.mjs`) | 99 of 99 |

### V3 Phase 5 acceptance fix — No count on the 风险发现 tab without permission

Acceptance of `0f63183` was blocked by one defect: when every read of the session answered 403, the 风险发现 tab of
the workbench still showed “0” while the banner said 当前账号无权读取该会话. A “0” there reads as “there are no
findings”, which the account was never told. This commit fixes that and nothing else.

`WorkbenchPage` passes no count to `WorkbenchTabs` when the session is forbidden (`data.forbidden`) or the findings
read was refused (`data.denied` includes 发现). The same holds when the permission is withdrawn after findings were
read: the earlier number is no longer shown. A readable session without findings still shows 0, a readable session
shows its count, and no number is shown while the first read is pending. No fixture data stands in for a refused
read and no permission is loosened; no request, endpoint or contract changed.

New: `app/scripts/check-findings-tab-count.mjs` (fixtures), 33 checks in six groups: every read 403 (light, dark,
390), only the findings read 403 with the other surfaces still usable, a readable session, a readable session
without findings, the pending first read, and a permission withdrawn after a good read. On the build of `0f63183`
11 of the 33 fail (the tab reads “风险发现 0”, and “风险发现 7” after the permission is withdrawn); on this build all pass.

| Check (fixtures, build of this commit) | Result |
| --- | --- |
| `npm run build` (`tsc --noEmit` and production build); main chunk 71.85 kB, 23.86 kB gzip; workbench chunk 322.16 kB, 107.32 kB gzip | pass |
| Token lint (`npm run lint:tokens`) | 0 |
| Tab count (`check-findings-tab-count.mjs`, new) | 33 of 33 |
| Findings and evidence (`check-findings-evidence.mjs`): rule cards R1–R9 70, structure canvas S1–S6 47 (117 of 117), findings 125, evidence 98 | 340 of 340 |
| Workbench shell (`check-workbench-shell.mjs`) | 99 of 99 |
| No-permission group of `check-trace.mjs` (`--only PERM`) | pass |

Not changed, because it is not a permission matter and was not part of the blocker: when the findings read fails
for another reason (for example a 500) before anything was read, the tab also shows “0”, next to the banner that
says 发现 was not loaded. Screenshots and the report: `docs/screenshots/v3/phase-5/followup/tab-count/`. All of it on
fixtures; nothing was deployed.

### V3 Phase 5 follow-up — Rule cards and application structure

`docs/v3-plan.md` lists 规则卡 and 应用结构 as modified in Phase 5, and the Phase 5 commit left both as V2 components
inside the V3 frame (see “Not rebuilt in this phase” below). This follow-up rebuilds them in the A+ design. Every
function is kept, no endpoint was added and no read moved: the request set of every route is identical to the Phase 5
log. Findings and evidence only; artifacts, reports and tasks are untouched.

**规则卡: `RuleCardsSurface`** (`workbench/surfaces/findings/RuleCardsSurface.tsx`) replaces `pentest/VulnsPanel.tsx`,
which is deleted. A list of rule cards under a toolbar that states the scope (“8 张规则卡 · 13 个实例 · 1 张已降噪”, or
“显示 a / b 张规则卡” under a filter). A card uses the marks of 主发现: the orange finding line (3 px with the cap on
P0 / P1, 2 px on P2 / P3), a shape per level, the P label with its word, and the status as a glyph and a word. The
English severity pills, the coloured dots and the dimming of de-noised and info cards are gone; 提示级, 已降噪 and 本地
are tags. Nothing on the surface is red and nothing is dimmed. One card is open at a time, as before; its header is
a button with `aria-expanded`.

**One triage pattern.** The status `<select>` per instance is replaced by the shared `TriageButton` in its secondary
form: 确认 is the action, 排除 and 恢复待复核 are in its menu, and the state an instance already has is not offered.
It sends the same `POST …/vulns/state` with the same body and reads the list again. The triage control here is
secondary, so the primary triage action of 主发现 stays the only one (the one primary button of this surface is the
submit of the 手动补录 form while that form is open). A local entry keeps its state in this
browser and a notice says nothing was sent, as before.

**A refused write is not kept.** The old panel kept every failed write as a local value, including a 403, so an
account that may not change a finding saw it as changed. Now a 403 is stated as a permission matter, nothing is
stored and no retry is offered. Any other failure is kept in this browser as before, the instance is marked 仅本地,
and 重试写入 sends it again; a write that then succeeds removes the mark. If the list cannot be read again after a
write, the cards stay under a strip that says they may be old.

**Kept in 规则卡.** Search over title, CWE and MASVS; the split 全部 / APK 静态 / WEB 运行时 with counts and the reason
when WEB is empty; the level filter (now one select with a count per level); 硬编码凭据; 显示已降噪 with its count; the
deep-link filters `?severity=` and `?masvs=` with their clear controls; 手动补录 (local, same storage key); 导入;
导出 as csv, json, md and sarif; per instance the evidence slice with line numbers, the model verdict with its
rationale, copy, and the chain (发现, 触发, 复现报文, 证明, 修复建议, 复现步骤); the evidence dimensions (now a mark
and the word 有 or 无); the last 8 hook events of the session. Read states: loading, empty, error with retry,
forbidden without retry, stale, filtered-empty with its reason.

**应用结构: `AttackCanvas`** keeps its file, its export and its data code (aggregation above 200 nodes, drill-down,
layer order, folding at 12, cap at 60, layout) and gets a new presentation. Nodes are hairline cards whose type is an
icon and a word (`NodeMark`, as in 关系图) in place of emoji. A finding node carries the orange finding line, the cap
on P0 / P1, the P label with its word and the status glyph with its word. Selecting a node no longer dims the rest:
the selected node sits on surface-2 with the active line, its direct neighbours take the strong border, and the
relations that touch it are drawn at 2 px in the brand colour. Relation kinds are told apart by stroke pattern and
width, not by colour, and the legend draws each of them. The dot-grid background is removed. The wording 战果 is
replaced by 风险发现 and 已确认发现; the layers are 应用, 暴露面, 接口与配置, 审批 and 风险发现.

**Canvas controls.** The floating dock is a toolbar above the canvas with a scope statement (how many of the nodes
are shown), 关联路径 i / n (the chain walk; disabled when there is no path, and after the last path it returns to no
path), 显示范围 (已确认发现 / 全部), 节点密度 (宽松 / 紧凑), zoom in, zoom out, fit, back to the app node, re-arrange,
PNG, JSON and the legend. A node can be picked with Enter or Space, and 打开 in the toolbar opens what a double
click opens (the source slice of a component or deep link, the properties of any other node), so neither needs a
pointer. The source opens in a kit dialog; a 403 there says 没有权限读取这份源码.

**A hidden 403, found while rebuilding.** The old canvas answered a failed or refused graph read with “应用结构还没有
数据”. It now shows a permission state without retry for a 403 and an error state with 重试 otherwise. Three smaller
defects of the old canvas are fixed in passing: the app node showed 0 for every count (the counts were never
passed), the mark 本地 never appeared (it read a field that was never set), and a click on a layer title did nothing
(it looked up a position that did not exist).

**Also changed.** `scripts/check-findings-evidence.mjs` gets the groups R1–R9 (rule cards) and S1–S6 (structure
canvas). Fixtures (`scripts/fixtures/evidence.mjs`): one instance has a model verdict and a full chain, another a
verdict that asks for context. `docs/capability-matrix.md` (“Rule cards and application structure”) accounts for
every capability of the two old components; `docs/request-map.md` has the request rows.

**Checks (fixtures), on the build of this commit.**

Every row was run on the final build of this commit (main chunk 71.85 kB, 23.87 kB gzip; 71.85 kB before. Workbench
chunk 322.12 kB, 107.31 kB gzip; 322.92 kB before). All of it is on fixtures; nothing was deployed and the backend
was not touched.

| Check | Result |
| --- | --- |
| `tsc --noEmit`, production build | pass |
| Token lint | 0 |
| Contrast (`check-contrast.mjs`) | 0 failing pairs |
| Rule cards (`check-findings-evidence.mjs`, groups R1–R9, new): structure, scope line and requests; the four severity encodings in light and dark, status as glyph and word, nothing red and nothing dimmed, open card on surface-2; one card open, chain, model verdict, dimensions, Enter, copy, hook events; the secondary split button per instance with its POST, the re-read and the menu; write 403 (no retry, not kept locally) and 500 (kept as 仅本地, 重试写入 writes, mark removed), stale after a failed re-read; read 403, 500 with retry, loading, empty; search, level, 硬编码凭据, the WEB-empty reason, 显示已降噪, `?severity=`, `?masvs=`; manual add without a request, local triage, export menu and download, import dialog; 1024 / 760 / 390 | 70 of 70 |
| Structure canvas (same script, groups S1–S6, new): toolbar, no emoji, neutral wording, legend, scope line, requests, no grid background; finding line, cap and words on finding nodes in light and dark, nothing dimmed after a selection, selected node on surface-2, neighbours marked, 2 px active relations, nothing red; Enter picks a node, focus ring, 打开 opens the dialog, Escape, double click, a click on the canvas clears, relations are not tab stops; 已确认发现 / 全部, 紧凑, the path control (disabled without a path, marks a path, returns to none); read 403, 500 with retry, empty; 1024 / 760 / 390 with every tool reachable and 44 px targets | 47 of 47 |
| Findings and evidence (same script, the groups of Phase 5) | 125 of 125 and 98 of 98 |
| Source slice on a component node (`check-source-slice.mjs`) | pass |
| Trace, composer, terminal, requests, permission (`check-trace.mjs`) | 218 of 218 |
| Workbench shell (`check-workbench-shell.mjs`) | 99 of 99 |
| Project domain (`check-projects.mjs`) | 43 of 43 |
| Redirects (`check-redirects.mjs`) | 28 of 28 |
| App shell (`capture-shell.mjs`) | pass |
| Routes: 35 routes and sign-in × 390 / 760 / 1024 / 1440, light and dark (288 captures) | 0 overflow, 0 page errors |
| Empty, error, forbidden, slow, stale on the 16 workbench views at 1440 and 390, light and dark (320 captures) | 0 overflow, 0 page errors |
| Work surfaces (`check-workbench.mjs`), running session: 20 surfaces × 4 widths × 2 themes | 0 overflow, 0 errors, 1720 focus stops, 0 without an indicator, 0 covered |
| Work surfaces, session not started: 20 surfaces × 4 widths × 2 themes | 0 overflow, 0 errors, 1152 focus stops, 0 without an indicator, 0 covered |
| Requests per route vs the Phase 5 log (`check-requests.mjs --against`) | identical on all 35 routes |

Screenshots: `docs/screenshots/v3/phase-5/followup/` (the two views at 4 widths in both themes), `…/followup/checks/`
(the states the check script drives: selected node, refused write, read 403), `…/followup/states/` (empty, error,
forbidden, slow and stale at 1440 and 390 in both themes) and the reports of this pass. The files
`session-rulecards-*` and `session-structure-*` one level up show the two views as the Phase 5 commit left them.

Still unchanged, in the shell: the 风险发现 tab shows the count “0” when the session cannot be read. (Fixed in the
acceptance fix above.)

### V3 Phase 5 — Findings and evidence

The findings surface and the evidence surface of the assessment workbench are rebuilt in the A+ design. New code is
in `app/src/features/pentest/workbench/surfaces/findings/` and `…/surfaces/evidence/`. The shell, the overview, the
runtime surfaces and the composer are as the Phase 4 follow-up left them; artifacts, reports and tasks are
untouched. Findings and evidence remain two primary tabs. No endpoint was added and no read moved: the request set
of every route is identical to the Phase 4 log.

**`FindingsSurface`** replaces `FindingsView`. A virtualised table (priority, title, status, confidence, evidence,
instances) with the detail beside it from 1280 px and in a drawer below. The toolbar states the scope (“7 条 · 12
个实例 · 1 条已降噪”, or “显示 a / b 条” under a filter) and holds search, three filters (priority, status, evidence
type) and sorting. A finding is identified by the orange finding line; its severity is said four ways: line width
(3 px for P0 / P1, 2 px for P2 / P3), the cap marker on P0 / P1, a shape per level, and the P label with its word.
Status is a glyph and a word. Nothing on the surface is red and nothing is dimmed: an excluded finding reads as
excluded by its glyph and word. The current row sits on surface-2. Keys: ↑ ↓ Home End move, Enter opens the detail
and moves focus into it, Escape closes it and returns focus to the row, Space ticks the row.

**One primary triage action.** `TriageButton` is a split button: 确认 is the action, 排除 and 恢复待复核 are in its
menu, and the outcome a finding already has is not offered. It is in the detail and is the only primary control of
the surface. The three separate buttons and “批量确认（预览）”, which wrote nothing, are gone. Ticking rows shows a
secondary split button for those rows; it asks in a dialog that lists the rows and the instance count and says how
to undo, then writes each instance through the existing `POST …/vulns/state`. A refused write (403) is stated as a
permission matter, stops the remaining writes and offers no retry; another failure names what was not written and
offers retry for exactly those rows.

**`FindingDetail`** carries everything the old detail carried, in five tabs: 概览 (verdict summary, code position,
value, purpose and call chain, linked interfaces, credential group, the instance switch), 证据 (every instance with
proof, review steps and raw evidence), 代码, 轨迹 (with the way to the Agent trace) and 修复. Shadow 对照 is the same
surface on `vulns/grouped?source=shadow`: read-only, without tick boxes or a triage control, and it says so.

**`EvidenceSurface`** replaces `GraphView` and `EvidenceMatrix`. The relation graph is progressive: it opens as
groups by type (folded when there are more than 40 nodes, each with its count and first names), a picked node is
shown with its direct neighbours only, 展开邻居 adds one more hop of one neighbour, and 设为检查对象 rebuilds the
picture around another node. The whole graph is drawn only on 完整布局. 列表 is one click away, is the default at
1024 px and below, and is the only view at 480 px and below; at 760 px the graph and the side panel are stacked. The
side panel shows a node's attributes, its relations and the findings linked to it, with 打开风险发现. A finding node
keeps the orange line; the edges of the selected node are 2 px in the active line colour and nothing is dimmed. The
inspect target is shared by the evidence tabs: chosen in the graph or in the coverage matrix, it is shown above 事实
图谱, 应用结构, 凭据 and 覆盖矩阵, and the graph opens on it.

**`CoverageMatrix`** keeps the table of evidence type by priority (counted in findings) and the stage distribution,
and adds a reason to every row: the stage is still running (with steps done), has not run, is out of scope, the test
device is offline, the run waits for a login, the stage failed, the evidence was collected but is not in the text,
or the reason cannot be judged because the run status could not be read (a 403 says so). The reasons come from the
run state the workbench already reads. A row opens the findings with and without that kind of evidence.

**Data states.** Both surfaces have loading, empty, error (with retry), forbidden (a permission state without retry
wording), stale (the earlier content stays under a strip that says it may be old) and filtered-empty. A list or
graph that was not read states no count and offers no filter: “0 条” appears only when the read answered with none.

**Kept.** 主发现, Shadow 对照, 规则卡 and 聚类 under 风险发现; 关系图, 事实图谱 and 应用结构 under 证据关系; 凭据; 覆盖
矩阵. Every `?view=` id resolves as before, so no redirect was added. `CredentialsView`, `ClustersView` and
`FactGraphView` keep their content and requests; a 403 on their read now says 没有权限读取… without retry.

**Also changed.** `useOverlay`: inside a drawer or dialog, Escape closes an open menu first and the overlay on the
next press (it closed both). `model.ts`: `confidenceOf`, and `normalizeGraph` now reads the severity of a finding
node (every folded node was P3). `workbench.css` lost the 43 classes of the retired views. `docs/v3-plan.md` lists
`GraphView` as modified; it is retired instead, with every capability accounted for in
`docs/capability-matrix.md` (“Findings and evidence (V3 Phase 5)”). Fixtures: session 41 now has 8 grouped findings,
3 Shadow findings and a relation graph of 50 raw nodes (`scripts/fixtures/evidence.mjs`); the trace checks pin the
two findings they were written against. With nodes in the fixture, the focus check found that the legacy canvas of
应用结构 (`AttackCanvas`) showed no focus ring on a node (the library removes the outline) and that its edges were
tab stops lying under the nodes: a node now takes the token focus ring and edges are no longer tab stops. The retry
buttons of `ClustersView`, `FactGraphView` and `CredentialsView` are secondary, so a failed read does not put a
second primary control on the surface. New: `scripts/check-findings-evidence.mjs`; `capture.mjs --views` also
captures the seven findings and evidence sub-views.

**Checks (fixtures), on the build of this commit.**

Every row was run on the final build of this commit (main chunk 71.85 kB, 23.85 kB gzip; 71.77 kB before. Workbench
chunk 322.92 kB, 107.16 kB gzip; 308.30 kB before). All of it is on fixtures; nothing was deployed and the backend
was not touched.

| Check | Result |
| --- | --- |
| `tsc --noEmit`, production build | pass |
| Token lint | 0 |
| Contrast (`check-contrast.mjs`) | 0 failing pairs |
| Findings (`check-findings-evidence.mjs`, new): structure and scope line, the four severity encodings in light and dark, status as glyph and word, nothing red and nothing dimmed, current row on surface-2, one primary triage control, keyboard, single and bulk writes with confirmation, write 403 (no retry, stops after the first) and 500 (retry for the rows not written), read 403 and 500, Shadow read-only, 1024 / 760 / 390 with the drawer, 400 rows virtualised, loading / empty / de-noised / stale / filtered-empty, `?finding=` deep link | 125 of 125 |
| Evidence (same script): grouped overview, neighbourhood, one-hop expansion, 设为检查对象, nothing dimmed and nothing red in light and dark, full layout only on request, list / search / type filter, list by default at 1024 and below, stacked at 760, list only at 390, open the finding, shared inspect target, coverage reasons (running, device offline, waiting for login, static only, not started, 403, no stage data, idle session), the five adapter views keep their `?view=` and state a 403 without retry | 98 of 98 |
| Trace, composer, terminal, requests, permission (`check-trace.mjs`) | 218 of 218 |
| Workbench shell (`check-workbench-shell.mjs`) | 99 of 99 |
| Project domain (`check-projects.mjs`) | 43 of 43 |
| Redirects (`check-redirects.mjs`) | 28 of 28 |
| App shell (`capture-shell.mjs`) | pass |
| Routes: 35 routes and sign-in × 390 / 760 / 1024 / 1440, light and dark (288 captures), including the 9 findings and evidence views | 0 overflow, 0 page errors |
| Empty, error, forbidden, slow, stale on the 16 workbench views at 1440 and 390, light and dark (320 captures) | 0 overflow, 0 page errors |
| Work surfaces (`check-workbench.mjs`), running session: 20 surfaces × 4 widths × 2 themes | 0 overflow, 0 errors, 1744 focus stops, 0 without an indicator, 0 covered |
| Work surfaces, session not started: 20 surfaces × 4 widths × 2 themes | 0 overflow, 0 errors, 1180 focus stops, 0 without an indicator, 0 covered |
| Requests per route vs the Phase 4 log (`check-requests.mjs --against`) | identical on the 28 routes of that log |
| Requests of the 7 sub-views that log does not have (Shadow, rule cards, clusters, facts, structure, credentials, coverage) vs a build of the previous commit | identical |

**Not rebuilt in this phase.** 规则卡 (`VulnsPanel`) and 应用结构 (`AttackCanvas`) are still the V2 components
inside the V3 frame, although `docs/v3-plan.md` lists both as modified in Phase 5. 规则卡 keeps its own layout, its
English severity pills and a status select per instance, which is a second way to set the state of a finding next
to the split button of 主发现; a write that fails there is kept as a local value with a note. 应用结构 keeps its emoji
type marks and the wording “战果”; this phase only gave it the focus ring. Both pass the overflow and focus
checks above. Also unchanged, in the shell: the 风险发现 tab shows the count “0” when the session cannot be
read.

Both were rebuilt afterwards: see “V3 Phase 5 follow-up” above.

Screenshots: `docs/screenshots/v3/phase-5/` (the 9 views at 4 widths in both themes), `…/phase-5/surfaces/`
(interaction states from the new script) and `…/phase-5/states/` (the five data states).

### V3 Phase 4 follow-up — Permission state and guidance while running

Two fixes cz required before Phase 5 (2026-11-24). They replace two statements of the Phase 4 entry below: “Open
question for cz” and “Not changed, and seen while testing”.

**A 403 on every read is a permission state, not a retry state.** `useWorkbenchData` reports `denied` (the sources
whose last read answered 403) and `forbidden` (all six of them). With `forbidden`, the session header states
无权限 (the blocked glyph and the word), the run action (启动 / 暂停 / 继续) is disabled with the reason, device
exploration, replay inventory and stop are disabled in the menu, the live position says 无权限, and the banner
reads 当前账号无权读取该会话，请切换账号或联系管理员 with no retry button. Nothing in the workbench says 重试 or
稍后自动重试 in that state. When only some sources answer 403, the banner, the inspector and the overview name them
as a permission matter (“当前账号无权读取：审批”) and keep retry for the reads that failed for another reason; the
header still states the run and its action stays available. The 8 s read continues, so a permission granted later
appears without a reload.

**Guidance can be sent while the run is running.** `POST /clue` already accepts it. 停止 stays the primary button
in the same position; 发送引导 is a secondary button beside it (icon only at phone width) and Ctrl/⌘ + Enter
sends in every state. Plain Enter sends when the run is not running and, during a run, only points at the two ways
to send. The input stays editable and the note reads 引导会追加到当前运行，不会停止任务. Sending issues `POST /clue`
and nothing else: the run is not paused, restarted or replaced. A 400 shows the server's reason, a failure keeps
the text with 重试, a 403 says there is no permission and offers no retry; 停止 stays available in all three.

**The four surfaces that answer an all-403 read show the permission state of the kit** (`PermissionState`: the lock
and “没有权限读取…”) in the trace, the terminal, the inventory and the overview. They used the error state before,
which drew the red error mark for something that is not an error.

**Documented.** `docs/request-map.md` lists the read intervals of the runtime surfaces: the terminal output reads
every 8 s while the run is running or waiting and not otherwise; 执行监控 follows the workbench's 8 s read.

**Checks (fixtures), on the build of this commit.**

Every row was run on the final build of this commit (main chunk 71.77 kB, 23.82 kB gzip). All of it is on
fixtures; nothing was deployed and the backend was not touched.

| Check | Result |
| --- | --- |
| `tsc --noEmit`, production build | pass |
| Token lint | 0 |
| Contrast (`check-contrast.mjs`) | 0 failing pairs |
| Workbench shell (`check-workbench-shell.mjs`), with the new section “every read of the session answers 403”: header 无权限, the run action disabled, the banner text, no 重试 / 稍后自动重试 anywhere, menu items disabled, at 1440 and 390; a partial 403 keeps the run action and names the sources | 99 of 99 (87 before) |
| Trace, composer, terminal, requests, permission (`check-trace.mjs`) | 218 of 218 (209 before: the composer group grew from 20 to 29) |
| Composer in that script: send while running (one `POST /clue`, no pause / stop / start request), Ctrl/⌘ + Enter, plain Enter does not send during a run, 403, 400 with the server's reason, failure keeps the text, 停止 stays primary and available | 29 of 29 |
| Routes: the 10 session routes and their sub-views × 390 / 760 / 1024 / 1440, light and dark (88 captures) | 0 overflow, 0 page errors |
| Forbidden state on overview, trace, terminal, requests, traffic at 1440 and 390, light and dark | 0 overflow, 0 page errors; each reads as a permission state |
| Work surfaces (`check-workbench.mjs`), running session: overview, trace, terminal, requests, findings × 4 widths × 2 themes | 0 overflow, 0 errors, 478 focus stops, 0 without an indicator, 0 covered |
| Work surfaces, session not started: overview, trace | 0 overflow, 0 errors, 90 focus stops, 0 without an indicator, 0 covered |
| Requests per route vs the Phase 4 log (`check-requests.mjs --against`) | identical on the 10 session routes |

Screenshots: `docs/screenshots/v3/phase-4/followup/`.

### V3 Phase 4 — Overview, runtime and composer

The overview, the Agent trace, the terminal, the interface and traffic views and the guidance input of the
assessment workbench are rebuilt in the A+ design. New code is in
`app/src/features/pentest/workbench/surfaces/overview/`, `…/surfaces/runtime/` and `app/src/features/composer/`.
The shell (one global navigation, six primary tabs, one surface bar, the inspector, `?view=` links) is as Phase 3
left it; findings, evidence, artifacts and report surfaces are untouched. Every surface reads the endpoints the
component it replaces read: the request set per view is identical to the Phase 3 build.

**`OverviewSurface`** replaces `SessionOverview` and its three equal cards. Top to bottom: one statement of where
the run stands (status word, one sentence such as “正在执行 P2 权限矩阵”, stage and step counts, elapsed time, and
the one action that fits the state), with the list of items that need the operator beside it; the run strip with
real stage progress; one quiet fact row (findings, instances, de-noised, steps, model calls, tokens); then
definition rows divided by hairlines for the application, the environment, recent activity, stage durations, model
usage and severity. The attention list holds only real items (approvals waiting, findings to review, device
offline, the engine's note, sources that failed) and is one line when there are none. A value the backend does not
return says 未采集 and why; nothing is estimated. The overview no longer reads the session, run status, timeline
and findings a second time: it takes them from the workbench.

**`RunStrip`.** Completed, active and future stages in one row: a check and the stage duration, the active stage
with its step count, elapsed time and a progress line, dashed placeholders for stages not started. A stage is a
button: it opens that stage in the trace (from the overview it switches to the trace first). The active stage
carries the one pulse allowed on screen (`.jz-live-dot`); under `prefers-reduced-motion` it is static. A pin button
freezes the stack.

**`StageStack`.** The active stage is open with its row pinned under the strip; a completed stage collapses to one
summary row (events, judgments, findings, duration) 240 ms after the run moves on; stages not started share one
placeholder row. A stage the operator opened or closed is never changed automatically. Follow keeps the list at its
end; scrolling up pauses it and a “n 条新事件 ↓” pill appears over the list; pin freezes expansion and scroll
position until released. The stack is one virtualised list; rows are appended without moving what is on screen:
with 200 events appended while paused, the first visible row moves 0 px and the cumulative layout shift is 0.

**`TraceRow`.** Five types, each with its own glyph and word: 判断, 工具, 风险发现, 审批, 结果 / 错误. Operator
guidance is a 判断 variant (hollow diamond, the word 引导, `data-author="operator"`) and is not counted with the
engine's judgments. Finding rows have an orange left line, 3 px with a cap marker for 严重 and 高; error rows a red
left line and the word 错误; the current row is one surface level up, never dimmed. Tool rows expand to input and
output (and say so when the events recorded neither); approval rows are raised surfaces with 批准 and 拒绝. A
finding or approval stays in the stage where it first appeared.

**Empty states.** An active stage without events lists its real upcoming steps; a session not started explains
what will appear and offers 启动评估; a failed source names what failed and offers retry; a filter with no match
offers 清除筛选; a 403 says the account has no permission and offers no retry.

**`TerminalSurface`** replaces `RawView`, `VirtualTerminal` and `TimelinePanel`. Virtualised output of the four
event sources; follow, paused by scrolling up; find with a hit count and next / previous, 只列匹配行; copy
(selection or the listed lines); clear the view (the records stay, with 恢复显示); wrap; fullscreen (Escape leaves
it and returns focus). The status line states what is true: 正在读取, 运行中 with the time of the last read, 等待处理,
失败, 未开始, 读取中断 when a read fails (the lines already read stay), 读取失败, 没有权限. It is a log reader:
nothing can be typed into it, as before. 执行监控 lists the steps by stage from the workbench's timeline.

**`RequestsSurface`** replaces `ApiTreePanel` and `BurpBridgePanel`. 接口资产: one list with module, method, state
and text filters, pages of 50 / 100 / 200, OpenAPI import and CSV / JSON export as before. 代理流量: forwarding
state, port, device and sample counts in one status bar, start / stop forwarding, the list read every 8 s with a
pause switch, filters, export. A row opens the request detail in a drawer; Escape closes it and focus returns to
the row. Unavailable states are stated: no device bound, device offline, forwarding not started, nothing captured
yet, replay not connected (button disabled with the reason), plugin generation without samples (disabled with the
reason), and when the proxy state cannot be read the bar says 转发状态未知 instead of a default port and “未启动”.

**`Composer`** (`features/composer/`). Context chips above the input (the session, quoted findings, requests
quoted from the two request views); a “/” command menu (启动, 暂停, 继续, 停止, 设备探索, 回放盘点, 引用; a command
that cannot run now is listed with the reason); “@” quotes a finding; the model route read from the catalogue; the
elapsed timer from the same source as the session header; 发送 and 停止 in the same primary position. States:
sending, failed (the text is kept, with 重试), no permission (input disabled, no retry), disabled with the reason
(run in progress, run status still being read, another operation pending). No typing imitation, no particles, no gradient.

**Retired** (after `docs/capability-matrix.md` gained a row for each capability and hook): `SessionOverview.tsx`,
`workbench/ConversationView.tsx`, `workbench/CaseEntry.tsx`, `workbench/agentAdapter.ts`, `v3/RawView.tsx`,
`VirtualTerminal.tsx`, `TimelinePanel.tsx`, `ApiTreePanel.tsx`, `BurpBridgePanel.tsx` (2,011 lines), and about 230
lines of `workbench.css` whose classes no file uses any more.

**Changes of behaviour, all deliberate.** 停止 in the composer goes through the same confirmation as the header
menu. A failed send is stated in the composer with the text kept (it was a toast). A finding or approval row stays
in its first stage. The terminal reads new output every 8 s while the run is active (it read once on open); its
keyword filter is find plus 只列匹配行. The inventory lists every module with a module filter (it showed one
module at a time). Request and interface details open in a drawer. “+ 线索” dispatched an event nothing listened
to; it is 引用到引导输入框 now and puts the request above the composer as a chip. The “n 条新事件” jump is a pill
over the list (in the surface bar it moved the live status when it appeared).

**Shared code touched.** `components/ui/StatusGlyph.tsx`: `StatusText` passes extra attributes to its element.
`workbench/useWorkbenchData.ts`: `sendClue` returns its result instead of raising a toast; `forbidden` is true when
every failed source answered 403. `shell/SessionHeader.tsx` and `shell/useElapsed.ts`: the elapsed time is one hook
used by the header, the composer and the overview. `workbench/model.ts`: an event carries its author.

**Fixtures.** Session 41 gains an operator guidance event, a tool error, six interfaces in two modules and six
captured requests; session 40 keeps the empty answers. `scripts/check-trace.mjs` is new.

**Open question for cz.** Guidance cannot be sent while a run is active (unchanged from before; the composer
states the reason). Whether it should be sendable during a run is a product decision.

**Checks (fixtures).**

Every row was run on the final build of this commit.

| Check | Result |
| --- | --- |
| `tsc --noEmit`, production build | pass |
| Token lint | 0 |
| Contrast (`check-contrast.mjs`) | 0 failing pairs |
| T1–T12 of `docs/v3-plan.md` (`check-trace.mjs`, new): stage folding, operator-opened stages kept, pin, follow pause, 200 appended events, focus return, contrast measured on the rows, reduced motion, one pulse, row types, empty states, navigation widths | 149 of 149 |
| T5 in numbers: 200 events appended while paused | first visible row moved 0 px, scroll position unchanged, cumulative layout shift 0; while following the list stays at its end; 19 rows in the DOM |
| T8: T1, T4 and T5 again under `prefers-reduced-motion` | no transition or animation over 0.01 ms, the dot static, same results |
| T9: looping animations | 1 while running (the run-strip dot); 0 while paused, waiting, completed |
| Composer (same script): position of send and stop, timer, commands, quoting, sending, 500, retry, 403, no decoration | 20 of 20 |
| Terminal: virtualisation, follow, find, only-hits, wrap, copy, clear, fullscreen and focus return, monitor, failed, interrupted and recovered reads, waiting, failed, not started | 22 of 22 |
| Requests: inventory, filters, filtered-empty, drawer and focus return, quoting into the composer, traffic, status filter, replay disabled with reason, empty reasons | 11 of 11 |
| No permission (every read of the session answers 403): trace, overview, terminal, inventory, traffic | 6 of 6 |
| Workbench shell (`check-workbench-shell.mjs`) | 87 of 87, unchanged |
| Work surfaces (`check-workbench.mjs`), running session: 20 surfaces × 1440 / 1024 / 760 / 390 × light and dark, keyboard focus on every tab stop, five data states | 0 overflow, 0 errors, 1531 focus stops, 0 without an indicator, 0 covered |
| Work surfaces, session not started, same matrix | 0 overflow, 0 errors, 1233 focus stops, 0 without an indicator, 0 covered |
| Routes: 13 pages and 15 sub-views (9 of them workbench) × widths 390 / 760 / 1024 / 1280 / 1440 / 1680, light and dark | 0 overflow, 0 page errors |
| Data states empty / error / forbidden / slow / stale on the 9 workbench views at 1440 and 390 | 0 overflow, 0 page errors, no blank surface |
| Requests per route vs the Phase 3 log (`check-requests.mjs --against`) | identical on all 25 routes of the Phase 3 log |
| Requests of `?view=raw`, `apitree`, `burp` (not in the Phase 3 log) vs a build of the Phase 3 commit, same fixtures | identical (17, 14 and 16 requests) |
| Redirects (`check-redirects.mjs`) | 28 of 28 |
| Project domain (`check-projects.mjs`) | 43 of 43 |
| App shell (`capture-shell.mjs`) | pass, unchanged |

One change to a check: `check-workbench.mjs` measures a focus stop after the frame that follows the key press. On
the first run it reported one stop of the trace as covered at all four widths (the summary row of the first
stage). Tabbing to that row scrolls the list to its start, and the pinned copy of the stage row is withdrawn when
the scroll event is handled, one frame later; measured after that frame the stop is not covered. Nothing else in
the check changed.

Found by reading the state screenshots of the first run and fixed before the final run: a 403 and a failed read
said the same sentence on five surfaces; the traffic bar showed a default port and “未启动” when the proxy state
had not been read; a running session without records was explained as “never run”; the terminal's status line
reported the state of the live event stream, which it does not read from.

Not changed, and seen while testing: when every read of a session answers 403, the shell's banner (Phase 3) still
says the data will be retried automatically, and the header still offers 启动.

Main chunk: 71.77 kB (23.83 kB gzip), 71.81 kB after Phase 3; the workbench chunk is 284.22 kB (92.84 kB gzip),
245.88 kB after Phase 3. Screenshots: `docs/screenshots/v3/phase-4/` (`session*` for the not-started session, the
running trace, overview, terminal, interface inventory and proxy traffic at 1440 / 1024 / 760 / 390, light and
dark; `states/` for the five data states of those surfaces at 1440 and 390; `trace/` for the screenshots taken by
`check-trace.mjs`: folded stages, pin, paused with new entries, expanded tool row, command menu, row types in both
themes, the four empty states, composer sending / failed / no permission, terminal fullscreen, request drawer, no
permission).

### V3 Phase 3 — Workbench shell and inspector

The assessment workbench (`/projects/:pid/sessions/:sid`) has one navigation layer now: the global rail. Under the
top bar the page is a session header, one row of six primary tabs, one surface bar, then the work surface with
the inspector beside it. New code is in `app/src/features/pentest/workbench/shell/`. Tokens, navigation, the
project domain, task pages and the report workspace are untouched. The work surfaces (trace, composer, findings,
evidence, artifacts, report) are the existing implementations mounted behind the new shell; none was rewritten.

**Removed layers.** The 240 px workbench rail, the review-rounds strip under the header and the numbered stage
rail inside the header are gone. Chrome above the surface is 56 + 36 + 40 px at desktop widths (it was a 64 px
header, a rounds strip and a surface bar beside a 240 px rail), and the surface gains the rail's width.

**`SessionHeader`.** Title, package, version, device; four readouts divided by hairlines (状态 as a glyph and a
word, 阶段 with the current stage and its steps, 已用时, 待处理); one primary run action (启动 / 暂停 / 继续 /
重新运行); the overflow menu with the existing secondary actions (device exploration, replay inventory, stop);
the inspector toggle. These four facts are stated here and nowhere else: not in the top bar, not in the tabs, not
in the inspector. 已用时 is read from the progress events the page already loads (from the latest start event; it
ticks while the run is live) and shows “—” when the stream has no start event and no step durations; nothing is
estimated. Stopping a run asks for confirmation, with cancel as the default; a cancelled stop sends nothing.
Before the first response the header says 正在读取… and the run action waits, so it never offers 启动 on a run it
has not read yet; when the status or the approvals cannot be read it says 未知 or “—” instead of 未开始 or 0.

**`WorkbenchTabs`.** Six tabs read from `workbench/ia.ts`, in one row that scrolls sideways at phone width. The
findings tab carries its count; 运行 carries a marker while an approval waits. `?view=` identifiers and `?tab=`
are unchanged, and each tab reopens on the surface it was left on. Two labels changed in `ia.ts` so that no label
appears twice in the workbench: the findings tab is 风险发现, and the first secondary tab of 报告 is 报告草稿.

**`SurfaceBar`.** Secondary tabs, the segment switch, and one live-status position on the right: 实时 / 已同步 /
部分未更新, the time data last arrived, and refresh. The trace's follow switch and its “new entries” jump render
into that position, so the trace no longer has a status bar of its own. The summary chips (priority counts,
findings and instances, pending counts, steps) are removed; each of those numbers has one home.

**`Inspector` and `useInspectorState`.** Four tabs: 复核队列, 简报, 进度, 日志. A docked column from 1280 px that
pushes the surface (it docked from 1400 px); a focus-trapped drawer below 1280; a bottom sheet at 760 px and below.
The docked column is resizable between 280 and 480 px by dragging the separator or with ← / → on it (Home / End
for the limits, double click or Enter for 320). Open state, width and last tab are remembered per signed-in user
(`jz.inspector.<username>`); an overlay never opens by itself on load. Ctrl/⌘ + . toggles it from anywhere on the
page. Escape closes the drawer or sheet and returns focus to the control that opened it; in the docked column
Escape returns focus to the toggle. It uses the surface language of the main panel: one surface, sections divided
by hairlines, no nested cards, states as a glyph and a word. It shows no findings, reports or metrics, and the
brief no longer repeats the application, package, device, stage and step count that the header states.
Each inspector tab has its states: reading, empty, and, when one of the sources it reads failed on the last poll,
a notice that names the source with a retry (the queue then says “unknown”, not “nothing waiting”).

**Review rounds.** `ReviewRoundsBar` is removed. The five rounds are a section of Inspector › 进度, each with its
state as a glyph and a word (the strip dimmed rounds that had not run) and its counts; 运行五轮复核 is there too.
`useSecurityRounds` issues the same read when the workbench opens and keeps the same poll, so the request set of
the route is unchanged. Every stage in 进度 opens to its steps, which replaces the stage rail's popover.

**Adapters.** `ConversationView` takes `liveSlot` and renders its follow switch there; its own live bar (status
chip, last update, 进度 and 发现 buttons) is gone. The scoped control reset in `workbench.css` skips the shell
(`[data-wb-shell]`) so the shared controls keep their own styles; 132 lines of rules for the retired rail, header,
stage rail, strip and context panel are deleted.

**Two layout fixes outside the shell**, both class changes found by the focus audit. The file list of the artifacts
explorer (`tasks/ArtifactsModal.tsx`, shared by the task page and the 产物 tab) keeps 10–20 rem when the panes are
stacked below 1024 px; a fixed minimum on the explorer let wrapped filter chips squeeze the list to 20 px at phone
width, where two of its controls could take focus out of sight. And 推理记录
(`pentest/AiThinkPanel.tsx`): below 1280 px its four panes stack, each 14 rem with its own scroll. Two fixed rows
for four stacked panes collapsed the first two (推理时间线, 状态与分诊记录) to a hairline whenever the session had
events; the fixtures had no running session before this phase, so no earlier audit saw it.

**Retired** (after `docs/capability-matrix.md` gained a row for each of their capabilities and hooks):
`workbench/ContextPanel.tsx`, `ProgressPanel.tsx`, `StageRail.tsx`, `ReviewRoundsBar.tsx`.

**Fixtures.** Session 41 is now a running session (five stages, eighteen steps, progress events, two approvals
waiting, review rounds), so the shell can be checked with real-shaped data; session 40 stays “not started”.

**Hooks kept:** `data-wb-root`, `data-wb-tab`, `data-wb-sub`, `data-wb-seg`, `data-wb-surfacebar`, `data-wb-view`,
`data-wb-more`, `data-wb-stop`, `data-v3-mission-start`, `data-wb-inspector`, `data-wb-inspector-toggle`,
`data-wb-inspector-tab`, `data-wb-inspector-target`, `data-wb-mission`, `data-v3-mission-state`,
`data-security-rounds`, `data-round`, `data-round-status`. The selected primary tab is `aria-selected="true"`
(it was `aria-current="page"` on a rail button).

**Not in this phase.** The content of the surfaces: the overview still shows its own progress card, and the trace,
findings, evidence, artifacts and report surfaces look as they did. They are Phase 4 and later.

**Checks (fixtures).**

| Check | Result |
| --- | --- |
| `tsc --noEmit`, production build | pass |
| Token lint | 0 |
| Contrast (`check-contrast.mjs`) | 0 failing pairs |
| Workbench shell (`check-workbench-shell.mjs`, new): one navigation layer and the header → tabs → bar → surface order at 1440 / 1024 / 760 / 390; header identity, four readouts, ticking time, one primary action, overflow hooks, stop confirmation, nothing repeated in the top bar; unique labels; one live-status position and no chips; docked inspector (push, resize by keys and drag, limits, persistence across reload, reset, Escape, both shortcuts, arrow keys); inspector content (rounds, stages, steps, jump, no repeats, no findings or metrics); reading and failed-source states; drawer at 1024 and sheet at 760 / 390 (placement, focus trap, Escape, focus return); deep links and back | 87 of 87 |
| Work surfaces (`check-workbench.mjs`), session not started: 20 surfaces × 1440 / 1024 / 760 / 390 × light and dark, keyboard focus on every tab stop, five data states | 0 overflow, 0 errors, 1221 focus stops, 0 without an indicator, 0 covered |
| Work surfaces, running session (`--session 41`), same matrix | 0 overflow, 0 errors, 1411 focus stops, 0 without an indicator; 6 covered, all on 推理记录 below 1280 px, fixed (see Adapters) and that surface re-run for both sessions: 0 covered |
| Routes: 13 pages and 12 sub-views (6 of them workbench) × widths 390 / 760 / 1024 / 1280 / 1440 / 1680, light and dark | 0 overflow, 0 page errors |
| Data states empty / error / forbidden / slow / stale on the 7 workbench views at 1440 and 390 | 0 overflow, 0 page errors, no blank surface |
| Requests per route vs the Phase 2 log (`check-requests.mjs --against`, new option) | identical on all 19 routes of the Phase 2 log, the workbench route included (14 requests); the running session issues the same 14 |
| Requests per route vs the pre-V3 baseline | identical on 12 routes |
| Redirects (`check-redirects.mjs`) | 28 of 28 |
| Project domain (`check-projects.mjs`) | 43 of 43 |
| App shell (`capture-shell.mjs`) | pass, unchanged |
| Artifacts dialog on the task page (the shared file list) at 390 / 760 / 1440 | opens, no overflow, 0 focus stops covered |

Phase 18 counted 1974 focus stops on the same matrix. The difference is the shell: it is 7 to 9 tab stops per
surface now, because the primary and the secondary tabs are one stop each (arrow keys move inside them), where the
rail and the stage rail were a stop per item. The surfaces themselves are still reached by Tab.

Main chunk: 71.81 kB (23.86 kB gzip), 71.43 kB after Phase 2; the workbench chunk is 245.88 kB (78.54 kB gzip).
Screenshots: `docs/screenshots/v3/phase-3/` (`shell-*` from the shell check: the four widths, the docked column,
drawer, sheet, each inspector tab, the reading and failed-source states, dark; `session*` for the not-started
session, the running session and one surface per primary tab at 1440 / 1024 / 760 / 390, light and dark; `states/`
for the data states).

### V3 Phase 2 — One project domain

The company project index, the assessment project index, the company project detail and the project sessions page
are one domain now: `app/src/features/projects/`. Tokens, shell, navigation, lazy loading and the Phase 1 redirects
are untouched; the workbench, task pages and report workspace are untouched.

**One model, one table.** `projectModel.ts` holds the single project model (`ProjectRow`: the project entity joined
with its sessions, device presence, step progress and open-finding counts) and every label helper. `ProjectTable`
is the only project row: it renders as a table, as record cards when its container is narrower than its columns,
and as a hairline grid of the same records in the card view.

**Index — `/projects?scope=all|company|single`.** Scope tabs with counts; a readout of six facts; the sessions under
way; search, six sort orders, table / card view; filter chips for findings, packer and status (each project falls in
exactly one class, so counts add up to the scope on screen); pagination; import (JSON / CSV), export (CSV / JSON /
Markdown) and refresh. Requests are the union of the two old indexes and nothing else; the device count comes from
the shell's device poll.

**Detail — `/projects/:pid?tab=overview|reports|apps|candidates|runs`.** One shell: header, a readout of six
facts, a sticky tab bar. Each endpoint is its own resource (`useResource`), so every tab loads and fails on its
own; the single `Promise.all` is gone. The project's identity comes from the overview endpoint and falls back to
the project list, so a failing overview endpoint no longer blanks the page. `?tab=` is in the URL.

**Runs tab = the task model filtered to the project.** A task belongs to a project through its session
(`session.task_id`), the join `/tasks` already uses. The tab lists the project's sessions with the task each one
runs, offers the task page's four scopes (运行中 / 排队 / 失败 / 已完成), links every task to `/tasks?focus=`, and
keeps continue / open / close-with-confirmation for sessions. Batch runs of the inventory are a second pane. While
the tab is open it reads `GET /api/tasks?limit=2000` and `GET /api/pentest/sessions`, the two lists the task page
reads; no other tab issues them.

**One create dialog.** 新建项目 with a type choice. 公司级 posts the body the company form posted; 单应用 posts
`{name, note}` (the body the wizard and the import use) and then opens the session wizard on the new project.
`NewProjectWizard` creates sessions only; its create-project mode is removed.

**Redirects.** `/pentest` → `/projects` and `/pentest/project/:pid` → `/projects/:pid?tab=runs` are permanent
redirects that forward the query string (an incoming `?tab=` wins). The temporary 会话索引 button is removed.

**Retired** (after `docs/capability-matrix.md` gained a row for each of their capabilities and hooks):
`features/company/CompanyProjectsPage.tsx`, `features/company/CompanyProjectDetailPage.tsx`,
`features/pentest/PentestProjectsPage.tsx`, `features/pentest/PentestPages.tsx`, `features/pentest/ProjectCard.tsx`.

**Primitives.** `DataTable` gained `minTableWidth` (record cards when the container, not the viewport, is too
narrow: a table inside a pane beside the 220 px rail was clipped at 1024 px) and `cardGrid`. `Readout` hints wrap.

**Deliberate changes of behaviour.** A project opens on 概览 (the company detail opened on 报告). The lead project
is a row of the list, not a separate band. The company form no longer pre-fills sample brand names. Single-app
projects are named in the dialog before the session wizard opens. A packer value of `''` is classed as
unrecognised instead of matching the "all" chip.

**Checks (fixtures).**

| Check | Result |
| --- | --- |
| `tsc --noEmit`, production build | pass |
| Token lint | 0 |
| Contrast (`check-contrast.mjs`) | 0 failing pairs |
| Project domain (`check-projects.mjs`, new): one index and no second entry, three scopes, row hooks and menus, card view, filters, both create payloads, five tabs, runs joined to tasks and filtered by status, close confirmation, a failing tab leaves the shell and the other tabs up, identity fallback, focus not covered on four route / width pairs | 43 of 43 |
| Routes: 13 pages, the sign-in gate and 6 project views × widths 390 / 760 / 1024 / 1280 / 1440 / 1680, light; 1440 / 390, dark | 0 overflow, 0 page errors |
| Data states empty / error / forbidden / slow / stale, the same 19 views at 1440 and 390 | 0 overflow, 0 page errors, no error boundary; a stale notice on every project view |
| Redirects (`check-redirects.mjs`) | 28 of 28, query string kept |
| Requests per route vs the pre-V3 baseline (`check-requests.mjs`; a merged route is compared with the union of the pages it replaces) | identical on 12 routes; `/reports?taskId=` has no pre-V3 baseline and is listed, not judged |
| Shell (`capture-shell.mjs`) | pass, unchanged |

"14 routes" in the acceptance list is counted here as the 13 pages above plus the sign-in gate; task detail gets
its own route in Phase 7.

Main chunk: 71.43 kB (23.76 kB gzip); Phase 1 ended at 71.81 kB. Screenshots: `docs/screenshots/v3/phase-2/`
(13 pages and the sign-in gate, plus the two scopes and four tabs: light at 1440 / 1024 / 760 / 390, dark at
1440 / 390; `states/` holds the data states of the project views; `project-apps.tab-error-1440-light.png` shows one
tab failing on its own).

### V3 Phase 1 — Tokens, typography and shell

**Tokens (`design/tokens.css`, single source).** Six surface levels (`rail`, `inset`, `canvas`, `surface`, `raised`,
`overlay`), none pure white or black; light and dark tuned separately. Interaction is a state layer
(`--jz-state-hover`, `-pressed`, `-selected`), focus has its own tokens including an inset variant for rows and
tabs that clip. Type scale tightened (page 24, headline 22, title 18, section 15, body 14 / 1.55) with three new
mono roles (`data` 13, `mono` 12, `log` 12.5) and a first-class CJK stack (`--jz-font-cjk`). Radii 3 / 6 / 8 / 10 /
12. Cards no longer cast a shadow; `raised` is for menus, `dialog` for dialogs. The header tint gradient is gone.
Controls are 32 px (36 large, 44 touch at phone width), top bar 48, rail 220 / 56. Motion tokens `instant` 80,
`fast` 120, `base` 180, `slow` 240 ms, plus `pulse` 1600 ms for the single allowed loop. Icon stroke 1.5.
A+ trace tokens are in place for Phase 4: `--jz-trace-*`, `--jz-line-active` (brand), `--jz-line-finding` (orange,
the identity line of every finding), `--jz-line-error` (red), line widths 2 / 3 px and the cap marker.
Severity tokens no longer use red: critical and high share orange and differ by text, weight and fill.
`design/tokens.json` is now generated from the CSS (`scripts/build-tokens-json.mjs`, `--check` to verify).

**Contrast.** `scripts/check-contrast.mjs` covers every text token on all eight grounds, the hover and pressed
layers over each surface, `on-brand` / `on-red`, control outlines (>= 3:1) and the three trace rules (>= 3:1):
0 failing pairs. `muted`, `border-strong` and `orange` were adjusted to pass.

**Navigation.** Seven destinations: 概览 / 项目 / 任务 / 证据 / 报告 / 知识 / Agent. 新建评估 is the global primary
action (rail button, phone top bar, first palette entry), not a destination. 系统 and AI 助手归档 moved to the
account menu and the palette. One source: `layout/navigation.ts` (`PATHS`, `NAV_PRIMARY`, `NAV_ACTION`, `NAV_SCOPES`).

**Rail.** 220 px by default on desktop, 56 px only when the user collapses it (remembered); starts collapsed below
1024 px; a drawer at 760 px and below. The workbench and Agent no longer collapse it on their own. The footer has
two entry points, 设备 and 队列, that show a state word and a shape-coded glyph and no number; the account block
left the rail (the top bar owns it).

**Top bar.** Breadcrumb (place only, derived from the path; pages can publish object names through
`layout/breadcrumb.ts`), command button, notifications, theme, account. The device pill, session pill, package
pill, platform badge and reload button are removed. The 8 s device poll moved unchanged to
`layout/useDevicePoll.ts`; the top bar now issues no request.

**Command palette.** Opens from Ctrl/⌘+K or the top bar button; lists the primary action, the theme switch, the
destinations and their sub-scopes with the same labels as the rail; Escape returns focus to the opener; the active
option is kept in view without `scrollIntoView`.

**Routes.** Canonical: `/projects`, `/projects/:pid`, `/projects/:pid/sessions/:sid`, `/evidence`, `/knowledge`,
`/new-assessment`. Permanent redirects that forward the query string and hash (`layout/redirects.tsx`):
`/company` → `/projects?scope=company`, `/company/projects/:pid` → `/projects/:pid`,
`/pentest/project/:pid/session/:sid` → `/projects/:pid/sessions/:sid`, `/new-audit` → `/new-assessment`,
`/skills` → `/knowledge`, `/discovery` → `/evidence`, `/tasks?status=degraded` → `/tasks?status=done&partial=1`
(the task page reads the new spelling). Internal links were moved to the canonical paths.
**Interim until Phase 2:** `/projects` and `/projects/:pid` are served by the existing company project pages
(the index already lists every project kind); the assessment project index and its sessions page stay at
`/pentest` and `/pentest/project/:pid`, reachable from the 会话索引 button on `/projects`. Phase 2 merges them and
turns those two paths into redirects. No capability lost its owner. (Done in Phase 2.)

**Primitives.** `Panel`, `Metric`, `ObjectCard`, `Button`, `Tabs`, `SegmentedControl`, `DataTable`, `Popover`,
`Dialog`, `Page` retuned to the V3 spec (hairlines instead of shadows, inset table head, state-layer hover and
selection, mono counts on tabs). `StatusBadge` is now a glyph plus a word, not a pill. New: `StatusGlyph` /
`StatusText` (ten shapes, so a state is readable without color), `Readout` (labelled cells divided by hairlines),
`SplitPane` (separator with pointer and keyboard resizing). Not used by pages yet; they arrive with their phases.

**Performance.** Every page is a lazy route (`app/routes.tsx`); the rail preloads a page's chunk on hover or
focus. Main chunk **873.67 kB → 71.81 kB** (277.25 → 23.81 kB gzip). ECharts (589 kB) and the vendor chunk (431 kB)
load only with the routes that use them.

**Retired.** `layout/AiSidebar.tsx` (unreachable since Phase 15) and `layout/routeChrome.ts` (its only use was
auto-collapsing the rail).

**Checks (fixtures).**

| Check | Result |
| --- | --- |
| `tsc --noEmit`, production build | pass |
| Token lint | 0 |
| Contrast | 0 failing pairs |
| Routes: 14 × widths 390 / 760 / 1024 / 1280 / 1440 / 1680, light; 390 / 760 / 1024 / 1440, dark | 0 overflow, 0 page errors |
| Data states empty / error / forbidden / slow / stale, 14 routes at 1440 and 390 | 0 overflow, 0 page errors, no error boundary |
| Shell (`capture-shell.mjs`): drawer at 760 and 390, collapsed rail, popovers in viewport, palette, focus ring on the first 15 tab stops, no number in the rail footer, no pill in the top bar | pass |
| Redirects (`check-redirects.mjs`, new) | 22 of 22 |
| Requests per route vs the V2 baseline (`check-requests.mjs`, V3 paths mapped to the pages they render) | identical |

**Known, by design.** Pages still have their V2 layout; only tokens, primitives and the shell changed in this
phase. The workbench keeps its own left rail until Phase 3, so at 1440 px it shows two rails. Page copy that
refers to the removed top bar device pill is corrected with each page's phase.

Screenshots: `docs/screenshots/v3/phase-1/` (all routes: light at 1440 / 1024 / 760 / 390, dark at 1440 / 390;
shell overlays; `states/` for data states).

---

## V2 design-system migration (Phases 1–18)

Design-system migration of `app/`. Routes, API calls, permissions, task and report behavior are unchanged.
Phases 1–13 are presentation only; Phase 14 also changes request dedupe and stream reconnect pacing;
Phase 15 routes the feedback requests through the shared client.
Phase 16 verifies against the real backend and fixes the legacy V3 header overflow.
Phase 17 closes the real-backend gaps, fixes the source-slice path and retires the legacy workbenches.
Phase 18 closes the backend cleanup and verifies the release; no UI change.
One entry per phase.

## Phase 18 — Backend cleanup and release verification

No UI change: no regression was found. Backend work happened in the separate backend repository on the machine
that hosts it, with cz's written authorization for each step.

### auth_matrix fix committed (backend)
The Phase 17 patch applied cleanly to the backend `HEAD` and was identical to the working-tree change. It is now
commit `ce30ad8` on the backend branch `device-diagnostics` (one file, four deletions; not pushed). Regression on
the real backend: sessions 260, 261 and 29 return 200 with `NO_BASELINE`, no 500.

### Project delete (backend)
New `DELETE /api/pentest/projects/{id}?force=true`: admin only, soft delete only, refuses with documented errors
(`FORCE_REQUIRED`, `HARD_DELETE_UNSUPPORTED`, `PROJECT_BUSY`, `PROJECT_HAS_OPEN_SESSIONS`), changes no child row,
writes an audit entry and an admin notice. Contract and real results: `docs/backend/project-delete-contract.md`.
The change is in the backend working tree, not committed; its patch is saved on the backend host. The frontend
does not call it.

### Test-data cleanup (real backend)
| Item | Status |
| --- | --- |
| Tasks 100413, 100414 | `GET` → 404 |
| Sessions 261, 262, 263 | `closed`; kept, because session delete is a soft close |
| Feedback test rows | 0 left |
| Project 11 | soft-deleted with the new endpoint: absent from the project list, its routes return 404, one audit entry |
| `com.pentest.demo` on emulator-5554 | not installed |
| Physical devices | no Phase 16–18 session used them; sessions 261–263 used emulator-5554 only |

Sessions 261–263 still carry `project_id = 11`; a link from them to the project page now shows the not-found state.

### Release verification (fixtures, production preview build of `main`)
- `npm run lint:tokens`: 0. `npm run build` (includes `tsc --noEmit`) passes.
- Old links: `?ui=v3`, `?ui=v2` and `?ui=v4` open the six-tab workbench, drop `ui` and keep `view` and `tab`
  (`scripts/check-legacy-retired.mjs`, `docs/screenshots/phase-18/legacy-redirect.fixtures.json`).
- Source-slice and catalog-fallback checks still pass.
- 14 routes × 1440 / 1024, light: 0 overflow, 0 page errors; request set identical to the baseline.
- 20 workbench surfaces (six tabs and the inspector) × 1440 / 1024 / 760 / 390 × light / dark plus data-state
  variants: 0 overflow, 0 errors, 1974 focus stops, 0 without a focus indicator, 0 covered (same as Phase 17).
- Screenshots: `docs/screenshots/phase-18/` (fixtures).
- No local filesystem path or credential in the tracked tree; the only `/Users/` strings are two code comments that
  describe hiding such paths (`features/skills/skillsShared.tsx`).

### Public history
`main` is clean. Nothing was force-pushed. The Phase 17 working branch was deleted after its squash merge; its
earlier commits, including screenshots taken before local paths were masked, may stay reachable on GitHub by commit
SHA until GitHub removes unreferenced objects. Deleting a branch or force-pushing does not remove every copy; if
stronger removal is needed, ask GitHub Support.

## Phase 17 — Real-backend acceptance and legacy retirement

A verification phase. No redesign, no new endpoint, no change to API contracts, routes, permissions, task behavior
or report behavior. Real-backend runs were made on the machine that hosts the backend; only emulator-5554 was used.

### auth_matrix 500 (backend)
`GET /api/pentest/sessions/{sid}/auth_matrix` returned 500 for sessions without recon API paths: a fallback in
`auth_matrix_endpoint` (backend `app.py`) called `.get()` on a `Path`. The four-line fallback was removed, so the
existing baseline check answers. Sessions 260 and 261 now return 200 with the documented
`{"status":"error","error_class":"NO_BASELINE"}`; session 29 is unchanged. The backend repository is not part of
this repo and the change is not committed there; the one-file patch was handed over. Regression check:
`real-read-audit.mjs` reads `auth_matrix` for `JZ_MATRIX_SIDS` and fails on any 5xx. The frontend is unchanged
for this fix and still shows an error state when the request fails.

### Real-backend read audit
Session 260 / project 9, 14 routes × 65 s and 20 workbench surfaces: 0 duplicate data requests, 0 duplicate
stream connections, 0 failed requests, 0 page errors, 0 console errors, 0 write attempts. `/api/feedback` is one
read; `/api/tasks` query variants stay separate; every repeating request polls at 8 s or 30 s, as in
`docs/request-map.md`. `/api/models/catalog` → 200 with 3 items. Results: `docs/screenshots/phase-17/real-read.json`,
`request-cadence.json`.

### models/providers difference
Not a defect. The agent composer requests `/api/models/providers` only when `/api/models/catalog` is empty or
fails. The fixture catalog was empty, the real one is not. The fixture catalog is now non-empty,
`FIXTURE_CATALOG=empty` keeps the fallback path, and `scripts/check-catalog-fallback.mjs` checks both (pass). The
request baseline no longer lists providers on the session and agent routes.

### Real-backend write audit
Project 11 (reused), task 100413, session 262, emulator-5554. Each write with its body, status, read-back and
cleanup is in `docs/screenshots/phase-17/real-write.json`:
- Task start → 200, `running`; stop → 200, `stopped`.
- Rule-card state → 200, read back `confirmed`, restored to `pending`.
- Mission start (replay, unchanged body) → 200; mission status reached `done`. Device mode was not sent.
- Rule-card export (5 rows) and import (1 local card): local only, 0 non-GET requests.
- Source slice `GET /api/chat/source` → 200 with source.
- Cleanup: session closed, task deleted (GET → 404), the Phase 16 feedback row deleted with
  `DELETE /api/feedback/{ts}`, `com.pentest.demo` uninstalled from the emulator. Project 11 and sessions 261, 262 and
  263 stay closed or in place: there is no project delete and session delete is a soft close.

### Source slice fix
The first real UI run showed 路径越界: the structure canvas built `/MainActivity.java` from the relative manifest name
`.MainActivity`, which the backend refuses. The canvas and the inspector now resolve a leading-dot name against
the session package (`features/attack-canvas/sourcePath.ts`), as Android does. Same endpoint and parameters.
Rechecked with a real double-click on session 260 and on a fresh disposable session 263 (task 100414, no start;
removed afterwards). `scripts/check-source-slice.mjs` covers it on fixtures: it fails on the Phase 16 build and
passes now.

### Legacy retirement
Every gate item passed (`docs/screenshots/phase-17/legacy-retirement.md`), so `?ui=v3` and `?ui=v2` are retired.
The session route drops a `ui` parameter and opens the workbench with the other parameters kept; the 旧版工作台
entry is gone; stale preference keys are cleared. The V2 and V3 shells and the modules only they used are deleted
(12 files). `scripts/check-legacy-retired.mjs` checks old links (pass).

### Verification (fixtures, production preview build)
- `npm run lint:tokens`: 0. `tsc --noEmit` and `npm run build` pass. Contrast: 0 failing pairs.
- 14 routes × 1440 / 1024, light: 0 overflow, 0 page errors; request set identical to the updated baseline.
- 20 workbench surfaces × 1440 / 1024 / 760 / 390 × light / dark plus data-state variants: 0 overflow, 0 errors,
  1974 focus stops, 0 without a focus indicator, 0 covered (80 fewer stops than Phase 16: the removed 旧版工作台
  entry, once per surface and width). `docs/screenshots/phase-17/workbench/`.
- Source slice, catalog fallback and legacy-link checks: pass.

### Screenshots
Route screenshots at 1440 and 1024 in `docs/screenshots/phase-17/` are from fixtures. Real-backend screenshots are
in `docs/screenshots/phase-17/real/`; local file paths printed by the decompiler in the source dialog are masked.

### Not done
- The backend patch is applied on the running backend but not committed to the backend repository.
- A project delete route does not exist; project 11 stays.

## Phase 16 — Real-backend verification and legacy cleanup

A verification and cleanup phase. No redesign, no new endpoint, no change to API contracts, routes, permissions,
task behavior or report behavior.

### Real-backend read audit
`app/scripts/real-read-audit.mjs`, run on the machine that hosts the backend (the build environment cannot reach
`127.0.0.1:8099`), on a production preview build. 14 routes for 65 s each and the 20 workbench surfaces, read-only.
- 0 duplicate data requests, 0 duplicate stream connections; each SSE endpoint connected once and stayed open.
- `/api/feedback` is one read. `/api/tasks` with different query strings stay separate (5 keys).
- Polling intervals match the fixture run (8 s and 30 s). 0 page errors, 0 write attempts on load.
- One failed request: `GET /api/pentest/sessions/260/auth_matrix` → 500, a backend response for a session without
  that data. The reports page already treats a failed read as "no matrix".
- `GET /api/models/providers` was not requested on the session and agent routes although the fixture run requests
  it; cause not determined, nothing failed.
- Result: `docs/screenshots/phase-16/real-read.json`.

### Real-backend write audit
`app/scripts/real-write-audit.mjs`, against a disposable project (11), task (100409) and session (261).
- 200 with unchanged endpoints and bodies: project creation, assessment creation, session creation, clue,
  feedback, task stop.
- Task start returned 400: the disposable sample is not installable, so the backend refused and no device was
  driven. A successful start is still unverified.
- Rule-card state change was not sent: the disposable session has no finding, and the audit does not change
  findings of real sessions.
- Session creation returned 404 in the automated run because the task had no run directory yet; the script now
  waits for the task to finish first.
- Cleanup: task deleted (GET → 404), session closed. Left behind because the API has no delete route: project
  11, the closed session 261 and one feedback row. No database was edited by hand.
- Results: `docs/screenshots/phase-16/real-write.json`, `real-write-verified.json`, screenshots in `real/`.
  The local filesystem path of the sample was removed from the automated result after the run.

### Legacy V3 overflow
The overflowing element was the header row `[data-v3-rail]` (content 1507 px in a 1372 px row at 1440). Its
`[data-v3-dive-dock]` child was `flex-none` although it scrolls horizontally. The dock now shrinks; below 640 px
the row wraps and the composer toolbar wraps. 0 px overflow at 1440 / 1024 / 760 / 390, light and dark, for V3
and V2 (`docs/screenshots/phase-16/legacy/`). Three class changes, no behavior change.

### Legacy retirement gate
Not met; `?ui=v3` and `?ui=v2` stay. Read audit, overflow, capability matrix and "no route depends on the
legacy shell" pass. The write audit has two open items (a successful task start, the rule-card state change),
and mission start and status, rule-card import and export and the source slice are still unverified on a real
backend. The gate table is in `docs/capability-matrix.md`.

### Keyboard
The findings table was mouse-only. Sortable headers now respond to Enter and Space; rows are focusable, select
with Enter or Space, and ArrowUp / ArrowDown move between them.

### Verification (fixtures, production preview build)
- `npm run lint:tokens`: 0. `tsc --noEmit` and `npm run build` pass. Contrast: 0 failing pairs.
- 14 routes × 1440 / 1024 / 760 / 390 × light / dark: 0 overflow, 0 page errors; request set identical to the
  baseline. Empty, error, forbidden and slow variants at 1440 and 390, stale at 1440: 0 overflow, 0 page errors.
- 20 workbench surfaces × the same widths and themes, plus five data-state variants: 0 overflow, 0 errors,
  2054 focus stops, 0 without a focus indicator, 0 covered.
- 65 s held-stream cadence: 0 duplicates (`docs/screenshots/phase-16/request-cadence.fixtures-held.json`).
- Keyboard: route tabs and workbench tabs with arrow keys, menus with arrows / Home / End, Escape returns
  focus from menus and the inspector, findings table as above.

### Not verified
- A successful task start, the rule-card state change, mission start and status, rule-card import and export,
  and the source slice, on a real backend.
- The route and workbench screenshots are from fixtures; only the three in `real/` show real-backend data.

## Phase 15 — Assessment suite consolidation and legacy parity

Closes the gap between the six-tab workbench and the legacy workbenches, tightens the pages around it, and
records what a person with backend access has to replay. Routes, API contracts, permissions, task behavior and
report behavior are unchanged; no endpoint was added. The six tabs, the token migration and the spacing
migration from Phase 14 are untouched.

### Requests
- `/api/feedback` (GET on the system page, POST from the AI sidebar) goes through the shared API client. The
  system page's feedback statistics gain loading, error, forbidden and retry states.
- Audit on a production preview build (not the dev server): the unique request set of the 14 routes is identical
  to the baseline. With SSE requests held open, as a live backend holds them, duplicates in the first 3 s are 0
  for Phase 14 (bdae05d) and 0 for Phase 15, with the same polling set and intervals.
- When the fixture closes every stream at once, reconnect attempts are counted as duplicates and the number moves
  between runs of the same build (13 to 17 observed; 13 for Phase 14 and 17 for Phase 15 in the recorded pair).
  Every entry is a stream reconnect or the agent event poll. `scripts/check-polling.mjs` gains `HOLD_STREAMS=1`
  to measure without that artefact. Data: `docs/screenshots/phase-15/request-cadence.json`.
- `docs/request-map.md` lists route, method, query, expected unique count and polling interval per route and
  per workbench view, with a replay command, and separates "verified with fixtures" from "pending real backend".

### Capability parity
`docs/capability-matrix.md` maps every legacy panel to its workbench owner. No capability is without an owner
and none was removed. New owners in this phase:

| Legacy capability | Owner | `?view=` |
| --- | --- | --- |
| VulnsPanel (rule cards, manual add, import / export, MASVS and credential filters, notes, state change) | 发现 › 规则卡 | `rulecards` (new id) |
| V3 finding clusters | 发现 › 聚类 | `clusters` (new id) |
| AttackCanvas (structure canvas, source slice, path walk) | 证据 › 证据关系 › 应用结构 | `structure` (new id) |
| V3 mission start (device / replay) | Header › 更多操作 | — |
| V3 mission status, model routing chip | Inspector › 简报 | — |
| AI inspector drawer object inspector | Inspector › 复核队列 › 当前检查对象 | — |

Every earlier `?view=` id still resolves; the default is still `stream`. `?ui=v3` and `?ui=v2` stay reachable
until the pending real-backend checks in the matrix pass.

### Inspector
The inspector keeps low-frequency context only: 复核队列, 简报, 进度, 日志. The 证据 tab, the recent-findings card
and the counter card are gone, since the main surface already shows them.

### Project and session index
- Projects: the four metric cards become one fact row, followed by the sessions in progress (running, waiting
  for sign-in, or paused; ordered by id, since rows carry no reliable timestamp). One primary action (新建评估项目).
- Project sessions: the primary action is 继续会话 for the session in progress, or the most recent open one;
  新建会话 opens the wizard in place and becomes primary when there is nothing to continue.

### New assessment
One submit action. The former second button (create and go to the session) is a destination choice next to it
(任务队列 or 渗透会话), which keeps the `data-submit-pentest` hook. The review panel lists what will be produced.
Request body and saved prefill are unchanged.

### Visual consolidation
- Session overview: the three cards size to their content instead of stretching to the viewport, and use
  neutral titles.
- Proxy traffic: one primary action; the plugin generator is secondary.
- Neutral copy in the rule-card and application-structure surfaces now that they are first-class.

### Responsive and accessibility
- 390 px is part of every audit. Proxy traffic and analysis output stack and scroll below the tablet
  breakpoint; before, the detail pane covered 26 focusable controls at 390 px.
- Menus move with ArrowUp / ArrowDown / Home / End. Escape in the inspector returns focus to its toggle.

### Legacy V3 overflow at 1440 px
Reproduced and measured: the V3 header chip row overflows the document by 148 px at d7c1471 (Phase 13, before
the workbench work) and by 135 px now. It predates Phase 14 and is left as is.

### Verification (fixtures, production preview build)
- `npm run lint:tokens`: 0. `tsc --noEmit` and `npm run build` pass. Contrast: 0 failing pairs.
- 14 routes × 1440 / 1024 / 760 / 390 × light / dark: 0 overflow, 0 page errors. Empty, error, forbidden and
  slow variants at 1440 and 390, stale at 1440: 0 overflow, 0 page errors.
- 20 workbench surfaces × the same widths and themes, plus five data-state variants: 0 overflow, 0 errors,
  2014 focus stops checked, 0 without a focus indicator, 0 covered (`scripts/check-workbench.mjs`).
- Screenshots: `docs/screenshots/phase-15/` and `docs/screenshots/phase-15/workbench/`.

### Not verified
- Nothing was run against a real backend; `127.0.0.1:8099` refused connections. All numbers above are from
  fixtures. The replay list is in `docs/request-map.md`.
- No write was sent, even to fixtures: mission start, rule-card state change, clue, feedback POST and task
  creation are wired to the same endpoints and bodies as before but were not exercised.
- Legacy V3 / V2 keep their earlier copy and layout.

## Phase 14 — Assessment workbench consolidation

An information-architecture phase. The workbench's panels now have one owner each, and the data layer stops repeating requests. Routes, API contracts, permissions, task behavior and report behavior are unchanged; no endpoint was added. Unlike earlier phases, this one edits `src/services` and `src/stores`, as requested, for request dedupe and reconnect pacing only.

### Information architecture
The rail listed 13 views in two groups, and a context panel had six more tabs. The workbench now has six primary tabs, defined once in `workbench/ia.ts`. Each surface is reachable from exactly one place.

| Primary | Secondary | Surfaces (`?view=`) |
| --- | --- | --- |
| 概览 | | `overview` |
| 运行 | Agent 轨迹 | 研判 `stream`, 取证 `stream&tab=trajectory`, 推理记录 `ai` |
| | 终端 | `raw` (终端输出, 执行监控) |
| | 接口与请求 | 接口资产 `apitree`, 代理流量 `burp` |
| 发现 | | 主发现 `findings`, Shadow 对照 `shadow` |
| 证据 | 证据关系 | 关系图 `graph`, 事实图谱 `facts` |
| | 凭据 | `credentials` |
| | 覆盖矩阵 | `coverage` (new id) |
| 产物 | 分析输出 | `artifacts` (new id) |
| | 加固信息 | `packer` (new id) |
| 报告 | 报告 | `report` |
| | 版本对比 | `diff` |

- Every earlier `?view=` link resolves to the same surface. The default surface is still `stream`, so the session route's request log is unchanged.
- **Moved.** The coverage matrix moves from the context panel to 证据. The task artifacts browser (previously only a dialog in the task list) is also the 分析输出 surface, on the same endpoints. The packaging panel (previously only in the legacy workbench) is the 加固信息 surface.
- **Merged.** 决策流 and AI 思考 are segments of Agent 轨迹. 接口资产 and Burp 联动 are segments of 接口与请求. Shadow 发现 is a segment of 发现. 关系图 and 事实图谱 are segments of 证据关系. The stream tab bar, the tool header with its "back to stream" button and the per-view title bars are replaced by one surface bar.
- **Inspector.** The context panel is the 检查器: 复核, 进度, 简报, 证据, 日志. It stays open across surfaces when docked (≥ 1400 px) and closes on a surface change when it is an overlay.
- **Legacy.** The earlier workbenches stay reachable from the rail (旧版工作台), with a bar that returns to the current one. The findings matrix, the canvas and the AI inspector drawer of those workbenches are only there.

### Data layer
- **GET dedupe** (`services/apiClient.ts`): identical plain GETs share one in-flight request, and a successful response is reused for 2 s. Any write, any pointer or key input, and a token change invalidate the reuse, so a refresh control always reaches the server.
- **One owner per stream.** `notifications.connect()` is idempotent. The dashboard reads the signed-in user from the auth store instead of requesting `/api/me` again.
- **Reconnect** (`services/backoff.ts`), used by the agent stream, the notification stream and the session event stream: exponential backoff with equal jitter from 1 s, capped at 30 s; reset only after a connection delivers data or stays open 5 s; the cursor (`since_seq`) is read at every reopen; nothing reconnects while the tab is hidden, and one attempt runs when it is shown again. The session event stream previously relied on the browser's fixed-interval retry, which also replayed the original cursor.

### States
- A partial-data notice with retry shows on every surface when a workbench source failed.
- Reused panels no longer render a failed read as empty data: reasoning record, terminal output, step monitor, API inventory, proxy status, relation graph, packaging, version compare (which reported "0 differences" on failure), report (which rendered an all-zero report) and analysis output.
- Report: the chapter list scrolls to its section; a 复核状态 chapter is built from finding states; export actions appear once; the paper is left-aligned at 960 px.
- Copy in the promoted panels uses neutral assessment language.

### Spacing
`padding`, `margin` and `gap` in `workbench.css`, `v3.css` and the inline styles of `workbench/*.tsx` read `--jz-space-*`: 347 values map exactly, 74 off-grid values snap to the nearest step, and 0 / 1 px offsets stay literal. `design/tokens.css` gains `--jz-space-0-5`, `-1-5`, `-2-5` and `-5`.

### Added
- `scripts/check-workbench.mjs`: audits all 17 surfaces at 1440 / 1024 / 760 in both themes — deep links, click reachability with no duplicate owner, overflow with and without the inspector, focus indicator and occlusion, and the empty / error / forbidden / slow / stale variants.
- `scripts/check-reconnect.mjs`: reconnect pacing, hidden-tab pause and cursor preservation of the agent stream.
- Fixtures for packaging, model usage, credentials and proxy status.

### Verified
- `tsc --noEmit`, `npm run build` and `npm run lint:tokens` (0) pass; 0 contrast failures.
- Workbench: 17 surfaces × 3 widths × 2 themes, 0 overflow, 0 page errors, 1218 tab stops with a visible indicator and none covered; 5 data-state variants with no blank surface.
- 14 routes at 1680 / 1440 / 1280 / 1024 / 760 in both themes: 0 overflow, 0 page errors. The request log is identical to the baseline.
- Request cadence over 65 s (`docs/screenshots/phase-14/request-cadence.json`): no duplicate non-stream request in the first 3 s on any route; `/agent` goes from 209 to 35 requests.
- Reconnect: gaps of 0.7 / 1.7 / 3.1 / 7.4 / 11.8 s, 0 attempts while hidden, 1 on show, `since_seq` kept.

### Gaps
- **No live backend.** `127.0.0.1:8099` refuses connections in this environment, so everything above ran on fixtures. `REAL=1 BASE=… TOKEN=… node scripts/check-polling.mjs` is ready for a live run.
- Fixtures answer every stream with an empty body, so streams reconnect (now backed off) in every fixture run; against a live backend they stay open.
- The legacy workbenches keep their earlier layout and copy. Legacy V3 (`?ui=v3`) overflows its header by 135 px at 1440; whether that predates this phase was not checked.
- The terminal surface keeps its own 终端输出 / 执行监控 switch inside the panel.
- The 2 s GET reuse applies to all plain GETs. A view that must re-read within 2 s without user input should pass `cache: 'no-store'`.

## Phase 13 — Finish quality and real-data readiness

This phase finishes quality on top of Phase 12 with no redesign. Routes, requests, permissions, task behavior and report behavior are unchanged. The split preview stays the default report view.

### Token lint: 19 → 0
The lint rule was not loosened. Every finding was resolved at its source.
- **Hex 6.** All six were task numbers in copy, not colors: the `任务 #100367` examples in `AgentPage.tsx` and `AgentComposer.tsx`, and `#792` in the `NewProjectWizard.tsx` placeholder.
  - Example prompts now build the reference from `EXAMPLE_TASK_ID` in `agent/model/sessionMeta.ts`, in the product's `任务 #<id>` format.
  - The wizard placeholder no longer names a real app.
- **Font size 6.** ECharts text in `DashboardPage.tsx` and `SkillsPage.tsx` now reads the new `--jz-text-chart-label` (11 px) and `--jz-text-chart-tick` (10 px) through `tokenPx()`. `tokenPx()` is the documented adapter next to `tokenColor()`.
  - Knowledge-graph node labels move from 9 px to 10 px.
- **CSS literal 7.**
  - The three `box-shadow: none` resets use `--jz-shadow-none`.
  - The four `@font-face` blocks move into `design/tokens.css`, because `@font-face` cannot read custom properties. Fonts are still self-hosted, and all four faces load.
- `npm run lint:tokens` runs the lint in `--strict` mode.

### Changed
- `/company` with 0 projects: the start band explains the workflow. The page ends with a next-step surface that states the cause (the list loaded and was empty) and offers 新建公司项目 or 先看候选发现.
- `/company` with 1 project: filters stay hidden. A compact 接下来 surface derives its step from the project's own list fields (an empty inventory means import apps; otherwise generate reports) and offers candidate discovery. It sends no extra request.
- `/company` with 2 or more projects: unchanged.
- The lead company project is ordered by `created_at` only when every candidate carries a finite value; otherwise it is ordered by id. No date is derived or displayed. A `TODO(api)` records that the live list response is unverified.
- `/agent`:
  - The transcript reserves its scrollbar gutter, so streaming output does not reflow the conversation when scrolling begins.
  - The session menu (联网, Fork, 导出轨迹, seq) now uses `RowActions`.
- `/pentest`: the project menu now uses `RowActions`. All `data-probe` hooks are kept.
- Workbench: the "last updated" time no longer advances when every data source failed.
- Copy: the report preview footer no longer repeats its scope, and the empty company index no longer restates the three steps.

### Added
- `capture.mjs --variant stale`: data loads, then the backend fails and the page's own refresh control is used once. The feedback per route is written to `report.stale.json`.
- `scripts/check-polling.mjs`: lists per-route duplicate requests in the first 3 s and every repeating request over 65 s. `REAL=1 BASE=... TOKEN=...` runs it against a live backend without fixtures.

### Verified
- `tsc --noEmit`, `npm run build` and `npm run lint:tokens` (0) pass.
- 14 routes at 1680 / 1440 / 1280 / 1024 / 760 in both themes: 0 overflow, 0 page errors. The request log is identical to the baseline.
- All 14 routes in the empty, error, forbidden, slow and stale variants at 1440 and 760: 0 overflow, 0 errors.
  - Stale feedback appears on /dashboard, /company, /company/projects/:id, /tasks and the session workbench.
  - /new-audit reports a failed device refresh with a toast.
  - The other routes have no manual refresh control.
- Report keyboard path, run at 1440 and 1280 in both themes:
  - The list is a single tab stop.
  - ↓, End, Home and ↑ (clamped at the ends) move both the selection and the preview.
  - → focuses the preview heading, and Esc or ← return to the row.
  - Enter opens the full report.
  - Keyboard navigation of the preview makes 0 requests.
  - The preview label reads "摘要预览 · 不含发现明细与证据", and the preview background differs from the list surface.
- Focus under the sticky workspace tabs: 0 occluded at 1680, 1440, 1280, 1024 and 760.
- Agent:
  - Pin state survives a reload in both directions.
  - Column widths stay at 248 / 804 / 320 while content streams in.
  - The center minimum holds exactly: a 1128 px workspace (center 560 px) pins, and 1127 px (center 559 px) falls back to the drawer. The toggle explains the fallback.
- Request cadence over 65 s per route, compared with the Phase 12 build: identical duplicates and polling sets on every route (`docs/screenshots/phase-13/request-cadence.json`).
- Contrast: 0 failing pairs. Focus scan: 319 controls, each with a visible ring.
- Screenshots in `docs/screenshots/phase-13/`:
  - Each route at 1440 / 1024 / 760 in both themes, plus the five state variants.
  - `states/`: 0, 1 and 2 projects at three widths in both themes.
  - `interaction/`: report keyboard, sticky focus, agent persistence and fallback, and row menus.

### Remaining gaps
- **No real backend was reachable.** The repo has no backend and `127.0.0.1:8099` refuses connections, so every flow ran on fixtures. `check-polling.mjs` is ready for a live run.
- **Behavior seen only on fixtures:**
  - The fixture closes every SSE stream at once, so notifications and the workbench hook stream reconnect every 3 s.
  - The agent stream reconnects about every 1.2 s, and each reconnect reloads sessions, snapshot and events.
  - A live backend keeps these streams open.
  - The agent reconnect has no backoff. If a live server closed the stream repeatedly, the client would reconnect at that rate (existing behavior, unchanged).
- **Duplicate requests on first load** (existing behavior, identical in Phase 12, data layer untouched):
  - `/api/me` and `/api/tasks-summary` ×2 on /dashboard.
  - `/api/pentest/devices` ×2 on /pentest and /new-audit (page plus sidebar).
  - `/api/pentest/sessions/40` ×3 on the session page.
  - `/api/models/catalog` and `/api/models/providers` ×3, and sessions and snapshot ×2 on /agent.
- **Timestamps:** `created_at` is optional in `types/pentest.ts`. Whether the live project list returns it is unverified, and the fixture's values are inferred.
- **Spacing literals:** the token lint does not cover spacing. About 500 px spacing values remain in the legacy pentest workbench (`workbench.css`, `v3.css` and inline styles in `features/pentest/workbench/*`). Moving them onto the 8 px token scale is a separate migration.

## Phase 12 — Composition finish

Composition work on top of Phase 11, without touching tokens. Presentation only: routes, requests, permissions, task and report behavior are unchanged; the split preview stays the default report view.

### Added
- `FeatureBand variant="editorial"`: rules instead of a card, a 7 / 5 split with the facts as a definition list. Text facts render at body size, numbers at headline size.
- `ObjectCard compact`: tighter padding, with the open action in the title row and no footer bar.
- `RowActions` takes `triggerAttrs` and `menuAttrs`, so existing hooks keep their selectors.
- Fixture switch `FIXTURE_PROJECTS=n`, which trims the project list to capture the 0 / 1 / 2-project states.

### Changed
- `/company`: the lead project is an editorial band labelled 最近创建的公司项目 (最近创建的项目 when there is no company-level project) and is never called the current project. Its facts are apps, brands and source, with portfolio facts beside it.
  - Other projects are compact cards under "其他项目 · N".
  - With no projects, the page explains how to start in three steps, with one create action in the band.
  - With one project, the search, filter, sort and view controls are hidden. A note points to 候选发现.
  - With two projects, the next-steps tile stays.
  - When the list fails to load, the heading reads 项目列表 with no count.
- `/company/projects/:id`: header facts move into a context strip that the tab bar hangs beneath.
  - The report generator and history are steps ① 生成 and ② 历史与下载, joined by a rail.
  - The page scroller reserves the sticky tab bar's height as `scroll-padding-top`, so keyboard focus never lands under it.
  - Table headers no longer stick beneath the sticky tab bar.
- `/reports` split view: the preview sits on the second surface under "摘要预览 · 不含发现明细与证据". Its title is one step smaller than before, and 打开完整报告 is its one primary action, with the export menu beside it.
  - The list is one tab stop with roving focus. ↑ / ↓ / Home / End move the selection and the preview, Enter opens the full report, → moves into the preview, and Esc or ← return to the row. Checkboxes stay separate tab stops.
  - The footnote states these keys.
- `/agent`: the run-details pane remembers pinned or collapsed (`jz-view:agent-inspector`). From 1440 px it falls back to the drawer whenever pinning would leave the conversation narrower than 560 px, and the toggle's title says why.
- `/tasks`: the row overflow menu is now the shared `RowActions`, which the reports and workspace pages already use. The hooks `data-more-btn`, `data-more-menu`, `data-act-*`, `data-goto-session`, `data-ask-btn` and `data-artifacts-btn` are kept. Rows stay at comfortable density, since each row holds two lines and an action. Other tables are compact.
- Copy trimmed: the workspace no longer repeats where downloads are, and the preview states its scope once.

### Verified
- `tsc --noEmit` and `npm run build` pass after every commit.
- 14 routes at 1680 / 1440 / 1280 / 1024 / 760 in both themes: no overflow and no page errors. The request log is identical to the baseline (14 routes).
- Company, workspace, reports, tasks and agent in the empty, error, forbidden and slow variants at 1440 and 760: no overflow and no page errors.
- Focus under the sticky tab bar: Tab and Shift+Tab across all five workspace tabs at 1440, 1024 and 760 reach 171–272 controls and leave 0 occluded. A control run without the scroll padding finds 9 occluded, so the check does detect occlusion.
- Report keyboard path (arrows, Home/End, →, Tab, Esc, ←): the preview follows the selection with no new requests. Card/table preference survives a reload. Agent collapse survives a reload. The narrow-center fallback opens the drawer. Interactions send no write requests.
- Keyboard focus scan: 318 controls on the eight priority routes, each with a visible ring. Token lint stays at 19. Contrast: no failing text pair.
- Screenshots in `docs/screenshots/phase-12/`:
  - Every route at 1440 / 1024 / 760 in both themes.
  - The state variants of the changed routes.
  - `states/`: the 0 / 1 / 2-project index at three widths in both themes.
  - `interaction/`: report keyboard preview, focus clearing the sticky bar, agent collapse after reload, agent drawer fallback and the task row menu.

### Remaining gaps
- The project id is still a proxy for creation order, by decision. The list endpoint carries no timestamp the UI uses.
- The 0-project page ends after the start band. Nothing else exists to show until a project is created.
- The agent inspector's inner styling is unchanged. Only its placement and memory changed.

## Phase 11 — Composition and product identity

Bolder composition on the priority pages: one leading object or signal per page, secondary facts as quiet lists or fact rows instead of equal cards, master-detail where reading matters, grouped actions instead of repeated buttons. Presentation only: routes, requests, permissions, task and report behavior are unchanged.

### Added
- `components/ui/Composition.tsx`: `FeatureBand` (the page's primary object), `FactRow`, `SignalPanel` (question, large answer, breakdown), `StackedBar`, `MetricList`, `ActionMenu` (grouped exports and downloads), `RowActions` (one primary action plus overflow), `SplitView` (list and preview from 1280 px, drawer below), `CoverageDisclosure`, `ChartPanel` (a chart titled by its question, with an empty state), `ViewToggle` with `useViewPreference` (per-viewer, wrapped localStorage), `useScrolledPast`.
- Token `--jz-text-headline` (24 px) for primary objects; Tailwind `text-headline`.

### Changed
- `/company`: the most recently created company-level project leads in a feature band with portfolio facts beside it (replacing four metric cards); the other projects follow with a card / table toggle; a short list ends with a next-steps tile instead of open canvas.
- `/company/projects/:id`: project facts move into the header summary (per-tab metric rows removed); the tab bar sticks and, once the header scrolls away, carries the project name and batch run. Reports: generator and history share one surface, the chapter list is a disclosure, DOCX / PDF per row become one download menu, a report being generated is highlighted. Overview: completion as the leading signal with a stacked state bar, a next-steps list from the project's data, recent reports and runs side by side. Runs: totals as a fact row.
- `/dashboard`: asymmetric 12-column grid. The queue is the leading signal (8 columns) with the running tasks folded in and the failed-task link as its action; assets, findings, models and open sessions are a metric list (4 columns). The domain chart is titled by its question and shows an empty state instead of an all-zero radar; the event feed is bounded to the chart's height.
- `/reports`: new default preview view: compact list on the left, readable preview on the right (sticky) from 1280 px, drawer below. The preview uses the hub's existing aggregates only. Card and table views keep the full width; per-row summary CSV moves into a row menu. KPI cards become one fact strip.
- `/tasks`: metrics and the running-tasks panel become one queue surface; one primary action per row at every width, the rest in the row menu.
- `/discovery`: counts and the processing chain on one surface; evidence table beside a coverage disclosure of matching height; rows open a detail drawer; unresolved candidates per app run full width; stale notice on a failed refresh with data.
- `/agent`: from 1440 px the run details are a pinned third pane (collapsible); below that the existing drawer.
- `/system`: the model tab opens with a health surface (providers, active model, keys, routing coverage, probe results, one row per provider) before the settings; feedback has its own heading.
- `DataTable`, `Pagination`, `BulkBar`: 20 px edge padding, matching `Panel`, so forms and tables share one rhythm.

### Verified
- `tsc --noEmit` and `npm run build` pass after every commit.
- 14 routes at 1680 / 1440 / 1280 / 1024 / 760 in both themes: no overflow, no page errors; request log identical to the baseline (14 routes).
- The eight changed routes in the empty, error, forbidden and slow variants at 1440 and 760: no overflow, no page errors. The dashboard no longer reads "no failed tasks" when the queue request failed.
- Interactions (overview tab, sticky header on scroll, download menu, report preview drawer, discovery detail drawer, task row menu, agent inspector collapse, company table view) send no write requests.
- Keyboard: tabbing the eight changed routes reaches 321 distinct controls, each with a visible focus ring.
- Token lint unchanged at 19; contrast check: no failing text pair.
- Screenshots: `docs/screenshots/phase-11/` (each changed route at 1440 / 1024 / 760 in both themes, state variants, interaction states).

### Remaining gaps
- Projects carry no timestamps, so "current project" means the most recently created company-level project (highest id).
- The report preview shows only hub aggregates (score, matrix, domains); findings and evidence stay in the full report.
- The agent inspector keeps its own inner styling; only its placement changed.

## Phase 10 — Visual elevation

A second, presentation-only pass requested after phase 9 ("a large visible upgrade"). Changes go through tokens, shared primitives and the shell, so every route picks them up; no request, route, storage key or `data-*` hook changes.

### Changed
- Tokens (`design/tokens.css`): warm neutral canvas, surface-2 and border (`246 245 242`, `240 239 235`, `228 226 220`); new `--jz-rail` for the navigation rail; new `--jz-shadow-raised` for hover on interactive cards; new `--jz-header-tint` (two radial tints, brand 7–8% and teal 5%, within design-system.md §5). Page title 28 → 30 px, metric value 30 → 32 px.
- `Page` paints the header tint behind the top of every page. `PageHeader` gains a `summary` row (status facts under a rule) and a brand-colored eyebrow.
- `Panel` and `ObjectCard` use the 16 px panel radius and 20 px padding, footers sit on a quiet surface, panel title icons take the brand color, object cards lift on hover.
- `Metric`: a tone rail on the left (teal / amber / red, always with the text value), an optional icon tile, the hint below a rule, and an optional whole-card click with keyboard activation.
- `Tabs`: active tab in ink with a brand underline; counts in pills. Table header uses the meta size on a lighter surface.
- Shell: the rail sits one step below the canvas; the active item is a raised surface with a brand indicator and brand icon; device and queue cards are surfaces. The top bar shares the canvas color.
- `/dashboard`: date and user in the eyebrow; a summary row with running, queued, failed (links to the failed task filter) and critical counts, all from data the page already loads; metric icons; success-rate tone follows the rate (≥ 90% teal, below amber).

### Verified
- `tsc --noEmit` and `npm run build` pass.
- 14 routes at 1680 / 1440 / 1280 / 1024 / 760 / 390 in both themes: no overflow, no page errors; request log identical to baseline; shell checks pass; phase 8 and 9 interaction scripts pass with no write requests; 546 focusable controls with a visible focus ring.
- Contrast check: no failing text pair on the new surfaces. Token lint unchanged at 19.
- Screenshots: `docs/screenshots/phase-10/`.

### Remaining gaps
- Fixture data is thin, so some index pages (for example `/company` with three projects) end with open canvas below the grid.

## Phase 9 — Responsive and accessibility

### Changed
- `/ai-assistant`: below 1024 px the session list is a drawer opened from a new button in the conversation bar (`data-ai-session-toggle`); choosing a session closes it. The citation source pane and the inspector were hidden below 1024 px, so opening them did nothing; they are now drawers there and stay columns from 1024 px. The conversation bar wraps instead of breaking words.
- `/agent`: the run-details drawer is capped at the viewport width; the composer's model select no longer pushes the send button out of the card on phones (the shortcut hint is hidden below 761 px). The session sidebar filters are two labeled rows (group and sort, then filters) with pressed states instead of one wrapping row.
- `/skills`: the candidate review header is a `Panel` with the pre-review count and action, and a counted `SegmentedControl` for the pre-review filter. Loading, empty and filtered-empty states added; candidate checkboxes have labels. The fifth metric spans the row on phones.
- Keyboard: a shared `pressable()` helper (`components/ui/pressable.ts`) gives clickable rows and cards one Tab stop and Enter / Space activation. Applied to agent and assistant session items, assistant group headers (with `aria-expanded`), evidence and finding rows, API tree rows, Burp flow rows, environment chips and the AI sidebar cards. Session hover actions also show on keyboard focus.
- Session workbench and attack graph (`features/pentest`, `features/attack-canvas`): node, severity, step and method colors read the `jz` tokens instead of hex and `rgb()` literals; the old `accent-*` classes are gone; the glow box shadow, drop-shadow edge filter, gradient approval orb, blurred minimap and the pulsing running dots are removed. Exported PNGs use the canvas token as background.
- `/skills` review: rejecting a single candidate now asks for confirmation first (same outcome text as bulk reject); the request is unchanged and is sent only on confirm. Approving a single candidate stays one click.
- Motion: skeleton pulse is `motion-safe` only; indeterminate progress bars stay (system feedback) and the global reduced-motion rule still applies.

### Verified
- `tsc --noEmit` and `npm run build` pass. Main chunk 928.1 kB, CSS 154.0 kB.
- 14 routes at 1680 / 1440 / 1024 / 760 / 390 in both themes: no overflow, no page errors; request log identical to baseline; shell checks pass.
- `/agent`, `/ai-assistant`, `/skills` and the session workbench in the empty, error, forbidden and slow variants at 1440 and 390.
- Drawer script at 390, 760, 1024 (dark) and 1440: assistant session drawer opens and closes, inspector opens at every width, agent run details fit. Phase 8 interactions re-run. No write requests.
- Keyboard pass: tabbing through all 14 routes reaches 545 distinct controls, each with a visible focus ring. A scan for pointer-only clickable elements on the rendered routes finds none.
- Token lint 19 (from 120). The remainder: task numbers in prompt text read as hex (6), chart font sizes passed to ECharts (6), `@font-face` and `box-shadow: none` declarations (7). Contrast check: no failing pair.

### Remaining gaps
- The agent and assistant composers keep their own markup; their model select stretches wide on desktop.
- ECharts label sizes are numbers in JS; there is no token accessor for font sizes yet.
- Fixtures are inferred; the attack graph and candidate bodies are thin in screenshots because the fixtures carry little data.

## Phase 8 — Knowledge, agent and system

### Changed
- `/dashboard` (`features/dashboard/DashboardPage.tsx`): `Page`, `PageHeader` (node strip in the header meta, refresh and new-assessment actions), four `Metric`s, then the domain radar (2/3) beside the session event feed (1/3), running tasks, and recent assessments in a `DataTable`. Chart colors come from `tokenColor()` and re-read on theme change (`useThemeVersion`). The summary loads are one `loadSummary` callback with the same requests and order; a failed summary refresh shows a stale notice. The radar mode is a `SegmentedControl` instead of the model chip.
- `/system` (`features/system/SystemPage.tsx`): rebuilt on `Tabs`, `Panel`, `DataTable`, `Pagination`, `Field`, `Select`, `Drawer`, `Dialog` and `ConfirmDialog`. Users: create in a drawer, password reset in a dialog, disabling an account and deleting an account both confirm first (delete had no confirmation before). Audit log: filters, presets, paginated table, detail drawer. API tokens and webhooks keep their probes. Non-admin roles see `PermissionState`.
- Model console (`features/system/ModelConsole.tsx`): routing rules as four `Select` fields, provider cards with endpoint, model, reasoning level and masked key, probe results inline, provider config in a `Drawer` with `Field`s and a masked key toggle. Deleting a provider confirms first (it did not before). Load failure shows an alert with retry instead of an empty list.
- `/skills` (`features/skills/SkillsPage.tsx`, `SkillCard.tsx`, `CandidateCard.tsx`, `skillsShared.tsx`): `PageHeader` with the manual-operations toggle and rescan, five clickable metrics that filter the list, `Tabs` for library and candidate review. Cards use `StatusBadge`, `Tag`, `Button`, `IconButton`; categories are a quiet dot instead of tinted fills. Deleting a skill and bulk approve / reject use `ConfirmDialog` instead of `window.confirm` (built-in skills still get the stronger warning, now in one dialog). The knowledge relation panel is a `Panel` with a search form; its graph colors come from tokens.
- `/agent` and `/ai-assistant`: suggestion tiles are flat token fills; the old `accent-*` classes, the empty ambient layer and the inline hex colors in the usage sparkline are gone. Layout and behavior are unchanged; both stay for phase 9 responsive work.
- Copy: neutral wording for headings, metric hints and confirmations; stored values, request bodies and export columns are unchanged.

### Fixed
- The skill-pack import dialog closed the wrong dialog on cancel (`setImpOpen` instead of `setPackImpOpen`), so it could not be dismissed.
- The skill source drawer crashed the page when the response had no `content`; it now shows an empty state.
- The dashboard printed `undefined` in the model hint and the event feed description when a field was missing.
- A failed skill list load showed a bare red line with no retry and metrics stuck on “…”; it now shows the error state with retry and “—” in the metrics. Loading, empty and no-match states use the shared skeleton and `EmptyState` (one no-match message instead of two).

### Removed
- Gradient tiles and the category gradient bar on skill cards, pulsing status dots in the agent and assistant views, the amber ping on the review tab, emoji in the feedback stats and skill paths.

### Verified
- `tsc --noEmit` and `npm run build` pass. Main chunk 925.6 kB, CSS 153.7 kB.
- 14 routes at five widths and both themes: no overflow, no page errors; request log identical to baseline; shell checks pass.
- Phase 8 routes captured in the empty, error, forbidden and slow variants. Interactions at 1440, 1024, 760 and dark 1440: metric filters, manual operations, skill delete confirm (cancel sends nothing), source drawer, candidate review with bulk reject confirm, provider delete confirm, provider config drawer, user delete confirm, dashboard refresh. No write requests were sent by cancelled dialogs.
- Token lint 120 (from 178); the remaining phase 8 hits are task numbers in prompt text (`#100367`). Contrast check: no failing pair.

### Remaining gaps
- The candidate review panel keeps its older inner header (counts as chips, pre-review filter buttons); the cards inside are migrated.
- `/agent` and `/ai-assistant` keep their own three-column layouts; the session sidebar filter chips wrap awkwardly at 1440 (phase 9).
- `src/features/pentest/**` still uses `accent-*` classes and pulsing dots; that route was not in this phase.
- Approve and reject on a single candidate card are still one click, as before, although the decision cannot be undone. Adding a confirmation is a behavior question for review.
- Fixtures for skills, candidates, providers and the new source endpoint are inferred; candidate fixtures have no `content`, so card bodies render empty in screenshots.

## Phase 7 — Tasks and discovery

### Changed
- `/tasks` (`features/tasks/TaskCenterPage.tsx`): rebuilt on `Page`, `PageHeader` (title from `layout/navigation.ts`), `MetricGrid`, `Panel`, `SearchField`, `Select`, `Checkbox`, `Tabs`, `DataTable`, `BulkBar`, `Pagination`, `Popover`, `Dialog`, `ConfirmDialog` and `Drawer`. Order on the page: header actions, four metrics (concurrency, running, queued, online devices), then the list, then running tasks, linked sessions and the batch-unpack summary. Columns follow `docs/page-specs.md`: task, target, status, duration, result, owner, actions.
- Task detail is a drawer with fields, progress log, failure reason, unpack result and the artifact and retry actions. It opens from the row menu for every status (before: failed, running and queued only).
- Status cell: one badge per state (完成 / 部分完成 / 失败 / 运行中 / 排队) with the reason underneath. The decision of what counts as partially complete (`honestDone`, `outcomeProbe`, `bizOf`) moved unchanged into `features/tasks/taskParts.tsx` together with the formatters and the live-progress cell.
- Row actions: 会话, 重试, 报告 and 产物 inline from 1440 px; between 1280 and 1440 px only the first stays inline and the rest sit in the row menu with the same `data-*` hooks; below 1280 px the list is record cards. The inline delete button and the menu delete are one menu item; single delete uses `ConfirmDialog` instead of `window.confirm`.
- Bulk bar: rerun, export (CSV / JSON in one menu), compare, delete. The three confirmations are dialogs that list the affected tasks and say what cannot be undone; the result line reports succeeded and skipped counts.
- A failed refresh keeps the last list and shows a stale notice with a refresh action; a failed first load shows the error state with retry. Before, both rendered as an empty list. A refresh button is added to the header (same `loadAll` requests).
- `ArtifactsModal`, `RerunTaskModal`: on `Dialog`, `SearchField`, `Field`, `Select`, `IconButton`, `EmptyState`, `ErrorState`. Traversal limits, preview rules, download endpoints and the rerun payload are untouched.
- `/discovery` (`features/discovery/DiscoveryPage.tsx`): metrics, pipeline steps as an ordered list with a text state per step, confirmed evidence in a `DataTable` with a counted source filter, provenance and unresolved panels. The fixed "2 / 15 APK" text is replaced by `apk_with_confirmed / tasks_total` from the response. Loading, empty, error (with retry) states.
- `/new-audit` (`NewAuditPage.tsx`, `NewAuditSections.tsx`, `NewAuditDock.tsx`): three numbered panels on the left (asset, scope and mode, device), pre-check result and the create panel on the right. Readiness steps in the header link to their panel and scroll the page's own scroller. Channels, presets, baselines and devices are selectable cards with radio semantics; inputs use `Field`, `Input`, `Textarea`, `Checkbox`, `Radio`. The create button states what is still missing.
- Batch unpack from a directory asks through `ConfirmDialog` instead of `window.confirm`; the request is the same.
- Copy: 评估 for audit, 加固 for shell, 负责人 for operator, plain statements of what a number counts. Stored values (mode and baseline names, `authorized` strings, `app_name` fallback, export column names) are unchanged.
- `components/ui`: `DataTable` gains `selectAttrs` (hooks for its checkboxes) and `layout="cards"`; `PipelineStepper` steps are narrower so five phases fit the create panel.

### Removed
- `ScanLine` icon and emoji in the pre-check panel, the dashed "raster" scan placeholder, pulsing dots on running rows and session cards, the inline hex colors of the result bar (now severity tokens), the permanent "/api/download 未接通" note in the artifacts footer, the visible `status=` chip next to the status tabs (kept for assistive tech and existing hooks).

### Verified
- `tsc --noEmit` and `npm run build` pass. Main chunk 934.5 kB, CSS 159.5 kB.
- 14 routes at five widths: no overflow, no error boundary; request log identical to baseline; shell checks pass.
- `/tasks`, `/discovery`, `/new-audit` captured in the empty, error, forbidden and slow variants. Interactions at 1440, 1024, 760, 390 and dark 1440: status filter, no match, row menu, detail drawer, rerun dialog, selection and the three confirmations, a real bulk rerun (two `POST /api/tasks`), export menu, artifacts with preview, `/` focusing search, `?focus=` deep link; discovery source filter; new assessment by server path through pre-check to an enabled create button.
- The bulk rerun and the pre-check send the same bodies as before (`authorized: '任务中心重跑'`, `{ apk_path }`).
- Token lint 178 (from 184): the task and new-assessment files have no findings left. Contrast check: no failing pair.

### Remaining gaps
- No visible stale indicator on `/discovery` and `/new-audit`: both load once and have no refresh failure path other than the error state.
- The disabled 会话 button on finished tasks without a linked session is kept because the page has always shown it; it can never be enabled from this page.
- Running tasks appear twice (in the list and in the running panel below it), as before.
- `/tasks` loads up to 2000 rows and filters on the client, as before; there is no server paging contract to move to.
- The task, count, batch-summary, artifact and pre-check fixtures are inferred from what the pages read, not from an API contract.

## Phase 6 — Reports

### Changed
- `/reports` hub (`features/reports/ReportCenterPage.tsx`, `HubView.tsx`): rebuilt on `Page`, `PageHeader` (title from `layout/navigation.ts`), `MetricGrid`, `Panel`, `SearchField`, `SegmentedControl`, `Popover`, `ObjectCard`, `DataTable`, `BulkBar`, `Pagination` and `AsyncBoundary`. The two list requests, the per-task aggregation (three requests per task, four at a time), filtering, sorting, paging, selection, single and batch CSV export and the `?taskId=` / `?sid=&cmp=` deep links are unchanged. A failed task-list request now shows the error or permission state with retry (it rendered as "no tasks" before), and a deep link to a task is kept while the list is failing instead of being dropped.
- Report detail (`DetailView.tsx`): page header with back link, title, task id, package, task switcher, import and one export menu; section navigation on the left from 1024 px and as a sticky bar below; sections on the right. Section jumps scroll the page's own scroller and respect reduced motion.
- Exports are grouped in one menu, as `docs/page-specs.md` asks. The per-section copies (matrix CSV / JSON, PDF, summary PDF, evidence JSON, ZIP) are removed; each menu item keeps the `data-*` hook of the button it replaces next to its own. Items that need a session are disabled when the task has none. The handlers, endpoints and file names are the same.
- Sections (`MatrixSection`, `MasvsSection`, `VulnSection`, `ReportSection`, report files): each is a `Panel` with skeleton, empty, error and, for the matrix, stale states. The matrix is a semantic grid with search, a counted result filter, expandable rows and the shared pagination. Findings use severity badges, a counted state filter and labeled evidence blocks. The session report shows its key facts as a definition list with the source text below. A task without an active session says so once at the top.
- `ImportModal`, `ManualVulnModal`, `TaskSwitcher`: on `Dialog`, `Field`, `Input`, `Select`, `Textarea`, `Radio`, `SegmentedControl`, `Popover` and `SearchField`. Parsing, validation, merge strategies and the local-only merge are untouched. The manual form marks the missing title on the field as well as in the toast.
- Print view: a labeled dialog with focus trap and Escape; `report-print-container` and the paper tokens are unchanged.
- Copy: 发现 for findings, 评估 for audit, matrix verdicts named by what they mean (匿名可访问 / 登录后可见 / 已拒绝 / 未判定) instead of by color, plain statements of what a number counts. The pulsing icon on anonymous-reachable rows is now a static icon.
- `components/ui`: `Pagination` gains an optional jump-to-page input, a custom summary and `data-*` hooks for its inner controls; its page-size select is sized by a wrapper. `Page` makes its scroller the containing block, so visually hidden text inside a page can no longer extend the document (it let the whole shell scroll by a few hundred pixels on long pages).

### Removed
- The local `Menu` popover in `features/reports/shared.tsx`, the floating aggregation pill (now a status line in the page header), the always-empty "AI 因果链" block and the permanently disabled "生成修复补丁" button in a finding.

### Verified
- `tsc --noEmit` and `npm run build` pass. Main chunk 961.9 kB, CSS 161.7 kB.
- 14 routes at five widths: no overflow, no error boundary; request log identical to baseline; shell checks pass.
- `/reports` captured in the empty, error, forbidden and slow variants. Hub (cards, table, selection, no match), detail sections, export menu, task switcher, import with a parsed CSV, manual form validation, print view, a task without a session, a failed list on a deep link with retry, and the `?sid=&cmp=` deep link exercised at 1440, 1024, 760 and 390 px in light and 1440 px in dark, with no overflow and no request other than GET.
- Token lint 184, unchanged: the report files had no findings left; the rest belongs to phases 7 to 9. Contrast check: no failing pair.

### Remaining gaps
- Exported files and the print view are composed by `reportIo.ts`, which is not edited. Their text still uses the earlier wording (审计, 越权暴露, 红 / 黄 / 绿 / 灰), so a file and the screen name the same verdict differently.
- The detail header is no longer sticky; the section navigation is. Export and back are one scroll away on long reports.
- In the hub table, 加固 and the state counts show from 1280 px, 主要域 and 更新 from 1600 px; all of them remain in the cards and in the CSV. The page-size choice is a select and sort is a menu; `data-hub-pagesize` moved to the select's options.
- Session comparison cannot tell "no differences" from a failed comparison request (both arrive as an empty list); the message says so.
- `ReportDiffPanel` (shared with the workbench) is embedded as is.
- The report fixtures (`summary`, `auth_matrix`, `vulns`, report text) are inferred from what the page reads, not from an API contract.

## Phase 5 — Project workspace

### Changed
- `/company/projects/:pid` (`features/company/CompanyProjectDetailPage.tsx`): rebuilt on `Page`, `PageHeader` (back link, id, type, company, brands), `Tabs`, `MetricGrid`, `Panel`, `DataTable`, `Pagination`, `BulkBar`, `Field`, `Checkbox`. All five tabs keep their requests, payloads, filters, page sizes and the default tab. Tables become record cards below 900 px (two of them scrolled sideways at a fixed 900 px width before). Candidate selection uses the table's selection and a bulk bar. "批量执行" now asks for confirmation before it queues the whole inventory. A first-load failure shows the error or permission state with retry; a failed refresh keeps the data and shows a stale notice. The "快捷入口" card is removed because it repeated the tabs.
- `/pentest/project/:pid` (`features/pentest/PentestPages.tsx`): sessions as a `DataTable` under a page header with a back link; states for loading, empty, error and permission. Closing an idle session uses `ConfirmDialog` instead of `window.confirm`; the DELETE and the reload after it are the same calls. The row no longer nests a button inside a button.
- `NewProjectWizard`: drawer shell on surface with the dialog shadow, a real heading that names the mode (new project or new session), close as an icon button, focus trap and Escape. Steps, polling and the create payload are untouched.
- Session workbench (`features/pentest/workbench/*`): the 31 local `--wb-*` aliases are gone; `workbench.css` and 12 views read the `jz` tokens directly. Inline font sizes and radii in the views use the type and radius tokens. Two references to variables that were never defined (`--wb-text-1`, `--wb-text-2`) now resolve to ink and ink-2. Layout and behavior are unchanged; the session screenshot is pixel-identical to phase 3 at 1440 px.
- `layout/EnvBar.tsx`: pills share the quiet outline style, state is carried by text color and label; the tone key `cyan` is renamed `brand`. Measuring and folding logic is untouched.
- `features/pentest/SessionOverview.tsx`: 40 classes on an `accent-*` palette that no longer exists (so they rendered without color) now use the token colors.

### Verified
- `tsc --noEmit` and `npm run build` pass. Main chunk 974.3 kB, CSS 161.4 kB.
- 14 routes at five widths: no overflow, no error boundary; request log identical to baseline; shell checks pass.
- Both workspace routes captured in the empty, error, forbidden and slow variants; all five company tabs captured at 1440 and 760 px in light and at 1440 px in dark with no overflow; bulk bar, run confirmation, close-session confirmation and the wizard exercised. Neither confirmation sends a request before it is confirmed.
- Token lint 184 (was 833). Contrast check: no failing pair.

### Remaining gaps
- The inside of `NewProjectWizard` (asset picker, strategy step, device step) is still on phase 1 styling and its own controls.
- The session workbench keeps its own layout, class names and density by design; it was restyled through tokens only. `SessionWorkspace.tsx`, `AiAssistantPage.tsx` and two v3 files still contain 22 `accent-*` classes that emit no CSS; they are cleaned up in phases 8 and 9.
- Neither workspace page polls, so progress of a running batch appears only after "刷新". Adding polling would add requests, so it is left as is.
- The company project tabs are not in the URL (they were not before either), so a reload returns to the reports tab.

## Phase 4 — Project index

### Changed
- `/company` (`features/company/CompanyProjectsPage.tsx`): rebuilt on `Page`, `PageHeader`, `MetricGrid`, `SearchField`, `SegmentedControl`, `ObjectCard`, `AsyncBoundary` and `Dialog`. Three card columns from 1280 px, two from 900 px, one below. The list request, the create request and its payload, filtering and sorting are unchanged. A first-load failure now shows the error or permission state with retry; a failed refresh keeps the list and shows a stale notice; create errors show inside the dialog.
- `/pentest` (`features/pentest/PentestProjectsPage.tsx`, `ProjectCard.tsx`): same page frame; actions moved to the header; metrics use `Metric`; filters are one chip style with pressed state; card and table views share the packer badge, progress bar and finding summary. The table view is a `DataTable` and becomes record cards below 900 px (it scrolled sideways before). Export and card menus use `Popover`. All five requests, the derived counts, filter persistence keys, export columns, import flow, wizard wiring and every `data-probe` / `data-*` hook are kept.
- Copy: neutral names (评估项目, 工作台, 会话, 加固, 发现), no emoji as status, status values shown through the state dictionary, stage names 加固识别 / 静态分析 / 接口梳理 / 动态验证 / 报告归档. Tooltips state what a number counts instead of internal change notes.
- A project load failure is now visible on `/pentest` (it rendered as "no projects" before); metrics show a dash in that case.

### Removed
- `ProjectCompactRow` (replaced by table columns), the project initial avatar, the per-page input and button class strings.

### Verified
- `tsc --noEmit` and `npm run build` pass. Main chunk 976.6 kB, CSS 161.2 kB.
- 14 routes at five widths: no overflow, no error boundary; request log identical to baseline; shell checks pass.
- `/pentest` and `/company` captured in the empty, error, forbidden and slow variants, plus table view and create dialog; table view has 3 rows as a table at 1440 px and as cards at 760 px; card menu, filtered-empty state and required-field validation exercised.
- Token lint 833 (was 835). Contrast check: no failing pair.

### Remaining gaps
- The pager under the project grid is still the older `DataToolbar` pager, kept for its probes; it moves to `Pagination` with the tasks page in phase 7.
- `NewProjectWizard` and `UniversalImportModal` are opened from this page and are still on phase 1 styling; the wizard is restyled with the project workspace in phase 5.
- `/pentest` has no refresh action and no stale state because the page loads once; adding a reload would add requests, so it is left as is.
- The create dialog keeps the prefilled brand value `TECNO,Infinix,itel` because it is part of the posted payload when left untouched.

## Phase 3 — Shell

### Changed
- Layout (`app/src/app/App.tsx`): the rail runs the full height on the left and the top bar sits over the page column. Routes, the route table, the session wiring, the notification stream connect / disconnect and the build-version check are untouched. Added a skip link and a `main` landmark; the lazy-route and session-check fallbacks are skeletons.
- Rail (`layout/Sidebar.tsx`): 232 px expanded, 68 px collapsed, quiet right border, active item on `brand-soft`. Starts collapsed between 761 and 1023 px, and is a focus-trapped drawer at 760 px and below, opened from the top bar and closed by Escape, the backdrop or a navigation. Device and queue cards keep their data sources, polling and `data-*` hooks; collapsed, they stay reachable as icon buttons.
- Top bar (`layout/TopBar.tsx`): 52 px, surface with a bottom border (no blur, no shadow). Context pills share one outline style; the account menu uses `Popover` and `MenuItem`; icon controls use `IconButton` with names.
- Navigation names come from one list (`layout/navigation.ts`) used by the rail, the breadcrumb and the command palette: 新建评估, 公司项目, 评估项目, 任务, 概览, 报告, 发现, 知识, Agent, 系统; groups 工作区 and 分析. Route paths are unchanged. The breadcrumb now names `/company` and `/discovery` (it fell back to the dashboard name before).
- Notifications (`layout/NotificationBell.tsx`): panel and arrival cards on surface with a border; unread count and unread dots use the brand color, red only for failed items; read items are no longer dimmed by opacity; empty states state the cause; a full-width sheet on mobile. Store calls, deep links and local "clear view" behave as before.
- Device popover (`layout/DeviceFridaFlyout.tsx`): opens below the top bar pill and above the rail card (the top bar one opened off-screen before); focus trap and Escape.
- Command palette (`components/CmdPalette.tsx`): same shortcut and local matching; arrow keys and Enter, listbox semantics, every route listed.
- Sign-in (`app/LoginGate.tsx`): two columns from 1024 px, one below; labelled fields in a form, error as an alert. The login call is unchanged.
- Theme (`theme/ThemeContext.tsx`, `app/index.html`): the first visit follows the system preference and keeps following it; the stored choice under `apksec-theme` wins; only the toggle writes it. Before, the default was dark and it was stored on load.
- `features/agent/components_agent/AgentWorkspace.tsx`: three fixed offsets that assumed a 48 px top bar and a 56 px rail now use the shell tokens.
- Document title is "惊蛰 Jingzhe Workspace".

### Added
- `scripts/capture-shell.mjs`: overlay screenshots and interaction checks for the shell.

### Verified
- `tsc --noEmit` and `npm run build` pass. Main chunk 979.6 kB, CSS 162.8 kB.
- 14 routes at 760 / 1024 / 1280 / 1440 / 1680: no overflow, no error boundary; request log identical to baseline.
- Shell checks: rail 232 / 68 px and top bar 52 px measured; drawer opens, traps focus, closes on Escape and on navigation; rail collapsed at 900 px and expands; both device popovers stay in the viewport; palette navigates by keyboard; skip link is the first tab stop and the next 14 stops show the 2 px ring; theme follows the system with no stored choice, stored choice wins, toggle stores.
- Contrast check: no failing text pair.

### Remaining gaps
- Sign-out exists in the rail footer and in the account menu, and system settings as an icon and as a menu item. `docs/page-matrix.md` lists each of them, so they are kept; one of each pair should go.
- Command palette has no recents, and the top bar has no visible entry to it.
- Session-expired handling is whatever the auth store does; the sign-in page shows no separate "session expired" message.
- `EnvBar` and `AiSidebar` (the latter is switched off in code) belong to the session workspace and are restyled in phase 5.
- Page content inside the shell is not migrated yet, so page titles still differ from the navigation names.
- Token lint unchanged at 835; the shell files had no violations left after phase 1.

## Phase 2 — Shared primitives

### Added (`app/src/components/ui`)
- Actions: `Button` (primary, secondary, ghost, danger, danger-solid; 32 / 36 / 40 px; loading), `IconButton` (label required).
- Forms: `Field`, `Input`, `Textarea`, `Select`, `Checkbox`, `Radio`, `SearchField`.
- Navigation: `Tabs` (underline, counts, arrow keys), `SegmentedControl`.
- Layout and surfaces: `Page` (full width, 24 / 16 / 12 px padding, 1680 px max), `PageHeader`, `Section`, `Panel`, `Metric`, `MetricGrid`, `ObjectCard`.
- Data: `DataTable` (36 px header, 44 / 52 px rows, selection, record cards below 900 px), `Pagination`, `BulkBar`.
- Status: `StatusBadge` with dot + label and a `status` prop backed by `stateDictionary.ts`; `SeverityBadge`, `Tag`.
- Overlays: `Dialog` (focus trap, Escape, focus restore, mobile sheet), `ConfirmDialog` (not dismissible by backdrop or Escape), `Popover`, `MenuItem`, `Tooltip`.
- States: `InlineAlert`, `EmptyState` (cause, action, shortcut), `ErrorState`, `PermissionState`, `StaleNotice`, `AsyncBoundary`; skeleton layouts `cards` and `metrics`.
- Helpers: `tokens.ts` (token colors for chart and canvas libraries), `useMediaQuery.ts`, design breakpoints `tablet` / `table` / `desktop` / `wide` in the Tailwind config.
- Dev-only gallery `app/dev/ui-kit.html` (served by `vite dev`, absent from the production build) and `scripts/capture-kit.mjs`.

### Changed
- `Modal` and `UnifiedModal` delegate to `Dialog`; `Drawer` gains focus trap, Escape, footer and mobile full width. Props are unchanged.
- `Button` default height is 36 px (was about 28 px). Existing `subtle` maps to `secondary`; `ghost` is transparent until hover.
- `StatusBadge` and `Badge` keep their legacy tones; mono and bold are dropped from both.
- One preset label in `EmptyStatePlaceholder` reworded to neutral language.

### Verified
- `tsc --noEmit` and `npm run build` pass. Main chunk 970.4 kB, CSS 160.3 kB.
- Gallery: no overflow at 1440 / 1024 / 760 in both themes; table renders as cards below 900 px; dialog, confirm and drawer move focus in and trap it; Escape closes dialog and drawer and does not close the confirm; 44 tab stops all show the 2 px focus ring.
- App pages: no overflow on 14 routes at five widths; request log identical to baseline.

### Remaining gaps
- No page uses the new primitives yet except through the reworked `Button`, `Modal`, `Drawer`, `Badge`, `StatusBadge`, `Skeleton`. Pages adopt them in phases 3 to 8.
- `DataToolbar`, `SearchableTaskCombobox`, `ModelSelectorChip`, `PipelineStepper`, `UniversalImportExportModal` and both toast systems are restyled by the phase 1 codemod only; they move onto the form primitives with their pages.
- Token lint unchanged at 835.

## Phase 1 — Tokens and typography

### Changed
- `design/tokens.css` is now the single source for color, type scale, radii, shadows, spacing, layout
  sizes, motion and focus. Added: `border-strong`, `on-brand`, `on-red`, `orange`, `teal-ink`,
  `amber-ink`, `scrim`, severity (`sev-*`), type scale (`text-*` / `leading-*`), weights, spacing,
  shell and control sizes, motion, focus, print colors.
- Dark tokens are scoped to `html.dark` (was `.dark`) so React Flow's own `dark` container class cannot
  capture them.
- `--jz-muted` light value changed from `107 114 128` to `97 104 118`: the original is 4.47:1 on the
  canvas, below AA. Teal and amber are below 4.5:1 as text on light surfaces, so text utilities use the
  new `teal-ink` / `amber-ink`; fills and status dots keep the original hues.
- Tailwind theme replaces (not extends) colors, font sizes, weights, radii and shadows with token-backed
  values. A class outside the token set now produces no CSS.
- Global stylesheet rewritten on tokens; the old `--c-*` variables, `neon`, `vuln`, glow shadow,
  breathing, scan-line, status-glow and ambient-gradient rules are deleted. Press-scale on buttons removed.
  Focus ring is 2px brand with 2px offset. Reduced motion is honored globally.
- Fonts: Instrument Sans, Inter and IBM Plex Mono are self-hosted (Latin subsets, 108 kB total).
  Chinese text uses the system CJK stack from the tokens.
- Class codemod (`app/scripts/codemod-tokens.mjs`) over 98 source files: legacy color, size, radius,
  shadow and weight classes mapped to token classes; decorative gradients flattened; letter-spacing
  utilities removed; text colors no longer carry alpha.
- Session workspace stylesheets (`v3.css`, `workbench.css`) now read from the tokens in both themes.
- `index.html`: inline hex background removed; stored theme applied before first paint.

### Added (dev-only, not bundled)
- `app/scripts/capture.mjs` + `fixtures/` (screenshots, overflow check, request log on fixture data),
  `check-tokens.mjs` (token lint), `check-contrast.mjs`, `check-requests.mjs`, `codemod-tokens.mjs`.

### Verified
- `tsc --noEmit` and `npm run build` pass. Main chunk 963.7 kB (baseline 977.2 kB), CSS 156.0 kB (169.8 kB).
- No horizontal overflow on 14 routes at 760 / 1024 / 1280 / 1440 / 1680 (fixture data).
- Request log per route identical to the baseline; API paths, `data-*` hooks, storage keys and route
  paths in source are unchanged (1,366 signatures compared).
- Contrast: every text token is at least 4.5:1 on canvas, surface, surface-2 and brand-soft in both themes.
- Token lint: 9,770 findings before, 835 after.

### Remaining gaps
- 835 lint findings: 604 are the local `--wb-*` aliases in the session workbench (now pointing at jz
  tokens; rename in phase 5); 141 hex and 12 rgb literals are chart, graph and canvas colors set in JS
  (dashboard, attack canvas, graph views, API tree); 38 inline font sizes in the workbench views.
- Layouts, navigation labels, page copy and per-page states are untouched until their phases.
- Screenshots use inferred fixture data, not a real backend.
