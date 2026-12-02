import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cx } from './cx';
import { useCompactTable } from './useMediaQuery';
import { Select } from './Field';

export interface Column<T> {
  key: string;
  header: React.ReactNode;
  cell: (row: T, index: number) => React.ReactNode;
  /** Numeric columns: right-aligned, tabular numerals. */
  align?: 'left' | 'right' | 'center';
  /** Ids, packages, hashes, timestamps. */
  mono?: boolean;
  /** Tailwind width class for the column (table layout only). */
  width?: string;
  /** In the record-card layout (below 900 px): `title` leads the card, `action` goes to its footer, `hidden` is dropped. */
  card?: 'title' | 'field' | 'action' | 'hidden';
  /** Label used in the card layout when the header is not plain text. */
  label?: string;
  /** The object's name (project, report, app): 15/20 semibold ink, in the table and as the card title. */
  name?: boolean;
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T, index: number) => string | number;
  /** Accessible name of the table. */
  label: string;
  /** compact = 56 px rows (one line), comfortable = 64 px (name + a meta line). */
  density?: 'compact' | 'comfortable';
  onRowClick?: (row: T) => void;
  /** Selection. All three are required together; the page keeps the selected set. */
  selected?: Set<string | number>;
  onToggle?: (key: string | number, row: T) => void;
  onToggleAll?: (keys: Array<string | number>, allSelected: boolean) => void;
  /** Sticky header inside a scrolling parent. */
  stickyHeader?: boolean;
  rowDataAttrs?: (row: T) => Record<string, string | number | undefined>;
  rowClassName?: (row: T) => string | undefined;
  /** data-* hooks for the selection checkboxes, so existing probes keep their targets. */
  /** `cards` forces the record-card layout above 900 px, for tables too wide for their container. */
  layout?: 'auto' | 'cards';
  /** In the forced card layout, set the records in a hairline grid (1 / 2 / 3 across) instead of one column. */
  cardGrid?: boolean;
  /** Narrowest container (px) in which the columns still fit. Below it the table renders as record cards, whatever
   *  the viewport is: a wide table inside a pane next to the rail must not be clipped by that pane. */
  minTableWidth?: number;
  selectAttrs?: { all?: Record<string, string | number | undefined>; row?: (row: T) => Record<string, string | number | undefined> };
  /** Rendered instead of rows (loading / empty / error states supplied by the page, usually via AsyncBoundary). */
  state?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}

const alignCls = (a?: 'left' | 'right' | 'center') => (a === 'right' ? 'text-right' : a === 'center' ? 'text-center' : 'text-left');
const cellCls = <T,>(c: Column<T>) => (c.name ? 'jz-name' : c.align === 'right' ? 'font-mono text-data tnum text-jz-ink' : c.mono ? 'font-mono text-mono text-jz-muted' : '');

/**
 * The one table. Header 36 px on the inset level (12/16 semibold ink-2), rows 56 / 64 px divided by hairlines, names
 * 15/20 semibold, meta 12/16 mono muted, hover as a state layer, a selected row on brand-soft with the 3 px brand bar, semantic <th>, numeric columns
 * right-aligned in mono with tabular figures. Row actions stay visible (never hover-only).
 * Below 900 px it renders the same columns as stacked record cards; never a horizontally scrolling table.
 */
