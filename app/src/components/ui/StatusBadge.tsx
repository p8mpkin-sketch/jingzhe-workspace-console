import React from 'react';
import { cx } from './cx';
import { stateOf, type Tone } from './stateDictionary';
import { StatusGlyph, type GlyphKind } from './StatusGlyph';

/**
 * Status = glyph + word, never color alone and never a pill (V3): the shape says the state, the word names it.
 * Tones: success / attention / danger / neutral / brand. A machine `status` picks a more specific glyph
 * (running, queued, paused, failed …) from the same fixed set.
 * Legacy tones (critical / high / medium / low / info) render as glyph + word in the finding colors; `custom` takes its
 * colors from className. No status is a tinted capsule.
 */
export type StatusTone = Tone | 'critical' | 'high' | 'medium' | 'low' | 'info' | 'custom';

const DOT: Record<Tone, GlyphKind> = { success: 'done', attention: 'attention', danger: 'failed', neutral: 'queued', brand: 'active' };
/** Machine values whose shape is more specific than their tone. */
const BY_STATUS: Record<string, GlyphKind> = {
  running: 'running', generating: 'running', queued: 'queued', pending: 'queued', paused: 'paused', interrupted: 'paused',
  waiting_login: 'blocked', manual_required: 'blocked', cancelled: 'neutral', skipped: 'neutral', closed: 'neutral', rejected: 'neutral',
  offline: 'queued', online: 'active',
};
/** Severity-like legacy tones render as glyph + word too (visual rework): no tinted capsule. Critical and high share
 *  the finding hue (orange) and differ by weight; red is never a finding. */
const LEGACY: Record<'critical' | 'high' | 'medium' | 'low' | 'info', { kind: GlyphKind; glyph: string; text: string }> = {
  critical: { kind: 'attention', glyph: 'text-jz-sev-critical', text: 'font-semibold text-jz-sev-critical' },
  high: { kind: 'attention', glyph: 'text-jz-sev-high', text: 'font-medium text-jz-sev-high' },
  medium: { kind: 'attention', glyph: 'text-jz-sev-medium', text: 'font-medium text-jz-sev-medium' },
  low: { kind: 'neutral', glyph: 'text-jz-sev-low', text: 'text-jz-ink-2' },
  info: { kind: 'neutral', glyph: 'text-jz-muted', text: 'text-jz-ink-2' },
};
const isTone = (t: StatusTone): t is Tone => t in DOT;

export const StatusBadge: React.FC<{
  tone?: StatusTone;
  /** Machine status value; label and tone are read from the state dictionary. Overrides `tone`. */
  status?: string | null;
  className?: string;
  title?: string;
  children?: React.ReactNode;
}> = ({ tone = 'info', status, className, title, children }) => {
  const def = status !== undefined ? stateOf(status) : null;
  const t: StatusTone = def ? def.tone : tone;
  if (isTone(t)) {
    const kind = (status && BY_STATUS[status]) || DOT[t];
    return (
      <span title={title} data-status-badge={t} data-status={status ?? undefined}
        className={cx('inline-flex items-center gap-1.5 whitespace-nowrap text-label', t === 'danger' ? 'font-medium text-jz-red' : t === 'neutral' ? 'text-jz-ink-2' : 'text-jz-ink', className)}>
        <StatusGlyph kind={kind} />
        {children ?? def?.label}
      </span>
    );
  }
  if (t === 'custom') return <span title={title} data-status-badge={t} className={cx('inline-flex items-center gap-1.5 whitespace-nowrap text-label', className)}>{children}</span>;
  const l = LEGACY[t];
  return (
    <span title={title} data-status-badge={t} className={cx('inline-flex items-center gap-1.5 whitespace-nowrap text-label', l.text, className)}>
      <StatusGlyph kind={l.kind} className={l.glyph} />{children}
    </span>
  );
};
