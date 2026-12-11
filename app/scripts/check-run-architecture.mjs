#!/usr/bin/env node
// Dev-only acceptance for the run workbench architecture (docs/run-workbench-architecture.md, M0–M6), on fixtures.
// M0 adds this check and its fixtures only; on the code baseline (e2b15d3) most groups fail by design. The failures
// recorded in scripts/fixtures/run-architecture-baseline.json are that baseline, not a regression.
//
// Every check names the step that is meant to make it pass ([M1] … [M4]); [M0] checks pass on the baseline already
// and must keep passing. Groups (totals are fixed in PLAN):
//   RS  state words     the RunHeader states the word of each of the seven run states                    [M1]
//   RP  projection      empty status + 7/7 is completed (推断), never 未开始; a phase with an error step is never a
//                       green done; failed phase red and later phases 未执行; paused / interrupted current phase;
//                       stopped → 已中断 (已手动停止); completed shows no 未开始 phase                         [M1]
//   RG  login           waiting_login: one primary 已登录，继续 → one POST login_done, the status is read again;
//                       404: no retry, status read again, 已中断 + 继续, and only that calls autopilot/resume [M2]
//   RA  architecture    per state: the seven regions exist, one run-control button and it is the header's,
//                       one phase timeline, the focus panel of that state; approve/deny only in the
//                       ApprovalPanel; every region keeps its place across the seven states             [M2/M3/M4]
//   RD  data            status read failed: no state word, primary off with a reason; approvals unread: — and a
//                       reason, never 0; findings unread: no count; all 403: 无权限 and no retry; completion
//                       summary says 本页未读取 for what the run page does not read                      [M0/M2/M4]
//   RW  widths          7 states × 1440/1280/1024/760/390 × light/dark: no horizontal overflow           [M0]
//                       inspector docked from 1440, drawer at 1280 (decision 3)                         [M3]
//   RK  keyboard        header order back → 待处理 → primary → more → inspector; regions in the order of
//                       design §7.3; every focused control shows a focus indicator                       [M2/M3]
//   RQ  requests        first-load request set of each ?view= equals the recorded baseline; storage keys
//                       unchanged; login_done never part of a first load                                [M0]
//
// Region contract (what M2–M4 render; the fallbacks in brackets are the e2b15d3 markup the M1 checks read):
//   RunHeader [data-run-header] ([data-wb-header]) · state [data-run-state="<state>"] with the word as text,
//   data-run-source="derived" and a title naming the evidence when inferred ([data-wb-readout="status"])
//   · primary [data-run-primary] ([data-wb-primary]) · PhaseTimeline [data-phase-timeline] with
//   [data-phase="<id>"][data-phase-state] ([data-strip-stage], [data-stage-head], [data-wb-stage])
//   · StatusBand [data-status-band] · focus panel [data-focus-panel="idle|current-step|login-wait|completion|failure"]
//   · DecisionStream [data-decision-stream] · composer [data-composer] · Inspector #wb-inspector
//   · ApprovalPanel [data-approval-panel].
//
// Rules: every wait has a limit; a missing precondition fails, it is never skipped; nothing is clicked that the
// design does not expect (a wrong primary label fails without being clicked).
// Needs a build of the code under test on --base (default http://localhost:4173/v2/).
// Usage: node scripts/check-run-architecture.mjs [--only RS,RP,...] [--out dir] [--base url]
//        [--against scripts/fixtures/run-architecture-baseline.json]  report changes against a recorded result
//        [--write-baseline file]  write the failing check names of this run
//        [--record-requests]      write scripts/fixtures/run-requests-baseline.json from this build (RQ then passes)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolve as fixture } from './fixtures/api.mjs';
import { ALL, STATES, STATE_IDS, PROBLEMS, EXTRA, RUN_SID, sourceOf } from './fixtures/run-states.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const flag = (k) => process.argv.includes('--' + k);
const base = arg('base', 'http://localhost:4173/v2/');
const out = arg('out', '');
const against = arg('against', '');
const writeBaseline = arg('write-baseline', '');
const only = arg('only', '').split(',').filter(Boolean);
const want = (g) => !only.length || only.includes(g);
const REQ_FILE = path.join(here, 'fixtures', 'run-requests-baseline.json');
if (out) fs.mkdirSync(out, { recursive: true });