export function DataTable<T>({ columns, rows, rowKey, label, density = 'compact', onRowClick, selected, onToggle, onToggleAll,
  stickyHeader = true, rowDataAttrs, rowClassName, selectAttrs, layout = 'auto', cardGrid, minTableWidth, state, footer, className }: DataTableProps<T>) {
  const viewportNarrow = useCompactTable();
  const boxRef = useRef<HTMLDivElement>(null);
  const [boxNarrow, setBoxNarrow] = useState(false);
  useEffect(() => {
    const el = boxRef.current;
    if (!el || !minTableWidth || typeof ResizeObserver === 'undefined') { setBoxNarrow(false); return; }
    const apply = () => setBoxNarrow(el.clientWidth > 0 && el.clientWidth < minTableWidth);
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => ro.disconnect();
  }, [minTableWidth]);
  // Fallback for a table still wider than its box: it scrolls inside its own box (never the page), with a hint and
  // a fade on the edge that has more columns. Off (and no extra scroll container) whenever the table fits.
  const tableRef = useRef<HTMLTableElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [spill, setSpill] = useState<{ on: boolean; end: boolean }>({ on: false, end: false });
  useEffect(() => {
    const box = boxRef.current, tbl = tableRef.current;
    if (!box || !tbl || typeof ResizeObserver === 'undefined') return;
    const apply = () => {
      const sc = scrollRef.current;
      const on = tbl.offsetWidth > box.clientWidth + 1;
      const end = !!sc && sc.scrollLeft + sc.clientWidth >= sc.scrollWidth - 1;
      setSpill((cur) => (cur.on === on && cur.end === end ? cur : { on, end }));
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(box); ro.observe(tbl);
    const sc = scrollRef.current;
    sc?.addEventListener('scroll', apply, { passive: true });
    return () => { ro.disconnect(); sc?.removeEventListener('scroll', apply); };
  });
  const narrow = viewportNarrow || boxNarrow;
  const compact = narrow || layout === 'cards';
  const selectable = !!(selected && onToggle);
  const keys = rows.map(rowKey);
  const allSelected = selectable && keys.length > 0 && keys.every((k) => selected!.has(k));
  const someSelected = selectable && keys.some((k) => selected!.has(k));
  const rowH = density === 'compact' ? 'h-jz-row' : 'h-jz-row-lg';
  const activate = (row: T) => (e: React.KeyboardEvent) => { if (onRowClick && (e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); onRowClick(row); } };

  if (compact) {
    const title = columns.find((c) => c.card === 'title') ?? columns[0];
    const actions = columns.filter((c) => c.card === 'action');
    const fields = columns.filter((c) => c !== title && c.card !== 'action' && c.card !== 'hidden');
    const grid = !!cardGrid && layout === 'cards' && !viewportNarrow;
    return (
      <div ref={boxRef} className={cx('min-w-0', grid && 'overflow-hidden', className)} data-table-layout="cards">
        {state ?? (
          <ul aria-label={label} className={grid ? '-mb-px -mr-px grid grid-cols-1 table:grid-cols-2 desktop:grid-cols-3' : 'divide-y divide-jz-border'}>
            {rows.map((row, i) => {
              const k = keys[i];
              return (
                <li key={k} {...rowDataAttrs?.(row)} className={cx('flex gap-3 px-4 py-3', grid && 'border-b border-r border-jz-border', rowClassName?.(row))}>
                  {selectable && (
                    <label className="flex h-jz-touch w-6 flex-none items-start justify-center pt-1">
                      <input type="checkbox" className="h-4 w-4 rounded-tag accent-jz-brand" checked={selected!.has(k)} onChange={() => onToggle!(k, row)} aria-label="选择此行" {...selectAttrs?.row?.(row)} />
                    </label>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className={cx('jz-name break-words', onRowClick && 'cursor-pointer')} data-name role={onRowClick ? 'button' : undefined}
                      tabIndex={onRowClick ? 0 : undefined} onClick={onRowClick ? () => onRowClick(row) : undefined} onKeyDown={activate(row)}>
                      {title.cell(row, i)}
                    </div>
                    <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-data">
                      {fields.map((c) => (
                        <React.Fragment key={c.key}>
                          <dt className="text-jz-ink-2">{c.label ?? c.header}</dt>
                          <dd className={cx('min-w-0 break-words text-jz-ink', c.mono && 'font-mono', c.align === 'right' && 'font-mono tnum')}>{c.cell(row, i)}</dd>
                        </React.Fragment>
                      ))}
                    </dl>
                    {actions.length > 0 && <div className="mt-3 flex flex-wrap items-center gap-2">{actions.map((c) => <React.Fragment key={c.key}>{c.cell(row, i)}</React.Fragment>)}</div>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {footer}
      </div>
    );
  }

  return (
    <div ref={boxRef} className={cx('min-w-0', className)} data-table-layout="table">
      {spill.on && (
        <div className="flex items-center justify-end gap-1 px-4 py-1 text-meta text-jz-muted" data-table-scroll-hint>
          左右滑动查看更多列<ChevronRight size={14} aria-hidden />
        </div>
      )}
      <div className="relative">
        <div ref={scrollRef} className={cx(spill.on && 'overflow-x-auto')} data-table-scroll={spill.on ? 'on' : undefined}>
          <table ref={tableRef} aria-label={label} className="w-full border-collapse text-data">
            <thead className={cx(stickyHeader && 'sticky top-0 z-[1]')}>
              <tr className="h-jz-table-head bg-jz-inset text-meta text-jz-ink-2">
                {selectable && (
                  <th scope="col" className="w-9 pl-4 text-left">
                    <input type="checkbox" className="h-4 w-4 rounded-tag accent-jz-brand align-middle" checked={allSelected}
                      ref={(el) => { if (el) el.indeterminate = !allSelected && someSelected; }}
                      onChange={() => onToggleAll?.(keys, allSelected)} aria-label="选择本页全部" {...selectAttrs?.all} />
                  </th>
                )}
                {columns.map((c) => <th key={c.key} scope="col" className={cx('px-3 first:pl-4 last:pr-4 font-semibold whitespace-nowrap', alignCls(c.align), c.width)}>{c.header}</th>)}
              </tr>
            </thead>
            {!state && (
              <tbody>
                {rows.map((row, i) => {
                  const k = keys[i];
                  const on = selectable && selected!.has(k);
                  return (
                    <tr key={k} {...rowDataAttrs?.(row)} aria-selected={selectable ? on : undefined} tabIndex={onRowClick ? 0 : undefined}
                      onClick={onRowClick ? () => onRowClick(row) : undefined} onKeyDown={activate(row)}
                      className={cx(rowH, 'border-t border-jz-border text-jz-ink transition-colors duration-fast hover:bg-jz-hover', on && 'jz-current-row bg-jz-selected hover:bg-jz-selected', onRowClick && 'cursor-pointer', rowClassName?.(row))}>
                      {selectable && (
                        <td className="w-9 pl-4" onClick={(e) => e.stopPropagation()}>
                          <input type="checkbox" className="h-4 w-4 rounded-tag accent-jz-brand align-middle" checked={on} onChange={() => onToggle!(k, row)} aria-label="选择此行" {...selectAttrs?.row?.(row)} />
                        </td>
                      )}
                      {columns.map((c) => (
                        <td key={c.key} {...(c.name ? { 'data-name': '' } : {})} className={cx('px-3 py-2 first:pl-4 last:pr-4 align-middle', alignCls(c.align), cellCls(c))}>{c.cell(row, i)}</td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            )}
          </table>
        </div>
        {spill.on && !spill.end && <div aria-hidden className="jz-scroll-fade pointer-events-none absolute inset-y-0 right-0 w-8" data-table-scroll-fade />}
      </div>
      {state}
      {footer}
    </div>
  );
}

/** Page numbers around the current one: 1 … p-1 p p+1 … last (at most 7 slots). */
const pageWindow = (page: number, pages: number): Array<number | '…'> => {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const lo = Math.max(2, Math.min(page - 1, pages - 4)), hi = Math.min(pages - 1, Math.max(page + 1, 5));
  return [1, ...(lo > 2 ? ['…' as const] : []), ...Array.from({ length: hi - lo + 1 }, (_, i) => lo + i), ...(hi < pages - 1 ? ['…' as const] : []), pages];
};

/**
 * The one pager (projects, tasks, reports and every other list): "第 x–y 条，共 n 条 · 每页 n · 页码 · 跳至".
 * The page owns the numbers; page sizes and their storage stay with the page.
 */
export const Pagination: React.FC<{
  page: number; pageSize: number; total: number; onPage: (p: number) => void;
  onPageSize?: (n: number) => void; pageSizes?: number[]; className?: string; dataAttrs?: Record<string, string | number | undefined>;
  /** Adds a page-number input (Enter to go). */
  jump?: boolean;
  /** data-* hooks for the inner controls, so existing probes keep their targets. */
  controlAttrs?: {
    prev?: Record<string, string | number | undefined>; next?: Record<string, string | number | undefined>;
    jump?: Record<string, string | number | undefined>; size?: (n: number) => Record<string, string | number | undefined>;
    sizeSelect?: Record<string, string | number | undefined>; page?: (p: number) => Record<string, string | number | undefined>;
  };
  /** Replaces the default "第 x–y 条，共 N 条" summary. */
  summary?: React.ReactNode;
}> = ({ page, pageSize, total, onPage, onPageSize, pageSizes = [12, 24, 50, 100], className, dataAttrs, jump = true, controlAttrs, summary }) => {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const cur = Math.min(Math.max(1, page), pages);
  const [to, setTo] = React.useState('');
  const from = total ? (cur - 1) * pageSize + 1 : 0, upto = Math.min(total, cur * pageSize);
  const nav = 'grid h-jz-control min-w-jz-control place-items-center rounded-control px-1.5 text-label text-jz-ink-2 hover:bg-jz-hover hover:text-jz-ink disabled:text-jz-muted disabled:pointer-events-none max-[760px]:h-jz-touch max-[760px]:min-w-jz-touch';
  return (
    <nav aria-label="分页" className={cx('flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-jz-border px-4 py-2.5 text-label text-jz-ink-2', className)} {...dataAttrs} data-pager>
      <span data-pager-summary>{summary ?? <>第 <span className="font-mono tnum text-jz-ink">{from}–{upto}</span> 条，共 <span className="font-mono tnum font-semibold text-jz-ink">{total}</span> 条</>}</span>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {onPageSize && (
          <label className="flex items-center gap-2">
            <span>每页</span>
            <span className="w-24 flex-none">
              <Select value={pageSize} onChange={(e) => onPageSize(Number(e.target.value))} className="font-mono tnum" aria-label="每页条数" {...controlAttrs?.sizeSelect}>
                {pageSizes.map((n) => <option key={n} value={n} {...controlAttrs?.size?.(n)}>{n}</option>)}
              </Select>
            </span>
          </label>
        )}
        <div className="flex items-center gap-0.5">
          <button type="button" className={nav} disabled={cur <= 1} onClick={() => onPage(cur - 1)} aria-label="上一页" title="上一页" {...controlAttrs?.prev}><ChevronLeft size={16} aria-hidden /></button>
          {pageWindow(cur, pages).map((p, i) => p === '…'
            ? <span key={`gap${i}`} aria-hidden className="grid h-jz-control w-6 place-items-center text-jz-muted">…</span>
            : <button key={p} type="button" onClick={() => onPage(p)} aria-label={`第 ${p} 页`} aria-current={p === cur ? 'page' : undefined} {...controlAttrs?.page?.(p)}
                className={cx(nav, 'font-mono tnum', p === cur && 'bg-jz-brand-soft font-semibold text-jz-ink hover:bg-jz-brand-soft', p !== cur && Math.abs(p - cur) > 1 && p !== 1 && p !== pages && 'max-[760px]:hidden')}>{p}</button>)}
          <button type="button" className={nav} disabled={cur >= pages} onClick={() => onPage(cur + 1)} aria-label="下一页" title="下一页" {...controlAttrs?.next}><ChevronRight size={16} aria-hidden /></button>
          <span className="sr-only" aria-live="polite">第 {cur} / {pages} 页</span>
        </div>
        {jump && pages > 1 && (
          <label className="flex items-center gap-2">
            <span>跳至</span>
            <input value={to} inputMode="numeric" aria-label="跳至页码" placeholder="页码" {...controlAttrs?.jump}
              onChange={(e) => setTo(e.target.value.replace(/\D/g, ''))}
              onKeyDown={(e) => { if (e.key === 'Enter') { const p = Number(to); if (p >= 1 && p <= pages) onPage(p); setTo(''); } }}
              className="h-jz-control w-16 rounded-control border border-jz-border-strong bg-jz-surface px-2 text-center font-mono text-label tnum text-jz-ink placeholder:text-jz-muted max-[760px]:h-jz-touch" />
          </label>
        )}
      </div>
    </nav>
  );
};

/** Appears when rows are selected: count on the left, batch actions on the right, clear at the end. */
export const BulkBar: React.FC<{ count: number; onClear: () => void; children: React.ReactNode; className?: string }> = ({ count, onClear, children, className }) => {
  if (count <= 0) return null;
  return (
    <div role="region" aria-label="批量操作" data-bulk-bar className={cx('flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-jz-border bg-jz-brand-soft px-5 py-2 text-label text-jz-ink', className)}>
      <span>已选 <span className="tnum font-semibold">{count}</span> 项</span>
      <div className="flex flex-1 flex-wrap items-center gap-2">{children}</div>
      <button type="button" onClick={onClear} className="rounded-control px-2 h-jz-control text-jz-ink-2 hover:bg-jz-surface hover:text-jz-ink">取消选择</button>
    </div>
  );
};
