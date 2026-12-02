#!/usr/bin/env node
// Dev-only site-wide acceptance for V3 (Phase 10), on fixtures. One route table (routes-v3.mjs, 51 entries); groups:
//   R  layout        51 entries × 390/760/1024/1280/1440/1680 × light/dark: overflow, page errors, controls covered,
//                    rendered text contrast (4.5:1, large 3:1), no large blank gap; screenshots at 1440/1024/760/390
//   S  states        38 surfaces (14 pages + 24 sub-views with reads of their own) × 6 states × 1440/390 × light/dark,
//                    plus the 14 pages × 6 states × 1024/760 × light only (E1: 1024/760 cover the 14 pages, not all
//                    38 surfaces). Each cell: says what happened and what to do next, no 0 from data not read, 403
//                    without retry wording. A 过期 cell declared not applicable (E3) is counted apart, never passed.
//   K  keyboard      Tab walk of the 14 pages at 1440/390 (every visible control reached, a visible ring, not covered);
//                    every overlay on them (focus moves in, dialogs keep Tab inside, Escape returns to the trigger);
//                    tab bars (← → Home End); tables (↑ ↓ Enter)
//   A  semantics     51 entries: images have alt, icon-only controls have a name, tablists and dialogs have roles
//   M  motion        51 entries with reducedMotion=reduce: no infinite animation, no animation or transition longer
//                    than 0.01 ms, the run strip pulse off; plus one control without the setting
//   T  tables        every table at 1024 is a table and at 760 is record cards carrying the same values
//   L  long text     the 14 pages at 1440/390 with 200-character names, long paths and failure reasons, large images
//   P  performance   main ≤ 350 kB, first-load JS ≤ 450 kB, a chunk per page, no ECharts on pages without charts,
//                    task list virtualisation at 100 / 200 per page, evidence and Agent rail virtualisation (2000 rows)
//   PR print         the report reader printed from 390 and 1440 px viewports gives the same document
//   Q  requests      first-load request sets equal ae1d954 for the 51 entries; polling cadence of the 14 pages
// Rules: every wait has a limit; a missing precondition fails, it is never skipped; the totals are fixed (PLAN).
// Self-test: --inject <fault> plants a known defect (FAULTS below) in the build under test and --first N stops after
// N checks; each fault must turn its group red (docs/v3-acceptance.md, 断言自检).
// Usage: node scripts/check-v3.mjs [--out dir] [--only R,S,...] [--base url] [--baseline url] [--dist dir]
//        [--shard i/n] [--inject fault --first N] [--entries name,name]
//        [--shard 1/2] (S and R cells split by index)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve as fixture, emptied } from './fixtures/api.mjs';
import { ENTRIES, ROUTES, STATE_SURFACES, NOT_APPLICABLE, DEEP_EMPTY, deepEmptied } from './routes-v3.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:4173/v2/');
const baseline = arg('baseline', 'http://localhost:4179/v2/');
const out = arg('out', '');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(arg('dist', path.join(HERE, '../dist')));
const only = arg('only', '').split(',').filter(Boolean);
const [shardI, shardN] = arg('shard', '1/1').split('/').map(Number);
const inShard = (i) => i % shardN === shardI - 1;
const want = (g) => !only.length || only.includes(g);
// Self-test: `--inject <fault>` plants one known defect in every page this run opens, and `--first N` stops after N
// checks. Each fault must turn the checks of its group red; docs/v3-acceptance.md lists which fault proves which group.
const inject = arg('inject', '');
const firstN = Number(arg('first', '0')) || 0;
// --entries a,b limits R and S to those entries (a partial run for re-checking a fix; the full pass runs without it).
const pick = arg('entries', '').split(',').filter(Boolean);
const picked = (e) => !pick.length || pick.includes(e[0]);
const FAULTS = {
  overflow: { css: 'body::after{content:"";display:block;width:3000px;height:1px}' },
  contrast: { css: 'main, main *{color:rgb(200,200,200)!important}' },
  cover: { js: 'const d=document.createElement("div");d.setAttribute("data-fault","");d.style.cssText="position:fixed;inset:0;z-index:2147483647";document.body.appendChild(d);' },
  gap: { js: 'const m=document.querySelector("main [data-route]")||document.querySelector("main");if(m){const d=document.createElement("div");d.style.cssText="height:600px;flex:none";m.prepend(d);}' },
  ring: { css: '*:focus,*:focus-visible{outline:none!important;box-shadow:none!important}' },
  noalt: { js: 'const m=document.querySelector("main");if(m){const i=document.createElement("img");i.src="data:image/gif;base64,R0lGODlhAQABAAAAACw=";i.width=8;i.height=8;m.prepend(i);const b=document.createElement("button");b.style.cssText="width:20px;height:20px";m.prepend(b);}' },
  // Inline !important, so the global reduced-motion rule in tokens.css cannot cancel the planted loop.
  motion: { css: '@keyframes jzfault{to{opacity:.5}}', js: 'const m=document.querySelector("main");if(m)m.style.setProperty("animation","jzfault 1s infinite","important");' },
  spill: { css: 'main *{white-space:nowrap!important;overflow:visible!important;text-overflow:clip!important;max-width:none!important}' },
  zero: { js: 'const m=document.querySelector("main");if(m){const s=document.createElement("span");s.setAttribute("data-read","unread");s.textContent="共 0 项";m.prepend(s);}' },
  cards: { css: '[data-table-layout="cards"]{display:none!important}' },
  print: { js: 'if(innerWidth<500){const s=document.createElement("style");s.textContent="@media print{main h1,main h2{display:none!important}}";document.head.appendChild(s);}' },
  request: { js: 'fetch("/api/fault-extra-read").catch(()=>{});' },
};
if (out) fs.mkdirSync(out, { recursive: true });

const WIDTHS = [390, 760, 1024, 1280, 1440, 1680];
const THEMES = ['light', 'dark'];
const STATES = ['empty', 'loading', 'error', 'forbidden', 'slow', 'stale'];
const PAGES = ENTRIES.filter(([, , k]) => k === 'page');
const S_CELLS = [];
for (const th of THEMES) for (const w of [1440, 390]) for (const e of STATE_SURFACES) for (const st of STATES) S_CELLS.push([e, st, w, th]);
for (const w of [1024, 760]) for (const e of PAGES) for (const st of STATES) S_CELLS.push([e, st, w, 'light']);
const R_CELLS = [];
for (const th of THEMES) for (const w of WIDTHS) for (const e of ENTRIES) R_CELLS.push([e, w, th]);

