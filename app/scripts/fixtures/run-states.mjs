// Dev-only fixtures for the run workbench architecture check (M0 of docs/run-workbench-architecture.md).
// NOT imported by src, NOT bundled. Each scenario answers the six workbench reads of session 41 and the run writes
// (autopilot/{start,pause,resume,stop}, autopilot/login_done) through the check's own route override, so
// scripts/fixtures/api.mjs and every other check keep their data. Anything a scenario does not answer falls through
// to api.mjs.
//
// A scenario: { label, expect, status(n, ctx), timeline, events, approvals?, cards?, fail?, write? }
//   status(n, ctx)  body of the n-th GET …/autopilot/status (1-based); ctx.writes lists the POSTs made so far
//   fail            { '<source>': httpStatus } for sources that answer with an error: session, status, timeline,
//                   events, findings, approvals
//   write(path)     { status, body } for a POST …/autopilot/<path>; default 200 { ok: true }
//   expect          what the design (docs/run-workbench-architecture.md §3) says the page must show
// Shapes follow src/types/api.ts (AutopilotStatusDTO, AutopilotPhaseDTO) and the fields useWorkbenchData reads;
// they are not an authoritative API contract.
import { stamp } from './api.mjs';

export const RUN_SID = 41;

// Seven phases, PHASE_ORDER of model.ts. Step lists are [name, tool].
const PLAN = [
  ['P0', '范围确认', [['读取应用清单', 'manifest_read'], ['确认评估范围', 'scope_check']]],
  ['P1', '静态检查', [['反编译与索引', 'decompile'], ['配置项检查', 'config_scan'], ['网络配置检查', 'network_scan'], ['存储项检查', 'storage_scan']]],
  ['P2', '权限矩阵', [['接口清单梳理', 'api_inventory'], ['匿名访问核对', 'anon_check'], ['登录态访问核对', 'authed_check'], ['越权访问核对', 'scope_matrix']]],
  ['LOGIN', '会话状态', [['等待人工登录', 'login_wait']]],
  ['P3', '会话状态检查', [['会话有效期核对', 'session_ttl'], ['登出核对', 'logout_check']]],
  ['P4', '专项检查', [['导出组件核对', 'component_check'], ['WebView 配置核对', 'webview_check']]],
  ['P5', '报告汇总', [['汇总发现', 'collect'], ['生成报告', 'report_build']]],
];
export const PHASE_IDS = PLAN.map((p) => p[0]);

/** Step states by phase: a string per phase, one letter per step (o ok, e error, s skipped, r running, p pending). */
function build(states) {
  const steps = [];
  PLAN.forEach(([phase, , list], pi) => list.forEach(([name, tool], si) => {
    const c = (states[pi] || '').padEnd(list.length, 'p')[si];
    steps.push({ phase, name, tool, state: { o: 'ok', e: 'error', s: 'skipped', r: 'running', p: 'pending' }[c], findings: phase === 'P1' && si === 1 ? 1 : 0 });
  }));
  const phases = PLAN.map(([phase, name, list]) => {
    const mine = steps.filter((s) => s.phase === phase);
    // The backend counts a step as done once it ended, whatever the outcome (this is what makes 7/7 with an error).
    return { phase, name, done: mine.filter((s) => s.state !== 'running' && s.state !== 'pending').length, total: list.length };
  });
  return { steps, phases };
}

/** Progress events for the ended and running steps, oldest first, ending `endSec` seconds ago. */
function eventsFor(steps, { start = true, done = false, extra = [], endSec = 60 } = {}) {
  const ran = steps.filter((s) => s.state !== 'pending');
  let t = endSec + ran.length * 200 + 120;
  const out = start ? [{ type: 'autopilot_start', ts: stamp(t + 60), title: '分析引擎启动' }] : [];
  for (const s of ran) {
    out.push({ type: 'step_start', ts: stamp(t), phase: s.phase, tool: s.tool, name: s.name });
    t -= 150;
    if (s.state === 'ok') out.push({ type: 'step_done', ts: stamp(t), phase: s.phase, tool: s.tool, name: s.name });
    if (s.state === 'error') out.push({ type: 'tool_error', ts: stamp(t), phase: s.phase, tool: s.tool, title: `${s.name}没有完成`, detail: `fixture: ${s.tool} 返回错误，步骤结束。` });
    if (s.state === 'skipped') out.push({ type: 'step_skipped', ts: stamp(t), phase: s.phase, tool: s.tool, name: s.name });
    t -= 50;
  }
  out.push(...extra.map((e) => ({ ts: stamp(endSec), ...e })));
  if (done) out.push({ type: 'autopilot_done', ts: stamp(endSec - 5), title: '分析轮次完成' });
  return out.map((e, i) => ({ id: `rs-${i}`, seq: i + 1, ...e }));
}

