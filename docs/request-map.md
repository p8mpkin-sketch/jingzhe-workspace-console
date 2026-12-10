# Request map for real-backend replay

Everything below was recorded against fixtures (`app/scripts/fixtures/api.mjs`) on a production preview build
(`npm run build && npx vite preview --port 4173`), not the dev server, so React StrictMode double effects are
not in the numbers. The local backend at `127.0.0.1:8099` refused connections from the build environment, so
the per-route tables below come from fixtures. The real-backend results of Phase 16 are in their own section.

## How to replay with backend access

```sh
cd app && npm run build && npx vite preview --port 4173 --strictPort   # proxy /api to the backend as in vite.config
BASE=http://localhost:4173/v2/ REAL=1 TOKEN=<your session token> node scripts/check-polling.mjs > real-cadence.json
```

`REAL=1` turns the fixtures off and passes every request through. Pass the token through the environment only;
do not commit it or paste it into the output. Compare `real-cadence.json` with
`docs/screenshots/phase-15/request-cadence.json` (`held.phase15`): the unique request set per route should match
the tables below, `initialDuplicates` should be empty, and `repeating` should show the intervals listed here.

Ids in the tables come from the fixtures: `{sid}` is a session id (fixture 40, compare target 41),
`{task_id}` a task id (fixture 100), project id 1. Replace them with real ids.

## Result summary

| Check | Phase 14 (bdae05d) | Phase 15 | Status |
| --- | --- | --- | --- |
| Unique request set, 14 routes (`check-requests.mjs`) | baseline | identical to baseline | Verified with fixtures |
| Duplicates in the first 3 s, streams held open | 0 | 0 | Verified with fixtures |
| Total requests in 65 s, streams held open | 346 | 344 | Verified with fixtures |
| Duplicates in the first 3 s, fixture closes streams at once | 13 | 17 | Fixture artefact, see below |
| Same checks against 127.0.0.1:8099 | — | — | Real backend: 0 duplicates (Phase 16 and Phase 17) |

When the fixture closes every SSE response immediately, EventSource reconnects with jittered backoff (about 1 s,
2 s, 4 s …). Two attempts sometimes land inside the 3 s window and are counted as a duplicate. The count moves
between runs of the same build (13 to 17 observed) and every entry is a stream reconnect or the agent event
poll; none is a repeated data fetch. With the streams held open, as a live backend holds them, both builds show 0.
This is the number to confirm on a real backend.

`/api/tasks` with different query strings (`?status=running&limit=50`, `?limit=…`) are different requests and are
listed separately.

## Real-backend audit (Phase 16)

Two scripts replace the manual replay above. Both read the token from `JZ_TOKEN` or from `JZ_TOKEN_FILE`
(a file with mode 600), never print it, and refuse to write a result that still contains it.

```sh
cd app && npm run build && npx vite preview --port 4173 --strictPort
# read-only: 14 routes for 65 s each, then the 20 workbench surfaces; any non-GET request is aborted and reported
JZ_TOKEN_FILE=~/.jz-token node scripts/real-read-audit.mjs --out ../docs/screenshots/phase-16/real-read.json
# writes against a disposable project, task and session that the script creates and deletes
JZ_TOKEN_FILE=~/.jz-token JZ_APK_PATH=<server path of your own sample> [JZ_DEVICE=<serial>] [JZ_ALLOW_START=1] \
  node scripts/real-write-audit.mjs --out ../docs/screenshots/phase-16/real-write.json --shots ../docs/screenshots/phase-16/real
```

The real backend holds SSE connections open itself, so the read audit needs no `HOLD_STREAMS`; that switch only
exists for the fixture run (`docs/screenshots/phase-16/request-cadence.fixtures-held.json`: 14 routes, 65 s,
0 duplicates).

### Result: read audit, real backend, 2026-11-15

Run on the machine that hosts the backend, production preview build, `/api` proxied to `127.0.0.1:8099`,
project 9, session 260 (existing data, read only). Result file: `docs/screenshots/phase-16/real-read.json`.

| Check | Result |
| --- | --- |
| Routes / workbench surfaces replayed | 14 routes × 65 s, 20 surfaces × 6 s |
| Duplicate data requests in the first 3 s | 0 |
| Duplicate stream connections | 0; each SSE endpoint connected once and stayed open, no reconnect in 65 s |
| Write attempts during load (aborted by the audit) | 0 |
| `/api/feedback` on `/system` | 1 read, not duplicated |
| `/api/tasks` with different query strings | 5 distinct keys, each counted separately |
| Polling intervals | 8 s (devices, session, autopilot status, timeline, progress events, grouped findings, approvals, recent events) and 30 s (tasks summary, running tasks): same as the fixture run |
| Page errors | 0 |
| Failed requests | 1: `GET /api/pentest/sessions/260/auth_matrix` → 500 on `/reports` (backend response for a session without auth-matrix data; also the only console error) |

Differences from the fixture request set, ids normalised:

- `/tasks`: `GET /api/tasks/counts?ids=…` carries real task ids. Same request, different ids.
- `/agent`: the agent session id is not numeric (`43bc88f6`), and the event cursor is `since_seq=21` because the
  real session already has events. Same three requests.
- `/pentest/project/{id}/session/{id}` and `/agent`: `GET /api/models/providers` was not requested on the real
  backend although the fixture run requests it. Resolved in Phase 17: the agent composer asks for providers only
  when `/api/models/catalog` is empty or fails; the real catalog has 3 items, the old fixture catalog was empty.

### Result: write audit, real backend, 2026-11-15

Disposable data: project 11 (`jz-phase16-write-audit-20261115173617`), task 100409, session 261. Result files:
`docs/screenshots/phase-16/real-write.json` (the automated run) and `real-write-verified.json` (the same steps
completed after the task finished). Screenshots: `docs/screenshots/phase-16/real/`.

