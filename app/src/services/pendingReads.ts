// services/pendingReads.ts — which first-load GET /api reads of the current page are still unanswered, and since when
// (V3 Phase 10; narrowed in the visual rework). Display only: the shell's slow-read notice reads this to say which item
// is still being read. It wraps window.fetch once to observe GET /api requests; nothing about a request (URL, headers,
// body, timing, coalescing in apiClient) is changed.
//
// What counts as a page read: the first GET of each path after the page was opened (`beginPageReads`). Not counted:
// a later GET of a path already read on this page (a poll's next round), the shell's own polls (devices, queue
// summary, notifications), the session check, and long connections (event streams, streamed answers). Those keep
// their own stale or connection states and never raise this notice.
type Listener = () => void;
export interface PendingRead { start: number; path: string; label: string }
const pending = new Map<number, PendingRead>();
const listeners = new Set<Listener>();
let seq = 0;
let seen = new Set<string>();
let answered = 0;
const emit = () => { listeners.forEach((l) => l()); };

/** Paths that are never page reads: shell polls, the session check and long connections. */
const EXCLUDE: RegExp[] = [
  /^\/api\/pentest\/devices\/?$/, /^\/api\/tasks-summary\/?$/, /^\/api\/notifications(\/|$)/, /^\/api\/me\/?$/, /^\/api\/user\/info\/?$/,
  /\/events\/?$/, /\/stream\/?$/, /send_stream\/?$/, /^\/api\/pentest\/events/,
];

/** The visible name of what a read is for. Ordered: the first match wins. */
const LABELS: Array<[RegExp, string]> = [
  [/^\/api\/pentest\/projects\/\d+/, '项目详情'], [/^\/api\/pentest\/projects/, '项目列表'],
  [/^\/api\/pentest\/sessions\/\d+\/findings|^\/api\/pentest\/vulns/, '风险发现'], [/^\/api\/pentest\/sessions\/\d+/, '会话数据'], [/^\/api\/pentest\/sessions/, '会话列表'],
  [/^\/api\/tasks\/counts/, '任务计数'], [/^\/api\/tasks\/batch-unpack-summary/, '批量脱壳汇总'], [/^\/api\/tasks\/\d+/, '任务详情'], [/^\/api\/tasks/, '任务列表'],
  [/^\/api\/v2\/overview/, '概览读数'], [/^\/api\/nodes/, '执行节点'],
  [/^\/api\/kb|^\/api\/skills/, '知识库'], [/^\/api\/agent/, 'Agent 会话'], [/^\/api\/chat/, '助手会话'],
  [/^\/api\/models/, '模型服务'], [/^\/api\/users|^\/api\/org|^\/api\/tokens|^\/api\/webhooks/, '用户与权限'], [/^\/api\/audit-log/, '审计日志'],
  [/^\/api\/system/, '系统资源'], [/^\/api\/apk|^\/api\/upload|^\/api\/batch/, '应用文件'], [/^\/api\/search/, '搜索结果'],
];
export const readLabel = (path: string): string => LABELS.find(([re]) => re.test(path))?.[1] ?? '页面数据';

/** A new page was opened: its first reads start counting from here. */
export function beginPageReads(): void { seen = new Set(); answered = 0; pending.clear(); emit(); }

/** Unanswered first-load reads of this page, oldest first. */
export function pendingPageReads(): PendingRead[] { return [...pending.values()].sort((a, b) => a.start - b.start); }
/** How many first-load reads of this page have already been answered. */
export function answeredPageReads(): number { return answered; }
/** Start time of the oldest unanswered first-load read, or null when none is pending. */
export function oldestPendingRead(): number | null { const p = pendingPageReads(); return p.length ? p[0].start : null; }
export function subscribePendingReads(l: Listener): () => void { listeners.add(l); return () => { listeners.delete(l); }; }

let installed = false;
export function installPendingReads() {
  if (installed || typeof window === 'undefined' || typeof window.fetch !== 'function') return;
  installed = true;
  const orig = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const method = (init?.method || (typeof input === 'object' && 'method' in input ? input.method : 'GET') || 'GET').toUpperCase();
    let path = '';
    try { path = new URL(url, window.location.href).pathname; } catch { /* not a URL: not tracked */ }
    if (method !== 'GET' || !path.startsWith('/api/') || EXCLUDE.some((re) => re.test(path)) || seen.has(path)) return orig(input, init);
    seen.add(path);
    const id = ++seq; const epochSeen = seen;
    pending.set(id, { start: Date.now(), path, label: readLabel(path) }); emit();
    const done = () => { if (pending.delete(id) && epochSeen === seen) answered += 1; emit(); };
    const p = orig(input, init);
    p.then(done, done);
    return p;
  };
}
