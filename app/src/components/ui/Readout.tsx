import React from 'react';
import { cx } from './cx';

/**
 * Readout: a row of metrics divided by hairlines inside one pane (no card per number, no shadow). One cell = one fact:
 * optional 20 px line icon + label 12/16 ink-2, the value at the metric size (28, 32 from 1440) semibold with tabular
 * figures, an optional hint 12 muted. `text` cells carry a state word at 14 medium instead of a number.
 * `dense` keeps a smaller value (20) for readouts inside a pane header (batch totals).
 */
export interface ReadoutCell {
  label: React.ReactNode;
  value: React.ReactNode;
  hint?: React.ReactNode;
  emphasis?: boolean;
  /** Plain text value (state word) instead of a number. */
  text?: boolean;
  /** 20 px line icon before the label. */
  icon?: React.ReactNode;
  /** Value color for a count that needs attention; the label still names it. */
  tone?: 'finding' | 'danger';
  title?: string;
  dataAttrs?: Record<string, string | number | undefined>;
}

export const Readout: React.FC<{ cells: ReadoutCell[]; className?: string; dense?: boolean; label?: string }> = ({ cells, className, dense, label }) => (
  <dl aria-label={label} data-readout
    className={cx('flex min-w-0 flex-wrap items-stretch overflow-hidden rounded-card border border-jz-border bg-jz-surface', className)}>
    {cells.map((c, i) => (
      <div key={i} title={c.title} {...c.dataAttrs}
        className={cx('min-w-0 flex-1 basis-40 border-jz-border [&:not(:last-child)]:border-r', dense ? 'px-4 py-2' : 'px-4 py-3',
          'max-[760px]:basis-1/2 max-[760px]:border-b')}>
        <dt className="flex min-w-0 items-center gap-2 text-meta font-medium text-jz-ink-2">
          {c.icon && <span aria-hidden className="flex-none text-jz-muted [&_svg]:h-jz-icon-lg [&_svg]:w-jz-icon-lg">{c.icon}</span>}
          <span className="truncate">{c.label}</span>
        </dt>
        <dd className={cx('mt-1 truncate', c.text ? 'text-body font-medium text-jz-ink' : dense ? 'font-display text-headline font-semibold tnum' : 'jz-metric',
          !c.text && (c.tone === 'finding' ? 'text-jz-orange' : c.tone === 'danger' ? 'text-jz-red' : 'text-jz-ink'))} data-readout-value>{c.value}</dd>
        {c.hint && <dd className="mt-0.5 break-words text-meta text-jz-muted">{c.hint}</dd>}
      </div>
    ))}
  </dl>
);
