# Page and Feature Matrix

Status legend: **Keep** = preserve behavior; **Rework** = restructure presentation; **New** = add missing UI state.

## 1. Global shell

| Area | Major features | Small features / states | Decision |
|---|---|---|---|
| Top bar | breadcrumb, context pills | copy package, device popover, refresh, theme, notifications, settings, account menu | Rework |
| Left nav | grouped navigation | active indicator, collapsed rail, device health, queue health, user, logout | Rework |
| Command palette | global actions | search, keyboard shortcut, recents, empty result | Keep / restyle |
| Notifications | live notifications | unread count, mark read, deep link, empty | Rework |
| Theme | light / dark | system preference, persistence, no flash | Rework |
| Auth gate | sign in | loading, invalid credentials, expired session | Keep / restyle |

## 2. Dashboard

| Area | Major features | Small features / states | Decision |
|---|---|---|---|
| Summary | project/task/report counts | trend hint, source note | Rework |
| Activity | recent tasks/reports | status, timestamp, deep links | Rework |
| Health | device and queue state | stale, offline, zero state | Rework |
| Quick actions | create project, import, run | disabled reasons | New |

## 3. Projects

| Area | Major features | Small features / states | Decision |
|---|---|---|---|
| Project index | search, filter, sort | empty, loading, error, density | Rework |
| Project card | name, owner, app count | type, status, recent activity, primary action | Rework |
| Project workspace | overview | coverage, progress, risks, quick links | Rework |
| Workspace tabs | overview, reports, apps, discovery, runs | counts, sticky tab bar, deep links | Rework |
| Reports | generate, template, queue, history | filter, pagination, download, retry, empty | Rework |
| Apps | list, search, filter, page | per-app action, report state, empty | Rework |
| Discovery | source run, official catalog, batch actions | source checkboxes, selection, verify, download, import | Rework |
| Runs | batch progress | success/fail/skip, retry, timeline, empty | Rework |
| Import | APK/XAPK upload | drag/drop, progress, partial failure, duplicate | New |

## 4. Company / group

| Area | Major features | Small features / states | Decision |
|---|---|---|---|
| Company index | company cards, app totals | type filter, search, empty | Rework |
| Create company | name, company, brands, source, note | validation, submit, cancel | Rework |
| Company workspace | same as project workspace, company context | brand chips, ownership mix | Rework |

## 5. New assessment

| Area | Major features | Small features / states | Decision |
|---|---|---|---|
| Input | file / URL / device | validation, size, wrong format | Rework |
| Options | mode, depth, template | advanced disclosure, defaults | Rework |
| Review | summary | edit, confirm, cancel | Rework |
| Progress | stage stepper | queued/running/failed | Rework |

## 6. Task center

| Area | Major features | Small features / states | Decision |
|---|---|---|---|
| List | search, status, owner, time | pagination, sticky header | Rework |
| Row | task, target, status, duration | progress, retry, cancel, artifacts | Rework |
| Detail | logs, artifacts, timeline | copy, download, open report | Rework |
| Batch | select, rerun, stop | confirmation, partial failure | New |

## 7. Report center

| Area | Major features | Small features / states | Decision |
|---|---|---|---|
| Hub | reports, templates, filters | search, pagination, sort | Rework |
| Detail | sections, findings, evidence | section nav, print, export | Rework |
| Import | DOCX/JSON import | preview, conflict, error | Rework |
| Manual finding | create/edit | validation, severity, evidence | Rework |

## 8. Discovery pipeline

| Area | Major features | Small features / states | Decision |
|---|---|---|---|
| Sources | public source, official list | source toggles, limits, caveats | Rework |
| Candidates | table, filters | confidence, ownership, status | Rework |
| Verification | batch verify | progress, partial result | Rework |
| Download / import | batch actions | retry, failure reason, dedupe | Rework |
| Coverage | source coverage | missing / unavailable explanation | New |

## 9. Knowledge

| Area | Major features | Small features / states | Decision |
|---|---|---|---|
| Library | search, tags, categories | sort, empty | Rework |
| Card | title, summary, source | status, owner, updated | Rework |
| Candidate review | approve/reject | reason, audit | Rework |
| Detail | content, references | copy, back | Rework |

## 10. Agent workspace