// Fixed totals. K, T and P counts come from the inventory in KEY_* / TABLES below.
const PLAN = { R: 612, S: 1080, K: 0, A: 51, M: 52, T: 0, L: 28, P: 0, PR: 4, Q: 65 };
const LIMIT = { nav: 20000, act: 8000, read: 3000 };
const GROUP_MS = { S: 150 * 60 * 1000, R: 80 * 60 * 1000 }, GROUP_DEFAULT = 30 * 60 * 1000, RUN_MS = 300 * 60 * 1000;
const RETRY = /重试|再读一次|重新读取|再试/;
const results = []; const na = [];
const groupOf = (name) => (name.match(/^[A-Z]+/) || ['?'])[0];
const first = (e) => String(e?.message || e).split('\n')[0].slice(0, 200);
const ok = (name, pass, detail = '') => {
  results.push({ name, pass: !!pass, detail: String(detail ?? '') }); console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (firstN && results.length >= firstN) { summary(); process.exit(0); }
};
const browser = await chromium.launch();
const live = new Set();
const sharded = (g) => (g === 'S' || g === 'R') && shardN > 1;
const planOf = (g) => ((sharded(g) || ((g === 'S' || g === 'R') && pick.length)) ? (g === 'S' ? S_CELLS : R_CELLS).filter((c, i) => inShard(i) && picked(c[0])).length : PLAN[g]);
const summary = () => {
  const failed = results.filter((r) => !r.pass);
  const groups = {}; for (const r of results) { const g = groupOf(r.name); groups[g] = groups[g] || [0, 0]; groups[g][1]++; if (r.pass) groups[g][0]++; }
  if (out) fs.writeFileSync(path.join(out, `report.v3${shardN > 1 ? `.${shardI}of${shardN}` : ''}.json`), JSON.stringify({ base: 'fixtures', total: results.length, failed: failed.length, notApplicable: na, plan: PLAN, groups, results }, null, 1));
  console.log('\n' + Object.entries(groups).map(([g, [p, t]]) => `${g} ${p}/${t}`).join('   '));
  if (na.length) console.log(`not applicable (counted apart, not passed): ${na.length}`);
  console.log(`${results.length - failed.length}/${results.length} V3 acceptance checks passed (fixtures)`);
  return failed.length;
};
async function group(g, body) {
  if (!want(g)) return;
  let timer; let why = '';
  const ms = GROUP_MS[g] ?? GROUP_DEFAULT;
  const limit = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error(`group ${g} did not finish within ${ms / 60000} min`)), ms); });
  try { await Promise.race([body(), limit]); } catch (e) { why = first(e); }
  finally { clearTimeout(timer); for (const c of live) await c.close().catch(() => {}); live.clear(); }
  const done = results.filter((r) => groupOf(r.name) === g).length + na.filter((n) => groupOf(n) === g).length;
  const plan = planOf(g);
  for (let i = done; i < plan; i++) ok(`${g} not reached: check ${i + 1} of ${plan}`, false, why ? `the group stopped: ${why}` : 'the group ended before this check');
  if (done > plan) ok(`${g} plan: the group ran ${done} checks, the plan says ${plan}`, false, 'update PLAN');
}
setTimeout(() => { ok('Q watchdog: the run did not finish', false, `stopped after ${RUN_MS / 60000} min`); summary(); process.exit(2); }, RUN_MS).unref();

/**
 * One page on fixtures. mode: ok | empty | error | forbidden | slow | delay | stale (stale: answers until
 * state.failing is set). over(method, url) returns a body or { __status, body } to replace the fixture.
 */
async function open(route, { width = 1440, height = 900, theme = 'light', mode = 'ok', over = null, wait = 1800, root = base, login = true, motion = null, hang = null, deep = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: theme, reducedMotion: motion || 'no-preference' });
  await ctx.addInitScript(([t, l]) => {
    try { if (l) localStorage.setItem('token', 'fixture-token'); localStorage.setItem('apksec-theme', t); } catch {}
  }, [theme, login]);
  live.add(ctx); ctx.setDefaultTimeout(LIMIT.act); ctx.setDefaultNavigationTimeout(LIMIT.nav);
  if (inject && FAULTS[inject] && root === base) {
    const f = FAULTS[inject];
    await ctx.addInitScript(([css, js]) => { const go = () => { if (css) { const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st); } if (js) new Function(js)(); };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(go, 1200)); else setTimeout(go, 1200); }, [f.css || '', f.js || '']);
  }
  const page = await ctx.newPage();
  const state = { mode, over, failing: false, errors: [], reqs: [], js: [], hang, deep };
  page.on('pageerror', (e) => state.errors.push(e.message));
  page.on('request', (r) => { const u = r.url(); if (/\/assets\/.+\.js$/.test(u)) state.js.push(u.split('/assets/')[1]); });
  await page.route('**/api/**', async (r) => {
    const req = r.request(); const url = new URL(req.url());
    if (/\/stream$|send_stream$/.test(url.pathname)) return r.fulfill({ status: 200, contentType: 'text/event-stream', body: '' });
    state.reqs.push(`${req.method()} ${url.pathname}${url.search}`);
    const isMe = url.pathname === '/api/me';
    if (state.hang && state.hang.test(url.pathname)) return;
    if (!isMe) {
      if (state.mode === 'delay') await new Promise((res) => setTimeout(res, 800));
      if (state.mode === 'slow') return;
      if (state.mode === 'error' || (state.mode === 'stale' && state.failing)) return r.fulfill({ status: 500, contentType: 'application/json', body: '{"detail":"fixture failure"}' });
      if (state.mode === 'forbidden') return r.fulfill({ status: 403, contentType: 'application/json', body: '{"detail":"fixture: forbidden"}' });
    }
    const own = state.over ? state.over(req.method(), url) : undefined;
    if (own && own.__status) return r.fulfill({ status: own.__status, contentType: 'application/json', body: JSON.stringify(own.body || {}) });
    let body = own !== undefined ? own : fixture(req.method(), url);
    if (state.mode === 'empty' && !isMe && req.method() === 'GET') body = typeof body === 'string' ? '' : state.deep ? deepEmptied(body) : emptied(body);
    return r.fulfill(typeof body === 'string' ? { status: 200, contentType: 'text/plain; charset=utf-8', body } : { status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  await page.goto(root + '#' + route); await page.waitForTimeout(wait);
  return { ctx, page, state };
}
const count = (page, sel) => page.locator(sel).count();
const text = (page, sel) => page.locator(sel).first().innerText({ timeout: LIMIT.read }).then((s) => s.replace(/\s+/g, ' ').trim()).catch(() => '');
const hash = (page) => page.evaluate(() => decodeURIComponent(location.hash.slice(1)));
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const shot = async (page, name) => { if (out) await page.screenshot({ path: path.join(out, name) }).catch(() => {}); };
const wait = (page, ms) => page.waitForTimeout(ms);
const POLL = /\/api\/(pentest\/devices|notifications|tasks-summary|me$)/;
const reqSet = (state) => [...new Set(state.reqs.filter((k) => !POLL.test(k.split(' ')[1])))].sort();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const waitFor = (e) => (/session/.test(e[0]) ? 2600 : 1800);

// In-page measurements shared by R, L and S.
const LAYOUT = () => {
  const parse = (c) => { const m2 = c.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/); return m2 ? [+m2[1], +m2[2], +m2[3], m2[4] == null ? 1 : +m2[4]] : null; };
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const bgOf = (el) => { const stack = []; for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c[3] > 0) { stack.push(c); if (c[3] >= 1) break; } }
    let acc = parse(getComputedStyle(document.body).backgroundColor) || [255, 255, 255, 1];
    for (const c of stack.reverse()) acc = [0, 1, 2].map((i) => c[i] * c[3] + acc[i] * (1 - c[3])).concat(1);
    return acc; };
  const low = []; let n = 0; const seen = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const t = walker.currentNode; if (!t.textContent.trim()) continue;
    const el = t.parentElement; if (!el || seen.has(el)) continue; seen.add(el);
    const r = el.getBoundingClientRect(); if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
    if (el.closest('[aria-hidden="true"], [disabled], [aria-disabled="true"], .sr-only, [data-state="loading"], option, script, style, canvas, svg')) continue;
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || +cs.opacity === 0) continue;
    const fg = parse(cs.color); if (!fg) continue; const bg = bgOf(el);
    const fgc = [0, 1, 2].map((i) => fg[i] * fg[3] + bg[i] * (1 - fg[3]));
    const [a, b] = [lum(fgc), lum(bg)].sort((x, y) => y - x); const ratio = (a + 0.05) / (b + 0.05);
    const large = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && +cs.fontWeight >= 700);
    n++; if (ratio < (large ? 3 : 4.5)) low.push(`${t.textContent.trim().slice(0, 14)} ${ratio.toFixed(2)}`);
  }
  const covered = [];
  const modal = document.querySelector('[aria-modal="true"]');
  for (const el of document.querySelectorAll('button, a[href], input, select, textarea, [role="tab"], summary, [tabindex="0"]')) {
    if (modal && !modal.contains(el)) continue;
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const x = r.left + r.width / 2, y = r.top + r.height / 2; if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
    if (getComputedStyle(el).visibility === 'hidden') continue;
    let clipped = false; for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const cs = getComputedStyle(p); if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') { const q = p.getBoundingClientRect(); if (x < q.left || x > q.right || y < q.top || y > q.bottom) { clipped = true; break; } } }
    if (clipped || el.closest('.sr-only')) continue;
    // WCAG 2.4.11 (AA): a control may be partly under a sticky header or a floating button, not entirely.
    // Covered = the centre and the four inset corners are all under something else.
    const pts = [[x, y], [r.left + 2, r.top + 2], [r.right - 2, r.top + 2], [r.left + 2, r.bottom - 2], [r.right - 2, r.bottom - 2]]
      .filter(([px, py]) => px >= 0 && py >= 0 && px < innerWidth && py < innerHeight);
    const under = (h) => h && !el.contains(h) && !h.contains(el) && !(el.htmlFor && h.closest('label'));
    const hits = pts.map(([px, py]) => document.elementFromPoint(px, py));
    const hit = hits[0];
    // A row scrolled under a header band pinned to the top or bottom edge of its own scroll area (sticky, or an
    // absolute overlay as in the stage stack) has scrolled out of view: it comes back by scrolling, and K checks that
    // a focused row is moved out from under it. Only a cover that is not such a band counts.
    const scroller = (n) => { for (let q = n.parentElement; q; q = q.parentElement) { const cs = getComputedStyle(q); if (/(auto|scroll)/.test(cs.overflowY) && q.scrollHeight > q.clientHeight + 1) return q; } return null; };
    const band = (n) => { let b = null; for (let q = n; q && q !== document.body; q = q.parentElement) { const p = getComputedStyle(q).position; if (p === 'sticky' || p === 'absolute') b = q; } return b; };
    const scrolledUnder = (h) => { const sc = scroller(el); const b = h && band(h); if (!sc || !b || b.contains(el)) return false;
      const q = sc.getBoundingClientRect(), br = b.getBoundingClientRect();
      return br.width >= q.width * 0.8 && (Math.abs(br.top - q.top) <= 2 || Math.abs(br.bottom - q.bottom) <= 2); };
    if (hits.every(under) && !hits.every(scrolledUnder)) covered.push((el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 16) + ' under ' + (hit.className && typeof hit.className === 'string' ? hit.tagName + '.' + hit.className.split(' ')[0] : hit.tagName));
  }
  // Largest vertical gap between content blocks inside the first viewport of main.
  const root = document.querySelector('main') || document.body; const rs = [];
  // Every visible text run counts (metric values sit in plain divs), plus controls and media.
  const add = (r) => { if (r.width && r.height && r.top < innerHeight && r.bottom > 0) rs.push([r.top, r.bottom]); };
  for (const el of root.querySelectorAll('button, a, input, textarea, select, img, canvas, [data-state], [role="status"], svg, pre, code')) add(el.getBoundingClientRect());
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (tw.nextNode()) { const t = tw.currentNode; if (!t.textContent.trim() || !t.parentElement || t.parentElement.closest('.sr-only, [aria-hidden="true"]')) continue; const rg = document.createRange(); rg.selectNodeContents(t); add(rg.getBoundingClientRect()); }
  // The top edge of main counts as content, so a blank band before the first block is a gap too.
  rs.sort((a, b) => a[0] - b[0]); let gap = 0, end = Math.max(0, root.getBoundingClientRect().top);
  for (const [t, b] of rs) { if (t > end) gap = Math.max(gap, t - end); end = Math.max(end, b); }
  // Text that runs out of its box sideways (long names, paths, reasons).
  const spill = [];
  for (const el of root.querySelectorAll('*')) { const r = el.getBoundingClientRect(); if (r.width && r.right > innerWidth + 1 && getComputedStyle(el).position !== 'fixed') { let hidden = false; for (let p = el.parentElement; p && p !== root; p = p.parentElement) { const cs = getComputedStyle(p); if (cs.overflowX !== 'visible') { hidden = true; break; } } if (!hidden) spill.push((el.getAttribute('data-testid') || el.tagName) + ' ' + (el.textContent || '').trim().slice(0, 16)); } if (spill.length > 4) break; }
  return { low, n, covered, gap, spill };
};

