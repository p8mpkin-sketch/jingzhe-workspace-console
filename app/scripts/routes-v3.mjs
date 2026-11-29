// routes-v3.mjs — the one list of V3 routes, shared by capture.mjs (screenshots, request logs) and check-v3.mjs
// (the site-wide acceptance matrix). 14 pages, 36 sub-views and the sign-in gate = 51 entries. Old paths are not
// entries: check-redirects.mjs covers them.
// V3 canonical routes: 14 pages plus the sign-in gate (captured separately below).
export const ROUTES = [
  ['dashboard', '/dashboard'], ['projects', '/projects'], ['project', '/projects/1'], ['session', '/projects/1/sessions/40'],
  ['tasks', '/tasks'], ['task', '/tasks/101'], ['evidence', '/evidence'], ['reports', '/reports'], ['report-reader', '/reports?taskId=100'], ['knowledge', '/knowledge'],
  ['agent', '/agent'], ['new-assessment', '/new-assessment'], ['system', '/system'], ['assistant', '/ai-assistant'],
];
// Sub-views of a route (scopes, tabs). Captured with --views, or when named in --routes.
export const VIEWS = [
  ['task-artifacts', '/tasks/100?tab=artifacts'], ['task-timeline', '/tasks/101?tab=timeline'], ['task-failed', '/tasks/102'], ['task-queued', '/tasks/103'], ['task-done', '/tasks/100'],
  ['projects-company', '/projects?scope=company'], ['projects-single', '/projects?scope=single'],
  // Report scopes (V3 Phase 8): /reports itself is 全部.
  ['reports-session', '/reports?scope=session'], ['reports-project', '/reports?scope=project'], ['reports-app', '/reports?scope=app'],
  ['project-reports', '/projects/1?tab=reports'], ['project-apps', '/projects/1?tab=apps'],
  ['project-candidates', '/projects/1?tab=candidates'], ['project-runs', '/projects/1?tab=runs'],
  // Workbench (V3 Phase 3): session 41 is the fixtures' running session; one surface per primary tab.
  ['session-live', '/projects/1/sessions/41'], ['session-overview', '/projects/1/sessions/41?view=overview'],
  ['session-findings', '/projects/1/sessions/41?view=findings'], ['session-evidence', '/projects/1/sessions/41?view=graph'],
  ['session-artifacts', '/projects/1/sessions/41?view=artifacts'], ['session-report', '/projects/1/sessions/41?view=report'],
  // Runtime surfaces (V3 Phase 4): terminal, interface inventory, proxy traffic.
  ['session-terminal', '/projects/1/sessions/41?view=raw'], ['session-requests', '/projects/1/sessions/41?view=apitree'],
  ['session-traffic', '/projects/1/sessions/41?view=burp'],
  // Findings and evidence (V3 Phase 5): the segments and tabs beside 主发现 and 关系图.
  ['session-shadow', '/projects/1/sessions/41?view=shadow'], ['session-rulecards', '/projects/1/sessions/41?view=rulecards'],
  ['session-clusters', '/projects/1/sessions/41?view=clusters'], ['session-facts', '/projects/1/sessions/41?view=facts'],
  ['session-structure', '/projects/1/sessions/41?view=structure'], ['session-credentials', '/projects/1/sessions/41?view=credentials'],
  ['session-coverage', '/projects/1/sessions/41?view=coverage'],
  // Artifacts and reports (V3 Phase 6): the two second-level views beside 分析输出 and 报告草稿.
  ['session-packer', '/projects/1/sessions/41?view=packer'], ['session-diff', '/projects/1/sessions/41?view=diff'],
  // Knowledge and system tabs (V3 Phase 9): 候选审核 and the three system tabs that read their own endpoints.
  ['knowledge-review', '/knowledge?tab=review'], ['system-runtime', '/system?tab=runtime'], ['system-devices', '/system?tab=devices'],
  ['system-diagnostics', '/system?tab=diagnostics'],
];

/** The sign-in gate: /dashboard opened without a token. */
export const LOGIN = ['login', '/dashboard'];

/** All 51 entries of the acceptance matrix, as [name, route, kind]. */
export const ENTRIES = [
  ...ROUTES.map(([n, r]) => [n, r, 'page']),
  ...VIEWS.map(([n, r]) => [n, r, 'view']),
  [LOGIN[0], LOGIN[1], 'login'],
];

/**
 * Sub-views that send reads of their own beyond their parent page (from the Phase 9 request log); with the 14 pages
 * they are the 38 surfaces of the state matrix. A sub-view that only re-arranges its parent's data is checked for
 * layout, not for states (its parent's states are its states).
 */
export const OWN_READS = new Set([
  'task-artifacts', 'task-timeline', 'task-failed', 'task-queued', 'task-done', 'project-runs', 'session-live',
  'session-overview', 'session-evidence', 'session-artifacts', 'session-terminal', 'session-requests', 'session-traffic',
  'session-shadow', 'session-rulecards', 'session-clusters', 'session-facts', 'session-structure', 'session-credentials',
  'session-packer', 'session-diff', 'system-runtime', 'system-devices', 'system-diagnostics',
]);

/** The 38 surfaces of the state matrix: 14 pages + 24 sub-views with their own reads. */
export const STATE_SURFACES = ENTRIES.filter(([n, , k]) => k === 'page' || OWN_READS.has(n));

/**
 * Cells of the state matrix that do not apply (E3), with the reason. Only 过期 can be not applicable: a page with no
 * refresh control and no polling never re-reads, so a later failure cannot happen on it. Counted apart, never as
 * passed.
 */
export const NOT_APPLICABLE = {
  'task-done': '已完成的任务：详情页写明“任务已结束，不再自动读取”，没有轮询也没有刷新控件，读到之后不会再有一次失败的读取。',
  'task-failed': '已失败的任务：同上，结束的任务不再自动读取，也没有刷新控件。',
  'report-reader': '报告阅读器打开时读一次，没有刷新控件也不轮询；换数据是通过“切换任务”重新打开，属于新的首次读取。',
};

/**
 * Views whose fixture nests its records (the packer's vectors and libraries, the fact graph's facts and intents), so
 * the shared shallow `emptied` leaves them full. Their empty cells use a deep empty body instead: arrays [], numbers 0,
 * strings '' (keys named status keep their value), maps keyed by record id {}. Shared fixtures are not changed.
 */
export const DEEP_EMPTY = new Set(['session-packer', 'session-facts']);
// A map keyed by record id (every value an object with an id, like the fact graph's facts) is a list too: it becomes {}.
const idMap = (v) => { const xs = Object.values(v); return xs.length > 0 && xs.every((x) => x && typeof x === 'object' && !Array.isArray(x) && 'id' in x); };
export const deepEmptied = (v, k = '') => (Array.isArray(v) ? [] : v && typeof v === 'object'
  ? idMap(v) ? {} : Object.fromEntries(Object.entries(v).map(([kk, vv]) => [kk, deepEmptied(vv, kk)]))
  : typeof v === 'number' ? 0 : typeof v === 'string' && k !== 'status' ? '' : v);