The automated run created the session milliseconds after the task and got 404 (the task had no run directory
yet), which blocked the session-dependent steps. They were then sent once the task was done. The script now
waits for the task before creating the session.

| Write | Method and path | Body | Status | Resulting state | Cleanup |
| --- | --- | --- | --- | --- | --- |
| Project creation | `POST /api/pentest/projects` | `{name, note}` | 200 | project 11 listed | none possible: no project delete route |
| Assessment creation | `POST /api/tasks` | `{kind:"audit", app_name, apk_path, authorized}` | 200 | task 100409 ran to `done` | `DELETE /api/tasks/100409` → 200, then GET → 404 |
| Session creation | `POST /api/pentest/projects/11/sessions` | `{task_id, device, authorized}` | 200 (404 while the task had no run directory) | session 261 `ready`, workbench renders | `DELETE /api/pentest/sessions/261?force=true` → 200, session `closed` |
| Clue submission | `POST /api/pentest/sessions/261/clue` | `{text}` | 200 | `pending: 1` | closed with the session |
| Feedback submission | `POST /api/feedback` | `{card_id, verdict, sid}` | 200 | recorded | none possible: no feedback delete route |
| Task stop | `POST /api/pentest/sessions/261/autopilot/stop` | none | 200 | autopilot `idle` | n/a |
| Task start | `POST /api/pentest/sessions/261/autopilot/start` | none | **400** | rejected: the sample is not installed on the device; autopilot stayed `idle`, the device was not driven | n/a |
| Rule-card state change | `POST /api/pentest/sessions/261/vulns/state` | `{id, state}` | **not sent** | the disposable session has 0 findings, and the audit does not change findings of real sessions | n/a |

Left on the backend, because the API has no route to remove them: project 11, session 261 (closed), and one
feedback row (`card_id` starting `phase16-audit-manual-`). No database was edited by hand. No existing project,
session, task or report was written to.

**Still pending on a real backend:** a successful task start (needs an installable sample on a test device),
the rule-card state change (needs a disposable session with at least one finding), and the Phase 15 items that
were never in this audit: mission start and status, rule-card import and export, and the source slice.

## Shell (every signed-in route)

These come from the app shell, so they appear on every route below and are not repeated in each table.

| Method | Route | Query | Expected unique count on load | Polling interval |
| --- | --- | --- | --- | --- |
| GET | `/api/me` | — | 1 | none (on load only) |
| GET | `/api/notifications/stream` | `token=<session token>` | 1 | SSE, held open; reconnect backoff 1 s doubling to 30 s with jitter |
| GET | `/api/notifications` | `limit=50` | 1 | none (on load only) |
| GET | `/api/pentest/devices` | — | 1 | every 8 s |
| GET | `/api/tasks-summary` | — | 1 | every 30 s |

## Per route

### `/dashboard`

Since V3 Phase 8 (`useDashboardReads`). The model reads and the batch-unpack summary left the page; the project list
was added (D3). `/api/nodes` is sent only for an admin.

| Method | Route | Query | Expected unique count on load | Polling interval |
| --- | --- | --- | --- | --- |
| GET | `/api/nodes` | — | 1 (admin only) | none (on load only) |
| GET | `/api/pentest/events/recent` | `limit=30` | 1 | every 8 s |
| GET | `/api/pentest/projects` | — | 1 | none (on load only) |
| GET | `/api/pentest/sessions` | — | 1 | none (on load only) |
| GET | `/api/pentest/sessions/{sid}/report/summary` | — | 1 per linked recent task, at most 8 (4 in fixtures) | none (on load only) |
| GET | `/api/pentest/vulns/domain-summary` | — | 1 | none (on load only) |
| GET | `/api/pentest/vulns/severity-summary` | — | 1 | none (on load only) |
| GET | `/api/tasks` | `limit=500` | 1 | none (on load only) |
| GET | `/api/tasks` | `status=queued&limit=2000` | 1 | none (on load only) |
| GET | `/api/tasks` | `status=running&limit=50` | 1 | every 30 s |

### V3 Phase 2: the project routes merged

The four project pages below (`/pentest`, `/pentest/project/1`, `/company`, `/company/projects/1`) no longer exist
as pages; their paths redirect. Their tables stay as the recorded pre-V3 baseline. The merged routes issue:

| V3 route | Requests on load | Polling |
| --- | --- | --- |
| `/projects` (any `?scope=`) | the union of `/pentest` and `/company` below: projects, `sessions?limit=500`, `vulns/severity-summary`, one `projects/{pid}/sessions` per project | none |
| `/projects/1` (any `?tab=`) | the union of `/company/projects/1` and `/pentest/project/1` below: projects, and the project's `overview`, `apps`, `candidates`, `reports`, `runs`, `sessions`; each one an independent request | none |
| `/projects/1?tab=runs`, while the tab is open | in addition `GET /api/tasks?limit=2000` and `GET /api/pentest/sessions` (the two lists `/tasks` reads), to show each session's task | none |

`scripts/check-requests.mjs` compares a merged route with the union of the pages it replaces.

### V3 Phase 3: the workbench shell

`/projects/{pid}/sessions/{sid}` issues the requests it issued in Phase 2 and nothing else. What moved:

| Request | Before | Now |
| --- | --- | --- |
| `GET /api/pentest/sessions/{sid}/security-rounds` | Review-rounds strip under the header: once when the workbench opens; every 3.5 s while a recompute starts, a run is in progress or the rounds are missing | `shell/useSecurityRounds`, mounted by the page: same read, same poll. Rendered in Inspector › 进度 |
| `POST /api/pentest/sessions/{sid}/security-rounds/recompute` | Strip button | Inspector › 进度 › 运行五轮复核, same body (`{}`) |
| `GET /api/pentest/sessions/{sid}/mission/status`, `GET /api/models/routing` | Inspector brief, on open | Unchanged: Inspector › 简报, on open and after a mission start |
| `POST /api/pentest/sessions/{sid}/autopilot/stop` | Header menu, sent on click | Header menu, sent after the confirmation dialog |