// ═════════════════════════════ R layout (612) ═════════════════════════════
await group('R', async () => {
  for (let i = 0; i < R_CELLS.length; i++) {
    if (!inShard(i) || !picked(R_CELLS[i][0])) continue;
    const [e, w, th] = R_CELLS[i]; const [name, route, kind] = e;
    const s = await open(route, { width: w, theme: th, wait: waitFor(e), login: kind !== 'login' });
    let pass = false; let why = '';
    try {
      const ov = await overflow(s.page);
      const m = await s.page.evaluate(LAYOUT);
      const blank = m.gap > 900 / 3;
      pass = ov <= 1 && s.state.errors.length === 0 && m.covered.length === 0 && m.low.length === 0 && m.n > 3 && !blank;
      why = `${ov}px · ${s.state.errors.length} errors${s.state.errors[0] ? ' (' + s.state.errors[0].slice(0, 60) + ')' : ''} · covered: ${m.covered.slice(0, 3).join(' | ')} · low: ${m.low.slice(0, 3).join(' | ')} · gap ${Math.round(m.gap)}px (${m.n} texts)`;
      if ([1440, 1024, 760, 390].includes(w)) await shot(s.page, `${name}-${w}-${th}.png`);
    } catch (err) { why = first(err); }
    ok(`R ${name} @${w} ${th}: no overflow, no page error, nothing covered, contrast, no blank gap`, pass, why);
    await s.ctx.close();
  }
});