const WIDTHS = [1440, 1280, 1024, 760, 390];
const VIEWS = ['stream', 'stream&tab=trajectory', 'overview', 'findings', 'graph', 'facts', 'structure', 'credentials', 'coverage', 'artifacts', 'report', 'engine', 'engine&engagement=7'];
const PLAN = { RS: 7, RP: 8, RG: 8, RA: 36, RD: 5, RW: WIDTHS.length * 2 * 7 + 2, RK: 3, RQ: VIEWS.length + 2 };
const LIMIT = { nav: 20000, act: 6000, settle: 2500, group: 20 * 60 * 1000 };
const ROUTE = `/projects/1/sessions/${RUN_SID}`;
const WORDS = ['未开始', '运行中', '等待登录', '已暂停', '已中断', '已完成', '失败'];
const RUN_CONTROLS = ['启动', '启动评估', '暂停', '继续', '继续运行', '重新运行', '重试', '已登录，继续', '停止', '停止任务'];
const REGIONS = { header: '[data-run-header]', timeline: '[data-phase-timeline]', statusBand: '[data-status-band]', focus: '[data-focus-panel]', stream: '[data-decision-stream]', composer: '[data-composer]', inspector: '#wb-inspector' };
const MILESTONE = {
  RS: 'M1', RP: 'M1', RG: 'M2', RA1: 'M3', RA2: 'M2', RA3: 'M3', RA4: 'M3/M4', RA5: 'M2', RA6: 'M3', RD1: 'M2', RD2: 'M0', RD3: 'M0', RD4: 'M0', RD5: 'M4', RW: 'M0', RWI: 'M3', RK1: 'M2', RK2: 'M3', RK3: 'M0', RQ: 'M0',
};

const results = [];
const groupOf = (name) => (name.match(/^[A-Z]+/) || ['?'])[0];
const first = (e) => String(e?.message || e).split('\n')[0].slice(0, 200);
const ok = (name, tag, pass, detail = '') => {
  results.push({ name, tag, pass: !!pass, detail: String(detail ?? '') });
  console.log(`${pass ? 'ok  ' : 'FAIL'} [${tag}] ${name}${detail ? ' — ' + detail : ''}`);
};
const browser = await chromium.launch();
const live = new Set();

/** Opens the workbench of RUN_SID with a scenario answering its reads and run writes. */
async function open(scnId, { view = 'stream', width = 1440, height = 900, theme = 'light', inspector = false, settle = LIMIT.settle } = {}) {
  const scn = scnId ? ALL[scnId] : null;
  if (scnId && !scn) throw new Error(`no scenario ${scnId}`);
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, colorScheme: theme, reducedMotion: 'reduce' });
  live.add(ctx);
  await ctx.addInitScript(([t, insp]) => {
    try {
      localStorage.setItem('apksec-theme', t); localStorage.setItem('token', 'fixture-token');
      // The inspector's own remembered state (existing key, user "demo" of the fixtures): open on 审批/待处理.
      if (insp) localStorage.setItem('jz.inspector.demo', JSON.stringify({ open: true, width: 320, tab: 'inspector' }));
    } catch {}
  }, [theme, inspector]);
  const page = await ctx.newPage();
  const log = []; const errors = []; const writes = []; const n = {}; const t0 = Date.now();
  const sctx = { writes };
  page.on('pageerror', (e) => errors.push(first(e)));
  await page.route('**/api/**', async (r) => {
    const req = r.request(); const u = new URL(req.url()); const m = req.method();
    log.push({ t: Date.now() - t0, key: `${m} ${u.pathname}${u.search}` });
    const send = (status, body) => r.fulfill({ status, contentType: typeof body === 'string' ? 'text/plain' : 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) }).catch(() => {});
    if (/\/stream$|send_stream$/.test(u.pathname)) return r.fulfill({ status: 200, contentType: 'text/event-stream', body: '' }).catch(() => {});
    const w = u.pathname.match(new RegExp(`^/api/pentest/sessions/${RUN_SID}/autopilot/([a-z_]+)$`));
    if (m === 'POST' && w) {
      writes.push(u.pathname);
      const a = scn?.write ? scn.write(w[1]) : { status: 200, body: { ok: true } };
      return send(a.status, a.body);
    }
    const src = m === 'GET' && scn ? sourceOf(u.pathname, u.search) : null;
    if (src) {
      n[src] = (n[src] || 0) + 1;
      const code = scn.fail?.[src];
      if (code) return send(code, { detail: `fixture: ${src} ${code}` });
      if (src === 'status') return send(200, scn.status(n[src], sctx));
      if (src === 'timeline') return send(200, { steps: scn.timeline || [] });
      if (src === 'events') return send(200, { events: scn.events || [], cursor: 0, total: (scn.events || []).length });
      if (src === 'approvals') return send(200, { status: 'ok', approvals: scn.approvals || [] });
      if (src === 'findings' && scn.cards) return send(200, { status: 'ok', cards: scn.cards });
    }
    return send(200, fixture(m, u));
  });
  await page.goto(`${base}#${ROUTE}?view=${view}`, { timeout: LIMIT.nav });
  if (settle) await page.waitForTimeout(settle);
  return { ctx, page, log, errors, writes, n };
}
const close = async (s) => { live.delete(s.ctx); await s.ctx.close().catch(() => {}); };

