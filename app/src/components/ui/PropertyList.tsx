// Property list (high-density rework): key 12/16 ink-2, value 13/18 ink, one row per property. Used by the finding
// detail, the log detail and the evidence inspector so the three read the same. Not exported from ./index (lazy pages
// import it by path), so it stays out of the first-load bundle.
import React from 'react';
import { cx } from './cx';

export const PropertyList: React.FC<{ children: React.ReactNode; className?: string } & React.HTMLAttributes<HTMLDListElement>> = ({ children, className, ...rest }) => (
  <dl className={cx('grid min-w-0 grid-cols-[minmax(4rem,auto)_minmax(0,1fr)] gap-x-3', className)} data-property-list {...rest}>{children}</dl>
);

export const Property: React.FC<{ k: React.ReactNode; children: React.ReactNode; mono?: boolean; className?: string }> = ({ k, children, mono, className }) => (
  <>
    <dt className="py-1 text-meta text-jz-ink-2">{k}</dt>
    <dd className={cx('min-w-0 break-words py-1 text-label text-jz-ink', mono && 'font-mono', className)}>{children}</dd>
  </>
);

/** Sub-section heading inside a pane: 13/18 semibold ink, never grey. */
export const Subhead: React.FC<{ children: React.ReactNode; className?: string; as?: 'h3' | 'h4' }> = ({ children, className, as: H = 'h4' }) => (
  <H className={cx('text-label font-semibold text-jz-ink', className)}>{children}</H>
);
