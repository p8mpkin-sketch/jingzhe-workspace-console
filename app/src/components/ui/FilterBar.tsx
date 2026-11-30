import React from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { cx } from './cx';
import { Button } from './Button';
import { Popover } from './Popover';

/**
 * The one filter bar for list pages (projects, tasks, reports, evidence, knowledge). Two layers:
 *   1. scope / status tabs (the page passes its Tabs; counts in 12 mono);
 *   2. search + at most three key filters + "更多筛选" (a popover; Escape closes it and returns focus).
 * Every filter has a 12/16 semibold group label above a 32 px control. Filters that are on are repeated under the bar
 * as removable chips with "清除全部". The result count and secondary controls (sort, view) sit on the right.
 * It holds no state: values, defaults, URL parameters and storage stay with the page.
 */
export interface FilterItem {
  key: string;
  /** Group label (12/16 semibold ink-2). */
  label: string;
  control: React.ReactNode;
  /** The value in words while the filter is on (shown as a removable chip); false / undefined when off. */
  active?: React.ReactNode | false;
  onClear?: () => void;
  /** Wraps the control; for probes on the group. */
  dataAttrs?: Record<string, string | number | undefined>;
  /** Width of the group (Tailwind class); defaults to the control's own width. */
  className?: string;
}

const Group: React.FC<{ item: FilterItem; stacked?: boolean }> = ({ item, stacked }) => (
  <div role="group" aria-label={item.label} {...item.dataAttrs} data-filter-group={item.key}
    className={cx('flex min-w-0 flex-col gap-1', stacked ? 'w-full' : 'max-[760px]:flex-1 max-[760px]:basis-[calc(50%-0.75rem)]', item.className)}>
    <span className="text-meta font-semibold text-jz-ink-2" aria-hidden>{item.label}</span>
    {item.control}
  </div>
);

