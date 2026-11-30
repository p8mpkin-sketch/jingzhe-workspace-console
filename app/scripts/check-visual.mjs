#!/usr/bin/env node
// Dev-only acceptance for the visual-system rework (C16), on fixtures. It adds checks; it changes none of check-v3's.
//   F  type        the 14 pages × 1440/1024/760/390 × light/dark: object names ([data-name]) ≥ 15 px, metric values
//                  (.jz-metric) ≥ 28 px, table body text ≥ 13 px unless it is a mono meta cell (12 px), page
//                  descriptions and tab labels ≥ 14 px, no visible text under 12 px outside the whitelist
//                  (.jz-tiny, chart SVG text, print-only nodes)
//   N  navigation  rail 248 / collapsed 64, two groups titled 工作区 and 智能, rows 44 px with 20 px icons, the
//                  current page marked by a bar, the footer right after the groups at 900 px (no blank gap) and kept
//                  in view at 520 px (the groups scroll), the phone drawer with groups and footer
//   G  glyphs      no status shown as a bare colored dot (a filled round box under 11 px with no text) on the 14
//                  pages and the rail
//   W  actions     every control inside a data-table row is visible without hover (nothing revealed by group-hover)
//   MF more      the 更多筛选 popover on tasks at 1440/1024/760/390 × light/dark opens inside the window; Escape closes
//                it and returns focus to its toggle
//   SL slow reads  a first read over 2 s names what is pending (正在读取：项目列表) and the notice leaves when the
//                  data arrives; a slow background poll after the page has loaded shows no notice
// Self-test: --inject <fault> plants a defect (FAULTS) and must turn its group red; docs/v3-acceptance.md records it.
// Usage: node scripts/check-visual.mjs [--base http://localhost:4180/v2/] [--only F,N,G,W,MF,SL] [--inject fault] [--pages a,b]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { resolve as fixture } from './fixtures/api.mjs';
import { ROUTES as ALL_ROUTES } from './routes-v3.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:4173/v2/');
const only = arg('only', '').split(',').filter(Boolean);
const want = (g) => !only.length || only.includes(g);
const inject = arg('inject', '');
const FAULTS = {
  tiny: { css: 'main td{font-size:10px!important}' },
  name: { css: '[data-name]{font-size:13px!important}' },
  metric: { css: '.jz-metric{font-size:20px!important}' },
  dot: { js: 'const m=document.querySelector("main");if(m){const d=document.createElement("span");d.style.cssText="display:inline-block;width:8px;height:8px;border-radius:9999px;background:rgb(20,150,120)";m.prepend(d);}' },
  hover: { js: 'const r=document.querySelector("main tbody tr td");if(r){const b=document.createElement("button");b.className="hidden group-hover:grid";b.textContent="删除";r.appendChild(b);}' },
  rail: { css: '[data-nav-rail]{width:220px!important}' },
  spill: { css: '[data-filter-more] [role=dialog]{left:0!important;right:auto!important}' },
  slow: { js: 'window.__jzNoSlowNotice=1;const s=document.createElement("style");s.textContent="[data-slow-global]{display:none!important}";document.head.appendChild(s);' },
};
// --pages a,b limits F, G and W to those pages (used by the self-test runs; the acceptance pass runs all 14).
const pages = arg('pages', '').split(',').filter(Boolean);
const ROUTES = pages.length ? ALL_ROUTES.filter(([n]) => pages.includes(n)) : ALL_ROUTES;
const fault = inject ? FAULTS[inject] : null;
if (inject && !fault) { console.error('unknown fault ' + inject); process.exit(2); }

const results = [];
const ok = (group, name, pass, detail = '') => { results.push({ group, name, pass: !!pass, detail }); if (!pass) console.log(`✗ ${group} ${name} :: ${String(detail).slice(0, 300)}`); };
const browser = await chromium.launch();