The elapsed-time readout in the header is computed from the progress events the page already loads; it issues no
request. `node scripts/check-requests.mjs <log> --against <earlier log>` compares two capture logs route by route.

### V3 Phase 4: overview, runtime and composer

The workbench issues the requests it issued in Phase 3. The overview, trace, terminal, inventory and traffic
surfaces were rewritten; their reads were kept. What changed:

| Request | Before | Now |
| --- | --- | --- |
| `GET …/events?source=hook|progress|evidence|bridge&since_seq=0&limit=200` (`?view=raw`) | Terminal: one page per source when the view opens | Same first read. If a source answers a full page, the next page is asked for (`since_seq=<last seq>`), up to 40 pages. While the run is active, each source is asked for what is new every 8 s (`since_seq=<last seq>`); nothing is polled for a run that is not active |
| `GET …/events?source=progress&since_seq=…&limit=200` (`?view=overview`) | Overview step durations, up to five pages | Unchanged (`surfaces/overview/useOverviewData`) |
| `GET …/burp/status`, `GET …/llm-usage`, `GET …/report/summary` (`?view=overview`) | Overview | Unchanged, once each on open and on 重试 |
| `GET /api/pentest/devices?refresh=…` (`?view=overview`) | Overview, when the shell's device list was empty | Unchanged |
| `GET …/api_tree` (`?view=apitree`) | Inventory, on open | Unchanged |
| `GET …/burp/status`, `GET …/burp/plugin?probe=1`, `GET …/events?source=bridge&limit=200` every 8 s (`?view=burp`) | Traffic | Unchanged, including the pause switch |
| `POST …/clue` | Trace composer, not while the run was running | `features/composer`, same body (`{text}`), in every run state. Context chips are prepended to the text as quoted lines; no new field |
| `POST …/approvals/{id}/decide` | Trace entry | Approval row, same body |
| `POST …/autopilot/stop` | Header menu, after confirmation | Also the composer's 停止, through the same confirmation |

The run strip, stage stack, execution monitor and the overview's statement, attention list and recent activity are
computed from data the workbench already loads (`autopilot/status`, `timeline`, `events?source=progress&limit=300`,
`vulns/grouped`, `approvals`); they issue no request.

Read intervals of the runtime surfaces:

| Surface | What is read | When |
| --- | --- | --- |
| Workbench (every view) | session, `autopilot/status`, `timeline`, `events?source=progress&limit=300`, `vulns/grouped`, `approvals` | on open, then every 8 s, whatever the run state (unchanged since Phase 3) |
| 终端 › 终端输出 | `events?source=hook|progress|evidence|bridge&since_seq=<last seq>&limit=200` | on open from `since_seq=0`; then every 8 s **while the run is running or waiting**; not at all for a run that is not started, paused, completed, failed or stopped (the 重新读取全部输出 button reads once) |
| 终端 › 执行监控 | no request of its own: the steps come from the workbench's `timeline` read | follows the workbench's 8 s read, so a running step changes state within 8 s |
| 接口与请求 › 代理流量 | `events?source=bridge&limit=200` | on open, then every 8 s until 暂停读取 is pressed |
| 接口与请求 › 接口资产 | `api_tree` | on open and on 重试 only |
| 概览 | `burp/status`, `llm-usage`, `report/summary`, progress pages | on open and on 重试 only |

A 403 on a read is shown as a permission state and is not announced as something that will be retried; the 8 s
workbench read still runs, so a permission that is granted later shows up without a reload.

`POST …/clue` is accepted while a run is active (the engine reads guidance at its next decision step). Since the
Phase 4 follow-up the composer sends it in every run state; it issues that one request and no pause, stop or start.

### V3 Phase 5: findings and evidence

No endpoint was added and no read moved. The request set of every route is identical to the Phase 4 log
(`docs/screenshots/v3/phase-4/requests.json`, `check-requests.mjs --against`).

| Request | Before | Now |
| --- | --- | --- |
| `GET …/vulns/grouped` (`?source=shadow` on Shadow 对照) | Workbench read, every 8 s | Unchanged. `FindingsSurface` and `CoverageMatrix` take the findings from the workbench; they issue no read |
| `POST …/vulns/state` `{id, state}` | One request per instance when 确认发现 / 排除 / 标记待复核 was pressed on one finding | Same request and body from the split button. For several ticked rows the same request is sent per instance after the confirmation dialog, in sequence; the first 403 stops the rest. Instances that exist only locally (`LOCAL-`, `IMP-`) are not sent and are named |
| `GET …/graph` | Once when 关系图 opens, again on 刷新 | Unchanged. Folding into groups, the neighbourhood, the list and the full layout are computed from that one answer |
| `GET …/fact-graph`, `GET …/credentials`, `GET …/vulns/clusters?limit=50`, `GET …/api_tree` | On opening their view | Unchanged |

The coverage reasons use `autopilot/status` (already read by the workbench) and the device list of the shell's
poll; they issue no request. A 403 on `vulns/grouped`, `graph`, `fact-graph`, `credentials` or `vulns/clusters` is
shown as a permission state without retry wording; a 403 on `POST …/vulns/state` likewise.

#### Phase 5 follow-up: rule cards and application structure

`RuleCardsSurface` (in place of `VulnsPanel`) and the rebuilt `AttackCanvas` issue the requests their predecessors
did; the request set of every route is identical to the Phase 5 log (`docs/screenshots/v3/phase-5/requests.json`).

