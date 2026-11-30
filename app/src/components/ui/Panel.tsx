import React from 'react';
import { cx } from './cx';
import { StatusGlyph, type GlyphKind } from './StatusGlyph';

/** Pane for one distinct object or one grouped action: header (title, description, action) + body + optional footer.
 *  Bounded by a hairline; it does not float (no shadow). */
export const Panel: React.FC<{
  title?: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; footer?: React.ReactNode;
  /** Remove body padding (tables and lists run edge to edge). */
  flush?: boolean; children?: React.ReactNode; className?: string; bodyClassName?: string;
} & Omit<React.HTMLAttributes<HTMLElement>, 'title'>> = ({ title, description, actions, footer, flush, children, className, bodyClassName, ...rest }) => (
  <section className={cx('min-w-0 rounded-card border border-jz-border bg-jz-surface', !className?.includes('overflow-') && 'overflow-hidden', className)} {...rest}>
    {(title || actions) && (
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-3 border-b border-jz-border px-4 py-2">
        <div className="min-w-0">
          {title && <h3 className="text-section font-semibold text-jz-ink [&_svg]:text-jz-muted">{title}</h3>}
          {description && <p className="mt-0.5 text-label text-jz-ink-2">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    )}
    <div className={cx(!flush && 'p-4', bodyClassName)}>{children}</div>
    {footer && <div className="border-t border-jz-border bg-jz-inset/60 px-4 py-2">{footer}</div>}
  </section>
);

/**
 * Metric (visual rework): 20 px line icon + label 12/16 ink-2 on one line, the value at the metric size (28, 32 from
 * 1440) semibold tabular, an optional hint 12 muted. `tone` colors the icon, label and value (without an icon a status
 * glyph goes before the label), so a failed or critical count is said by shape, word and color. `loading` shows a skeleton, never 0.
 * `bare` drops the card frame for cells inside a MetricRow. Pass onClick to make the whole metric a button.
 */
export type MetricTone = 'default' | 'success' | 'attention' | 'danger' | 'finding';
const TONE_TEXT: Record<MetricTone, string> = { default: 'text-jz-ink', success: 'text-jz-teal', attention: 'text-jz-amber', danger: 'text-jz-red', finding: 'text-jz-orange' };
const TONE_GLYPH: Record<MetricTone, GlyphKind | null> = { default: null, success: 'done', attention: 'attention', danger: 'failed', finding: 'attention' };
export const Metric: React.FC<{
  label: React.ReactNode; value: React.ReactNode; hint?: React.ReactNode; icon?: React.ReactNode;
  tone?: MetricTone; loading?: boolean; bare?: boolean; className?: string;
  /** Inside a MetricRow rendered as a <dl>: label is a <dt>, value and hint are <dd>. */
  definition?: boolean;
} & Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> & { title?: string }> = ({ label, value, hint, icon, tone = 'default', loading, bare, definition, className, onClick, ...rest }) => {
  const glyph = TONE_GLYPH[tone];
  const L = definition ? 'dt' : 'div'; const V = definition ? 'dd' : 'div';
  return (
    <div data-metric data-metric-tone={tone} className={cx('relative min-w-0 px-4 py-3', !bare && 'overflow-hidden rounded-card border border-jz-border bg-jz-surface',
        onClick && 'cursor-pointer transition-colors duration-fast hover:bg-jz-hover', className)}
      onClick={onClick} {...(onClick ? { role: 'button', tabIndex: 0, onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.currentTarget.click(); } } } : {})} {...rest}>
      <L className="flex min-w-0 items-center gap-2">
        {icon && <span aria-hidden className={cx('flex-none [&_svg]:h-jz-icon-lg [&_svg]:w-jz-icon-lg', tone === 'default' ? 'text-jz-muted' : TONE_TEXT[tone])}>{icon}</span>}
        <span className={cx('min-w-0 flex-1 truncate text-meta font-medium', tone === 'danger' ? 'text-jz-red' : tone === 'finding' ? 'text-jz-orange' : 'text-jz-ink-2')} data-metric-label>
          {glyph && !icon && <StatusGlyph kind={glyph} className={cx('mr-1 inline align-[-2px]', TONE_TEXT[tone])} />}{label}
        </span>
      </L>
      {loading
        ? <V className="mt-2 h-8 w-20 rounded-control bg-jz-surface-2 motion-safe:animate-pulse" role="status" aria-label="读取中" />
        : <V className={cx('jz-metric mt-1.5 min-w-0 truncate', TONE_TEXT[tone])} data-metric-value>{value}</V>}
      {hint && <V className="mt-1 truncate text-meta text-jz-muted" data-metric-hint>{hint}</V>}
    </div>
  );
};

/** Metric row: cells divided by hairlines inside one pane (no floating cards). 2 across on phones, 4 on tablets,
 *  all in one row from 1280. */
export const MetricRow: React.FC<{ children: React.ReactNode; label?: string; className?: string; cols?: number; definition?: boolean; rowAttrs?: Record<string, string | number | undefined> } & React.HTMLAttributes<HTMLDivElement>> =
  ({ children, label, className, cols, definition, rowAttrs, ...rest }) => {
  const R = definition ? 'dl' : 'div';
  return (
    <div className={cx('min-w-0 overflow-hidden rounded-card border border-jz-border bg-jz-surface', className)} {...rest}>
      <R role={definition ? undefined : 'group'} aria-label={label} data-metric-row {...rowAttrs}
        className={cx('-mb-px -mr-px grid grid-cols-2 tablet:grid-cols-4 [&>*]:border-b [&>*]:border-r [&>*]:border-jz-border',
          cols === 7 ? 'xl:grid-cols-7' : cols === 6 ? 'xl:grid-cols-6' : cols === 5 ? 'xl:grid-cols-5' : cols === 3 ? 'tablet:grid-cols-3' : '')}>
        {children}
      </R>
    </div>
  );
};

/** Metric row on the shared grid: 4 across on desktop, 2 on tablet and mobile. */
export const MetricGrid: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className }) => (
  <div className={cx('grid grid-cols-2 gap-3 desktop:grid-cols-4 desktop:gap-4', className)}>{children}</div>
);

/** Card for one object in an index grid (project, knowledge entry): name, meta, body, footer with the primary action. */
export const ObjectCard: React.FC<{
  title: React.ReactNode; subtitle?: React.ReactNode; badge?: React.ReactNode; media?: React.ReactNode;
  children?: React.ReactNode; footer?: React.ReactNode; className?: string;
  /** Tighter padding for secondary lists; put the open action in `badge` and leave `footer` out. */
  compact?: boolean;
} & Omit<React.HTMLAttributes<HTMLElement>, 'title'>> = ({ title, subtitle, badge, media, children, footer, compact, className, ...rest }) => (
  <article className={cx('flex min-w-0 flex-col rounded-card border border-jz-border bg-jz-surface transition-colors duration-fast hover:border-jz-border-strong', className)} {...rest}>
    <div className={cx('flex items-start gap-3', compact ? 'px-4 pb-2 pt-3' : 'p-4')}>
      {media && <div className="flex-none">{media}</div>}
      <div className="min-w-0 flex-1">
        <h3 className="jz-name break-words" data-name>{title}</h3>
        {subtitle && <div className="mt-0.5 text-meta text-jz-muted">{subtitle}</div>}
      </div>
      {badge && <div className="flex-none">{badge}</div>}
    </div>
    {children && <div className={cx('flex-1', compact ? 'px-4 pb-3' : 'px-4 pb-4')}>{children}</div>}
    {footer && <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-jz-border bg-jz-inset/60 px-4 py-2">{footer}</div>}
  </article>
);