// ═════════════════════════════ S states (1,080) ═════════════════════════════
await group('S', async () => {
  const LOADING = '[data-state="loading"], [data-read="loading"], [role="status"], .animate-pulse, .motion-safe\\:animate-pulse';
  const SLOW = /仍在读取|较慢|响应慢|还在读取|仍在等待/;
  for (let i = 0; i < S_CELLS.length; i++) {
    if (!inShard(i) || !picked(S_CELLS[i][0])) continue;
    const [e, stt, w, th] = S_CELLS[i]; const [name, route, kind] = e;
    const label = `S ${name} ${stt} @${w} ${th}: says what happened and what to do next`;
    const reason = stt === 'stale' && NOT_APPLICABLE[name];
    if (reason) { na.push(label); console.log(`n/a  ${label} — ${reason}`); continue; }
    const mode = stt === 'loading' ? 'delay' : stt;
    const s = await open(route, { width: w, theme: th, mode, wait: stt === 'loading' ? 300 : stt === 'slow' ? 2600 : waitFor(e) + 600, login: kind !== 'login', deep: DEEP_EMPTY.has(name) });
    let pass = true; const why = [];
    try {
      if (stt === 'loading') {
        if (!(await count(s.page, LOADING))) { pass = false; why.push('no loading placeholder at 300 ms'); }
        await wait(s.page, 2400);
      }
      if (stt === 'stale') {
        const before = (await text(s.page, 'main')).length;
        s.state.failing = true;
        const btn = s.page.locator('main').getByRole('button', { name: /^(刷新|重新读取)/ }).first();
        if (await btn.count()) await btn.click({ timeout: LIMIT.act }).catch((err) => { pass = false; why.push('refresh not clickable: ' + first(err)); });
        else await wait(s.page, 11000); // no refresh control: the page's own polling (10 s at most)
        await wait(s.page, 1800);
        if (!(await count(s.page, '[data-state="stale"]')) && !/最近一次刷新未成功|显示的可能不是最新数据/.test(await text(s.page, 'main'))) { pass = false; why.push('no stale notice'); }
        if ((await text(s.page, 'main')).length < before * 0.5) { pass = false; why.push('the data left the screen'); }
      }
      const m = await text(s.page, 'main');
      if (stt === 'empty' && !(await count(s.page, '[data-state="empty"]')) && !/没有|暂无|尚无|还没有|无数据|为空/.test(m)) { pass = false; why.push('no empty state'); }
      if (stt === 'empty' && (await count(s.page, '[data-state="error"], [data-state="permission"]'))) { pass = false; why.push('empty data shown as an error'); }
      if (stt === 'error') {
        if (!/未读取|没有读到|没有成功|失败|无法读取|未能读取|未能加载|未加载/.test(m)) { pass = false; why.push('no failure description'); }
        if (!RETRY.test(m)) { pass = false; why.push('no retry'); }
      }
      if (stt === 'forbidden') {
        if (!/无权限|没有访问权限|没有查看|不能读取|没有权限/.test(m)) { pass = false; why.push('no permission description'); }
        if (RETRY.test(m)) { pass = false; why.push(`retry wording on 403: ${m.match(RETRY)[0]}`); }
      }
      if (stt === 'slow') {
        if (!(await count(s.page, LOADING))) { pass = false; why.push('no loading placeholder while unanswered'); }
        if (!(await count(s.page, '[data-slow], [data-slow-global]')) && !SLOW.test(m)) { pass = false; why.push('no slow note after 2 s'); }
      }
      if (['error', 'forbidden'].includes(stt) && (await count(s.page, '[data-state="empty"]'))) { pass = false; why.push('a failed or refused read shown as empty'); }
      const unread = await s.page.$$eval('[data-read]', (els) => els.filter((x) => !['value', 'stale'].includes(x.getAttribute('data-read'))).map((x) => x.textContent.replace(/\s+/g, ' ')));
      if (['error', 'forbidden', 'stale', 'slow'].includes(stt) && unread.some((t) => /(^|[^\d.])0([^\d.]|$)/.test(t))) { pass = false; why.push('a 0 from data that was not read: ' + unread.slice(0, 3).join(' | ')); }
      if (await count(s.page, '[data-error-boundary]')) { pass = false; why.push('error boundary'); }
      if (s.state.errors.length) { pass = false; why.push('page error: ' + s.state.errors[0].slice(0, 80)); }
      const lay = await s.page.evaluate(LAYOUT);
      if (lay.gap > 900 / 3) { pass = false; why.push(`blank area ${Math.round(lay.gap)}px`); }
      if ((w === 1440 || w === 390) && th === 'light') await shot(s.page, `state-${name}-${stt}-${w}.png`);
    } catch (err) { pass = false; why.push(first(err)); }
    ok(label, pass, why.join('; '));
    await s.ctx.close();
  }
});

