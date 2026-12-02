// The Agent's session rail: one primary action, search, the task / test switch, a status filter, a quiet row of
// further options, then the sessions of the current page in hairline-separated rows, and the pager at the foot.
// Order of work: switch (or search) → status → high risk → group order → page → groups drawn inside the page.
// Everything happens on the list already read by GET /api/agent/sessions: no request, no stored preference.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { cx, StatusGlyph } from '@/components/ui';
import type { GlyphKind } from '@/components/ui';
import { Check, CheckSquare, ChevronDown, ChevronLeft, ChevronRight, MessageSquarePlus, Search, Trash2 } from 'lucide-react';
import type { AgentSession } from '../types';
import { sessionMeta } from '../model/sessionMeta';

/** Rows per page: 20 by default, 50 on request. A page never holds more than 50 rows, so nothing is virtualised. */
export const AGENT_RAIL_PAGE_SIZES = [20, 50] as const;

const fmt = (ts?: number) => {
  if (!ts) return '';
  const d = new Date(ts * 1000);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  return sameDay
    ? d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
    : d.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' });
};
const dayKey = (ts?: number) => (ts ? new Date(ts * 1000).toDateString() : '');
const groupLabel = (ts?: number) => {
  if (!ts) return '更早';
  const d = new Date(ts * 1000);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const day = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((today - day) / 86400000);
  if (diff <= 0) return '今天';
  if (diff === 1) return '昨天';
  if (diff < 7) return '本周';
  return '更早';
};

/** Three families of the session status. Anything the rail does not know is "待继续 · 失败" and shows its raw value. */
type Family = 'running' | 'done' | 'idle';
const family = (s: AgentSession): Family => (s.status === 'running' || s.status === 'waiting_approval' ? 'running' : s.status === 'done' ? 'done' : 'idle');
const KNOWN: Record<string, string> = { done: '已完成', idle: '待继续', running: '执行中', waiting_approval: '待审批', failed: '失败', error: '失败', cancelled: '已取消' };
const statusLabel = (s: AgentSession) => KNOWN[s.status || 'idle'] || s.status || '待继续';
const statusGlyph = (s: AgentSession): GlyphKind => (
  s.status === 'done' ? 'done' : s.status === 'running' ? 'running' : s.status === 'waiting_approval' ? 'attention'
    : s.status === 'failed' || s.status === 'error' ? 'failed' : 'paused');
const statusTone = (s: AgentSession) => (
  s.status === 'done' ? 'text-jz-teal-ink' : s.status === 'running' ? 'text-jz-brand' : s.status === 'waiting_approval' ? 'text-jz-amber-ink'
    : s.status === 'failed' || s.status === 'error' ? 'text-jz-red' : 'text-jz-ink-2');

type StatusKey = 'all' | 'running' | 'done' | 'open' | 'idle';
const STATUS: Array<{ key: StatusKey; label: string; test: (s: AgentSession) => boolean }> = [
  { key: 'all', label: '全部', test: () => true },
  { key: 'running', label: '进行中', test: (s) => family(s) === 'running' },
  { key: 'done', label: '已完成', test: (s) => family(s) === 'done' },
  { key: 'open', label: '未完成', test: (s) => family(s) !== 'done' },
  { key: 'idle', label: '待继续·失败', test: (s) => family(s) === 'idle' },
];

const riskScore = (r?: AgentSession['risk']) => (r ? r.critical * 1000 + r.high * 100 + r.medium * 10 + r.low : 0);

interface Group { key: string; label: string; items: AgentSession[]; risk?: AgentSession['risk'] }