async function group(g, body) {
  if (!want(g)) return;
  let timer; let why = '';
  const limit = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error(`group ${g} did not finish within ${LIMIT.group / 60000} min`)), LIMIT.group); });
  try { await Promise.race([body(), limit]); } catch (e) { why = first(e); }
  finally { clearTimeout(timer); for (const c of live) await c.close().catch(() => {}); live.clear(); }
  const done = results.filter((r) => groupOf(r.name) === g).length;
  for (let i = done; i < PLAN[g]; i++) ok(`${g} not reached: check ${i + 1} of ${PLAN[g]}`, MILESTONE[g] || '?', false, why ? `the group stopped: ${why}` : 'the group ended before this check');
  if (done > PLAN[g]) ok(`${g} plan: the group ran ${done} checks, the plan says ${PLAN[g]}`, '?', false, 'update PLAN');
}

// ── Readers ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** What the header says about the run state: contract markup first, e2b15d3 markup otherwise. */
const readState = (page) => page.evaluate(() => {
  const c = document.querySelector('[data-run-state]');
  if (c) return { via: 'contract', state: c.getAttribute('data-run-state'), text: c.innerText.trim(), title: c.getAttribute('title') || c.closest('[title]')?.getAttribute('title') || '', source: c.getAttribute('data-run-source') || '' };
  const cell = document.querySelector('[data-wb-readout="status"]');
  if (!cell) return null;
  return { via: 'e2b15d3', state: '', text: (cell.querySelector('dd')?.innerText || '').trim(), title: cell.getAttribute('title') || '', source: '' };
});
/** Every visible rendering of the phases: [{ via, id, glyph, state, text }]. */
const readPhases = (page) => page.evaluate(() => {
  const vis = (e) => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
  const rows = [];
  for (const e of document.querySelectorAll('[data-phase-timeline] [data-phase]')) if (vis(e)) rows.push({ via: 'timeline', id: e.getAttribute('data-phase'), glyph: e.querySelector('[data-glyph]')?.getAttribute('data-glyph') || '', state: e.getAttribute('data-phase-state') || '', text: e.innerText });
  for (const e of document.querySelectorAll('[data-strip-stage]')) if (vis(e)) rows.push({ via: 'strip', id: e.getAttribute('data-strip-stage'), glyph: e.querySelector('[data-glyph]')?.getAttribute('data-glyph') || (e.querySelector('[data-live-dot]') ? 'live' : ''), state: e.getAttribute('data-strip-mode') || '', text: e.innerText + ' ' + (e.querySelector('.sr-only')?.textContent || '') });
  for (const e of document.querySelectorAll('[data-stage-head]')) if (vis(e)) rows.push({ via: 'stack', id: e.getAttribute('data-stage-head'), glyph: e.querySelector('[data-glyph]')?.getAttribute('data-glyph') || '', state: e.getAttribute('data-stage-mode') || '', text: e.innerText });
  for (const e of document.querySelectorAll('[data-wb-stage]')) if (vis(e)) rows.push({ via: 'inspector', id: e.getAttribute('data-wb-stage'), glyph: e.querySelector('[data-glyph]')?.getAttribute('data-glyph') || '', state: e.getAttribute('data-stage-status') || '', text: e.innerText });
  for (const e of document.querySelectorAll('[data-stage-future]')) if (vis(e)) rows.push({ via: 'future', id: '*', glyph: '', state: 'future', text: e.innerText });
  return rows;
});
/** Visible run-control buttons, and whether each sits in the header. */
const readControls = (page) => page.evaluate((words) => {
  const vis = (e) => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
  return [...document.querySelectorAll('button, [role="button"], a[href]')].filter(vis)
    .map((b) => ({ text: (b.innerText || '').replace(/\s+/g, '').trim(), header: !!b.closest('[data-run-header], [data-wb-header]'), primary: b.matches('[data-run-primary], [data-wb-primary]'), disabled: b.disabled || b.getAttribute('aria-disabled') === 'true', title: b.getAttribute('title') || '' }))
    .filter((b) => words.includes(b.text));
}, RUN_CONTROLS);
const readPrimary = (page) => page.evaluate(() => {
  const b = document.querySelector('[data-run-primary]') || document.querySelector('[data-wb-primary]');
  return b ? { text: (b.innerText || '').replace(/\s+/g, '').trim(), disabled: b.disabled || b.getAttribute('aria-disabled') === 'true', title: b.getAttribute('title') || '' } : null;
});
const box = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return r.width || r.height ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null; }, sel);
const writesOf = (s, p) => s.writes.filter((w) => w.endsWith('/' + p)).length;
const waitFor = async (fn, limit = LIMIT.act) => { const t = Date.now(); while (Date.now() - t < limit) { if (await fn()) return true; await new Promise((r) => setTimeout(r, 150)); } return false; };
const show = (v) => JSON.stringify(v)?.slice(0, 260);