| Request | Before | Now |
| --- | --- | --- |
| `GET …/vulns/grouped` by 规则卡 | Once when the view opens, again after a state change | Unchanged. A failed re-read keeps the cards and marks them as possibly old |
| `GET …/events?source=hook&since_seq=0&limit=200` by 规则卡 | Once when the view opens | Unchanged |
| `POST …/vulns/state` `{id, state}` by 规则卡 | From the per-instance select | Same request and body from the shared triage button. A local entry (`LOCAL-`, `IMP-`) is not sent, as before. A 403 is no longer kept as a local value; any other failure is kept in this browser, marked, and can be sent again with 重试写入 |
| `GET …/graph`, `GET …/api_tree` by 应用结构 | Once each when the view opens; a failure of either was shown as “no data yet” | Same two reads. A 403 on the graph is a permission state, another failure an error state whose 重试 issues the two reads again |
| `GET /api/pentest/sessions/{sid}`, `GET /api/chat/source?task_id=…&path=…` by 应用结构 | On double click of a component or deep-link node | Unchanged; also issued by 打开 for the selected node |

### V3 Phase 6: artifacts and reports

No endpoint was added and no read moved. The request set of the 35 routes of the Phase 5 log
(`docs/screenshots/v3/phase-5/requests.json`) is identical; the two views the capture now also opens
(`?view=packer`, `?view=diff`) were compared with a build of the commit before Phase 6 (`554621d`) and are identical
too (`docs/screenshots/v3/phase-6/requests.json`, `check-requests.mjs --against`).

| Request | Before | Now |
| --- | --- | --- |
| `GET /api/tasks/{tid}/artifacts?prefix=` | One per directory of the walk (at most 60, three levels) when the artifacts open; again when a directory was entered | Same walk on opening. A directory below the walk is read once when it is expanded; 重新读取文件列表 repeats the walk. Same endpoint and query |
| `GET /api/tasks/{tid}/report-file?name=` | Preview of the four whitelisted report names | Unchanged |
| `GET /api/tasks/{tid}/artifact?path=` | Preview of other text files up to 512 kB; every download | Unchanged, also for images. Binary and oversized files are still not requested for preview |
| `GET /api/tasks/{tid}/source-apk`, `GET /api/tasks/{tid}/dex-package` | From the footer buttons | Unchanged, from 更多 |
| `GET /api/pentest/sessions/{sid}/report/package` | 报告包 | Unchanged, from 打包下载 |
| `POST /api/upload` | 上传补充 | Unchanged, from 上传到样本库 |
| `GET /api/pentest/sessions/{sid}/packer` (`?refresh=1`) | On opening 加固信息; on 重扫 | Unchanged |
| `GET /api/pentest/sessions`, `GET …/{sid}/vulns` (A and B) | On opening 版本对比; on picking a session | Unchanged |
| Report draft | No request of its own (the workbench projection) | Unchanged; the JSON export and print issue no request |
| `/reports?taskId=` | Its reads | Unchanged (only the outer frame changed) |

A 403 on any of these is shown as a permission state without retry wording; a refused download or upload is said
as a permission matter in the result line.

### V3 Phase 8: overview and report scopes

No endpoint was added. The capture of every route and view (`docs/screenshots/v3/phase-8/requests.json`) was compared
with a build of `470c6bf` on the same fixtures (`check-requests.mjs --against`). Every other route is identical;
the differences, all intended:

| Route | Removed | Added | Why |
| --- | --- | --- | --- |
| `/dashboard` | `GET /api/models/providers`, `GET /api/models/routing` | — | D1: the model readout lives on /system → 模型 only |
| `/dashboard` | `GET /api/tasks/batch-unpack-summary` | — | The batch-unpack panel left the overview; it stays on `/tasks` |
| `/dashboard` | — | `GET /api/pentest/projects` | D3: project names in recent work |
| `/reports` (全部) | — | `GET /api/pentest/projects`, `GET /api/pentest/projects/{1,2,3}/reports` | D5: 全部 includes project and single-app reports |
| `/reports?scope=project`, `?scope=app` | the three session aggregation reads for sessions 40 and 44 | the same four project reads | These scopes list no session report, so the aggregation is not run |
| `/reports?taskId=100` | — | — | Identical: the reader sends no project read |

### `/pentest`

| Method | Route | Query | Expected unique count on load | Polling interval |
| --- | --- | --- | --- | --- |
| GET | `/api/pentest/projects` | — | 1 | none (on load only) |
| GET | `/api/pentest/projects/1/sessions` | — | 1 | none (on load only) |
| GET | `/api/pentest/projects/2/sessions` | — | 1 | none (on load only) |
| GET | `/api/pentest/projects/3/sessions` | — | 1 | none (on load only) |
| GET | `/api/pentest/sessions` | `limit=500` | 1 | none (on load only) |
| GET | `/api/pentest/vulns/severity-summary` | — | 1 | none (on load only) |

### `/pentest/project/1`

| Method | Route | Query | Expected unique count on load | Polling interval |
| --- | --- | --- | --- | --- |
| GET | `/api/pentest/projects` | — | 1 | none (on load only) |
| GET | `/api/pentest/projects/1/sessions` | — | 1 | none (on load only) |

### `/pentest/project/1/session/40`

| Method | Route | Query | Expected unique count on load | Polling interval |
| --- | --- | --- | --- | --- |
| GET | `/api/models/catalog` | — | 1 | none (on load only) |
| GET | `/api/pentest/sessions/{sid}` | — | 1 | every 8 s |
| GET | `/api/pentest/sessions/{sid}/approvals` | — | 1 | every 8 s |
| GET | `/api/pentest/sessions/{sid}/autopilot/status` | — | 1 | every 8 s |
| GET | `/api/pentest/sessions/{sid}/events/stream` | `source=hook&since_seq=0&token=<session token>` | 1 | SSE, held open; reconnect backoff 1 s doubling to 30 s with jitter |
| GET | `/api/pentest/sessions/{sid}/events` | `source=progress&limit=300` | 1 | every 8 s |
| GET | `/api/pentest/sessions/{sid}/security-rounds` | — | 1 | none (on load only) |
| GET | `/api/pentest/sessions/{sid}/timeline` | — | 1 | every 8 s |
| GET | `/api/pentest/sessions/{sid}/vulns/grouped` | — | 1 | every 8 s |

