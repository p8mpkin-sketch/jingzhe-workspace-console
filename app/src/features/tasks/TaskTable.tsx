// The task table. A task is two lines: the row of cells, and under it a line across the remaining columns for the
// failure reason, the live progress or the partial-completion reason. A table from 1024 px, record cards below.
// Activating a row opens the task detail; session and artifacts are explicit buttons in the row. ↑ ↓ move between
// rows. With 100 or 200 per page (`virtual`) only the rows near the viewport are in the DOM (V3 Phase 10): each task is
// its own <tbody> (row + sub-line) measured as it renders, spacers keep the scroll height, the row that holds focus
// always stays rendered, and moving past the render edge scrolls first, then focuses. Selection, select-all, paging
// and requests work on the full `rows` list as before.
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { defaultRangeExtractor, useVirtualizer, type Range } from '@tanstack/react-virtual';
import { cx, tokenLen } from '@/components/ui';
import { TaskActions, TaskCounts, TaskDuration, TaskIdentity, TaskStatus, TaskSubline, hasSubline, type RowHandlers } from './TaskRow';
import type { SessionMap, TaskItem } from './taskModel';
import type { CountsState } from './useTasks';

export interface TaskTableProps {
  rows: TaskItem[];
  sess: SessionMap;
  counts: CountsState;
  users: Record<string, string>;
  now: number;
  focusId: string | null;
  selected: Set<number>;
  onToggle: (id: number) => void;
  onToggleAll: () => void;
  table: boolean;
  showOwner: boolean;
  wide: boolean;
  on: RowHandlers;
  state?: React.ReactNode;
  /** Render only the rows near the viewport (100 or 200 per page). */
  virtual?: boolean;
}

/** The nearest ancestor that scrolls vertically (the page body), or the document. */
const scrollParent = (el: HTMLElement | null): HTMLElement | null => {
  for (let p = el?.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowY; if (o === 'auto' || o === 'scroll') return p; }
  return document.scrollingElement as HTMLElement | null;
};

const interactive = (el: EventTarget | null) => el instanceof Element && !!el.closest('button, a, input, select, textarea, label, [role="menu"], [data-no-row-open]');