| Area | Major features | Small features / states | Decision |
|---|---|---|---|
| Session list | search, recent | empty, new session | Rework |
| Conversation | messages, tool calls | streaming, stop, retry | Rework |
| Context panel | files, plan, sources | collapse, stale | Rework |
| Composer | prompt, attachments | disabled state, shortcut | Rework |

## 11. System

| Area | Major features | Small features / states | Decision |
|---|---|---|---|
| Model console | model list, health | latency, error, refresh | Rework |
| Environment | devices, services | online/offline, stale | Rework |
| Audit | action log | filter, pagination | Rework |
| Preferences | theme, locale, density | save, reset | New |

## 12. Shared components

```text
Button, icon button, input, textarea, select, checkbox, radio
Tabs, segmented control, filter bar, search field
Card, panel, section header, metric
Table, row, cell, pagination, bulk bar
Badge, status dot, confidence, tag
Modal, confirm dialog, drawer, sheet, popover
Toast, inline alert, empty state, skeleton
```

## V3 Phase 10 acceptance

No page, route or capability changed. Coverage of the site-wide check (`app/scripts/check-v3.mjs`, route table
`app/scripts/routes-v3.mjs`): 14 pages, 36 views and the login entry (51). Six data states run on the 38 surfaces that
read data of their own at 1440 and 390 in both themes, and on the 14 pages only at 1024 and 760 in light; the other 13
views share their page's reads. Stale is not applicable to the finished task detail (done, failed) and the report
reader, which read once without refresh or polling. Results: `docs/v3-acceptance.md`.

| Page | Phase 10 change |
| --- | --- |
| Tasks | Virtual rows at 100 / 200 per page (table and cards); 在线设备 uses the three device words |
| Evidence | Virtual rows above 100 records |
| Agent | Session rail virtual above 100 sessions; 还没有 Agent 会话 when the list was read and is empty (the virtual list was replaced by pages of 20 / 50 on 2026-12-02, see the last section) |
| Projects | KPI hints only after the list was read; 在线设备 uses the three device words |
| New assessment | Device rail: 无权限 on 403, 设备列表未读取 with retry, stale note after a failed refresh; pool count only after a read |
| Session workbench | Credentials, clusters and timeline tables use `DataTable` (cards at 760) |
| Shell | 仍在读取 notice after 2 s for pages without a slow note; rail device entry uses the three device words |

## High-density visual rework (2026-12-02)

Presentation only, from `e930baa`; plan https://claude.ai/artifact/RXKecqMovjfNWfFoTnaPCG, confirmed by cz on
2026-12-02. Not Phase 11. No route, endpoint, field, permission, storage key, filter, polling or request changed.
Check: `app/scripts/check-density.mjs` (LG, FR, GR, TY, CR, ST). Results: `docs/v3-acceptance.md` §15.

| Page / surface | Change |
| --- | --- |
| Session workbench › 运行 › 终端 | Structured log: six columns (时间 级别 来源 类型 消息 详情), level glyph + word + colour, level switches with counts, groups of quiet runs, ×n, 详情 · N 个字段, detail pane (1280+) or drawer with formatted JSON; source folds at 1024, type at 760, two-line cards at 390; same four sources, 8 s polling, follow, find, copy, clear, fullscreen, virtualisation; download of the listed lines |
| Session workbench › 风险发现 | Rows 64 px, two lines (title 15 semibold; rule id 12 mono + metadata 12); P0 the only priority on a ground; status 13 ink with its glyph (已确认 teal, 部分确认 amber, others ink-2), confidence 13 ink-2, instances 13 mono; current row on the selection tint with the 3 px brand bar; detail head 18/24 with `PaneHeader`, properties with `PropertyList`, evidence in `CodeBlock`; empty / failed / refused keep the column header |
| Session workbench › 规则卡片 | Open card row on the selection tint with the bar; evidence slice in a flush `CodeBlock`; sub-heads ink |
| Session workbench › 证据关系 | Node cards 208 × 56, card radius, category colour on the 3 px rule and icon; selected node 2 px brand outline on the tint; lane and list selection on the tint with the bar; inspector `PaneHeader` + `PropertyList` |
| Session workbench › 应用结构 | Selected node on the selection tint (was surface-2); evidence and file text in `CodeBlock`; no category rules |
| Session workbench › Agent 轨迹 | Expanded input / output blocks in `CodeBlock` |
| Session workbench › 检查器 › 日志 | The log level mark of the terminal on each of the last 20 events |
| Evidence (/evidence) | Detail head and attributes use `PaneHeader` / `PropertyList` (shared `EvidenceDetail`) |
| Task detail › 产物 | Selected file row on the selection tint (was surface-2); file facts: keys ink-2, values ink |
| Reports, system, projects, dashboard, packer panel | Text roles only: property values and section headings back to ink, keys ink-2 |
| Shared | Tabs inactive ink; dialog description ink-2; `DataTable` selected row with the bar, record-card values ink; table edge fade moved to `.jz-scroll-fade` |