### `/company`

| Method | Route | Query | Expected unique count on load | Polling interval |
| --- | --- | --- | --- | --- |
| GET | `/api/pentest/projects` | — | 1 | none (on load only) |

### `/company/projects/1`

| Method | Route | Query | Expected unique count on load | Polling interval |
| --- | --- | --- | --- | --- |
| GET | `/api/pentest/projects/1/apps` | — | 1 | none (on load only) |
| GET | `/api/pentest/projects/1/candidates` | — | 1 | none (on load only) |
| GET | `/api/pentest/projects/1/overview` | — | 1 | none (on load only) |
| GET | `/api/pentest/projects/1/reports` | — | 1 | none (on load only) |
| GET | `/api/pentest/projects/1/runs` | — | 1 | none (on load only) |

### `/new-audit`

Shell requests only.

### `/tasks`

| Method | Route | Query | Expected unique count on load | Polling interval |
| --- | --- | --- | --- | --- |
| GET | `/api/org` | — | 1 | none (on load only) |
| GET | `/api/pentest/sessions` | — | 1 | none (on load only) |
| GET | `/api/tasks/batch-unpack-summary` | — | 1 | none (on load only) |
| GET | `/api/tasks/counts` | `ids=100,101,102,103,104,105,106,107` | 1 | none (on load only) |
| GET | `/api/tasks` | `limit=2000` | 1 | none (on load only) |

Unchanged by V3 Phase 7 (`TaskListPage`): the same five reads once on load, `counts` again for the ids of each page
shown, the task list again after 刷新, a new `?focus=`, a delete or a rerun. The list is not polled. Writes are the
former ones: `DELETE /api/tasks/{id}`, `POST /api/tasks` (bulk rerun, body `kind`, `app_name`, `apk_path`,
`authorized`), `POST /api/tasks/{id}/rerun` (`device_serial`, `mode`, `depth`). The artifacts dialog reads
`/api/tasks/{id}/artifacts` and `/artifact` only once it is opened.

### `/tasks/:id`

Added in V3 Phase 7 (`TaskDetailPage`). There is no single-task endpoint; the page finds its task in the list.

| Method | Route | Query | When | Count | Polling |
| --- | --- | --- | --- | --- | --- |
| GET | `/api/tasks` | `limit=2000` | on load | 1 | every 10 s while the task is running or queued and the page is visible; see below |
| GET | `/api/pentest/sessions` | — | on load | 1 | none |
| GET | `/api/tasks/counts` | `ids={id}` | on load, once the task is found | 1 | none |
| GET | `/api/tasks/{id}/artifacts` | `prefix=` | 输出 tab, only for a task that has artifacts (finished audit or unpack, or a linked session): looks for a `.log` file at the top level | 1 | none |
| GET | `/api/tasks/{id}/artifact` | `path={file}.log` | only when that list holds a `.log` file of at most 512 kB | 0 or 1 | none |
| GET | `/api/tasks/{id}/artifacts` | `prefix=…` | 产物 tab: the walk of `ArtifactBrowser`, as in the Phase 6 dialog | per directory | none |
| GET | `/api/pentest/sessions/{sid}/timeline` | — | 时间线 tab, only for a task with a linked session | 1 | none |
| POST | `/api/tasks/{id}/rerun` | — | 重新运行, after the dialog | — | — |
| DELETE | `/api/tasks/{id}` | — | 删除任务, after confirmation | — | — |

Polling rule (`usePollWhileLive`): the only polled read is the full list, `GET /api/tasks?limit=2000`, every 10 s.
It runs while the task's status in that list is `running` or `queued` and `document.visibilityState` is not
`hidden`. A hidden page makes no read; when it becomes visible again it reads once and resumes. Reading stops when
the full list says the task is `done` or `failed`, and when the page is left. A status-filtered or `limit=50` list
is never requested, so a task missing from such a list cannot be taken for finished. A read that fails keeps the
last state on screen with a stale notice. A task that is not among the 2000 the list returns is shown as not found.

### `/reports`

Since V3 Phase 8 (`ReportCenterPage`, `useProjectReports`). The scope decides the reads; `?taskId=` and `?sid=` open
the reader and send no project read.

| Method | Route | Query | Scopes | Expected unique count on load | Polling interval |
| --- | --- | --- | --- | --- | --- |
| GET | `/api/pentest/sessions` | — | all | 1 | none (on load only) |
| GET | `/api/tasks` | `limit=500` | all | 1 | none (on load only) |
| GET | `/api/pentest/sessions/{sid}/auth_matrix` | — | 全部, 会话报告, reader | 1 per session (2 in fixtures) | none (on load only) |
| GET | `/api/pentest/sessions/{sid}/report/summary` | — | 全部, 会话报告, reader | 1 per session (2 in fixtures) | none (on load only) |
| GET | `/api/pentest/sessions/{sid}/vulns/grouped` | — | 全部, 会话报告, reader | 1 per session (2 in fixtures) | none (on load only) |
| GET | `/api/pentest/projects` | — | 全部, 项目报告, 单应用报告 | 1 | none (on load only) |
| GET | `/api/pentest/projects/{pid}/reports` | — | 全部, 项目报告, 单应用报告 | 1 per project, 4 at a time (3 in fixtures) | none (on load only) |

