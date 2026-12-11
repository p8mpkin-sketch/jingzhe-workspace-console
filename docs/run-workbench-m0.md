# 全自动评估工作台 M0：夹具、检查脚本与基线

设计文档：`docs/run-workbench-architecture.md`（分支 `claude/project-thread-vnszub`，PR #10 → main，docs-only）。
本文件只说明 M0 加了什么、在代码基线 `e2b15d3`（`feature/infoarch-wave0`）上量到了什么。

M0 只加测试：没有改 `app/src` 的任何文件，没有改 UI、后端、请求、权限或 storage key。
所有结果都在夹具上测得（`vite preview` 生产构建，云端容器），没有连接真实后端，也没有部署。

## 新增文件

| 文件 | 作用 |
|---|---|
| `app/scripts/fixtures/run-states.mjs` | 会话 41 的七个运行状态夹具、三个问题夹具、六个辅助夹具；只被检查脚本使用，不进 `src`，不打包 |
| `app/scripts/check-run-architecture.mjs` | 架构验收脚本（154 项，分 8 组），每项标出由哪一步（M0–M4）负责变绿 |
| `app/scripts/fixtures/run-requests-baseline.json` | 13 个 `?view=` 的首屏请求集合 + 加载后的 storage key（`e2b15d3`） |
| `app/scripts/fixtures/run-architecture-baseline.json` | `e2b15d3` 上的失败清单：这是基线，不是实现失败 |
| `docs/run-workbench-m0.md` | 本文件 |

夹具通过检查脚本自己的路由覆盖回答工作台的六个读取（session、autopilot/status、timeline、
events?source=progress、vulns/grouped、approvals）和运行写入（autopilot/start|pause|resume|stop|login_done）。
`scripts/fixtures/api.mjs` 和其它检查脚本的数据不变。

## 七个状态夹具

| 夹具 | 后端状态 | 期望状态词 | 期望唯一主操作 | 期望焦点面板 |
|---|---|---|---|---|
| idle | `idle`，全部 0 步 | 未开始 | 启动评估 | idle |
| running | `running`，当前 P2，1 条待批准 | 运行中 | 暂停 | current-step |
| waiting_login | `waiting_login`，当前 LOGIN | 等待登录 | 已登录，继续 | login-wait |
| paused | `paused`，当前 P2 | 已暂停 | 继续 | current-step（P2 = paused） |
| interrupted | `paused` + `interrupted: true` | 已中断 | 继续 | current-step（P2 = interrupted） |
| completed | `completed`，7/7，事件以 autopilot_done 结束 | 已完成 | 重新运行 | completion |
| failed | `failed`，P4 步骤 error | 失败 | 重试 | failure（P4 红，P5 未执行） |

## 三个问题夹具

| 夹具 | 输入 | 设计要求 |
|---|---|---|
| emptyDone | status 为空对象，timeline 7/7，事件以 autopilot_done 结束 | 不得显示 未开始；可推断 已完成，须标“推断”并给出依据 |
| stageError | P1 有一步 error（后端仍报 4/4），运行已进入 P2 | P1 不得是绿色完成，应为 done_with_errors 或 failed |
| login404 | waiting_login；login_done 回 404；之后 status 报 interrupted | 不重试 login_done，重新读取 status，主操作变 继续，只有它调用 autopilot/resume |

辅助夹具：loginOk（login_done 成功后 status 变 running）、stopped（决定 2：stopped → 已中断 + 已手动停止）、
statusFailed / approvalsFailed / findingsFailed（读取 500）、forbidden（六个读取全部 403）。

## 检查分组

| 组 | 项数 | 内容 | 负责步骤 |
|---|---|---|---|
| RS | 7 | 页头状态词 | M1 |
| RP | 8 | 状态投影：空状态 + 7/7、阶段 error、失败后续阶段、暂停/中断的当前阶段、stopped、完成 | M1 |
| RG | 8 | 登录确认：唯一主操作、一次 login_done、重读 status；404 不重试、已中断 + 继续、只有继续调 resume | M2 |
| RA | 36 | 每个状态七个区域齐全、唯一运行控制在页头、唯一阶段时间线、焦点面板、审批只在 ApprovalPanel、骨架位置一致 | M2 / M3 / M4 |
| RD | 5 | 状态读不到时无状态词且主操作停用并说明原因；待处理读不到显示 — 和原因；发现读不到无计数；403 无权限且无重试；完成摘要“本页未读取” | M0 / M2 / M4 |
| RW | 72 | 7 状态 × 1440/1280/1024/760/390 × 浅/深 无横向溢出；检查器 1440 docked、1280 drawer | M0 / M3 |
| RK | 3 | 页头键盘顺序、区域键盘顺序、焦点可见 | M0 / M2 / M3 |
| RQ | 15 | 13 个 view 的首屏请求集合等于基线；storage key 不变；login_done 从不出现在首屏 | M0 |

脚本规则：每个等待都有上限；缺少前提即失败，不跳过；文字不对的主操作不点击（避免产生非预期写入）。
`--against scripts/fixtures/run-architecture-baseline.json` 会列出新变绿和新失败的项；任何 [M0] 项失败或出现新失败时退出码非 0。

## 请求基线

默认夹具、首屏 4 秒窗口（工作台 8 秒轮询之前），排序后的多重集合；SSE 路径因夹具返回空流会自动重连，只计一次。
login_done 是用户触发的写入，不在首屏基线里，RQ 会检查它从未出现在首屏。
加载后 storage key 只有 `apksec-theme`（`token` 由夹具写入，不计）。具体请求见 `run-requests-baseline.json`。

## 运行方式

```bash
cd app
npm run build && npx vite preview --port 4173 --strictPort
node scripts/check-run-architecture.mjs --against scripts/fixtures/run-architecture-baseline.json
# 只跑某几组：--only RS,RP   截图：--out <dir>   重新记录请求基线（仅在请求集合经确认变化时）：--record-requests
```
