import React from 'react';
import { cx } from './cx';
import { SEVERITY_LABEL } from './stateDictionary';
import { StatusGlyph, type GlyphKind } from './StatusGlyph';

export type SevLevel = 'critical' | 'high' | 'medium' | 'low' | 'safe' | 'info';
/** Severity = glyph + word (+ count), never a tinted capsule (visual rework). Critical and high share the finding hue
 *  (orange) and differ by weight; medium is amber; red is never a finding color. */
const SEV: Record<SevLevel, { kind: GlyphKind; glyph: string; text: string }> = {
  critical: { kind: 'attention', glyph: 'text-jz-sev-critical', text: 'font-semibold text-jz-sev-critical' },
  high: { kind: 'attention', glyph: 'text-jz-sev-high', text: 'font-medium text-jz-sev-high' },
  medium: { kind: 'attention', glyph: 'text-jz-sev-medium', text: 'font-medium text-jz-sev-medium' },
  low: { kind: 'neutral', glyph: 'text-jz-sev-low', text: 'text-jz-ink-2' },
  safe: { kind: 'done', glyph: 'text-jz-teal', text: 'text-jz-teal' },
  info: { kind: 'neutral', glyph: 'text-jz-muted', text: 'text-jz-ink-2' },
};

/** Finding severity. Always carries text; children default to the level's label. */
export const Badge: React.FC<{ level?: SevLevel; className?: string; children?: React.ReactNode }> =
  ({ level = 'info', className, children }) => (
    <span data-severity={level} className={cx('inline-flex items-center gap-1 whitespace-nowrap text-label', SEV[level].text, className)}>
      <StatusGlyph kind={SEV[level].kind} className={SEV[level].glyph} />
      {children ?? SEVERITY_LABEL[level]}
    </span>
  );
export const SeverityBadge = Badge;

/** Neutral label for categories and keywords. Mono only when the value is an id, package or hash. */
export const Tag: React.FC<{ children: React.ReactNode; mono?: boolean; className?: string; title?: string }> = ({ children, mono, className, title }) => (
  <span title={title} className={cx('inline-flex items-center h-6 max-w-full px-2 rounded-tag bg-jz-surface-2 text-meta text-jz-ink-2', mono && 'font-mono', className)}>
    <span className="truncate">{children}</span>
  </span>
);