// ═════════════════════════════ K keyboard ═════════════════════════════
// Overlays: [page, trigger selector, what it opens]. Tab bars and tables: [route, selector].
const KEY_OVERLAYS = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures/v3-overlays.json'), 'utf8'));
PLAN.K = PAGES.length * 2 + KEY_OVERLAYS.overlays.length + KEY_OVERLAYS.tabs.length + KEY_OVERLAYS.tables.length;
await group('K', async () => {
  const CONTROLS = () => [...document.querySelectorAll('a[href], button, input, select, textarea, summary, [role="tab"], [tabindex]')]
    .filter((el) => !el.closest('[inert], [aria-hidden="true"], .sr-only') && !el.disabled && el.getAttribute('tabindex') !== '-1' && el.getAttribute('type') !== 'hidden')
    // checkVisibility drops the body of a closed <details>: not rendered, so not a Tab stop until it opens.
    .filter((el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && +cs.opacity > 0 && (!el.checkVisibility || el.checkVisibility()); });
  for (const w of [1440, 390]) for (const [name, route] of PAGES) {
    const s = await open(route, { width: w, wait: 2200 });
    let pass = false; let why = '';
    try {
      // A radio group is one Tab stop (the browser moves inside it with arrow keys), so all its radios share one key.
      const all = await s.page.evaluate((src) => { const f = new Function('return ' + src)(); const els = f(); const groups = new Map(); let n = 0;
        els.forEach((el) => { const g = el.type === 'radio' && el.name ? 'r:' + el.name : null; if (g && groups.has(g)) { el.setAttribute('data-k', groups.get(g)); return; } const k = String(n++); if (g) groups.set(g, k); el.setAttribute('data-k', k); }); return n; }, CONTROLS.toString());
      await s.page.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0); });
      const seen = new Set(); const noRing = []; const hidden = []; const coveredF = [];
      for (let i = 0; i < Math.ceil(all * 1.3) + 10; i++) {
        await s.page.keyboard.press('Tab');
        // Measure after two frames: a list that moves on focus (a pinned stage row giving way) settles first.
        const f = await s.page.evaluate(async () => {
          await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
          const fe = document.activeElement; if (!fe || fe === document.body) return null;
          // A visually hidden input (sr-only file picker) shows its focus on the label that wraps it.
          const el = fe.classList.contains('sr-only') && fe.closest('label') ? fe.closest('label') : fe;
          const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
          const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow && cs.boxShadow !== 'none');
          // Focus not obscured (WCAG 2.4.11): the centre of the focused control must be on top. A tall scroll region whose
          // top corner sits under a sticky stage header is still visibly focused; a button under a bar is not.
          const cx0 = r.left + r.width / 2, cy0 = r.top + Math.min(r.height / 2, Math.max(0, innerHeight - r.top) / 2);
          const h0 = cx0 >= 0 && cy0 >= 0 && cx0 < innerWidth && cy0 < innerHeight ? document.elementFromPoint(cx0, cy0) : null;
          const cov = !!h0 && !el.contains(h0) && !h0.contains(el);
          return { k: fe.getAttribute('data-k'), name: (fe.getAttribute('aria-label') || el.textContent || fe.tagName).trim().slice(0, 20), ring, vis: r.width > 0 && r.height > 0, cov };
        });
        if (!f) continue;
        if (f.k != null) { if (seen.has(f.k)) break; seen.add(f.k); }
        if (!f.ring) noRing.push(f.name);
        if (!f.vis) hidden.push(f.name);
        if (f.cov) coveredF.push(f.name);
        if (await s.page.evaluate(() => !!document.querySelector('[aria-modal="true"]'))) break;
      }
      const missed = await s.page.evaluate((ids) => [...document.querySelectorAll('[data-k]')].filter((el) => !ids.includes(el.getAttribute('data-k'))).filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; }).map((el) => (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 20)), [...seen]);
      pass = all > 0 && missed.length === 0 && noRing.length === 0 && coveredF.length === 0;
      why = `${seen.size}/${all} reached · missed: ${missed.slice(0, 4).join(' | ')} · no ring: ${noRing.slice(0, 3).join(' | ')} · covered: ${coveredF.slice(0, 3).join(' | ')}`;
    } catch (err) { why = first(err); }
    ok(`K ${name} @${w}: Tab reaches every control with a visible, uncovered ring`, pass, why);
    await s.ctx.close();
  }
  const OVERLAY = '[aria-modal="true"], [role="dialog"], [role="menu"], [role="listbox"]';
  const tagOpen = (page) => page.evaluate((sel) => { document.querySelectorAll(sel).forEach((el) => el.setAttribute('data-k-pre', '1')); }, OVERLAY);
  const fresh = (page) => page.evaluate((sel) => { const box = [...document.querySelectorAll(sel)].find((el) => !el.hasAttribute('data-k-pre') && el.getBoundingClientRect().width > 0); if (!box) return null; box.setAttribute('data-k-open', '1'); return { modal: box.getAttribute('aria-modal') === 'true', role: box.getAttribute('role'), inside: box.contains(document.activeElement) }; }, OVERLAY);
  for (const o of KEY_OVERLAYS.overlays) {
    const s = await open(o.route, { width: o.width || 1440, wait: 2200 });
    let pass = false; let why = '';
    try {
      await tagOpen(s.page);
      await s.page.locator(o.trigger).first().focus({ timeout: LIMIT.act });
      const tid = await s.page.evaluate(() => { const el = document.activeElement; el.setAttribute('data-k-trigger', '1'); return (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 16); });
      await s.page.keyboard.press('Enter'); await wait(s.page, 600);
      const box = o.opens ? await s.page.evaluate((sel) => { const el = document.querySelector(sel); if (!el) return null; el.setAttribute('data-k-open', '1'); return { modal: el.getAttribute('aria-modal') === 'true', role: el.getAttribute('role') || sel, inside: el.contains(document.activeElement) }; }, o.opens) : await fresh(s.page);
      const inBox = () => s.page.evaluate(() => !!document.querySelector('[data-k-open]')?.contains(document.activeElement));
      let trapped = true;
      if (box?.modal) { for (let i = 0; i < 25; i++) { await s.page.keyboard.press('Tab'); if (!(await inBox())) { trapped = false; break; } } }
      await s.page.keyboard.press('Escape'); await wait(s.page, 600);
      const closed = await s.page.evaluate(() => { const el = document.querySelector('[data-k-open]'); return !el || el.getBoundingClientRect().width === 0; });
      const back = await s.page.evaluate(() => document.activeElement?.getAttribute('data-k-trigger') === '1');
      pass = !!box && box.inside && trapped && closed && back;
      why = `${box ? `${box.role}${box.modal ? ' modal' : ''}` : 'nothing opened'} · focus inside ${box?.inside} · Tab kept inside ${box?.modal ? trapped : 'n/a (not modal)'} · closed ${closed} · back on trigger ${back} (${tid})`;
    } catch (err) { why = first(err); }
    ok(`K overlay ${o.name}: focus moves in (dialogs keep Tab inside), Escape returns to the trigger`, pass, why);
    await s.ctx.close();
  }
  for (const t of KEY_OVERLAYS.tabs) {
    const s = await open(t.route, { width: 1440, wait: 2200 });
    let pass = false; let why = '';
    try {
      const tabs = s.page.locator(`${t.list} [role="tab"]`);
      const n = await tabs.count();
      await tabs.first().focus();
      const sel = () => s.page.evaluate(() => document.activeElement?.textContent?.trim());
      const a = await sel(); await s.page.keyboard.press('ArrowRight'); await wait(s.page, 300); const b = await sel();
      await s.page.keyboard.press('End'); await wait(s.page, 300); const c = await sel();
      await s.page.keyboard.press('Home'); await wait(s.page, 300); const d = await sel();
      await s.page.keyboard.press('ArrowLeft'); await wait(s.page, 300); const e2 = await sel();
      const last = (await tabs.nth(n - 1).textContent()).trim();
      pass = n > 1 && a !== b && c === last && d === a && e2 === last;
      why = `${n} tabs · ${a} → ${b} · End ${c} · Home ${d} · ← ${e2}`;
    } catch (err) { why = first(err); }
    ok(`K tabs ${t.name}: ← → Home End move between tabs`, pass, why);
    await s.ctx.close();
  }
  for (const t of KEY_OVERLAYS.tables) {
    const s = await open(t.route, { width: 1440, wait: 2400 });
    let pass = false; let why = '';
    try {
      const rows = s.page.locator(t.row);
      await rows.first().focus();
      const id = () => s.page.evaluate((a) => document.activeElement?.closest(`[${a}]`)?.getAttribute(a) ?? null, t.attr);
      const a = await id(); await s.page.keyboard.press('ArrowDown'); await wait(s.page, 300); const b = await id();
      await s.page.keyboard.press('ArrowUp'); await wait(s.page, 300); const c = await id();
      const before = await hash(s.page); const dialogs = await count(s.page, '[role="dialog"], [data-detail], [aria-modal="true"]');
      await s.page.keyboard.press('Enter'); await wait(s.page, 900);
      const acted = (await hash(s.page)) !== before || (await count(s.page, '[role="dialog"], [data-detail], [aria-modal="true"]')) > dialogs || (t.opens && (await count(s.page, t.opens)) > 0);
      pass = a && b && a !== b && c === a && acted;
      why = `${a} ↓ ${b} ↑ ${c} · Enter acted ${acted}`;
    } catch (err) { why = first(err); }
    ok(`K table ${t.name}: ↑ ↓ move between rows, Enter opens the row`, pass, why);
    await s.ctx.close();
  }
});

// ═════════════════════════════ A semantics (51) ═════════════════════════════
await group('A', async () => {
  for (const e of ENTRIES) {
    const [name, route, kind] = e;
    const s = await open(route, { wait: waitFor(e), login: kind !== 'login' });
    let pass = false; let why = '';
    try {
      const m = await s.page.evaluate(() => {
        const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !el.closest('[aria-hidden="true"]'); };
        const nameOf = (el) => (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') && document.getElementById(el.getAttribute('aria-labelledby'))?.textContent || el.getAttribute('title') || el.textContent || (el.labels && el.labels[0]?.textContent) || el.getAttribute('placeholder') || el.querySelector('img[alt]')?.getAttribute('alt') || '').trim();
        const imgs = [...document.querySelectorAll('img')].filter(vis).filter((i) => !i.hasAttribute('alt')).map((i) => i.src.split('/').pop().slice(0, 30));
        const nameless = [...document.querySelectorAll('button, a[href], [role="button"], [role="tab"], input:not([type="hidden"]), select, textarea')].filter(vis).filter((el) => !nameOf(el)).map((el) => el.outerHTML.slice(0, 60));
        const badTabs = [...document.querySelectorAll('[role="tab"]')].filter(vis).filter((t) => !t.closest('[role="tablist"]') || !t.hasAttribute('aria-selected')).length;
        const badDialogs = [...document.querySelectorAll('[aria-modal="true"]')].filter((d) => !['dialog', 'alertdialog'].includes(d.getAttribute('role')) || !(d.getAttribute('aria-label') || d.getAttribute('aria-labelledby'))).length;
        return { imgs, nameless, badTabs, badDialogs };
      });
      pass = m.imgs.length === 0 && m.nameless.length === 0 && m.badTabs === 0 && m.badDialogs === 0;
      why = `img without alt: ${m.imgs.slice(0, 3).join(' | ')} · nameless: ${m.nameless.slice(0, 2).join(' | ')} · tabs ${m.badTabs} · dialogs ${m.badDialogs}`;
    } catch (err) { why = first(err); }
    ok(`A ${name}: images have alt, controls have names, tabs and dialogs have roles`, pass, why);
    await s.ctx.close();
  }
});

