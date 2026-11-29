// services/pendingReads.ts — which GET /api reads are still unanswered, and since when (V3 Phase 10).
// Display only: the shell's slow-read notice reads this to say "still reading" when a read has gone 2 s without an
// answer. It wraps window.fetch once to observe GET /api requests; nothing about a request (URL, headers, body,
// timing, coalescing in apiClient) is changed, and event streams (EventSource) are not fetch calls.
type Listener = () => void;
const pending = new Map<number, number>(); // id → start time
const listeners = new Set<Listener>();
let seq = 0;
const emit = () => { listeners.forEach((l) => l()); };

/** Start time of the oldest unanswered GET /api read, or null when none is pending. */
export function oldestPendingRead(): number | null {
  let min: number | null = null;
  pending.forEach((t) => { if (min == null || t < min) min = t; });
  return min;
}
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
    if (method !== 'GET' || !path.startsWith('/api/')) return orig(input, init);
    const id = ++seq; pending.set(id, Date.now()); emit();
    const done = () => { pending.delete(id); emit(); };
    const p = orig(input, init);
    p.then(done, done);
    return p;
  };
}