async function open(theme, width, height = 900, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, colorScheme: theme });
  await ctx.addInitScript(([t, collapsed]) => {
    try {
      localStorage.setItem('apksec-theme', t); localStorage.setItem('token', 'fixture-token');
      if (collapsed != null) localStorage.setItem('jz.rail', collapsed ? '1' : '0');
    } catch {}
  }, [theme, opts.collapsed ?? null]);
  if (fault?.css || fault?.js) {
    await ctx.addInitScript(([css, js]) => {
      const run = () => {
        if (css) { const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s); }
        if (js) setTimeout(() => { try { (0, eval)(js); } catch {} }, 1200);
      };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
    }, [fault.css || '', fault.js || '']);
  }
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const gate = { hold: opts.hold || null, release: null };
  await page.route('**/api/**', async (route) => {
    const req = route.request(); const url = new URL(req.url());
    if (/\/stream$|send_stream$/.test(url.pathname)) return route.fulfill({ status: 200, contentType: 'text/event-stream', body: '' });
    const body = fixture(req.method(), url);
    const send = () => (typeof body === 'string'
      ? route.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', body })
      : route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) }));
    if (gate.hold && gate.hold(url, req.method())) { await new Promise((r) => setTimeout(r, opts.delay || 3500)); return send().catch(() => {}); }
    return send();
  });
  return { ctx, page, errors, gate };
}