// ═════════════════════════════ M reduced motion (52) ═════════════════════════════
await group('M', async () => {
  const anims = (page) => page.evaluate(() => document.getAnimations().map((a) => { const t = a.effect?.getTiming?.() || {}; return { name: a.animationName || a.transitionProperty || a.constructor.name, it: t.iterations, d: typeof t.duration === 'number' ? t.duration : 0, live: !!a.effect?.target?.closest?.('.jz-live-dot') || !!a.effect?.target?.classList?.contains('jz-live-dot'), state: a.playState }; }));
  for (const e of ENTRIES) {
    const [name, route, kind] = e;
    const s = await open(route, { wait: 400, motion: 'reduce', login: kind !== 'login' });
    let pass = false; let why = '';
    try {
      const seen = [];
      for (let i = 0; i < 6; i++) { seen.push(...(await anims(s.page))); await wait(s.page, 300); }
      const bad = seen.filter((a) => a.state !== 'finished' && (a.it === Infinity || a.d > 0.01 || a.live));
      pass = bad.length === 0 && s.state.errors.length === 0;
      why = `${seen.length} animations seen · running too long: ${[...new Set(bad.map((a) => `${a.name} ${a.d}ms×${a.it}`))].slice(0, 4).join(' | ')}`;
    } catch (err) { why = first(err); }
    ok(`M ${name}: with reduced motion nothing loops or moves longer than 0.01 ms`, pass, why);
    await s.ctx.close();
  }
  {
    const s = await open('/projects/1/sessions/41', { wait: 2600 });
    const a = await anims(s.page);
    const pulse = a.some((x) => x.live && x.it === Infinity);
    ok('M control: without the setting the run strip pulse does loop (the check can see animations)', pulse, `${a.length} animations · live dot ${pulse}`);
    await s.ctx.close();
  }
});

// ═════════════════════════════ T tables / cards ═════════════════════════════
const TABLES = KEY_OVERLAYS.tableLayouts;
PLAN.T = TABLES.length * 2;
await group('T', async () => {
  // The block that holds one table: a DataTable box (data-table-layout = table | cards) or a plain <table>, which
  // counts as layout "table" wherever it is shown.
  const boxOf = ([label, sel]) => {
    const el = sel ? document.querySelector(sel) : [...document.querySelectorAll(`[aria-label="${label}"]`)].find((x) => x.closest('[data-table-layout]') || x.tagName === 'TABLE');
    if (!el) return null;
    const box = el.closest('[data-table-layout]');
    if (box) return box;
    if (el.tagName === 'TABLE' && !el.hasAttribute('data-table-layout')) el.setAttribute('data-table-layout', 'table');
    return el;
  };
  for (const t of TABLES) {
    // Tables whose shared fixture has no rows get rows from this check only (route override, fixtures untouched).
    const tover = t.fill ? (m, u) => (m === 'GET' && t.fill[u.pathname] ? t.fill[u.pathname] : undefined) : null;
    const a = await open(t.route, { width: 1024, wait: 2400, over: tover });
    const wide = await a.page.evaluate(([label, src, sel]) => { const box = new Function('return ' + src)()([label, sel]); if (!box) return null; const row = box.querySelector('tbody tr'); return { layout: box.getAttribute('data-table-layout'), cells: row ? [...row.querySelectorAll('td')].map((td) => td.innerText.replace(/\s+/g, ' ').trim()).filter((x) => x && x.length < 60 && !/^(更多|操作)$/.test(x)) : [] }; }, [t.label, boxOf.toString(), t.sel]);
    await a.ctx.close();
    let why1024 = JSON.stringify(wide)?.slice(0, 140); let fine = !!wide && wide.layout === 'table';
    if (wide && wide.layout === 'cards') {
      // DataTable shows cards when its container is narrower than the table needs; then the same table must be a table at 1440.
      const c = await open(t.route, { width: 1440, wait: 2400, over: tover });
      const w2 = await c.page.evaluate(([label, src, sel]) => { const box = new Function('return ' + src)()([label, sel]); if (!box) return null; const row = box.querySelector('tbody tr'); return { layout: box.getAttribute('data-table-layout'), cells: row ? [...row.querySelectorAll('td')].map((td) => td.innerText.replace(/\s+/g, ' ').trim()).filter((x) => x && x.length < 60 && !/^(更多|操作)$/.test(x)) : [] }; }, [t.label, boxOf.toString(), t.sel]);
      const at1440 = w2?.layout ?? null; wide.cells = w2?.cells || [];
      fine = at1440 === 'table'; why1024 = `cards at 1024 (container narrower than the table), ${at1440} at 1440`;
      await c.ctx.close();
    }
    ok(`T ${t.name} @1024: a table, or cards only because its container is too narrow`, fine, why1024);
    const b = await open(t.route, { width: 760, wait: 2400, over: tover });
    // A print table (the report findings) keeps its <table> for paper and stacks each row on narrow screens:
    // there "cards" means every visible row is laid out as a block or grid, not as a table row.
    const narrow = await b.page.evaluate(([label, src, sel, stacked]) => { const box = new Function('return ' + src)()([label, sel]); if (!box) return null;
      const rows = [...box.querySelectorAll('tbody tr')].filter((r) => getComputedStyle(r).display !== 'none');
      const isStacked = stacked && rows.length > 0 && rows.every((r) => getComputedStyle(r).display !== 'table-row');
      // innerText of a box that is not rendered falls back to its source text, so the box must also be on screen.
      const shown = box.getClientRects().length > 0 && box.getBoundingClientRect().height > 0;
      return { layout: isStacked ? 'cards' : box.getAttribute('data-table-layout'), table: isStacked ? false : !!box.querySelector('table'), shown, text: shown ? box.innerText.replace(/\s+/g, ' ') : '' }; }, [t.label, boxOf.toString(), t.sel, !!t.stacked]);
    const lost = (wide?.cells || []).flatMap((c) => c.split(' ')).filter((c) => c && !narrow?.text.includes(c));
    ok(`T ${t.name} @760: record cards with the same values`, !!narrow && narrow.shown && narrow.layout === 'cards' && !narrow.table && lost.length === 0, `${narrow?.layout}${narrow && !narrow.shown ? ' (not shown)' : ''} · lost: ${lost.slice(0, 3).join(' | ')}`);
    await b.ctx.close();
  }
});