// ── RS: state words ──────────────────────────────────────────────────────────────────────────────────────────────
await group('RS', async () => {
  let i = 0;
  for (const id of STATE_IDS) {
    i++;
    const s = await open(id);
    const st = await readState(s.page);
    const want = STATES[id].expect.word;
    ok(`RS${i} ${id}: the header states ${want}`, MILESTONE.RS, !!st && st.text === want && (st.via !== 'contract' || st.state === id), st ? `${st.via}: "${st.text}"${st.state ? ` state=${st.state}` : ''}` : 'no state readout');
    await close(s);
  }
});

// ── RP: projection ───────────────────────────────────────────────────────────────────────────────────────────────
await group('RP', async () => {
  let s = await open('emptyDone');
  let st = await readState(s.page);
  ok('RP1 empty status, timeline 7/7: the header never says 未开始', MILESTONE.RP, !!st && st.text && st.text !== '未开始' && !/未开始/.test(st.text), st ? `${st.via}: "${st.text}"` : 'no state readout');
  ok('RP2 empty status, timeline 7/7: completed, marked 推断 with its evidence', MILESTONE.RP, !!st && st.text.startsWith('已完成') && /推断/.test(st.text + ' ' + st.title) && (st.via !== 'contract' || st.source === 'derived'), st ? `"${st.text}" title="${st.title}" source=${st.source || '—'}` : 'no state readout');
  await close(s);

  s = await open('stageError');
  let ph = (await readPhases(s.page)).filter((p) => p.id === 'P1');
  const green = ph.filter((p) => p.glyph === 'done' || p.state === 'done');
  const badState = ph.filter((p) => p.via === 'timeline' && !PROBLEMS.stageError.expect.allowed.includes(p.state));
  ok('RP3 a phase with an error step is never a green done (done_with_errors or failed)', MILESTONE.RP, ph.length > 0 && green.length === 0 && badState.length === 0, ph.length ? ph.map((p) => `${p.via}:${p.glyph || '-'}/${p.state || '-'}`).join(' ') : 'no rendering of P1');
  await close(s);

  s = await open('failed');
  ph = await readPhases(s.page);
  const p4 = ph.filter((p) => p.id === 'P4'); const p5 = ph.filter((p) => p.id === 'P5' || p.id === '*');
  ok('RP4 failed: the failed phase is red (failed) and later phases say 未执行, not 未开始', MILESTONE.RP,
    p4.length > 0 && p4.every((p) => p.glyph === 'failed') && p5.length > 0 && p5.every((p) => /未执行/.test(p.text) && !/未开始/.test(p.text)),
    `P4 ${p4.map((p) => `${p.via}:${p.glyph}`).join(' ') || 'none'} · P5 ${p5.map((p) => `${p.via}:"${p.text.replace(/\s+/g, ' ').slice(0, 40)}"`).join(' ') || 'none'}`);
  await close(s);

  // The current phase of a paused / interrupted run: the timeline's state, or on e2b15d3 the inspector's stage list.
  for (const [k, id] of [[5, 'paused'], [6, 'interrupted']]) {
    s = await open(id, { inspector: true });
    let rows = (await readPhases(s.page)).filter((p) => p.via === 'timeline' && p.id === 'P2');
    if (!rows.length) {
      const tab = s.page.locator('[data-wb-inspector-tab="progress"]');
      if (await tab.count()) { await tab.click({ timeout: LIMIT.act }).catch(() => {}); await s.page.waitForTimeout(400); }
      rows = (await readPhases(s.page)).filter((p) => p.via === 'inspector' && p.id === 'P2');
    }
    const want = STATES[id].expect.currentPhaseState;
    ok(`RP${k} ${id}: the current phase P2 is ${want}`, MILESTONE.RP, rows.length > 0 && rows.every((p) => p.state === want), rows.length ? rows.map((p) => `${p.via}:${p.state}`).join(' ') : 'no reading of P2');
    await close(s);
  }

  s = await open('stopped');
  st = await readState(s.page);
  ok('RP7 stopped: 已中断 with the reason 已手动停止 (decision 2)', MILESTONE.RP, !!st && st.text.startsWith('已中断') && /已手动停止/.test(st.text + ' ' + st.title), st ? `"${st.text}" title="${st.title}"` : 'no state readout');
  await close(s);

  s = await open('completed');
  ph = await readPhases(s.page);
  ok('RP8 completed: no phase says 未开始', MILESTONE.RP, ph.length > 0 && ph.every((p) => !/未开始/.test(p.text)), ph.filter((p) => /未开始/.test(p.text)).map((p) => `${p.via}:${p.id}`).join(' ') || (ph.length ? '' : 'no phase rendering'));
  await close(s);
});