const status = (state, phases, extra = {}) => ({ state, status: state, phases, ...extra });
const pendingApproval = () => [{ id: 'ap-rs-1', tool: 'replay_request', name: '在测试设备上重放请求', reason: 'fixture: 只读核对 3 个订单接口。', state: 'pending', ts: stamp(40) }];

// ── The seven run states ─────────────────────────────────────────────────────────────────────────────────────────
const idle = build([]);
const running = build(['oo', 'oooo', 'oor']);
const waiting = build(['oo', 'oooo', 'oooo', 'r']);
const paused = build(['oo', 'oooo', 'oo']);
const completed = build(['oo', 'oooo', 'oooo', 'o', 'oo', 'oo', 'oo']);
const failed = build(['oo', 'oooo', 'oooo', 'o', 'oo', 'e']);

export const STATES = {
  idle: {
    label: '空闲', status: () => status('idle', idle.phases.map((p) => ({ ...p, done: 0 }))), timeline: idle.steps, events: [],
    expect: { word: '未开始', primary: '启动评估', focus: 'idle', current: null },
  },
  running: {
    label: '运行中', status: () => status('running', running.phases, { current: 'P2', current_name: '权限矩阵' }), timeline: running.steps,
    events: eventsFor(running.steps, { extra: [{ type: 'react_decision', phase: 'P2', title: '先核对订单接口的越权访问', detail: '匿名与登录态结果一致，下一步换用第二个账号。' }] }),
    approvals: pendingApproval(),
    expect: { word: '运行中', primary: '暂停', focus: 'current-step', current: 'P2' },
  },
  waiting_login: {
    label: '等待登录', status: () => status('waiting_login', waiting.phases, { current: 'LOGIN', current_name: '会话状态' }), timeline: waiting.steps,
    events: eventsFor(waiting.steps, { extra: [{ type: 'progress', phase: 'LOGIN', title: '等待人工登录', detail: '需要在测试设备 emulator-5554 上完成目标应用的登录。' }] }),
    expect: { word: '等待登录', primary: '已登录，继续', focus: 'login-wait', current: 'LOGIN' },
  },
  paused: {
    label: '已暂停', status: () => status('paused', paused.phases, { current: 'P2', current_name: '权限矩阵' }), timeline: paused.steps,
    events: eventsFor(paused.steps, { extra: [{ type: 'autopilot_paused', phase: 'P2', title: '分析引擎暂停' }] }),
    expect: { word: '已暂停', primary: '继续', focus: 'current-step', current: 'P2', currentPhaseState: 'paused' },
  },
  interrupted: {
    label: '已中断', status: () => status('paused', paused.phases, { interrupted: true, current: 'P2', current_name: '权限矩阵', note: 'fixture: 服务重启，运行被中断' }), timeline: paused.steps,
    events: eventsFor(paused.steps),
    expect: { word: '已中断', primary: '继续', focus: 'current-step', current: 'P2', currentPhaseState: 'interrupted' },
  },
  completed: {
    label: '已完成', status: () => status('completed', completed.phases), timeline: completed.steps,
    events: eventsFor(completed.steps, { done: true }),
    expect: { word: '已完成', primary: '重新运行', focus: 'completion', current: null },
  },
  failed: {
    label: '失败', status: () => status('failed', failed.phases, { current: 'P4', current_name: '专项检查', note: 'fixture: component_check 返回错误' }), timeline: failed.steps,
    events: eventsFor(failed.steps),
    expect: { word: '失败', primary: '重试', focus: 'failure', current: 'P4', failedPhase: 'P4', notRun: ['P5'] },
  },
};
export const STATE_IDS = Object.keys(STATES);