// ═════════════════════════════ L long text and images (28) ═════════════════════════════
await group('L', async () => {
  const LONG = 'very-long-name-' + 'x'.repeat(60) + '/' + 'path/segment/'.repeat(8) + '失败原因很长很长很长的说明'.repeat(4);
  const KEYS = /^(name|title|app_name|package|package_name|label|path|file|filename|reason|error|message|detail|summary|objective|note|description|apk|apk_name|progress|target)$/;
  const longify = (v, k = '') => { if (Array.isArray(v)) return v.map((x) => longify(x)); if (v && typeof v === 'object') { const o = {}; for (const [kk, vv] of Object.entries(v)) o[kk] = longify(vv, kk); return o; } return typeof v === 'string' && KEYS.test(k) && v.length > 0 ? (v + ' ' + LONG).slice(0, 220) : v; };
  const over = (m, u) => { if (m !== 'GET' || u.pathname === '/api/me') return undefined; const b = fixture(m, u); return typeof b === 'string' || b == null ? undefined : longify(b); };
  for (const w of [1440, 390]) for (const [name, route] of PAGES) {
    const s = await open(route, { width: w, wait: 2400, over });
    let pass = false; let why = '';
    try {
      const ov = await overflow(s.page);
      const m = await s.page.evaluate(LAYOUT);
      const imgs = await s.page.evaluate(() => [...document.querySelectorAll('main img')].filter((i) => { const r = i.getBoundingClientRect(); const p = i.parentElement.getBoundingClientRect(); return r.width > p.width + 1; }).length);
      pass = ov <= 1 && m.spill.length === 0 && m.covered.length === 0 && imgs === 0 && s.state.errors.length === 0;
      why = `${ov}px · spill: ${m.spill.slice(0, 3).join(' | ')} · covered: ${m.covered.slice(0, 3).join(' | ')} · wide images ${imgs} · ${s.state.errors.length} errors`;
      if (w === 390) await shot(s.page, `long-${name}-${w}.png`);
    } catch (err) { why = first(err); }
    ok(`L ${name} @${w}: long names, paths and reasons stay inside their boxes`, pass, why);
    await s.ctx.close();
  }
});