export const TaskTable: React.FC<TaskTableProps> = ({ rows, sess, counts, users, now, focusId, selected, onToggle, onToggleAll, table, showOwner, wide, on, state, virtual = false }) => {
  const ids = rows.map((t) => t.id);
  // ── Virtual rows (100 / 200 per page). The scroller is the page body; scrollMargin is where the list starts in it.
  const box = useRef<HTMLDivElement>(null);
  const [scroller, setScroller] = useState<HTMLElement | null>(null);
  const [margin, setMargin] = useState(0);
  const [focusIdx, setFocusIdx] = useState(-1);
  useLayoutEffect(() => {
    if (!virtual) return undefined;
    const sc = scrollParent(box.current); setScroller(sc);
    const measure = () => { if (box.current && sc) setMargin(box.current.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop); };
    measure();
    const ro = typeof ResizeObserver !== 'undefined' && sc ? new ResizeObserver(measure) : null;
    if (ro && sc) ro.observe(sc);
    return () => ro?.disconnect();
  }, [virtual, table]);
  const virt = useVirtualizer({
    count: virtual ? rows.length : 0,
    getScrollElement: () => scroller,
    // Row height comes from the layout token (--jz-row-h-lg: name + meta line); rows are measured once rendered.
    estimateSize: () => (table ? tokenLen('row-h-lg', 64) : 200),
    getItemKey: (i) => rows[i]?.id ?? i,
    overscan: 8,
    scrollMargin: margin,
    rangeExtractor: useCallback((r: Range) => {
      const base = defaultRangeExtractor(r);
      return focusIdx >= 0 && focusIdx < r.count && !base.includes(focusIdx) ? [...base, focusIdx].sort((a, b) => a - b) : base;
    }, [focusIdx]),
  });
  const items = virtual ? virt.getVirtualItems() : [];
  // Each rendered row carries the empty space before it: the rows above the window, and the gap between the window
  // and a row kept rendered outside it (the focused one), so the scroll height stays the full list's height.
  let prevEnd = margin;
  const shown: Array<{ t: TaskItem; i: number; gap: number }> = virtual
    ? items.map((v) => { const gap = Math.max(0, v.start - prevEnd); prevEnd = v.end; return { t: rows[v.index], i: v.index, gap }; }).filter((x) => x.t)
    : rows.map((t, i) => ({ t, i, gap: 0 }));
  const padBottom = virtual && items.length ? virt.getTotalSize() - (items[items.length - 1].end - margin) : 0;
  // Focus a row by index: scroll it into the rendered range first when it is not there yet.
  const pending = useRef<number | null>(null);
  const focusAt = (i: number) => {
    if (i < 0 || i >= rows.length) return;
    setFocusIdx(i);
    const el = box.current?.querySelector<HTMLElement>(`[data-task-row="${rows[i].id}"]`);
    if (el) { el.focus(); return; }
    if (virtual) { pending.current = i; virt.scrollToIndex(i, { align: 'auto' }); }
  };
  useLayoutEffect(() => {
    if (pending.current == null) return;
    const el = box.current?.querySelector<HTMLElement>(`[data-task-row="${rows[pending.current]?.id}"]`);
    if (el) { el.focus(); pending.current = null; }
  });
  // A ?focus= row (the way back from a task detail) is scrolled into the rendered range before the page focuses it.
  useEffect(() => {
    if (!virtual || !focusId) return;
    const i = rows.findIndex((t) => String(t.id) === focusId);
    if (i >= 0) { setFocusIdx(i); virt.scrollToIndex(i, { align: 'auto' }); }
  }, [virtual, focusId, rows]); // eslint-disable-line react-hooks/exhaustive-deps
  const measure = virtual ? virt.measureElement : undefined;
  const allSel = ids.length > 0 && ids.every((id) => selected.has(id));
  const someSel = ids.some((id) => selected.has(id));
  const owner = (t: TaskItem) => users[String(t.user_id)] || (t.user_id != null ? `#${t.user_id}` : '—');
  const open = (t: TaskItem) => (e: React.MouseEvent) => { if (!interactive(e.target) && !window.getSelection()?.toString()) on.openDetail(t); };
  const key = (t: TaskItem, i: number) => (e: React.KeyboardEvent) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); on.openDetail(t); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); focusAt(i + (e.key === 'ArrowDown' ? 1 : -1)); }
  };
  const rowAttrs = (t: TaskItem) => ({
    'data-task-row': t.id, 'data-focused': focusId && String(t.id) === focusId ? '1' : undefined, 'data-selected': selected.has(t.id) ? '1' : undefined,
    'aria-label': `任务 #${t.id} ${t.app_name || t.package || ''}，按回车打开详情`,
  });
  const cols = 5 + (showOwner ? 1 : 0);

  if (!table) {
    return (
      <div ref={box} className="min-w-0" data-table-layout="cards" data-task-table data-virtual={virtual ? '' : undefined}>
        {state ?? (
          <ul aria-label="任务列表" className="divide-y divide-jz-border">
            {shown.map(({ t, i, gap }) => (
              <React.Fragment key={t.id}>
              {gap > 0 && <li aria-hidden style={{ height: gap }} data-virtual-spacer />}
              <li {...rowAttrs(t)} tabIndex={0} onClick={open(t)} onKeyDown={key(t, i)} onFocus={() => setFocusIdx(i)}
                data-index={i} ref={measure}
                className={cx('flex cursor-pointer gap-3 px-4 py-3', selected.has(t.id) ? 'bg-jz-selected' : focusId && String(t.id) === focusId ? 'bg-jz-brand-soft' : 'hover:bg-jz-hover')}>
                <label className="flex h-jz-touch w-6 flex-none items-start justify-center pt-1">
                  <input type="checkbox" className="h-4 w-4 rounded-tag accent-jz-brand" checked={selected.has(t.id)} onChange={() => onToggle(t.id)} aria-label={`选择任务 #${t.id}`} data-sel-row={t.id} />
                </label>
                <div className="min-w-0 flex-1">
                  <TaskIdentity t={t} />
                  <div className="mt-2 flex flex-wrap items-start gap-x-5 gap-y-2">
                    <TaskStatus t={t} />
                    <TaskDuration t={t} now={now} />
                    <span className="flex flex-col"><span className="text-meta text-jz-muted">结果</span><TaskCounts t={t} counts={counts} /></span>
                    <span className="flex flex-col"><span className="text-meta text-jz-muted">负责人</span><span className="font-mono text-meta text-jz-ink-2" data-operator>{owner(t)}</span></span>
                  </div>
                  {hasSubline(t) && <div className="mt-2 border-t border-jz-border pt-2" data-task-sub={t.id} data-no-row-open><TaskSubline t={t} /></div>}
                  <div className="mt-3"><TaskActions t={t} sess={sess} wide={false} on={on} /></div>
                </div>
              </li>
              </React.Fragment>
            ))}
            {padBottom > 0 && <li aria-hidden style={{ height: padBottom }} data-virtual-spacer />}
          </ul>
        )}
      </div>
    );
  }

  return (
    <div ref={box} className="min-w-0" data-table-layout="table" data-task-table data-virtual={virtual ? '' : undefined}>
      <table aria-label="任务列表" className="w-full table-fixed border-collapse text-label">
        <colgroup>
          <col className="w-9" /><col /><col className="w-28 xl:w-36" /><col className="w-24 xl:w-28" /><col className="w-32 xl:w-36" />{showOwner && <col className="w-28" />}<col className={wide ? 'w-72' : 'w-48 xl:w-56'} />
        </colgroup>
        <thead>
          <tr className="h-jz-table-head bg-jz-inset text-meta text-jz-ink-2">
            <th scope="col" className="pl-4 text-left">
              <input type="checkbox" className="h-4 w-4 rounded-tag accent-jz-brand align-middle" checked={allSel} ref={(el) => { if (el) el.indeterminate = !allSel && someSel; }}
                onChange={onToggleAll} aria-label="选择本页全部" data-sel-all />
            </th>
            <th scope="col" className="px-3 text-left font-semibold">任务</th>
            <th scope="col" className="px-3 text-left font-semibold">状态</th>
            <th scope="col" className="px-3 text-left font-semibold">耗时</th>
            <th scope="col" className="px-3 text-left font-semibold" title="评估和渗透两部分的发现数。C/H/M/L 为严重、高、中、低。">结果</th>
            {showOwner && <th scope="col" className="px-3 text-left font-semibold">负责人</th>}
            <th scope="col" className="px-3 pr-4 text-right font-semibold">操作</th>
          </tr>
        </thead>
        {!state && shown.map(({ t, i, gap }) => {
              const sel = selected.has(t.id);
              const focused = !!focusId && String(t.id) === focusId;
              const sub = hasSubline(t);
              const tone = sel ? 'bg-jz-selected' : focused ? 'bg-jz-brand-soft' : '';
              return (
                <React.Fragment key={t.id}>
                {gap > 0 && <tbody aria-hidden data-virtual-spacer><tr style={{ height: gap }}><td colSpan={cols + 1} /></tr></tbody>}
                <tbody data-index={i} ref={measure}>
                  <tr {...rowAttrs(t)} aria-selected={sel} tabIndex={0} onClick={open(t)} onKeyDown={key(t, i)} onFocus={() => setFocusIdx(i)}
                    className={cx('h-jz-row-lg cursor-pointer border-t border-jz-border text-data text-jz-ink transition-colors duration-fast', tone || 'hover:bg-jz-hover')}>
                    <td className="pl-4 align-top pt-3" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" className="h-4 w-4 rounded-tag accent-jz-brand align-middle" checked={sel} onChange={() => onToggle(t.id)} aria-label={`选择任务 #${t.id}`} data-sel-row={t.id} />
                    </td>
                    <td className="px-3 py-2 align-top"><TaskIdentity t={t} /></td>
                    <td className="px-3 py-2 align-top"><TaskStatus t={t} /></td>
                    <td className="px-3 py-2 align-top"><TaskDuration t={t} now={now} /></td>
                    <td className="px-3 py-2 align-top"><TaskCounts t={t} counts={counts} /></td>
                    {showOwner && <td className="px-3 py-2 align-top"><span className="block truncate font-mono text-mono text-jz-ink-2" data-operator title={t.user_id != null ? `uid=${t.user_id}` : ''}>{owner(t)}</span></td>}
                    <td className="px-3 py-2 pr-4 align-top"><TaskActions t={t} sess={sess} wide={wide} dense on={on} /></td>
                  </tr>
                  {sub && (
                    <tr data-task-sub={t.id} className={cx('text-jz-ink', tone)}>
                      <td />
                      <td colSpan={cols} className="px-3 pb-2.5 pr-4 pt-0"><TaskSubline t={t} /></td>
                    </tr>
                  )}
                </tbody>
                </React.Fragment>
              );
            })}
        {!state && padBottom > 0 && <tbody aria-hidden data-virtual-spacer><tr style={{ height: padBottom }}><td colSpan={cols + 1} /></tr></tbody>}
      </table>
      {state}
    </div>
  );
};