// ── F: type audit ────────────────────────────────────────────────────────────────────────────────────────────────
const TYPE_PROBE = () => {
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const px = (el) => parseFloat(getComputedStyle(el).fontSize);
  const label = (el) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.split(/\s+/).slice(0, 3).join('.') : ''}「${(el.textContent || '').trim().slice(0, 16)}」${px(el)}px`;
  const out = { name: [], names: 0, metric: [], metrics: 0, td: [], desc: [], tabs: [], tiny: [] };
  for (const el of document.querySelectorAll('[data-name]')) { if (!vis(el) || !(el.textContent || '').trim()) continue; out.names++; if (px(el) < 15) out.name.push(label(el)); }
  for (const el of document.querySelectorAll('.jz-metric')) { if (!vis(el)) continue; out.metrics++; if (px(el) < 28) out.metric.push(label(el)); }
  for (const td of document.querySelectorAll('main [data-table-layout="table"] tbody td')) {
    if (!vis(td)) continue;
    const walker = document.createTreeWalker(td, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement; if (!el || !n.textContent.trim() || !vis(el)) continue;
      const cs = getComputedStyle(el); const size = parseFloat(cs.fontSize);
      const mono = /Plex Mono|monospace/i.test(cs.fontFamily);
      if (size < 13 && !(mono && size >= 12) && !(size >= 12 && el.closest('[data-meta],.text-meta,.text-mono'))) out.td.push(label(el));
    }
  }
  for (const el of document.querySelectorAll('[data-page-description]')) if (vis(el) && px(el) < 14) out.desc.push(label(el));
  for (const el of document.querySelectorAll('main [role="tab"]')) if (vis(el) && px(el) < 14 && !el.closest('[data-wb-root]')) out.tabs.push(label(el));
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement; if (!el || !n.textContent.trim()) continue;
    if (el.closest('svg, .jz-tiny, [data-print-only], script, style, noscript')) continue;
    if (!vis(el)) continue;
    if (px(el) < 12) out.tiny.push(label(el));
  }
  for (const k of ['name', 'metric', 'td', 'desc', 'tabs', 'tiny']) out[k] = [...new Set(out[k])];
  return out;
};

if (want('F')) {
  for (const theme of ['light', 'dark']) for (const w of [1440, 1024, 760, 390]) for (const [n, r] of ROUTES) {
    const { ctx, page, errors } = await open(theme, w);
    await page.goto(base + '#' + r); await page.waitForTimeout(1800);
    const a = await page.evaluate(TYPE_PROBE);
    const tag = `${n} ${w} ${theme}`;
    ok('F', `${tag} names ≥15 (${a.names})`, a.name.length === 0, a.name.join(' | '));
    ok('F', `${tag} metrics ≥28 (${a.metrics})`, a.metric.length === 0, a.metric.join(' | '));
    ok('F', `${tag} table text ≥13 (meta 12 mono)`, a.td.length === 0, a.td.slice(0, 8).join(' | '));
    ok('F', `${tag} description and tabs ≥14`, a.desc.length + a.tabs.length === 0, [...a.desc, ...a.tabs].join(' | '));
    ok('F', `${tag} nothing under 12 outside the whitelist`, a.tiny.length === 0, a.tiny.slice(0, 8).join(' | '));
    ok('F', `${tag} no page errors`, errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
}

// ── N: navigation rail ───────────────────────────────────────────────────────────────────────────────────────────
const RAIL_PROBE = () => {
  const rail = document.querySelector('[data-nav-drawer] [data-nav-rail]') || document.querySelector('[data-nav-rail]');
  if (!rail) return null;
  const rr = rail.getBoundingClientRect();
  const titles = [...rail.querySelectorAll('[data-rail-group-title]')].filter((e) => e.getBoundingClientRect().height > 0).map((e) => e.textContent.trim());
  const items = [...rail.querySelectorAll('[data-nav-item]:not([data-nav-action])')].filter((e) => e.getBoundingClientRect().height > 0);
  const heights = [...new Set(items.map((e) => Math.round(e.getBoundingClientRect().height)))];
  const icons = [...new Set(items.map((e) => { const s = e.querySelector('svg'); return s ? Math.round(s.getBoundingClientRect().width) : 0; }))];
  const footer = rail.querySelector('[data-rail-footer]');
  const fr = footer ? footer.getBoundingClientRect() : null;
  const last = items[items.length - 1]?.getBoundingClientRect();
  const bar = rail.querySelector('[aria-current="page"] [data-rail-active-bar]');
  return {
    width: Math.round(rr.width), titles, heights, icons, items: items.length,
    footerTop: fr ? Math.round(fr.top) : null, footerBottom: fr ? Math.round(fr.bottom) : null, lastBottom: last ? Math.round(last.bottom) : null,
    vh: innerHeight, bar: !!bar, current: rail.querySelector('[aria-current="page"]')?.textContent?.trim() || '',
  };
};

if (want('N')) {
  for (const theme of ['light', 'dark']) {
    {
      const { ctx, page } = await open(theme, 1440, 900, { collapsed: false });
      await page.goto(base + '#/projects'); await page.waitForTimeout(1500);
      const a = await page.evaluate(RAIL_PROBE);
      ok('N', `${theme} rail 248`, a?.width === 248, JSON.stringify(a));
      ok('N', `${theme} groups 工作区 / 智能`, a && a.titles.join('/') === '工作区/智能', a?.titles.join('/'));
      ok('N', `${theme} nav rows 44, icons 20`, a && a.heights.every((h) => h === 44) && a.icons.every((s) => s === 20), JSON.stringify({ h: a?.heights, i: a?.icons }));
      ok('N', `${theme} current page has the bar`, a?.bar && a.current.includes('项目'), a?.current);
      ok('N', `${theme} footer follows the groups at 900 px (gap ≤ 40)`, a && a.footerTop - a.lastBottom <= 40 && a.footerTop - a.lastBottom >= 0, JSON.stringify(a));
      await ctx.close();
    }
    {
      const { ctx, page } = await open(theme, 1440, 520, { collapsed: false });
      await page.goto(base + '#/projects'); await page.waitForTimeout(1500);
      const a = await page.evaluate(RAIL_PROBE);
      ok('N', `${theme} footer stays in view at 520 px`, a && a.footerBottom <= a.vh && a.footerTop < a.vh, JSON.stringify(a));
      await ctx.close();
    }
    {
      const { ctx, page } = await open(theme, 1440, 900, { collapsed: true });
      await page.goto(base + '#/projects'); await page.waitForTimeout(1500);
      let a = await page.evaluate(RAIL_PROBE);
      if (a?.width !== 64) { await page.locator('[data-nav-collapse]').first().click().catch(() => {}); await page.waitForTimeout(400); a = await page.evaluate(RAIL_PROBE); }
      ok('N', `${theme} collapsed rail 64`, a?.width === 64, JSON.stringify(a));
      ok('N', `${theme} collapsed rows 44, icons 20`, a && a.heights.every((h) => h === 44) && a.icons.every((s) => s === 20), JSON.stringify({ h: a?.heights, i: a?.icons }));
      await ctx.close();
    }
    {
      const { ctx, page } = await open(theme, 390, 844);
      await page.goto(base + '#/tasks'); await page.waitForTimeout(1500);
      await page.locator('[data-nav-open]').first().click().catch(() => {}); await page.waitForTimeout(500);
      const a = await page.evaluate(RAIL_PROBE);
      const inDrawer = await page.evaluate(() => !!document.querySelector('[data-nav-drawer] [data-nav-rail]'));
      ok('N', `${theme} phone drawer has the groups`, inDrawer && a?.titles.join('/') === '工作区/智能', JSON.stringify(a));
      ok('N', `${theme} phone drawer footer in view`, a && a.footerBottom <= a.vh, JSON.stringify(a));
      await page.keyboard.press('Escape'); await page.waitForTimeout(300);
      ok('N', `${theme} phone drawer closes on Escape`, !(await page.evaluate(() => !!document.querySelector('[data-nav-drawer] [data-nav-rail]'))), '');
      await ctx.close();
    }
  }
}

// ── G: no bare colored dots; W: row actions visible ─────────────────────────────────────────────────────────────
const DOT_PROBE = () => {
  const bad = [];
  for (const el of document.querySelectorAll('main *, [data-nav-rail] *')) {
    if (el.closest('svg, [data-chart], .jz-live-dot, [data-legend], [role="progressbar"]')) continue;
    const r = el.getBoundingClientRect();
    if (!(r.width > 0 && r.width < 11 && r.height > 0 && r.height < 11)) continue;
    const cs = getComputedStyle(el);
    const bg = cs.backgroundColor;
    if (!bg || bg === 'transparent' || /rgba\(.*,\s*0\)$/.test(bg)) continue;
    if (!(parseFloat(cs.borderRadius) >= r.width / 2 - 0.5)) continue;
    if ((el.textContent || '').trim()) continue;
    const ctx = el.parentElement ? (el.parentElement.textContent || '').trim().slice(0, 20) : '';
    bad.push(`${el.tagName.toLowerCase()} ${Math.round(r.width)}px ${bg} near「${ctx}」`);
  }
  return [...new Set(bad)];
};
const HOVER_PROBE = () => {
  const bad = [];
  for (const tr of document.querySelectorAll('main tbody tr')) {
    for (const el of tr.querySelectorAll('button, a, [role="button"]')) {
      const c = typeof el.className === 'string' ? el.className : '';
      const cs = getComputedStyle(el);
      const hidden = cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.99;
      if (hidden && /group-hover:|group-focus/.test(c)) bad.push(`${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 16)}`);
      if (!hidden) { let p = el.parentElement; while (p && p !== tr) { const pc = typeof p.className === 'string' ? p.className : ''; if (/group-hover:(opacity|visible|flex|grid|block)/.test(pc) && parseFloat(getComputedStyle(p).opacity) < 0.99) bad.push('wrapped ' + (el.textContent || '').trim().slice(0, 16)); p = p.parentElement; } }
    }
  }
  return [...new Set(bad)];
};

if (want('G') || want('W')) {
  for (const theme of ['light', 'dark']) for (const w of [1440, 390]) for (const [n, r] of ROUTES) {
    const { ctx, page } = await open(theme, w);
    await page.goto(base + '#' + r); await page.waitForTimeout(1800);
    if (want('G')) { const d = await page.evaluate(DOT_PROBE); ok('G', `${n} ${w} ${theme} no color-only dots`, d.length === 0, d.slice(0, 6).join(' | ')); }
    if (want('W') && w === 1440) {
      const rows = await page.evaluate(() => document.querySelectorAll('main tbody tr').length);
      const h = await page.evaluate(HOVER_PROBE);
      ok('W', `${n} ${theme} row actions visible without hover (${rows} rows)`, h.length === 0, h.slice(0, 6).join(' | '));
    }
    await ctx.close();
  }
}

// ── MF: 更多筛选 popover ──────────────────────────────────────────────────────────────────────────────────────────
if (want('MF')) {
  for (const theme of ['light', 'dark']) for (const w of [1440, 1024, 760, 390]) {
    const { ctx, page } = await open(theme, w, w === 390 ? 844 : 900);
    await page.goto(base + '#/tasks'); await page.waitForTimeout(1800);
    const t = page.locator('[data-filter-more-toggle]').first();
    if (!(await t.count())) { ok('MF', `${w} ${theme} 更多筛选 present`, false, 'no toggle'); await ctx.close(); continue; }
    await t.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
    const box = await page.evaluate(() => { const p = document.querySelector('[data-filter-more-panel]'); const r = p?.closest('[role="dialog"]')?.getBoundingClientRect() || p?.getBoundingClientRect(); return r && r.width ? { l: Math.round(r.left), r: Math.round(r.right), vw: innerWidth } : null; });
    ok('MF', `${w} ${theme} the panel opens inside the window`, box && box.l >= 0 && box.r <= box.vw, JSON.stringify(box));
    await page.keyboard.press('Escape'); await page.waitForTimeout(250);
    const after = await page.evaluate(() => ({ open: !!document.querySelector('[data-filter-more-panel]')?.offsetParent, focus: document.activeElement?.hasAttribute('data-filter-more-toggle') }));
    ok('MF', `${w} ${theme} Escape closes it and focus returns to the toggle`, !after.open && after.focus, JSON.stringify(after));
    await ctx.close();
  }
}

// ── SL: slow first reads ─────────────────────────────────────────────────────────────────────────────────────────
if (want('SL')) {
  for (const theme of ['light', 'dark']) {
    {
      const { ctx, page } = await open(theme, 1440, 900, { hold: (u, m) => m === 'GET' && u.pathname === '/api/pentest/projects', delay: 4000 });
      await page.goto(base + '#/projects'); await page.waitForTimeout(2900);
      const during = await page.evaluate(() => { const b = document.querySelector('[data-slow-global]'); return b ? { kind: b.getAttribute('data-slow-global'), text: b.textContent.trim(), shown: b.getBoundingClientRect().height > 0 } : null; });
      ok('SL', `${theme} first read over 2 s names it`, during?.shown && /正在读取|仍在读取/.test(during.text) && during.text.includes('项目列表'), JSON.stringify(during));
      await page.waitForTimeout(2600);
      const after = await page.evaluate(() => !!document.querySelector('[data-slow-global]'));
      ok('SL', `${theme} notice leaves when the data arrives`, !after, '');
      await ctx.close();
    }
    {
      // The device poll (every 8 s) is held after the page has loaded: no notice for a background read.
      let armed = false;
      const { ctx, page } = await open(theme, 1440, 900, { hold: (u) => armed && /\/api\/pentest\/devices/.test(u.pathname), delay: 9000 });
      await page.goto(base + '#/dashboard'); await page.waitForTimeout(2000);
      armed = true; await page.waitForTimeout(12000);
      const any = await page.evaluate(() => !!document.querySelector('[data-slow-global]'));
      ok('SL', `${theme} slow background poll shows no notice`, !any, '');
      await ctx.close();
    }
  }
}

await browser.close();
const groups = [...new Set(results.map((r) => r.group))];
for (const g of groups) { const rs = results.filter((r) => r.group === g); console.log(`${g}: ${rs.filter((r) => r.pass).length}/${rs.length}`); }
const failed = results.filter((r) => !r.pass).length;
console.log(`total ${results.length - failed}/${results.length}${inject ? ` (inject ${inject})` : ''}`);
process.exit(failed ? 1 : 0);