// ── RG: login confirmation ───────────────────────────────────────────────────────────────────────────────────────
await group('RG', async () => {
  let s = await open('loginOk');
  let p = await readPrimary(s.page);
  ok('RG1 waiting_login: the one primary action reads 已登录，继续', MILESTONE.RG, p?.text === '已登录，继续' && !p.disabled, p ? `"${p.text}"${p.disabled ? ' (disabled)' : ''}` : 'no primary action');
  if (p?.text === '已登录，继续') {
    const before = s.n.status || 0;
    await s.page.locator('[data-run-primary], [data-wb-primary]').first().click({ timeout: LIMIT.act });
    await waitFor(async () => writesOf(s, 'login_done') > 0 && (s.n.status || 0) > before);
    await s.page.waitForTimeout(600);
    ok('RG2 the click sends one POST autopilot/login_done and no resume or start', MILESTONE.RG, writesOf(s, 'login_done') === 1 && !writesOf(s, 'resume') && !writesOf(s, 'start'), s.writes.join(' ') || 'no write');
    ok('RG3 autopilot/status is read again after login_done', MILESTONE.RG, (s.n.status || 0) > before, `status reads ${before} → ${s.n.status || 0}`);
  } else {
    ok('RG2 the click sends one POST autopilot/login_done and no resume or start', MILESTONE.RG, false, 'not clicked: the primary action is not 已登录，继续');
    ok('RG3 autopilot/status is read again after login_done', MILESTONE.RG, false, 'not clicked: the primary action is not 已登录，继续');
  }
  await close(s);

  s = await open('login404');
  p = await readPrimary(s.page);
  ok('RG4 login_done 404 fixture: the primary action reads 已登录，继续 before the click', MILESTONE.RG, p?.text === PROBLEMS.login404.expect.primaryBefore, p ? `"${p.text}"` : 'no primary action');
  if (p?.text === '已登录，继续') {
    const before = s.n.status || 0;
    await s.page.locator('[data-run-primary], [data-wb-primary]').first().click({ timeout: LIMIT.act });
    await waitFor(async () => writesOf(s, 'login_done') > 0);
    await s.page.waitForTimeout(4000); // longer than any retry would wait, shorter than the 8 s poll
    ok('RG5 404: login_done is not retried', MILESTONE.RG, writesOf(s, 'login_done') === 1, `login_done ×${writesOf(s, 'login_done')}`);
    ok('RG6 404: autopilot/status is read again', MILESTONE.RG, (s.n.status || 0) > before, `status reads ${before} → ${s.n.status || 0}`);
    const st = await readState(s.page); p = await readPrimary(s.page);
    const okAfter = st?.text.startsWith('已中断') && p?.text === '继续' && !writesOf(s, 'resume');
    ok('RG7 404: the header says 已中断 and the primary action becomes 继续 (nothing resumed yet)', MILESTONE.RG, okAfter, `state "${st?.text}" primary "${p?.text}" writes ${s.writes.join(' ')}`);
    if (okAfter) {
      await s.page.locator('[data-run-primary], [data-wb-primary]').first().click({ timeout: LIMIT.act });
      await waitFor(async () => writesOf(s, 'resume') > 0);
      ok('RG8 继续 sends one POST autopilot/resume; login_done stays at one', MILESTONE.RG, writesOf(s, 'resume') === 1 && writesOf(s, 'login_done') === 1, s.writes.join(' '));
    } else ok('RG8 继续 sends one POST autopilot/resume; login_done stays at one', MILESTONE.RG, false, 'not clicked: RG7 failed');
  } else for (const k of [5, 6, 7, 8]) ok(`RG${k} login_done 404 path`, MILESTONE.RG, false, 'not clicked: the primary action is not 已登录，继续');
  await close(s);
});