// ── The three problem fixtures ───────────────────────────────────────────────────────────────────────────────────
export const PROBLEMS = {
  // 1. The status read answers without a state, the timeline holds a finished run (7/7) and the events end with
  //    autopilot_done. Design §3.3 rule 4: never 未开始; completed with source=derived and the word 推断.
  emptyDone: {
    label: '状态为空，阶段 7/7', status: () => ({}), timeline: completed.steps, events: eventsFor(completed.steps, { done: true }),
    expect: { word: '已完成', notWord: '未开始', derived: true },
  },
  // 2. P1 ended with one step in error (the backend still reports P1 4/4) and the run went on to P2.
  //    Design §3.4: P1 is done_with_errors (amber), never a green done.
  stageError: (() => {
    const b = build(['oo', 'oeoo', 'oor']);
    return {
      label: '阶段内步骤 error', status: () => status('running', b.phases, { current: 'P2', current_name: '权限矩阵' }), timeline: b.steps, events: eventsFor(b.steps),
      expect: { errorPhase: 'P1', allowed: ['done_with_errors', 'failed'] },
    };
  })(),
  // 3. Waiting for login; login_done answers 404 (no autopilot in memory); from then on the status read says the run
  //    was interrupted. Design §3.6: no retry of login_done, the status is read again, the primary action becomes
  //    继续 and only that calls autopilot/resume.
  login404: {
    label: '等待登录，login_done 404', timeline: waiting.steps, events: eventsFor(waiting.steps),
    status: (n, ctx) => (ctx.writes.some((w) => w.endsWith('/login_done'))
      ? status('paused', waiting.phases, { interrupted: true, current: 'LOGIN', current_name: '会话状态', note: 'fixture: 运行已不在内存中' })
      : status('waiting_login', waiting.phases, { current: 'LOGIN', current_name: '会话状态' })),
    write: (path) => (path === 'login_done' ? { status: 404, body: { detail: '无运行中的 autopilot' } } : { status: 200, body: { ok: true } }),
    expect: { primaryBefore: '已登录，继续', wordAfter: '已中断', primaryAfter: '继续' },
  },
};

// ── Supporting scenarios (success path, decision 2, read states) ─────────────────────────────────────────────────
export const EXTRA = {
  loginOk: {
    label: '等待登录，login_done 成功', timeline: waiting.steps, events: eventsFor(waiting.steps),
    status: (n, ctx) => (ctx.writes.some((w) => w.endsWith('/login_done'))
      ? status('running', waiting.phases, { current: 'LOGIN', current_name: '会话状态' })
      : status('waiting_login', waiting.phases, { current: 'LOGIN', current_name: '会话状态' })),
  },
  stopped: {
    label: 'stopped → interrupted', status: () => status('stopped', paused.phases, { current: 'P2', current_name: '权限矩阵' }), timeline: paused.steps, events: eventsFor(paused.steps),
    expect: { word: '已中断', reason: '已手动停止' },
  },
  statusFailed: { label: '运行状态读取失败', ...STATES.running, fail: { status: 500 } },
  approvalsFailed: { label: '审批读取失败', ...STATES.running, approvals: undefined, fail: { approvals: 500 } },
  findingsFailed: { label: '发现读取失败', ...STATES.running, fail: { findings: 500 } },
  forbidden: { label: '全部 403', ...STATES.running, fail: { session: 403, status: 403, timeline: 403, events: 403, findings: 403, approvals: 403 } },
};

export const ALL = { ...STATES, ...PROBLEMS, ...EXTRA };

/** The source a workbench read belongs to, from its path (null when it is not one of the six). */
export function sourceOf(pathname, search) {
  const m = pathname.match(/^\/api\/pentest\/sessions\/(\d+)(\/.*)?$/);
  if (!m || Number(m[1]) !== RUN_SID) return null;
  const rest = m[2] || '';
  if (rest === '') return 'session';
  if (rest === '/autopilot/status') return 'status';
  if (rest === '/timeline') return 'timeline';
  if (rest === '/events' && /source=progress/.test(search)) return 'events';
  if (rest === '/vulns/grouped') return 'findings';
  if (rest === '/approvals') return 'approvals';
  return null;
}