export const AgentSidebar: React.FC<{
  sessions: AgentSession[];
  current: string;
  onNew: () => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onBatchDelete: (ids: string[]) => void;
  className?: string;
  /** Set while the session list has not been read: counts are hidden and the list says this word. */
  listWord?: string;
}> = ({ sessions, current, onNew, onSelect, onDelete, onBatchDelete, className = '', listWord }) => {
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<'tasks' | 'tests'>('tasks');
  const [status, setStatus] = useState<StatusKey>('all');
  const [groupBy, setGroupBy] = useState<'time' | 'task'>('time');
  const [sortBy, setSortBy] = useState<'recent' | 'risk'>('recent');
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [onlyRisk, setOnlyRisk] = useState(false);
  const [manage, setManage] = useState(false);
  // The session whose delete opened the confirm keeps its button shown, so focus can return to it.
  const [hold, setHold] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [size, setSize] = useState<number>(AGENT_RAIL_PAGE_SIZES[0]);
  const [page, setPage] = useState(1);
  const [jump, setJump] = useState('');

  const real = useMemo(() => sessions.filter((s) => sessionMeta(s).kind === 'task'), [sessions]);
  const tests = useMemo(() => sessions.filter((s) => sessionMeta(s).kind !== 'task'), [sessions]);
  const kw = q.trim().toLowerCase();
  // A search looks through every session, as before; without one the switch picks tasks or tests.
  const searched = useMemo(() => (kw
    ? sessions.filter((s) => [s.title, s.id, s.status, s.task_id, s.preview].some((v) => String(v || '').toLowerCase().includes(kw)))
    : (tab === 'tests' ? tests : real)), [kw, sessions, tab, tests, real]);
  const riskPool = useMemo(() => (onlyRisk ? searched.filter((s) => !!s.risk && (s.risk.critical > 0 || s.risk.high > 0)) : searched), [searched, onlyRisk]);
  const counts = useMemo(() => Object.fromEntries(STATUS.map((o) => [o.key, riskPool.filter(o.test).length])) as Record<StatusKey, number>, [riskPool]);
  const visible = useMemo(() => riskPool.filter(STATUS.find((o) => o.key === status)!.test), [riskPool, status]);

  // Groups over the whole filtered list (risk order applies to task groups, as before), flattened so a page is a slice.
  const ordered = useMemo(() => {
    const order: string[] = [];
    const map = new Map<string, Group>();
    for (const s of visible) {
      const key = groupBy === 'task' ? (s.task_id != null ? `task-${s.task_id}` : 'unassigned') : dayKey(s.updated_at);
      if (!map.has(key)) {
        map.set(key, { key, label: groupBy === 'task' ? (s.task_id != null ? `任务 #${s.task_id}` : '未关联任务') : groupLabel(s.updated_at), items: [], risk: s.risk });
        order.push(key);
      }
      map.get(key)!.items.push(s);
    }
    const groups = order.map((k) => map.get(k)!);
    if (groupBy === 'task' && sortBy === 'risk') groups.sort((a, b) => riskScore(b.risk) - riskScore(a.risk));
    return groups.flatMap((g) => g.items.map((s) => ({ s, g })));
  }, [visible, groupBy, sortBy]);

  const total = ordered.length;
  const pages = Math.max(1, Math.ceil(total / size));
  const safePage = Math.min(page, pages);
  // Any change of what is listed starts again at page 1.
  useEffect(() => { setPage(1); }, [kw, tab, status, onlyRisk, groupBy, sortBy, size]);
  // The current session changed from outside (new session, ?task=, back from 系统): show the page that holds it.
  const lastCurrent = useRef(current);
  useEffect(() => {
    if (current === lastCurrent.current) return;
    const i = ordered.findIndex((x) => x.s.id === current);
    if (i < 0) return; // not listed yet (the list is still being read): try again when it arrives
    lastCurrent.current = current;
    setPage(Math.floor(i / size) + 1);
  }, [current, ordered, size]);
  const from = (safePage - 1) * size;
  const slice = ordered.slice(from, from + size);
  // Groups inside the page: a group that began on an earlier page says so.
  const pageGroups = useMemo(() => {
    const out: Array<{ g: Group; cont: boolean; items: AgentSession[] }> = [];
    slice.forEach((x, n) => {
      const last = out[out.length - 1];
      if (last && last.g === x.g) last.items.push(x.s);
      else out.push({ g: x.g, cont: n === 0 && from > 0 && ordered[from - 1]?.g === x.g, items: [x.s] });
    });
    return out;
  }, [slice, from, ordered]);

  const listRef = useRef<HTMLDivElement>(null);
  const rowKey = (e: React.KeyboardEvent<HTMLDivElement>, s: AgentSession) => {
    if (e.target !== e.currentTarget) return;
    const rows = [...(listRef.current?.querySelectorAll<HTMLElement>('[data-agent-session-item]') || [])];
    const i = rows.indexOf(e.currentTarget);
    const go = (j: number) => { e.preventDefault(); rows[Math.max(0, Math.min(rows.length - 1, j))]?.focus(); };
    if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(rows.length - 1);
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(s); }
  };
  const activate = (s: AgentSession) => {
    if (manage) setSelected((prev) => { const n = new Set(prev); if (n.has(s.id)) n.delete(s.id); else n.add(s.id); return n; });
    else onSelect(s.id);
  };
  const toGo = (n: number) => { setPage(Math.max(1, Math.min(pages, n))); listRef.current?.scrollTo?.({ top: 0 }); };

  const seg = (on: boolean) => cx('h-7 min-w-0 truncate whitespace-nowrap rounded-control px-2 text-body', on ? 'bg-jz-raised font-semibold text-jz-ink shadow-card' : 'text-jz-ink-2 hover:text-jz-ink');
  const opt = (on: boolean) => cx('h-6 whitespace-nowrap rounded-control px-1.5 text-meta', on ? 'bg-jz-brand-soft font-medium text-jz-ink' : 'text-jz-ink-2 hover:bg-jz-surface-2 hover:text-jz-ink');
  const statusWord = STATUS.find((o) => o.key === status)!.label;
  const clearFilters = () => { setQ(''); setStatus('all'); setOnlyRisk(false); };

  const renderRow = (s: AgentSession, si: number) => {
    const active = current === s.id;
    const picked = selected.has(s.id);
    const isTask = groupBy === 'task';
    return (
      <div key={s.id} data-agent-session-item={s.id} data-agent-selected={picked ? '1' : '0'} data-agent-session-index={si + 1}
        role="button" tabIndex={0} data-focus-inset aria-current={active ? 'true' : undefined} aria-pressed={manage ? picked : undefined}
        onClick={() => activate(s)} onKeyDown={(e) => rowKey(e, s)}
        className={cx('group relative flex min-h-[72px] cursor-pointer items-start gap-2.5 border-b border-jz-divider py-3 pl-4 pr-3',
          active ? 'jz-current bg-jz-selected' : 'hover:bg-jz-surface-2')}>
        {manage && (
          <span aria-hidden className={cx('mt-0.5 grid h-4 w-4 flex-none place-items-center rounded-tag border', picked ? 'border-jz-brand bg-jz-brand text-jz-on-brand' : 'border-jz-border-strong bg-jz-surface')} data-agent-check>
            {picked && <Check size={11} />}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="truncate text-body font-semibold text-jz-ink" title={s.title || '(未命名)'} data-agent-session-title>{s.title || '(未命名)'}</div>
          {!!s.preview && <div className="mt-0.5 line-clamp-2 break-words text-label text-jz-ink-2" data-agent-session-preview>{s.preview}</div>}
          <div className="mt-1 flex min-w-0 items-center gap-2 text-meta" data-agent-session-meta>
            <span className="min-w-0 truncate font-mono text-mono tnum text-jz-muted">
              {s.task_id != null && !isTask ? `#${s.task_id} · ` : ''}{fmt(s.updated_at)}
            </span>
            <span className={cx('ml-auto inline-flex flex-none items-center gap-1 font-medium', statusTone(s))} data-agent-session-status={family(s)}>
              <StatusGlyph kind={statusGlyph(s)} />{statusLabel(s)}
            </span>
          </div>
        </div>
        {!manage && <button type="button" onClick={(e) => { e.stopPropagation(); setHold(s.id); onDelete(s.id); }} data-agent-delete aria-label={`删除会话：${s.title || '(未命名)'}`} title="删除会话"
          className={cx(hold === s.id ? 'grid' : 'hidden group-hover:grid group-focus-within:grid', 'h-7 w-7 flex-none place-items-center rounded-control text-jz-muted hover:bg-jz-red-soft hover:text-jz-red')}>
          <Trash2 size={14} aria-hidden />
        </button>}
      </div>
    );
  };

  return (
    <div className={cx('flex w-[312px] flex-none flex-col border-r border-jz-border bg-jz-surface max-[1279px]:w-[280px] max-[1023px]:w-[min(320px,86vw)]', className)} data-agent-sidebar>
      <div className="flex-none space-y-2.5 border-b border-jz-border px-3 pb-3 pt-3" data-agent-rail-head>
        <button type="button" onClick={onNew} data-agent-new
          className="flex h-10 w-full items-center justify-center gap-2 rounded-control bg-jz-brand px-3 text-body font-semibold text-jz-on-brand transition-colors duration-fast hover:bg-jz-brand/90">
          <MessageSquarePlus size={18} aria-hidden /> 新建 Agent 会话
        </button>
        <div className="relative">
          <Search size={16} aria-hidden className="absolute left-2.5 top-1/2 -translate-y-1/2 text-jz-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} data-agent-search type="search"
            placeholder="搜索会话 / 标题 / 任务" aria-label="搜索 Agent 会话"
            className="h-jz-control w-full rounded-control border border-jz-border-strong/60 bg-jz-raised pl-8 pr-2.5 text-label text-jz-ink placeholder:text-jz-muted" />
        </div>
        <div className="grid grid-cols-2 gap-0.5 rounded-control bg-jz-surface-2 p-0.5" role="tablist" aria-label="会话类别" data-agent-session-tabs>
          {([['tasks', '任务', real.length], ['tests', '测试', tests.length]] as const).map(([k, label, n]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} data-agent-tab={k} className={seg(tab === k)}>
              {label} {!listWord && <span className="font-mono text-mono tnum text-jz-muted">{n}</span>}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="状态" data-agent-status-filter>
          {STATUS.map((o) => (
            <button key={o.key} type="button" role="radio" aria-checked={status === o.key} onClick={() => setStatus(o.key)} data-agent-status={o.key}
              className={cx('inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-pill border px-2.5 text-meta',
                status === o.key ? 'border-jz-brand bg-jz-brand-soft font-medium text-jz-ink' : 'border-jz-border bg-jz-surface text-jz-ink-2 hover:border-jz-border-strong hover:text-jz-ink')}>
              {o.label}{!listWord && <span className="font-mono text-mono tnum text-jz-muted" data-agent-status-count={o.key}>{counts[o.key]}</span>}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-x-1 gap-y-1 text-meta text-jz-muted" data-agent-group-switch>
          <span className="pr-0.5">更多</span>
          <button type="button" onClick={() => setGroupBy('time')} data-agent-group-time aria-pressed={groupBy === 'time'} className={opt(groupBy === 'time')}>按时间</button>
          <button type="button" onClick={() => setGroupBy('task')} data-agent-group-task aria-pressed={groupBy === 'task'} className={opt(groupBy === 'task')}>按任务</button>
          <button type="button" onClick={() => setSortBy((v) => (v === 'risk' ? 'recent' : 'risk'))} data-agent-sort-risk aria-pressed={sortBy === 'risk'}
            disabled={groupBy !== 'task'} title={groupBy === 'task' ? '任务组按风险排序（再点一次恢复最近顺序）' : '按任务分组时可用'}
            className={cx(opt(sortBy === 'risk' && groupBy === 'task'), 'disabled:cursor-not-allowed disabled:text-jz-muted disabled:hover:bg-transparent')}>按风险</button>
          <button type="button" onClick={() => setOnlyRisk((v) => !v)} data-agent-only-risk aria-pressed={onlyRisk} className={opt(onlyRisk)}>只看高危</button>
          <button type="button" onClick={() => { setManage((v) => !v); setSelected(new Set()); }} data-agent-manage={manage ? '1' : '0'} aria-pressed={manage}
            title={manage ? '退出批量管理' : '批量管理会话'} className={cx(opt(manage), 'ml-auto inline-flex items-center gap-1')}>
            <CheckSquare size={14} aria-hidden />批量
          </button>
        </div>
      </div>

      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto [scroll-padding-bottom:var(--jz-space-12)]" data-agent-task-tree={groupBy === 'task' ? '1' : '0'} data-agent-list>
        {pageGroups.map(({ g, cont, items }) => {
          const closed = groupBy === 'task' && collapsed.has(g.key);
          return (
            <section key={`${g.key}:${cont}`} data-agent-session-group={g.label} data-agent-task-group={groupBy === 'task' ? g.label : undefined}>
              {groupBy === 'task' ? (
                <button type="button" aria-expanded={!closed} onClick={() => setCollapsed((prev) => { const n = new Set(prev); if (n.has(g.key)) n.delete(g.key); else n.add(g.key); return n; })}
                  data-agent-task-toggle={g.key}
                  className="sticky top-0 z-10 flex h-8 w-full items-center gap-1.5 border-b border-jz-divider bg-jz-surface px-4 text-left text-meta text-jz-ink-2 hover:text-jz-ink">
                  <ChevronDown size={14} aria-hidden className={cx('flex-none transition-transform duration-fast', closed && '-rotate-90')} />
                  <span className="font-mono font-medium">{g.label}{cont ? '（续）' : ''}</span>
                  {!!g.risk?.total && (
                    <span className="ml-auto font-mono text-jz-orange" data-agent-task-risk title={`${g.risk.critical} critical / ${g.risk.high} high / ${g.risk.medium} medium`}>
                      {!!g.risk.critical && `${g.risk.critical}C `}{!!g.risk.high && `${g.risk.high}H`}
                    </span>
                  )}
                  <span className={cx('font-mono tnum text-jz-muted', !g.risk?.total && 'ml-auto')} data-agent-task-summary>{g.items.length}</span>
                </button>
              ) : sortBy === 'risk' ? null : (
                <div className="sticky top-0 z-10 flex h-8 items-center gap-2 border-b border-jz-divider bg-jz-surface px-4 text-meta font-medium text-jz-ink-2">
                  <span>{g.label}{cont ? '（续）' : ''}</span>
                  <span className="ml-auto font-mono tnum text-jz-muted">{g.items.length}</span>
                </div>
              )}
              {!closed && items.map((s) => renderRow(s, g.items.indexOf(s)))}
            </section>
          );
        })}

        {!total && (
          <div className="px-4 py-6 text-label text-jz-ink-2" data-agent-list-empty>
            {listWord ? `会话列表${listWord}。`
              : kw ? '没有匹配的会话。'
              : status !== 'all' ? `没有「${statusWord}」的会话。`
              : onlyRisk ? '没有高风险会话。'
              : tab === 'tests' ? '暂无测试 / 批量会话。'
              : '还没有 Agent 会话。新建后发送一个审计问题，Agent 会调用平台工具并留下完整事件轨迹。'}
            {!listWord && (kw || status !== 'all' || onlyRisk) && (
              <button type="button" onClick={clearFilters} data-agent-clear-filters className="mt-3 block h-8 rounded-control border border-jz-border-strong/60 px-3 text-label text-jz-ink hover:bg-jz-surface-2">清除筛选</button>
            )}
          </div>
        )}
      </div>

      {manage && (
        <div className="flex-none border-t border-jz-border bg-jz-raised px-3 py-2" data-agent-batch-bar>
          <div className="flex items-center gap-1.5 text-meta text-jz-ink-2">
            <span>已选 <b className="font-mono text-jz-ink">{selected.size}</b></span>
            <span className="flex-1" />
            <button type="button" onClick={() => setSelected(new Set(visible.map((s) => s.id)))} className="h-7 rounded-control px-2 hover:bg-jz-surface-2 hover:text-jz-ink">全选 {visible.length} 条</button>
            <button type="button" onClick={() => setSelected(new Set())} className="h-7 rounded-control px-2 hover:bg-jz-surface-2 hover:text-jz-ink">清空</button>
          </div>
          <button type="button" onClick={() => { onBatchDelete([...selected]); setSelected(new Set()); }} disabled={!selected.size} data-agent-batch-delete
            className="mt-1.5 flex h-8 w-full items-center justify-center gap-1 rounded-control bg-jz-red-soft text-label font-semibold text-jz-red hover:bg-jz-red/15 disabled:cursor-not-allowed disabled:opacity-40">
            <Trash2 size={14} aria-hidden /> 删除选中 {selected.size ? `(${selected.size})` : ''}
          </button>
        </div>
      )}

      {!listWord && total > 0 && (
        <nav aria-label="会话分页" className="flex-none space-y-1.5 border-t border-jz-border bg-jz-surface px-3 py-2" data-agent-pager>
          <div className="flex items-center gap-2 text-meta text-jz-ink-2">
            <span className="min-w-0 flex-1 truncate" data-agent-page-range>第 <span className="font-mono tnum">{from + 1}–{Math.min(total, from + size)}</span> 条，共 <span className="font-mono tnum">{total}</span> 条</span>
            <label className="flex flex-none items-center gap-1">
              <span className="sr-only">每页条数</span>
              <select value={size} onChange={(e) => setSize(Number(e.target.value))} data-agent-page-size aria-label="每页条数"
                className="h-7 rounded-control border border-jz-border bg-jz-surface px-1.5 text-meta text-jz-ink">
                {AGENT_RAIL_PAGE_SIZES.map((n) => <option key={n} value={n}>{n} 条/页</option>)}
              </select>
            </label>
          </div>
          {pages > 1 && (
            <div className="flex items-center gap-1.5 text-meta text-jz-ink-2">
              <button type="button" onClick={() => toGo(safePage - 1)} disabled={safePage <= 1} data-agent-page-prev aria-label="上一页"
                className="grid h-7 w-7 place-items-center rounded-control border border-jz-border hover:bg-jz-surface-2 disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft size={14} aria-hidden /></button>
              <span className="font-mono tnum" data-agent-page-current>{safePage} / {pages}</span>
              <button type="button" onClick={() => toGo(safePage + 1)} disabled={safePage >= pages} data-agent-page-next aria-label="下一页"
                className="grid h-7 w-7 place-items-center rounded-control border border-jz-border hover:bg-jz-surface-2 disabled:cursor-not-allowed disabled:opacity-40"><ChevronRight size={14} aria-hidden /></button>
              <form className="ml-auto flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); const n = parseInt(jump, 10); if (n) toGo(n); setJump(''); }}>
                <label htmlFor="agent-page-jump">跳到</label>
                <input id="agent-page-jump" value={jump} onChange={(e) => setJump(e.target.value.replace(/\D/g, ''))} inputMode="numeric" data-agent-page-input
                  aria-label={`跳到第几页（1–${pages}）`} placeholder={String(pages)}
                  className="h-7 w-11 rounded-control border border-jz-border bg-jz-surface px-1.5 text-center font-mono text-mono text-jz-ink" />
                <button type="submit" data-agent-page-go className="h-7 rounded-control border border-jz-border px-2 hover:bg-jz-surface-2">页</button>
              </form>
            </div>
          )}
        </nav>
      )}
    </div>
  );
};

export default AgentSidebar;