// ── RA: architecture per state ───────────────────────────────────────────────────────────────────────────────────
await group('RA', async () => {
  const boxes = {};
  for (const id of STATE_IDS) {
    const s = await open(id, { inspector: true });
    const e = STATES[id].expect;
    const b = {}; for (const [k, sel] of Object.entries(REGIONS)) b[k] = await box(s.page, sel);
    boxes[id] = b;
    const missing = Object.keys(REGIONS).filter((k) => !b[k]);
    ok(`RA ${id}: the seven regions are on the page`, MILESTONE.RA1, missing.length === 0, missing.length ? `missing: ${missing.join(', ')}` : '');
    const c = await readControls(s.page);
    ok(`RA ${id}: one run-control button, in the header, reading ${e.primary}`, MILESTONE.RA2, c.length === 1 && c[0].header && c[0].text === e.primary, c.map((x) => `${x.text}${x.header ? '@header' : '@body'}`).join(' ') || 'none');
    const tl = await s.page.evaluate(() => {
      const vis = (e) => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
      const n = (sel) => [...document.querySelectorAll(sel)].filter(vis).length;
      return { timeline: n('[data-phase-timeline]'), strip: n('[data-run-strip]'), stack: n('[data-stage-head]') ? 1 : 0, inspector: n('[data-wb-stages]') };
    });
    const total = tl.timeline + tl.strip + tl.stack + tl.inspector;
    ok(`RA ${id}: one phase timeline`, MILESTONE.RA3, total === 1 && tl.timeline === 1, show(tl));
    const fp = await s.page.evaluate(() => document.querySelector('[data-focus-panel]')?.getAttribute('data-focus-panel') || null);
    ok(`RA ${id}: focus panel ${e.focus}`, MILESTONE.RA4, fp === e.focus, fp ? `data-focus-panel=${fp}` : 'no focus panel');
    if (id === 'running') {
      const ap = await s.page.evaluate(() => {
        const vis = (e) => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
        const bs = [...document.querySelectorAll('button')].filter((b) => vis(b) && /^(批准|拒绝)$/.test((b.innerText || '').trim()));
        return { inPanel: bs.filter((b) => b.closest('[data-approval-panel]')).length, outside: bs.filter((b) => !b.closest('[data-approval-panel]')).length };
      });
      ok('RA running: approve / deny only in the ApprovalPanel', MILESTONE.RA5, ap.inPanel > 0 && ap.outside === 0, show(ap));
    }
    await close(s);
  }
  for (const k of Object.keys(REGIONS)) {
    const seen = STATE_IDS.map((id) => [id, boxes[id]?.[k]]);
    const miss = seen.filter(([, v]) => !v).map(([id]) => id);
    const ref = seen.find(([, v]) => v)?.[1];
    const fixedY = ['header', 'timeline', 'statusBand', 'focus', 'inspector'].includes(k);
    const moved = seen.filter(([, v]) => v && ref && (Math.abs(v.x - ref.x) > 1 || Math.abs(v.w - ref.w) > 1 || (fixedY && Math.abs(v.y - ref.y) > 1))).map(([id, v]) => `${id}@${v.x},${v.y} ${v.w}w`);
    ok(`RA skeleton: ${k} keeps its place across the seven states`, MILESTONE.RA6, !miss.length && !moved.length, miss.length ? `missing in: ${miss.join(', ')}` : moved.length ? `moved: ${moved.join('; ')} (ref ${ref.x},${ref.y} ${ref.w}w)` : '');
  }
});

// ── RD: data that was not read ───────────────────────────────────────────────────────────────────────────────────
await group('RD', async () => {
  let s = await open('statusFailed');
  let st = await readState(s.page); let p = await readPrimary(s.page);
  ok('RD1 status read failed: no run-state word; the primary action is off and says why', MILESTONE.RD1, !!st && !WORDS.some((w) => st.text.includes(w)) && !!p && p.disabled && !!p.title, `state "${st?.text}" primary "${p?.text}" disabled=${p?.disabled} title="${p?.title}"`);
  await close(s);

  s = await open('approvalsFailed');
  const pend = await s.page.evaluate(() => { const c = document.querySelector('[data-run-pending], [data-wb-readout="pending"]'); return c ? { text: (c.querySelector('dd')?.innerText || c.innerText).trim(), title: c.getAttribute('title') || '' } : null; });
  ok('RD2 approvals unread: 待处理 shows — with a reason, never 0', MILESTONE.RD2, !!pend && pend.text.includes('—') && !/\b0\b/.test(pend.text) && !!pend.title, show(pend));
  await close(s);

  s = await open('findingsFailed');
  const tab = await s.page.evaluate(() => [...document.querySelectorAll('[role="tab"], button')].map((b) => (b.innerText || '').replace(/\s+/g, ' ').trim()).find((t) => t.startsWith('风险发现')) || null);
  ok('RD3 findings unread: the 风险发现 tab shows no count', MILESTONE.RD3, tab != null && !/\d/.test(tab), `"${tab}"`);
  await close(s);

  s = await open('forbidden');
  const f = await s.page.evaluate(() => {
    const vis = (e) => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
    return { text: document.body.innerText.includes('无权限'), retry: [...document.querySelectorAll('button')].filter((b) => vis(b) && /重试/.test(b.innerText || '')).map((b) => b.innerText.trim()) };
  });
  ok('RD4 every read 403: 无权限, no retry anywhere', MILESTONE.RD4, f.text && f.retry.length === 0, show(f));
  await close(s);

  s = await open('completed');
  const sum = await s.page.evaluate(() => document.querySelector('[data-focus-panel="completion"]')?.innerText || null);
  ok('RD5 completion summary: engine coverage / artifacts / report say 本页未读取, no number', MILESTONE.RD5, !!sum && /本页未读取/.test(sum), sum ? `"${sum.replace(/\s+/g, ' ').slice(0, 120)}"` : 'no completion summary');
  await close(s);
});

