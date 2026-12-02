// Pane header (high-density rework): the head of a detail pane or inspector. An optional lead line (marks such as the
// priority and status), the title at 18/24 semibold ink, an optional sub line (12 mono ink-2: a rule, an id) and the
// pane's controls on the right. The title is optional: a drawer already shows it in its own bar. Not exported from ./index: lazy pages import it by path, so it stays out of first load.
import React from 'react';
import { cx } from './cx';

export const PaneHeader: React.FC<{
  lead?: React.ReactNode; title?: React.ReactNode; sub?: React.ReactNode; actions?: React.ReactNode; children?: React.ReactNode;
  titleId?: string; titleAttrs?: Record<string, string | undefined>; as?: 'h2' | 'h3'; className?: string;
} & Omit<React.HTMLAttributes<HTMLDivElement>, 'title'>> = ({ lead, title, sub, actions, children, titleId, titleAttrs, as: H = 'h3', className, ...rest }) => (
  <div className={cx('relative min-w-0 flex-none border-b border-jz-border px-4 py-3', className)} data-pane-header {...rest}>
    {(lead || actions) && (
      <div className="flex min-w-0 items-center gap-x-3 gap-y-1">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">{lead}</div>
        {actions && <div className="flex flex-none items-center">{actions}</div>}
      </div>
    )}
    {title != null && <H id={titleId} className={cx('break-words text-title font-semibold text-jz-ink', !!(lead || actions) && 'mt-2')} {...titleAttrs}>{title}</H>}
    {sub && <div className="mt-0.5 min-w-0 break-words font-mono text-mono text-jz-ink-2">{sub}</div>}
    {children}
  </div>
);