刷新 reads the task list and every project again; 重新读取 in the progress note reads only the projects that did not
answer. Switching scope sends nothing that was already read. Downloads are `GET /api/pentest/projects/{pid}/reports/{rid}/download?format=pdf|docx`, unchanged.

### `/evidence` (was `/discovery`; Phase 9, unchanged)

| Method | Route | Query | Expected unique count on load | Polling interval |
| --- | --- | --- | --- | --- |
| GET | `/api/v2/overview` | — | 1 | none (on load only) |

### `/knowledge` (was `/skills`; Phase 9, unchanged)

Non-admins send no `/api/kb/candidates` read (unchanged gate); `?tab=review` sends nothing more than the library.

| Method | Route | Query | Expected unique count on load | Polling interval |
| --- | --- | --- | --- | --- |
| GET | `/api/kb/candidates` | — | 1 | none (on load only) |
| GET | `/api/skills` | — | 1 | none (on load only) |
| GET | `/api/tasks` | `limit=200` | 1 | none (on load only) |

### `/ai-assistant`

| Method | Route | Query | Expected unique count on load | Polling interval |
| --- | --- | --- | --- | --- |
| GET | `/api/chat/sessions` | — | 1 | none (on load only) |
| GET | `/api/models/providers` | — | 1 | none (on load only) |
| GET | `/api/models/routing` | — | 1 | none (on load only) |
| GET | `/api/tasks` | `limit=500` | 1 | none (on load only) |

### `/agent`

| Method | Route | Query | Expected unique count on load | Polling interval |
| --- | --- | --- | --- | --- |
| GET | `/api/agent/sessions` | — | 1 | none (on load only) |
| GET | `/api/agent/sessions/a1/eval` | — | 1 | none (on load only) |
| GET | `/api/agent/sessions/a1/events` | `since_seq=0` | 1 | backoff poll, 1,2,7,10,26 s observed |
| GET | `/api/agent/sessions/a1/snapshot` | — | 1 | none (on load only) |
| GET | `/api/agent/settings` | — | 1 | none (on load only) |
| GET | `/api/agent/web/status` | — | 1 | none (on load only) |
| GET | `/api/models/catalog` | — | 1 | none (on load only) |

### `/system`

| Method | Route | Query | Expected unique count on load | Polling interval |
| --- | --- | --- | --- | --- |
| GET | `/api/feedback` | — | 1 | none (on load only) |
| GET | `/api/models/providers` | — | 1 | none (on load only) |
| GET | `/api/models/routing` | — | 1 | none (on load only) |

Phase 9: the first load above is unchanged (模型 tab). The other tabs read only when they are opened, once per visit
(a later 刷新 re-sends them):

