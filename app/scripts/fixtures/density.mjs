// 6,000 hook events for the high-density rework checks (check-density.mjs, capture-density.mjs). Served by a route
// override in those scripts only; the shared fixtures (api.mjs, evidence.mjs) are not changed.
// ── 6,000 hook events in cycles of 30: a run of 10 heartbeats (调试, folds), three identical observations (×3), one
// error, one approval request (警告), one new finding (发现), one finished step (成功), one record without a title and
// with 14 fields (long JSON), then a run of 12 hook calls (信息, folds).
export const HOOK_N = 6000;
const N = HOOK_N;
const T0 = Date.parse('2026-12-02T08:00:00Z');
const iso = (i) => new Date(T0 + i * 1000).toISOString().slice(0, 19);
function hookEvents() {
  const ev = [];
  for (let c = 0; ev.length < N; c++) {
    const push = (e) => { if (ev.length < N) ev.push({ seq: ev.length + 1, ts: iso(ev.length), ...e }); };
    for (let k = 0; k < 10; k++) push({ type: 'heartbeat', title: `心跳 ${c * 30 + k}` });
    for (let k = 0; k < 3; k++) push({ type: 'observation', title: '代理端口仍在监听 18081' });
    push({ type: 'tool_error', title: `重放请求没有完成（第 ${c} 轮）`, detail: 'replay_request 在 30 秒内没有收到响应' });
    push({ type: 'approval_required', title: `等待审批：在测试设备上重放请求（第 ${c} 轮）` });
    push({ type: 'finding_new', title: `新的风险发现：订单接口越权读取（第 ${c} 轮）` });
    push({ type: 'step_done', title: `步骤完成：权限矩阵 ${c}` });
    push({ type: 'hook_payload', method: 'POST', url_path: `/api/v1/orders/${c}`, status: 200, headers: { a: 1, b: 2 }, body_len: 2048, pid: 4242, tid: c, class: 'okhttp3.RealCall', hook: 'execute', thread: 'OkHttp Dispatcher', elapsed_ms: 31 });
    for (let k = 0; k < 12; k++) push({ type: 'hook_call', title: `Hook 调用 okhttp3.RealCall.execute #${c * 30 + 18 + k}` });
  }
  return ev;
}
export const HOOK = hookEvents();
export const hookPage = (u) => {
  const since = Number(u.searchParams.get('since_seq') || 0); const lim = Number(u.searchParams.get('limit') || 200);
  const evs = HOOK.filter((e) => e.seq > since).slice(0, lim);
  return { events: evs, cursor: evs.length ? evs[evs.length - 1].seq : since, total: HOOK.length };
};