export const FilterBar: React.FC<{
  /** Accessible name of the bar. */
  label: string;
  /** Layer 1: the page's scope / status Tabs. */
  tabs?: React.ReactNode;
  tabsAttrs?: Record<string, string | number | undefined>;
  /** Layer 2, first: the SearchField. */
  search?: React.ReactNode;
  searchLabel?: string;
  /** Key filters shown in the bar (at most three). */
  filters?: FilterItem[];
  /** Further filters, in the "更多筛选" popover. They stay mounted while it is closed. */
  more?: FilterItem[];
  /** Result count, on the right ("12 个项目"). */
  result?: React.ReactNode;
  /** Sort, view and other secondary controls, on the right. */
  trailing?: React.ReactNode;
  onClearAll?: () => void;
  /** data-* hooks on the second layer (search row), so existing probes keep their targets. */
  mainAttrs?: Record<string, string | number | undefined>;
  className?: string;
  children?: React.ReactNode;
} & Omit<React.HTMLAttributes<HTMLDivElement>, 'children'>> = ({
  label, tabs, tabsAttrs, search, searchLabel = '搜索', filters = [], more = [], result, trailing, onClearAll, mainAttrs, className, children, ...rest
}) => {
  const on = [...filters, ...more].filter((f) => f.active != null && f.active !== false && f.active !== '');
  const moreOn = more.filter((f) => f.active != null && f.active !== false && f.active !== '').length;
  return (
    <div role="search" aria-label={label} className={cx('min-w-0', className)} data-filterbar {...rest}>
      {tabs && <div className="border-b border-jz-border px-4 [&>[role=tablist]]:border-b-0" data-filterbar-tabs {...tabsAttrs}>{tabs}</div>}
      <div className="flex flex-wrap items-end gap-x-3 gap-y-3 px-4 py-3" data-filterbar-main {...mainAttrs}>
        {search && (
          <div className="flex min-w-0 flex-1 basis-64 flex-col gap-1 desktop:max-w-md max-[760px]:basis-full" data-filter-group="search">
            <span className="text-meta font-semibold text-jz-ink-2" aria-hidden>{searchLabel}</span>
            {search}
          </div>
        )}
        {filters.map((f) => <Group key={f.key} item={f} />)}
        {more.length > 0 && (
          <div className="flex flex-col gap-1 max-[760px]:flex-1" data-filter-more>
            <span className="text-meta font-semibold text-jz-ink-2" aria-hidden>&nbsp;</span>
            <Popover label="更多筛选" align="end" keepMounted className="w-72 p-3"
              trigger={(tp) => (
                <Button variant="secondary" icon={<SlidersHorizontal size={16} aria-hidden />} {...tp} data-filter-more-toggle className="max-[760px]:w-full">
                  更多筛选{moreOn > 0 && <span className="font-mono tnum text-jz-ink-2" data-filter-more-count>（{moreOn}）</span>}
                </Button>
              )}>
              <div className="flex flex-col gap-3" data-filter-more-panel>
                {more.map((f) => <Group key={f.key} item={f} stacked />)}
              </div>
            </Popover>
          </div>
        )}
        {(result || trailing) && (
          <div className="ml-auto flex min-h-jz-control flex-wrap items-center justify-end gap-3 max-[760px]:ml-0 max-[760px]:w-full max-[760px]:justify-between">
            {result && <span className="whitespace-nowrap text-label text-jz-ink-2" aria-live="polite" data-filter-result>{result}</span>}
            {trailing}
          </div>
        )}
        {children}
      </div>
      {on.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 px-4 pb-3" data-filter-active>
          <span className="text-meta font-semibold text-jz-ink-2">已筛选</span>
          {on.map((f) => (
            <span key={f.key} data-filter-chip={f.key}
              className="inline-flex h-jz-control-sm items-center gap-1 rounded-control border border-jz-border-strong/60 bg-jz-raised pl-2.5 text-label text-jz-ink">
              <span className="text-jz-ink-2">{f.label}：</span><span className="font-medium">{f.active}</span>
              {f.onClear
                ? <button type="button" onClick={f.onClear} aria-label={`清除筛选：${f.label}`} title={`清除筛选：${f.label}`}
                    className="grid h-jz-control-sm w-7 place-items-center rounded-control text-jz-ink-2 hover:bg-jz-hover hover:text-jz-ink"><X size={14} aria-hidden /></button>
                : <span className="w-2" />}
            </span>
          ))}
          {onClearAll && on.length > 1 && <Button size="sm" variant="inline" onClick={onClearAll} data-filter-clear-all>清除全部</Button>}
        </div>
      )}
    </div>
  );
};

/** A small exclusive choice shown as chips with counts (risk level, kind). One active at a time; 32 px. */
export function FilterChips<K extends string>({ items, value, onChange, label, className }: {
  items: Array<{ key: K; label: React.ReactNode; count?: number | null; title?: string; dataAttrs?: Record<string, string | number | undefined> }>;
  value: K; onChange: (k: K) => void; label: string; className?: string;
}) {
  return (
    <div className={cx('flex flex-wrap items-center gap-1', className)} role="group" aria-label={label}>
      {items.map((it) => {
        const active = it.key === value;
        return (
          <button key={it.key} type="button" aria-pressed={active} onClick={() => onChange(it.key)} title={it.title}
            data-active={active ? '1' : ''} {...it.dataAttrs}
            className={cx('inline-flex h-jz-control items-center gap-1.5 whitespace-nowrap rounded-control border px-2.5 text-label transition-colors duration-fast max-[760px]:h-jz-touch',
              active ? 'border-jz-brand bg-jz-brand-soft font-semibold text-jz-ink' : 'border-jz-border-strong/60 bg-jz-raised text-jz-ink-2 hover:border-jz-border-strong hover:text-jz-ink')}>
            {it.label}
            {it.count != null && <span className={cx('font-mono text-mono tnum', active ? 'text-jz-ink-2' : 'text-jz-muted')}>{it.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