| Tab (`?tab=`) | Reads when opened |
| --- | --- |
| `runtime` | `GET /api/agent/settings`, `GET /api/agent/web/status`, `GET /api/system/resource-stats`; the switch sends `PATCH /api/agent/settings {web_enabled}` |
| `devices` | `GET /api/nodes` (devices come from the shell's 8 s `/api/pentest/devices` poll; no request of its own) |
| `diagnostics` | `GET /api/system/resource-stats` (shared with 运行; feedback was read on load) |
| `audit`, `users`, `tokens` | the endpoints they read before (unchanged) |

The Agent and AI assistant first loads are unchanged by Phase 9 (the Agent inspector is now a lazy chunk, which
loads code, not data). Every write keeps its body: knowledge PATCH / DELETE / scan / import / distill / mount,
`POST /api/kb/candidates {id, action}`, `…/decide-batch {ids, action}`, `…/pre-review {limit: 20}`, Agent
`…/messages {text, model?}`, `…/cancel`, `…/approvals/{id} {decision}`, chat `PATCH {title}`, `DELETE`,
`…/prompt-run {q}` (checked by `check-knowledge-agent-evidence.mjs` K, R, A, C, Y).

## Session workbench, per `?view=`

Route `/pentest/project/1/session/{sid}?view=<id>`. The default view (`stream`) makes the requests listed for the session route above; each other view adds the requests below, once each, on load.

| `?view=` | Additional requests on load | Duplicates |
| --- | --- | --- |
| `ai` | `GET /api/pentest/sessions/{sid}/api_tree`<br>`GET /api/pentest/sessions/{sid}/events?source=hook&limit=60`<br>`GET /api/pentest/sessions/{sid}/events?source=orchestrator&limit=500`<br>`GET /api/pentest/sessions/{sid}/events?source=progress&limit=200`<br>`GET /api/pentest/sessions/{sid}/report/summary` | 0 |
| `raw` | `GET /api/pentest/sessions/{sid}/events?source=bridge&since_seq=0&limit=200`<br>`GET /api/pentest/sessions/{sid}/events?source=evidence&since_seq=0&limit=200`<br>`GET /api/pentest/sessions/{sid}/events?source=hook&since_seq=0&limit=200`<br>`GET /api/pentest/sessions/{sid}/events?source=progress&since_seq=0&limit=200` | 0 |
| `apitree` | `GET /api/pentest/sessions/{sid}/api_tree` | 0 |
| `burp` | `GET /api/pentest/sessions/{sid}/burp/plugin?probe=1`<br>`GET /api/pentest/sessions/{sid}/burp/status`<br>`GET /api/pentest/sessions/{sid}/events?source=bridge&limit=200` | 0 |
| `overview` | `GET /api/pentest/sessions/{sid}/burp/status`<br>`GET /api/pentest/sessions/{sid}/events?source=progress&since_seq=0&limit=200`<br>`GET /api/pentest/sessions/{sid}/llm-usage`<br>`GET /api/pentest/sessions/{sid}/report/summary`<br>`GET /api/pentest/engagements?session_id={sid}` (2026-12-10)<br>`GET /api/pentest/engagements/{eid}/coverage` (2026-12-10, only when the session has an engine evaluation) | 0 |
| `findings` | none beyond the session route | 0 |
| `shadow` | `GET /api/pentest/sessions/{sid}/vulns/grouped?source=shadow` | 0 |
| `rulecards` | `GET /api/pentest/sessions/{sid}/events?source=hook&since_seq=0&limit=200` | 0 |
| `clusters` | `GET /api/pentest/sessions/{sid}/vulns/clusters?limit=50` | 0 |
| `graph` | `GET /api/pentest/sessions/{sid}/graph` | 0 |
| `facts` | `GET /api/pentest/sessions/{sid}/fact-graph` | 0 |
| `structure` | `GET /api/pentest/sessions/{sid}/api_tree`<br>`GET /api/pentest/sessions/{sid}/graph` | 0 |
| `credentials` | `GET /api/pentest/sessions/{sid}/credentials` | 0 |
| `coverage` | none beyond the session route | 0 |
| `artifacts` | `GET /api/tasks/{task_id}/artifacts?prefix=`<br>`GET /api/tasks/{task_id}/artifacts?prefix=report`<br>`GET /api/tasks/{task_id}/artifacts?prefix=unpacked` | 0 |
| `packer` | `GET /api/pentest/sessions/{sid}/packer` | 0 |
| `report` | none beyond the session route (the draft is the workbench projection; export and print issue no request) | 0 |
| `diff` | `GET /api/pentest/sessions`<br>`GET /api/pentest/sessions/{sid}/vulns`<br>`GET /api/pentest/sessions/{sid}/vulns` | 0 |

## Real-backend audit (Phase 17)

Run on the machine that hosts the backend, production preview build, token from a mode-600 file.

```sh
cd app && npm ci && npm run build && npx vite preview --port 4173 --strictPort &
JZ_TOKEN_FILE=~/.jz-token JZ_PID=9 JZ_SID=260 JZ_MATRIX_SIDS=260,261,29 DUR=65000 VIEW_DUR=6000 \
  node scripts/real-read-audit.mjs --out ../docs/screenshots/phase-17/real-read.json \
  --cadence ../docs/screenshots/phase-17/request-cadence.json
```

`HOLD_STREAMS` only applies to fixture runs (`check-polling.mjs`); the real backend holds every stream open.

### Result: read audit, real backend, 2026-11-16 (session 260, project 9)

| Check | Result |
| --- | --- |
| Routes × duration, workbench surfaces | 14 × 65 s, 20 × 6 s |
| Duplicate data requests / duplicate stream connections | 0 / 0 |
| Failed requests, page errors, console errors, write attempts on load | 0, 0, 0, 0 |
| `GET /api/pentest/sessions/{sid}/auth_matrix` | 260, 261, 29 → 200 `NO_BASELINE` (260 and 261 were 500 before the backend fix) |
| `/api/feedback` | one read on `/system` |
| `/api/tasks` query variants | 5 separate keys, never merged |
| Polling | every repeating request at 8 s or 30 s, as in the tables below |
| `/api/models/catalog` | 200, 3 items; `/api/models/providers` not requested on the session or agent route (expected, see above) |
| Differences from the fixture baseline | `/tasks` (real task ids in `counts?ids=`), `/agent` (non-numeric agent session id, real event cursor); no other route |

A first run picked session 261 automatically and recorded one 404 for `GET /api/tasks/100409/artifacts`: that task
was deleted in the Phase 16 cleanup. The run above is pinned to session 260, the Phase 16 baseline session.

### Result: write audit, real backend, 2026-11-16

Disposable data: project 11 (reused), task 100413 / session 262 on emulator-5554. Full record:
`docs/screenshots/phase-17/real-write.json`.

| Write | Method and path | Body | Status | Resulting state | Cleanup |
| --- | --- | --- | --- | --- | --- |
| Assessment | `POST /api/tasks` | `{kind:"audit", app_name, apk_path, authorized}` | 200 | task 100413, `done` after about 2 min | `DELETE /api/tasks/100413` → 200, then GET → 404 |
| Session | `POST /api/pentest/projects/11/sessions` | `{task_id, device:"emulator-5554", authorized}` | 200 | session 262, `ready` | `DELETE /api/pentest/sessions/262?force=true` → 200, `closed` |
| Task start | `POST /api/pentest/sessions/262/autopilot/start` | none | 200 | `running`; one finding listed | stop → 200, `stopped`; `com.pentest.demo` uninstalled from the emulator |
| Rule-card state | `POST /api/pentest/sessions/262/vulns/state` | `{id, state:"confirmed"}` | 200 | read back `confirmed` | restored with `{state:"pending"}` → 200, read back `pending` |
| Mission | `POST /api/pentest/sessions/262/mission/start` | `{mode:"replay", max_screens:20, max_minutes:10, run_tests:true, max_tests:5, run_adjudicate:true, max_adjudications:3}` | 200 | `GET …/mission/status` → `done` | closed with the session |
| Source slice | `GET /api/chat/source` | `task_id=100413&path=com/pentest/demo/MainActivity.java` | 200 | 4405 bytes of source | read only |
| Rule-card import / export | none (local only) | — | — | 5 rows exported, 1 card imported, 0 non-GET requests | local storage keys removed |
| Feedback cleanup | `DELETE /api/feedback/{ts}` | — | 200 | Phase 16 row removed | — |

A second disposable pair (task 100414 / session 263, no start, no mission) confirmed the source slice of a relative
component name (`.MainActivity`) in the UI, then was removed the same way.

## Writes (verified on the real backend in Phase 17)

The page audits only load pages. These writes were sent by the write audits with unchanged bodies; results above.

| Method | Route | Body | Trigger | Status |
| --- | --- | --- | --- | --- |
| GET | `/api/feedback` | — | System page, feedback statistics | Routed through the shared client in Phase 15; fixtures only |
| POST | `/api/feedback` | unchanged from before Phase 15 | AI sidebar, feedback buttons | 200 (Phase 16) |
| POST | `/api/tasks` | `{kind:"audit", app_name, apk_path, authorized, device_serial?}` | New assessment, single submit | 200 (Phase 16, Phase 17) |
| POST | `/api/pentest/sessions/{sid}/mission/start` | `{mode:"device"|"replay", max_screens:20, max_minutes:10, run_tests:true, max_tests:5, run_adjudicate:true, max_adjudications:3}` | Workbench header menu | 200, replay mode (Phase 17); device mode not sent |
| GET | `/api/pentest/sessions/{sid}/mission/status` | — | Inspector brief, on open and after a start | 200, reached `done` (Phase 17) |
| POST | `/api/pentest/sessions/{sid}/vulns/state` | unchanged (`RuleCardsSurface`, was VulnsPanel) | Findings, rule cards | 200, read back and restored (Phase 17) |
| POST | `/api/pentest/sessions/{sid}/clue` | `{text}` | Agent trace composer | 200 (Phase 16) |

## Requests that still bypass the shared client

These use `fetch` directly, so they are not coalesced by `services/apiClient.ts`. They were left alone in Phase 15
because they are downloads, uploads or streams, or because they belong to pages outside this phase. None of them
duplicated in the fixture runs.

| File | Requests |
| --- | --- |
| `features/reports/ReportCenterPage.tsx` | report summary, auth matrix, grouped findings, findings, report download, executive summary PDF |
| `layout/EnvBar.tsx` | session, proxy status, autopilot status, task |
| `layout/AiSidebar.tsx` | findings, LLM insight, session events |
| `features/pentest/AiThinkPanel.tsx` | orchestrator and progress events |
| `features/agent/useAgentSession.ts` | agent events poll, trajectory download |
| `features/ai-assistant/AiAssistantPage.tsx` | chat send stream |
| `features/artifacts/ArtifactBrowser.tsx`, `features/artifacts/ArtifactPreview.tsx`, `features/projects/ProjectDetailPage.tsx`, `features/new-audit/NewAuditPage.tsx`, `features/pentest/BurpBridgePanel.tsx` | downloads and uploads |
| `stores/auth.ts` | login |

## V3 Phase 10

No request was added, removed or changed. `services/pendingReads.ts` only observes GET `/api` reads for the shell's
仍在读取 line. The Q group of `app/scripts/check-v3.mjs` compares the first-load request set of all 51 entries with
`ae1d954` and the polling cadence of the 14 pages; results in `docs/v3-acceptance.md`.

## Overview engine coverage (2026-12-10)

The overview (`?view=overview`) ends with the section 引擎评估覆盖 (`surfaces/overview/EngineCoverageSection.tsx`,
read by `surfaces/overview/useEngineCoverage.ts`). cz accepted the extra reads on 2026-12-10: 1–2 more requests on
the first load of the overview and 1–2 more per 8 s workbench read, on `view=overview` only. This is a deliberate
deviation from "first-load requests equal the previous accepted build"; it is also recorded in `docs/v3-plan.md` §13.

| Request | When | Fields used |
| --- | --- | --- |
| `GET /api/pentest/engagements?session_id={sid}` | After each workbench read that answered (`lastUpdated` changed) while the overview is shown; at once when the overview opens and the workbench has already answered. Not sent while the previous engine read is still pending. Newest first (`id DESC`); the first row is used | `id`, `status`, `error`, `started_at`, `finished_at` |
| `GET /api/pentest/engagements/{eid}/coverage` | After the list, only when this evaluation has no summary in memory yet, its status is `running`, or its status or error changed since the summary was read. A 403 or 404 is kept until the status changes | `counts`, `coverage_pct`, `cells[].state / vuln_class / reason`, `surfaces[].id / kind / metadata.module` |

Not sent: on any other view, after leaving the overview, for a session with no engine evaluation (no coverage read),
for a finished evaluation whose status has not changed (no coverage read). No timer of its own (`setInterval` count
on the overview is unchanged), no storage key; the summary lives in memory and is cleared on a session change or
unmount. 重试 in the section calls the workbench's own refresh, which reads the six workbench sources and then the
engine list. The coverage response carries every cell and surface; the backend's `coverage.summary(eid)` is not
exposed, so a smaller read would need a backend change (not part of this work).

`/native-pentest?session={sid}&engagement={eid}` (the section's 打开覆盖明细) opens that evaluation: the engine page
reads `GET /api/pentest/engagements/{eid}/graph`, `…/approvals?status=pending`, `…/approvals` and `…/coverage` (its
existing `loadGraph`, the same four reads). It follows later changes of `engagement` while it stays mounted: a new
positive id reads those four for the new id; the old one's 1.5 s graph timer is cleared, and reads it still had in
flight may finish but are not shown; an empty or invalid value reads nothing. Without `engagement` the page reads
exactly what 226cde3 reads.

First load of `?view=overview`, measured on fixtures (`app/scripts/check-engine-coverage.mjs`, group ER, against
226cde3):

| Session | Added to 226cde3's first-load requests | Check |
| --- | --- | --- |
| No evaluation (the list answers without engagements) | +1: `GET /api/pentest/engagements?session_id=41` | ER12 |
| With an evaluation (#7, running) | +2: `GET /api/pentest/engagements?session_id=41`, `GET /api/pentest/engagements/7/coverage` | ER13 |

While the overview stays open: one list read per 8 s workbench read (7.9–8.0 s apart); the coverage read only while
the evaluation is running or after its status or error changed. The stream, findings and coverage views are
identical to 226cde3 (no engine request). Not yet measured on the real backend (checklist: `docs/v3-acceptance.md`
§17.5).