// ── RW: widths and themes ────────────────────────────────────────────────────────────────────────────────────────
await group('RW', async () => {
  for (const id of STATE_IDS) for (const width of WIDTHS) for (const theme of ['light', 'dark']) {
    const s = await open(id, { width, theme, settle: 1800 });
    const o = await s.page.evaluate(() => ({ doc: document.documentElement.scrollWidth, vw: window.innerWidth, root: (() => { const r = document.querySelector('[data-wb-root]'); return r ? r.scrollWidth - r.clientWidth : -1; })() }));
    ok(`RW ${id} ${width} ${theme}: no horizontal overflow`, MILESTONE.RW, o.doc <= o.vw && o.root <= 0, o.doc > o.vw || o.root > 0 ? `document ${o.doc} > ${o.vw} or root +${o.root}` : '');
    if (out && width !== 1280) await s.page.screenshot({ path: path.join(out, `${id}-${width}-${theme}.png`) }).catch(() => {});
    await close(s);
  }
  for (const [width, mode] of [[1440, 'docked'], [1280, 'drawer']]) {
    const s = await open('running', { width });
    const tg = s.page.locator('[data-wb-inspector-toggle], [data-run-inspector-toggle]').first();
    if (await tg.count()) await tg.click({ timeout: LIMIT.act }).catch(() => {});
    await s.page.waitForTimeout(500);
    const m = await s.page.evaluate(() => document.getElementById('wb-inspector')?.getAttribute('data-wb-inspector-mode') || null);
    ok(`RW inspector at ${width}: ${mode} (decision 3)`, MILESTONE.RWI, m === mode, `mode=${m}`);
    await close(s);
  }
});

// ── RK: keyboard ─────────────────────────────────────────────────────────────────────────────────────────────────
await group('RK', async () => {
  const s = await open('running', { inspector: true });
  const back = s.page.locator('[data-run-header] button, [data-wb-header] button').first();
  await back.focus({ timeout: LIMIT.act });
  const seq = [];
  for (let i = 0; i < 80; i++) {
    const f = await s.page.evaluate(() => {
      const a = document.activeElement; if (!a || a === document.body) return null;
      const region = a.closest('[data-run-header], [data-wb-header]') ? 'header' : a.closest('#wb-inspector') ? 'inspector' : a.closest('[data-phase-timeline]') ? 'timeline'
        : a.closest('[data-focus-panel]') ? 'focus' : a.closest('[data-decision-stream]') ? 'stream' : a.closest('[data-composer]') ? 'composer' : a.closest('[data-wb-root]') ? 'workbench' : 'outside';
      const cs = getComputedStyle(a);
      const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow && cs.boxShadow !== 'none');
      return { region, name: (a.getAttribute('aria-label') || a.innerText || a.tagName).replace(/\s+/g, ' ').trim().slice(0, 24), pending: a.matches('[data-run-pending], [data-run-pending] *'), primary: a.matches('[data-run-primary], [data-wb-primary]'), more: a.matches('[data-wb-more], [data-run-more]'), toggle: a.matches('[data-wb-inspector-toggle], [data-run-inspector-toggle]'), ring };
    });
    if (f) seq.push(f);
    await s.page.keyboard.press('Tab');
  }
  // The first pass through the header only (80 Tab presses can wrap around the page).
  const head = []; for (const x of seq) { if (x.region === 'header') head.push(x); else if (head.length) break; }
  const order = ['back', 'pending', 'primary', 'more', 'toggle'];
  const kinds = head.map((x, i) => (i === 0 ? 'back' : x.pending ? 'pending' : x.primary ? 'primary' : x.more ? 'more' : x.toggle ? 'toggle' : 'other'));
  const want = order.join('>');
  ok('RK1 header order: back → 待处理 → primary → more → inspector toggle', MILESTONE.RK1, kinds.filter((k) => k !== 'other').join('>') === want, kinds.join('>'));
  const firstAt = {}; seq.forEach((x, i) => { if (!(x.region in firstAt)) firstAt[x.region] = i; });
  const regionOrder = ['header', 'timeline', 'focus', 'stream', 'composer', 'inspector'];
  const present = regionOrder.filter((r) => r in firstAt);
  const sorted = [...present].sort((a, b) => firstAt[a] - firstAt[b]);
  ok('RK2 regions in tab order header → timeline → focus panel → stream → composer → inspector', MILESTONE.RK2, present.length === regionOrder.length && sorted.join('>') === regionOrder.join('>'), `reached: ${sorted.join('>') || 'none'}${present.length < regionOrder.length ? ` · never reached: ${regionOrder.filter((r) => !(r in firstAt)).join(', ')}` : ''}`);
  const bare = seq.filter((x) => x.region !== 'outside' && !x.ring);
  ok('RK3 every focused control in the workbench shows a focus indicator', MILESTONE.RK3, seq.length > 0 && bare.length === 0, bare.length ? `no ring: ${[...new Set(bare.map((x) => `${x.region}:${x.name}`))].slice(0, 6).join(' | ')}` : `${seq.length} stops`);
  await close(s);
});

