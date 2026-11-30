import React, { useEffect, useId, useRef, useState } from 'react';
import { cx } from './cx';

/** Click-triggered floating panel anchored to its trigger. Closes on outside click and Escape; returns focus. */
export const Popover: React.FC<{
  /** Render the trigger; spread the props onto a button. */
  trigger: (props: { onClick: () => void; 'aria-expanded': boolean; 'aria-controls': string; 'aria-haspopup': 'dialog' | 'menu' }) => React.ReactNode;
  children: React.ReactNode | ((close: () => void) => React.ReactNode);
  align?: 'start' | 'end';
  side?: 'bottom' | 'top';
  label: string;
  role?: 'dialog' | 'menu';
  className?: string;
  /** Keep the panel in the DOM while closed (hidden), so controls inside it keep their state and probes. */
  keepMounted?: boolean;
  /** Called whenever the panel opens or closes. */
  onOpenChange?: (open: boolean) => void;
}> = ({ trigger, children, align = 'end', side = 'bottom', label, role = 'dialog', className, keepMounted, onOpenChange }) => {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const id = useId();
  useEffect(() => { onOpenChange?.(open); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  // On open, focus moves into the panel: the first enabled item of a menu, else the first focusable control.
  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      const panel = document.getElementById(id);
      if (!panel || panel.contains(document.activeElement)) return;
      const sel = role === 'menu' ? '[role="menuitem"]:not(:disabled)'
        : 'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';
      const first = panel.querySelector<HTMLElement>(sel);
      if (first) first.focus(); else { panel.tabIndex = -1; panel.focus(); }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open, role, id]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => {
      // Menus: arrow keys, Home and End move between enabled items; Tab still works.
      if (role === 'menu' && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
        const items = Array.from(wrap.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') || []);
        if (!items.length) return;
        e.preventDefault();
        const at = items.indexOf(document.activeElement as HTMLElement);
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1
          : e.key === 'ArrowDown' ? (at + 1) % items.length : (at <= 0 ? items.length - 1 : at - 1);
        items[next].focus();
        return;
      }
      if (e.key !== 'Escape') return;
      setOpen(false);
      wrap.current?.querySelector<HTMLElement>('button')?.focus();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open, role]);
  // Closing from an item puts focus back on the trigger first, so whatever the item opens can return focus there.
  const close = () => {
    if (wrap.current?.contains(document.activeElement)) wrap.current.querySelector<HTMLElement>('button')?.focus();
    setOpen(false);
  };
  return (
    <span ref={wrap} className="relative inline-flex">
      {trigger({ onClick: () => setOpen((v) => !v), 'aria-expanded': open, 'aria-controls': id, 'aria-haspopup': role })}
      {(open || keepMounted) && (
        <div id={id} role={open ? role : undefined} aria-label={open ? label : undefined} hidden={!open}
          className={cx('absolute z-30 min-w-48 max-w-[92vw] rounded-card border border-jz-border bg-jz-raised p-1 shadow-raised',
            side === 'bottom' ? 'top-full mt-1.5' : 'bottom-full mb-1.5', align === 'end' ? 'right-0' : 'left-0', className)}>
          {typeof children === 'function' ? children(close) : children}
        </div>
      )}
    </span>
  );
};

/** One row of a Popover used as a menu. */
export const MenuItem: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { icon?: React.ReactNode; danger?: boolean }> =
  ({ icon, danger, className, children, type = 'button', ...rest }) => (
    <button type={type} role="menuitem" className={cx('flex w-full items-center gap-2 rounded-control px-2.5 h-jz-control max-[760px]:h-jz-touch text-label text-left whitespace-nowrap disabled:text-jz-muted disabled:cursor-not-allowed',
      danger ? 'text-jz-red hover:bg-jz-red/10' : 'text-jz-ink hover:bg-jz-hover', className)} {...rest}>
      {icon}{children}
    </button>
  );

/** Text hint on hover and keyboard focus. The child keeps its own accessible name; this only adds a description. */
export const Tooltip: React.FC<{ content: React.ReactNode; children: React.ReactElement; side?: 'top' | 'bottom' }> = ({ content, children, side = 'top' }) => {
  const id = useId();
  return (
    <span className="group/tt relative inline-flex">
      {React.cloneElement(children, { 'aria-describedby': id })}
      <span id={id} role="tooltip"
        className={cx('pointer-events-none absolute left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded-control bg-jz-ink px-2 py-1 text-meta text-jz-canvas opacity-0 transition-opacity duration-hover',
          'group-hover/tt:opacity-100 group-focus-within/tt:opacity-100', side === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5')}>
        {content}
      </span>
    </span>
  );
};