// ═════════════════════════════ P performance and bundle ═════════════════════════════
const CHART_PAGES = new Set(KEY_OVERLAYS.chartPages);
PLAN.P = 2 + PAGES.length * 2 + 6 + 4 + 3; // + evidence and Agent rail virtualisation (E4), + scroll height with a kept row (3)
await group('P', async () => {
  const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  const eager = [...html.matchAll(/assets\/([^"]+\.js)/g)].map((m) => m[1]);
  const size = (f) => fs.statSync(path.join(dist, 'assets', f)).size;
  const gz = (f) => Number(execFileSync('sh', ['-c', `gzip -9c "${path.join(dist, 'assets', f)}" | wc -c`]).toString().trim());
  const main = eager.find((f) => /^index-/.test(f));
  ok('P main bundle ≤ 350 kB', main && size(main) <= 350000, `${main}: ${size(main)} B (gzip ${gz(main)})`);
  const total = eager.reduce((s, f) => s + size(f), 0);
  ok('P first-load JS ≤ 450 kB (E2)', total <= 450000, eager.map((f) => `${f} ${size(f)}`).join(' + ') + ` = ${total} B (gzip ${eager.reduce((s, f) => s + gz(f), 0)})`);
  for (const [name, route] of PAGES) {
    const s = await open(route, { wait: 2600 });
    const lazy = s.state.js.filter((f) => !eager.includes(f));
    ok(`P ${name}: its own lazy chunk loads`, lazy.length > 0, lazy.slice(0, 4).join(' | '));
    const ec = s.state.js.some((f) => /^echarts-/.test(f));
    ok(`P ${name}: ECharts ${CHART_PAGES.has(name) ? 'only where a chart is drawn' : 'not loaded'}`, CHART_PAGES.has(name) ? true : !ec, `echarts ${ec}`);
    await s.ctx.close();
  }
  // With a row kept rendered far from the window (the focused row or the current session), scrolling back to the top
  // must show the first rows and keep the list's full scroll height (a missing gap collapses the scroll area).
  const keepHeight = (page, rowSel, attr) => page.evaluate(async ([rowSel, attr]) => {
    const row = document.querySelector(rowSel); let sc = null;
    for (let q = row?.parentElement; q; q = q.parentElement) { const o = getComputedStyle(q).overflowY; if ((o === 'auto' || o === 'scroll') && q.scrollHeight > q.clientHeight + 1) { sc = q; break; } }
    sc = sc || document.scrollingElement; const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const h0 = sc.scrollHeight; sc.scrollTop = 0; await frame(); await new Promise((r) => setTimeout(r, 300)); sc.scrollTop = 0; await frame();
    return { h0, h1: sc.scrollHeight, top: sc.scrollTop, first: document.querySelector(rowSel)?.getAttribute(attr) ?? null };
  }, [rowSel, attr]);
  // Task list virtualisation: 2,000 tasks, 200 per page.
  const many = Array.from({ length: 2000 }, (_, i) => ({ ...fixture('GET', new URL('http://x/api/tasks?limit=2000'))[i % 3], id: 10000 + i, status: 'done', apk_name: `app-${i}.apk` }));
  const over = (m, u) => (m === 'GET' && u.pathname === '/api/tasks' ? many : undefined);
  const s = await open('/tasks', { wait: 2600, over });
  const rows = () => s.page.locator('table[aria-label="任务列表"] tbody tr[data-task-row]').count();
  const r20 = await rows();
  ok('P tasks: 20 per page renders 20 rows as before', r20 === 20, `${r20} rows`);
  await s.page.locator('select[aria-label="每页条数"]').first().selectOption('200').catch(() => {});
  await wait(s.page, 1200);
  const r200 = await rows();
  ok('P tasks: 200 per page keeps ≤ 60 rows in the DOM', r200 > 0 && r200 <= 60, `${r200} rows`);
  // Scroll whatever actually scrolls the table (the page body element), to its end.
  await s.page.evaluate(() => { const t = document.querySelector('table[aria-label="任务列表"]'); let sc = null;
    for (let p = t?.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowY; if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight) { sc = p; break; } }
    sc = sc || document.scrollingElement; sc.scrollTop = sc.scrollHeight; });
  await wait(s.page, 400);
  await s.page.evaluate(() => { const t = document.querySelector('table[aria-label="任务列表"]'); for (let p = t?.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowY; if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight) { p.scrollTop = p.scrollHeight; return; } } });
  await wait(s.page, 800);
  const lastSeen = await s.page.evaluate(() => [...document.querySelectorAll('tr[data-task-row]')].map((r) => r.getAttribute('data-task-row')));
  ok('P tasks: scrolling to the end shows row 200 of the page', lastSeen.includes(String(10000 + 199)), lastSeen.slice(-3).join(' | '));
  await s.page.evaluate(() => window.scrollTo(0, 0));
  await s.page.locator('tr[data-task-row]').first().focus().catch(() => {});
  let lost = false; let at = null;
  for (let i = 0; i < 199; i++) { await s.page.keyboard.press('ArrowDown'); at = await s.page.evaluate(() => document.activeElement?.closest('tr[data-task-row]')?.getAttribute('data-task-row') ?? null); if (!at) { lost = true; break; } }
  ok('P tasks: ↓ walks rows 1 → 200 across the render edge without losing focus', !lost && at === String(10000 + 199), `ended on ${at}`);
  const tk = await keepHeight(s.page, 'tr[data-task-row]', 'data-task-row');
  ok('P tasks: with row 200 focused, scrolling back up shows row 1 and keeps the scroll height', tk.first === '10000' && tk.h1 >= tk.h0 * 0.98, `first ${tk.first} · height ${tk.h0} → ${tk.h1}`);
  await s.page.locator('[data-sel-all]').first().check().catch(() => {});
  await wait(s.page, 500);
  const picked = await s.page.evaluate(() => (document.body.innerText.match(/已选\s*(\d+)/)?.[1] || ''));
  ok('P tasks: select-all still picks this page’s 200 tasks', picked === '200', `selected ${picked}`);
  await s.ctx.close();
  const d = await open(`/tasks?focus=${10000 + 150}`, { wait: 3000, over });
  const focusRow = await d.page.evaluate(() => document.activeElement?.closest('tr[data-task-row]')?.getAttribute('data-task-row') ?? document.querySelector('tr[data-task-row][data-focused], tr[data-task-row][aria-current]')?.getAttribute('data-task-row') ?? null);
  ok('P tasks: a ?focus= deep link lands on its row with 200 per page', focusRow === String(10000 + 150), `focus ${focusRow}`);
  await d.ctx.close();

  // The two lists virtualised after the long-list inventory (E4): evidence and the Agent session rail, 2000 records.
  const ov = fixture('GET', new URL('http://x/api/v2/overview'));
  const conf = Array.from({ length: 2000 }, (_, i) => ({ ...ov.confirmed[i % ov.confirmed.length], hypothesis_id: `hyp-v-${i}`, finding_id: `F-${5000 + i}` }));
  const e = await open('/evidence', { wait: 2600, over: (m, u) => (m === 'GET' && u.pathname === '/api/v2/overview' ? { ...ov, confirmed_total: 2000, confirmed: conf } : undefined) });
  const eRows = await count(e.page, '[data-discovery-row]');
  ok('P evidence: 2000 confirmed results keep ≤ 60 rows in the DOM', eRows > 0 && eRows <= 60, `${eRows} rows`);
  await e.page.locator('[data-discovery-row="hyp-v-0"]').focus().catch(() => {});
  for (let i = 0; i < 150; i++) await e.page.keyboard.press('ArrowDown');
  await wait(e.page, 300);
  const eAt = await e.page.evaluate(() => document.activeElement?.getAttribute('data-discovery-row') || document.activeElement?.tagName);
  ok('P evidence: ↓ walks 150 rows across the render edge without losing focus', eAt === 'hyp-v-150', `ended on ${eAt}`);
  const ek = await keepHeight(e.page, '[data-discovery-row]', 'data-discovery-row');
  ok('P evidence: with row 150 focused, scrolling back up shows row 1 and keeps the scroll height', ek.first === 'hyp-v-0' && ek.h1 >= ek.h0 * 0.98, `first ${ek.first} · height ${ek.h0} → ${ek.h1}`);
  await e.ctx.close();
  const ag = fixture('GET', new URL('http://x/api/agent/sessions'));
  const many2 = Array.from({ length: 2000 }, (_, i) => ({ ...ag[ag.length - 1], id: `v${i}`, title: `会话 ${i}`, updated_at: ag[ag.length - 1].updated_at - i * 60 }));
  const a = await open('/agent', { wait: 2600, over: (m, u) => (m === 'GET' && u.pathname === '/api/agent/sessions' ? many2 : undefined) });
  const aRows = await count(a.page, '[data-agent-session-item]');
  ok('P agent rail: 2000 sessions keep ≤ 60 session rows in the DOM', aRows > 0 && aRows <= 60, `${aRows} rows`);
  const ah0 = await a.page.evaluate(() => document.querySelector('[data-agent-sidebar]')?.scrollHeight ?? 0);
  await a.page.evaluate(() => { const r = document.querySelector('[data-agent-sidebar]'); if (r) r.scrollTop = r.scrollHeight; });
  await wait(a.page, 500);
  await a.page.evaluate(() => { const r = document.querySelector('[data-agent-sidebar]'); if (r) r.scrollTop = r.scrollHeight; });
  await wait(a.page, 500);
  const ah1 = await a.page.evaluate(() => document.querySelector('[data-agent-sidebar]')?.scrollHeight ?? 0);
  ok('P agent rail: with the current session kept rendered at the top, the rail keeps its scroll height at the end', ah1 >= ah0 * 0.98, `height ${ah0} → ${ah1}`);
  // Agent rail rework (cz, 2026-12-02): the rail pages its sessions (20 / 50 per page) instead of virtualising them, so
  // the last session is reached by jumping to the last page, not by scrolling. Same count, same meaning: the last is reachable.
  await a.page.fill('[data-agent-page-input]', '100').catch(() => {}); await a.page.press('[data-agent-page-input]', 'Enter').catch(() => {});
  await wait(a.page, 400);
  const aLast = await a.page.evaluate(() => [...document.querySelectorAll('[data-agent-session-item]')].map((x) => x.getAttribute('data-agent-session-item')));
  ok('P agent rail: jumping to the last page shows the last session', aLast.includes('v1999'), aLast.slice(-3).join(' | '));
  await a.ctx.close();
});

// ═════════════════════════════ PR print (4) ═════════════════════════════
await group('PR', async () => {
  for (const r of ['/reports?taskId=100', '/projects/1/sessions/41?view=report']) {
    const docs = [];
    for (const w of [390, 1440]) {
      const s = await open(r, { width: w, wait: 2600 });
      const file = path.join(out || '/tmp', `print-${w}-${r.replace(/\W+/g, '_')}.pdf`);
      await s.page.emulateMedia({ media: 'print' });
      await s.page.pdf({ path: file, format: 'A4' }).catch(() => {});
      let txt = ''; let pages = 0;
      try { txt = execFileSync('pdftotext', ['-layout', file, '-']).toString(); pages = Number(execFileSync('sh', ['-c', `pdfinfo "${file}" | awk '/^Pages/ {print $2}'`]).toString().trim()); } catch {}
      // The two prints are made seconds apart: a clock time (生成于 14:09:53) is the only thing allowed to differ.
      docs.push({ w, pages, txt: txt.replace(/\s+/g, ' ').replace(/\b\d{1,2}:\d{2}:\d{2}\b/g, 'hh:mm:ss').trim() });
      await s.ctx.close();
    }
    const [a, b] = docs;
    ok(`PR ${r} printed from 390 px: a document, not the narrow screen layout`, a.txt.length > 200 && a.pages > 0, `${a.pages} pages, ${a.txt.length} chars`);
    ok(`PR ${r} the 390 and 1440 prints are the same document`, a.pages === b.pages && a.txt === b.txt, `${a.pages} vs ${b.pages} pages, text ${a.txt === b.txt ? 'same' : 'differs'}`);
  }
});

// ═════════════════════════════ Q requests (65) ═════════════════════════════
await group('Q', async () => {
  for (const e of ENTRIES) {
    const [name, route, kind] = e;
    const a = await open(route, { wait: 2600, login: kind !== 'login' }); const now = reqSet(a.state); await a.ctx.close();
    const b = await open(route, { wait: 2600, root: baseline, login: kind !== 'login' }); const was = reqSet(b.state); await b.ctx.close();
    ok(`Q ${name}: first load sends the same requests as ae1d954`, same(now, was), same(now, was) ? `${now.length} requests` : `now: ${now.filter((x) => !was.includes(x)).join(' | ')} · only ae1d954: ${was.filter((x) => !now.includes(x)).join(' | ')}`);
  }
  for (const [name, route] of PAGES) {
    const tally = (st) => { const c = {}; for (const k of st.reqs) c[k] = (c[k] || 0) + 1; return Object.entries(c).filter(([, n]) => n > 1).map(([k, n]) => `${k}×${n}`).sort(); };
    const a = await open(route, { wait: 21000 }); const now = tally(a.state); await a.ctx.close();
    const b = await open(route, { wait: 21000, root: baseline }); const was = tally(b.state); await b.ctx.close();
    const strip = (xs) => xs.map((x) => x.replace(/×\d+$/, '')).sort();
    ok(`Q ${name}: polling over 21 s repeats the same requests as ae1d954`, same(strip(now), strip(was)), `now: ${now.join(' | ')} · ae1d954: ${was.join(' | ')}`);
  }
});

await browser.close();
const bad = summary();
process.exit(bad ? 1 : 0);