## Agent composer and session rail (2026-12-02)

From `d896976` (high-density rework); plan https://claude.ai/artifact/SDcFfrRyWpWsAZY8MmQkCA, confirmed by cz on
2026-12-02. Not Phase 11. No route, endpoint, field, permission or storage key changed; the message body is still
`{text, model}`. Images were not done (no agent attachment endpoint; backend plan in section 4 of the plan document).
Check: `app/scripts/check-agent-ui.mjs` (AC, AF, AL, AP, AK, AR, AQ). Results: `docs/v3-acceptance.md` §16; notes and
deviations: `docs/v3-plan.md` §12.

| Page / surface | Change |
| --- | --- |
| Agent › composer | Shared `Composer` with `variant="panel"`: radius 22 (18 at ≤ 480), 108 px by default, 240 px at 8 lines then scrolls inside, 44 px round send / stop at the bottom right, one tool row (mode, model route, run state); caption 会话 · 标题 · 任务 #id above the panel, one hint or blocking-reason line under it; focus on arrival (not on touch) and back after a send; 1 px brand border + 1 px ring on focus |
| Agent › centre column | Start view: composer centred slightly low with the suggestions under it; in a session the composer is docked at the bottom; one width for both, max 960 |
| Agent › session rail | 312 wide (280 at 1024–1279); 40 px 新建 Agent 会话; status filter 全部 / 进行中 / 已完成 / 未完成 / 待继续·失败; 更多 row (time / task grouping, 按风险 as a toggle only for task groups, 只看高危, 批量); rows ≥ 72 px with title, two-line summary, mono meta and glyph + word status; current row on the selection tint with the 3 px bar; pages of 20 / 50 with 第 x–y 条，共 n 条, previous / next / jump, back to page 1 on every change; ↑ ↓ Home End Enter Space. Replaces the Phase 10 virtual list |
| Agent › layout | Inspector pinned only from 1680; a drawer at 1440 / 1280 / 1024; rail drawer at 760 / 390 |
| Session workbench › composer | Unchanged (same props, pixel-identical at 1440 and 760) |

## Overview engine coverage (2026-12-10)

From `226cde3`; design and integration plan https://claude.ai/artifact/LBkcVxLgFxrz4vewNH32JN, implementation task
from cz on 2026-12-10. Not Phase 11. No route, page, dialog, navigation, permission, storage key or timer added; the
backend is unchanged. Reads added on `?view=overview` only (accepted by cz; first load +1 without an evaluation,
+2 with one; `docs/request-map.md`). Check:
`app/scripts/check-engine-coverage.mjs` (ES, ER, EL, EP, EE). Notes and deviations: `docs/v3-plan.md` §13.

| Page / surface | Change |
| --- | --- |
| Session workbench › 概览 | New last section 引擎评估覆盖, inside the scroll container after 任务指令, hairline like 应用 / 环境: engine status word (状态未知 for anything not known), evaluation id and start / finish time, coverage % (the backend's `coverage_pct`), 已覆盖 X / 共 N 个单元, 4 px share rule, five counts (有发现 / 未见问题 / 已测试 / 受阻 / 未测试), at most three attention lines (untested classes, blocked by reason, unclassified assets), modules (six, then 另 N 类), one note, one action 打开覆盖明细. States: reading, no evaluation, list not read (重试), 403 (no retry), 404, coverage not read (重试), no cells, stale. No start / pause / review / approval action. The sections above are unchanged (DOM and pixels equal `226cde3`) |
| 引擎（工作台 › 运行 › 引擎，`?view=engine`） | `?engagement={eid}` opens that existing evaluation (its graph, approvals and coverage) and follows later changes of the value while the surface stays mounted. The coverage detail link switches to this surface; the header has no separate duplicate button. The old `/native-pentest?session={sid}` only redirects to the session workbench; there is no second session picker or standalone engine page |