// ── RQ: requests ─────────────────────────────────────────────────────────────────────────────────────────────────
await group('RQ', async () => {
  const record = flag('record-requests');
  const baseline = !record && fs.existsSync(REQ_FILE) ? JSON.parse(fs.readFileSync(REQ_FILE, 'utf8')) : null;
  const seen = { views: {}, storage: null };
  let loginInFirstLoad = 0;
  for (const view of VIEWS) {
    // Default fixtures (no scenario): the same data every earlier request baseline used for session 41.
    const s = await open(null, { view, settle: 4000 }); // first load only: well before the 8 s workbench read
    // An SSE path is answered with an empty stream, so EventSource reconnects at its own pace: count each stream path
    // once (opened or not), every other request as often as it was sent.
    const raw = s.log.filter((x) => x.t < 4000).map((x) => x.key);
    const keys = raw.filter((k, i) => !/\/stream(\?|$)/.test(k.split(' ')[1]) || raw.indexOf(k) === i).sort();
    loginInFirstLoad += keys.filter((k) => /\/login_done$/.test(k)).length;
    seen.views[view] = keys;
    if (!seen.storage) seen.storage = (await s.page.evaluate(() => Object.keys(localStorage))).filter((k) => k !== 'token').sort();
    if (baseline) {
      const a = baseline.views[view] || []; const add = keys.filter((k, i) => keys.indexOf(k) === i && keys.filter((x) => x === k).length > a.filter((x) => x === k).length);
      const gone = a.filter((k, i) => a.indexOf(k) === i && a.filter((x) => x === k).length > keys.filter((x) => x === k).length);
      ok(`RQ view=${view}: first-load requests equal the baseline`, MILESTONE.RQ, !add.length && !gone.length, add.length || gone.length ? `added ${add.join(', ') || '—'}; missing ${gone.join(', ') || '—'}` : `${keys.length} requests`);
    } else ok(`RQ view=${view}: first-load requests equal the baseline`, MILESTONE.RQ, record, record ? `recorded ${keys.length}` : `no baseline at ${REQ_FILE}`);
    await close(s);
  }
  if (baseline) ok('RQ storage keys after load equal the baseline', MILESTONE.RQ, JSON.stringify(seen.storage) === JSON.stringify(baseline.storage), `${show(seen.storage)} vs ${show(baseline.storage)}`);
  else ok('RQ storage keys after load equal the baseline', MILESTONE.RQ, record, record ? show(seen.storage) : 'no baseline');
  ok('RQ login_done is never part of a first load', MILESTONE.RQ, loginInFirstLoad === 0, `${loginInFirstLoad}`);
  if (record) {
    fs.writeFileSync(REQ_FILE, JSON.stringify({ build: process.env.RUN_BUILD || 'unknown', sid: RUN_SID, windowMs: 4000, note: 'First-load requests (first 4 s) per ?view= on default fixtures, sorted; each SSE stream path counted once; written by check-run-architecture.mjs --record-requests', ...seen }, null, 2) + '\n');
    console.log(`wrote ${REQ_FILE}`);
  }
});

await browser.close();

// ── Summary ──────────────────────────────────────────────────────────────────────────────────────────────────────
const groups = [...new Set(results.map((r) => groupOf(r.name)))];
const line = groups.map((g) => { const r = results.filter((x) => groupOf(x.name) === g); return `${g} ${r.filter((x) => x.pass).length}/${r.length}`; }).join(' · ');
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed · ${line}`);
const byTag = {}; for (const r of results) { byTag[r.tag] = byTag[r.tag] || [0, 0]; byTag[r.tag][1]++; if (r.pass) byTag[r.tag][0]++; }
console.log('by target step: ' + Object.entries(byTag).sort().map(([t, [p, n]]) => `${t} ${p}/${n}`).join(' · '));
if (out) fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(results, null, 2));
if (writeBaseline) {
  fs.writeFileSync(writeBaseline, JSON.stringify({ build: process.env.RUN_BUILD || 'unknown', passed, total: results.length, failing: results.filter((r) => !r.pass).map((r) => ({ name: r.name, tag: r.tag, detail: r.detail })) }, null, 2) + '\n');
  console.log(`wrote ${writeBaseline}`);
}
let exit = passed === results.length ? 0 : 1;
if (against) {
  const b = JSON.parse(fs.readFileSync(against, 'utf8'));
  const was = new Set(b.failing.map((f) => f.name));
  const newly = results.filter((r) => !r.pass && !was.has(r.name));
  const fixed = results.filter((r) => r.pass && was.has(r.name));
  console.log(`against ${path.basename(against)} (${b.build}): ${fixed.length} now pass, ${newly.length} newly fail`);
  for (const r of newly) console.log(`  NEW FAIL [${r.tag}] ${r.name} — ${r.detail}`);
  // [M0] checks must keep passing; others may still fail until their step.
  exit = results.some((r) => !r.pass && r.tag === 'M0') || newly.length ? 1 : 0;
}
process.exit(exit);
