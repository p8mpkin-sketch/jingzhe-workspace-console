// Phase 10 long-list inventory: each list in the scope gets 2000 records from a route override (shared fixtures
// untouched), then we count how many of those records are in the DOM and how long the first one takes to appear.
// A measurement, not a pass/fail check; the numbers go to docs/v3-acceptance.md. Lists over 100 DOM rows are
// candidates for virtualisation (at most two more in Phase 10, E4); the rest are listed as debt.
//   node scripts/measure-long-lists.mjs [--base http://localhost:4173/v2/] [--out file.json]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { resolve as fixture } from './fixtures/api.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('--base', 'http://localhost:4173/v2/');
const out = arg('--out', null);
const N = 2000;

const KEYS = /^(title|name|app_name|apk_name|package|target|label|hypothesis)$/;
const mark = (o, i) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' && KEYS.test(k) ? `LL-${i} ${v}` : v]));
const grow = (arr, extra = () => ({})) => Array.from({ length: N }, (_, i) => ({ ...mark(arr[i % arr.length], i), ...extra(i) }));
const get = (p) => fixture('GET', new URL('http://x' + p));

const LISTS = [
  { name: 'Agent 会话栏', route: '/agent', path: '/api/agent/sessions', body: () => grow(get('/api/agent/sessions').slice(1), (i) => ({ id: `ll${i}` })) },
  { name: 'AI 助手会话栏', route: '/ai-assistant', path: '/api/chat/sessions', body: () => grow(get('/api/chat/sessions'), (i) => ({ id: 1000 + i, last_msg: `LL-${i} 上一条消息` })) },
  { name: '证据', route: '/evidence', path: '/api/v2/overview', body: () => { const b = get('/api/v2/overview'); return { ...b, confirmed_total: N, confirmed: grow(b.confirmed, (i) => ({ hypothesis_id: `hyp-LL-${i}`, task: `LL-${i}.example`, finding_id: `F-${5000 + i}` })) }; } },
  { name: '报告', route: '/reports', path: '/api/tasks', body: () => grow(get('/api/tasks').filter((t) => t.status === 'done'), (i) => ({ id: 20000 + i, status: 'done' })) },
  { name: '项目', route: '/projects', path: '/api/pentest/projects', body: () => grow(get('/api/pentest/projects'), (i) => ({ id: 3000 + i })) },
  { name: '知识', route: '/knowledge', path: '/api/skills', body: () => grow(get('/api/skills'), (i) => ({ id: 4000 + i, slug: `ll-${i}` })) },
  // The audit endpoint pages on the server (limit/offset), so the override answers one page of the 2000.
  { name: '审计日志', route: '/system?tab=audit', path: '/api/audit-log', body: (u) => { const lim = Number(u.searchParams.get('limit') || 50), off = Number(u.searchParams.get('offset') || 0);
    return { logs: Array.from({ length: Math.max(0, Math.min(lim, N - off)) }, (_, k) => { const i = off + k; return { id: i + 1, ts: 1795961232 - i, action: 'auth.login', username: `LL-${i}`, detail: '{}' }; }), total: N }; } },
  { name: '通知', route: '/dashboard', path: '/api/notifications', open: '[data-notif-toggle]', body: () => { const b = get('/api/notifications'); return { ...b, items: grow(b.items, (i) => ({ id: 9000 + i })) }; } },
];

const browser = await chromium.launch();
const rows = [];
for (const l of LISTS) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { localStorage.setItem('token', 'fixture-token'); });
  const page = await ctx.newPage();
  const big = l.body.length ? null : l.body();
  await page.route('**/api/**', (r) => {
    const req = r.request(); const u = new URL(req.url());
    if (/\/stream$|send_stream$/.test(u.pathname)) return r.fulfill({ status: 200, contentType: 'text/event-stream', body: '' });
    let body = req.method() === 'GET' && u.pathname === l.path ? (big ?? l.body(u)) : fixture(req.method(), u);
    // An endpoint asked with ?limit= answers at most that many (the notifications read asks for 50).
    const lim = Number(u.searchParams.get('limit')) || 0;
    if (lim && u.pathname === l.path && body && Array.isArray(body.items)) body = { ...body, items: body.items.slice(0, lim) };
    else if (lim && u.pathname === l.path && Array.isArray(body)) body = body.slice(0, lim);
    return r.fulfill(typeof body === 'string' ? { status: 200, body } : { status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  const t0 = Date.now();
  await page.goto(base + '#' + l.route);
  if (l.open) { await page.waitForTimeout(1200); await page.click(l.open); }
  let first = null;
  try { await page.waitForFunction(() => document.body.innerText.includes('LL-'), null, { timeout: 15000 }); first = Date.now() - t0; } catch { /* not shown */ }
  await page.waitForTimeout(800);
  const dom = await page.evaluate(() => {
    const ids = new Set(); const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) { const m = w.currentNode.textContent.match(/LL-(\d+)/g); if (m) m.forEach((x) => ids.add(x)); }
    return { records: ids.size, nodes: document.getElementsByTagName('*').length };
  });
  rows.push({ list: l.name, route: l.route, endpoint: l.path, records: N, inDom: dom.records, domNodes: dom.nodes, firstMs: first });
  console.log(`${l.name.padEnd(10)} ${l.route.padEnd(18)} DOM 记录 ${String(dom.records).padStart(4)} / ${N} · 节点 ${dom.nodes} · 首条 ${first ?? '未出现'} ms`);
  await ctx.close();
}
await browser.close();
if (out) fs.writeFileSync(out, JSON.stringify(rows, null, 1));
