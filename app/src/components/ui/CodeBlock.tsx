// Code panel (high-density rework): the one way to show code, evidence slices, raw records and formatted JSON.
// 12/18 mono ink on the inset well, card radius, a hairline. Long lines scroll inside the panel (never the page);
// `wrap` breaks them instead. Deliberately not exported from ./index: it loads with the lazy pages that use it, so it
// never reaches the first-load bundle. Import it by path: `@/components/ui/CodeBlock`.
import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { cx } from './cx';

const MAX_H = { sm: 'max-h-48', md: 'max-h-64', lg: 'max-h-80', xl: 'max-h-[62vh]', none: '' } as const;

export const CodeBlock: React.FC<{
  children: React.ReactNode;
  /** Accessible name of the panel (it is focusable so it can be scrolled from the keyboard). */
  label?: string;
  /** Tallest the panel grows before it scrolls. */
  maxH?: keyof typeof MAX_H;
  /** Break long lines instead of scrolling sideways. */
  wrap?: boolean;
  /** Edge to edge inside a bordered card: no radius, no outer border. */
  flush?: boolean;
  /** Text for the copy control; no control when absent. */
  copyText?: string;
  className?: string;
} & Omit<React.HTMLAttributes<HTMLPreElement>, 'children'>> = ({ children, label, maxH = 'md', wrap, flush, copyText, className, ...rest }) => {
  const [copied, setCopied] = useState<'idle' | 'done' | 'failed'>('idle');
  const pre = (
    <pre tabIndex={0} aria-label={label} data-code-block
      className={cx('min-w-0 overflow-auto bg-jz-inset px-3 py-2 font-mono text-code text-jz-ink', MAX_H[maxH], wrap ? 'whitespace-pre-wrap break-words' : 'whitespace-pre',
        !flush && 'rounded-card border border-jz-border', copyText != null && 'pr-10', className)} {...rest}>{children}</pre>
  );
  if (copyText == null) return pre;
  const name = copied === 'done' ? '已复制' : copied === 'failed' ? '复制失败：浏览器未授权剪贴板' : '复制';
  return (
    <div className="relative min-w-0">
      {pre}
      <button type="button" aria-label={name} title={name} data-code-copy
        onClick={() => { void navigator.clipboard.writeText(copyText).then(() => setCopied('done'), () => setCopied('failed')).finally(() => window.setTimeout(() => setCopied('idle'), 2000)); }}
        className="absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-control bg-jz-inset text-jz-ink-2 hover:bg-jz-hover hover:text-jz-ink">
        {copied === 'done' ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
      </button>
    </div>
  );
};
