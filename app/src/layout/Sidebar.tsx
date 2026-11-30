import React, { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ChevronsLeft, ChevronsRight, X } from 'lucide-react';
import { cx, IconButton, useIsMobile, useMediaQuery, useOverlay, BREAKPOINT } from '@/components/ui';
import { NAV_GROUPS, NAV_ACTION, ownerPath } from './navigation';
import { QueueDeviceEntry } from './QueueDeviceEntry';
import { preloadRoute } from '@/app/routes';

/**
 * Navigation rail (V3, visual rework). Desktop default is 248 px; it collapses to 64 px by choice only. Below 1024 px it starts
 * collapsed (and can be expanded); at 760 px and below it is a drawer. No route collapses it on its own: the
 * workbench and Agent keep the full rail unless the user collapses it.
 * Top: the mark (56) and the one global primary action (新建评估, 40). Middle: seven destinations in two groups,
 * 工作区 and 智能 (rows 44, icons 20, text 14/20). Footer, right after the groups: the device and queue entry points
 * (state, not counts), the collapse control and the version. The account lives in the top bar only.
 * The manual collapse choice is remembered on this device.
 */
const KEY = 'jz.rail';
const readManual = (): boolean | null => { try { const v = localStorage.getItem(KEY); return v === '1' ? true : v === '0' ? false : null; } catch { return null; } };

export const Sidebar: React.FC<{ mobileOpen?: boolean; onMobileClose?: () => void }> = ({ mobileOpen = false, onMobileClose }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const mobile = useIsMobile();
  // Between the phone breakpoint and 1024 px the rail starts collapsed so the page keeps its width.
  const auto = useMediaQuery(`(min-width: ${BREAKPOINT.mobile + 1}px) and (max-width: 1023px)`);
  // `choice` is the user's explicit choice for the current context; null = follow the default.
  const [choice, setChoice] = useState<boolean | null>(null);
  const [saved, setSaved] = useState<boolean | null>(readManual);
  useEffect(() => { setChoice(null); }, [auto]);
  const collapsed = !mobile && (choice ?? (auto ? true : saved ?? false));
  const toggle = () => {
    const next = !collapsed;
    setChoice(next);
    if (!auto) { setSaved(next); try { localStorage.setItem(KEY, next ? '1' : '0'); } catch { /* storage unavailable */ } }
  };

  const close = () => onMobileClose?.();
  const drawerRef = useOverlay(mobile && mobileOpen, close);
  useEffect(() => { if (mobile) close(); }, [location.pathname]);

  if (mobile && !mobileOpen) return null;
  const owner = ownerPath(location.pathname);
  const onAction = location.pathname === NAV_ACTION.to;

  const row = (on: boolean) => cx('group relative flex h-jz-nav-row items-center gap-3 whitespace-nowrap rounded-control text-nav transition-colors duration-fast',
    collapsed ? 'justify-center px-0' : 'px-3',
    on ? 'bg-jz-brand-soft font-semibold text-jz-ink' : 'font-medium text-jz-ink-2 hover:bg-jz-hover hover:text-jz-ink');

  const rail = (
    <nav ref={mobile ? drawerRef : undefined} tabIndex={mobile ? -1 : undefined} aria-label="主导航"
      data-nav-rail={collapsed ? 'collapsed' : 'full'}
      onMouseDown={mobile ? (e) => e.stopPropagation() : undefined}
      className={cx('relative z-30 flex flex-none flex-col border-r border-jz-border bg-jz-rail outline-none',
        'transition-[width] duration-base ease-jz',
        // The phone drawer is as tall as its content and capped at the window; the desktop rail is a full-height column.
        mobile ? 'h-auto max-h-full w-jz-sidebar max-w-[86vw] self-start border-b shadow-dialog' : collapsed ? 'h-full w-jz-sidebar-collapsed' : 'h-full w-jz-sidebar')}>

      <div className={cx('flex h-jz-sidebar-brand flex-none items-center gap-3 border-b border-jz-border', collapsed ? 'justify-center px-2' : 'px-4')} data-rail-brand>
        <img src="/v2/brand/icon.svg" alt="" className="h-7 w-7 flex-none rounded-tag" />
        {!collapsed && <span className="min-w-0 flex-1 truncate font-display text-section font-semibold text-jz-ink">惊蛰</span>}
        {mobile && <IconButton label="关闭导航" onClick={close} data-nav-close><X size={20} aria-hidden /></IconButton>}
      </div>

      <div className={cx('flex-none pb-1 pt-3', collapsed ? 'px-3' : 'px-3')}>
        <button type="button" onClick={() => { navigate(NAV_ACTION.to); if (mobile) close(); }}
          onMouseEnter={() => preloadRoute(NAV_ACTION.to)} onFocus={() => preloadRoute(NAV_ACTION.to)}
          aria-label={NAV_ACTION.label} title={collapsed ? NAV_ACTION.label : undefined} aria-current={onAction ? 'page' : undefined}
          data-nav-action data-nav-item={NAV_ACTION.to}
          className={cx('flex h-jz-nav-action w-full items-center justify-center gap-2 rounded-control bg-jz-brand text-body font-semibold text-jz-on-brand transition-colors duration-fast hover:bg-jz-brand/90 max-[760px]:h-jz-touch',
            collapsed ? 'px-0' : 'px-3')}>
          <NAV_ACTION.icon size={18} className="flex-none" aria-hidden />
          {!collapsed && <span className="truncate">{NAV_ACTION.label}</span>}
        </button>
      </div>

      {/* Three parts: brand and action (fixed), the groups (shrink and scroll when the window is short, never grow), the
          footer (outside the scroll, right after the groups). Nothing is drawn below the content, and the footer never
          covers a group row. */}
      <div className="flex min-h-0 flex-initial flex-col overflow-y-auto overflow-x-hidden" data-rail-scroll>
        {NAV_GROUPS.map((g, gi) => (
          <div key={g.key} role="group" aria-labelledby={collapsed ? undefined : `rail-group-${g.key}`} aria-label={collapsed ? g.label : undefined}
            className={cx('px-3', gi === 0 ? 'pt-3' : 'pt-4')} data-rail-group={g.key}>
            {collapsed
              ? (gi > 0 && <div aria-hidden className="mx-2 mb-2 border-t border-jz-border" />)
              : <h2 id={`rail-group-${g.key}`} className="jz-tiny mb-1 px-3 font-semibold text-jz-muted" data-rail-group-title>{g.label}</h2>}
            <ul className="space-y-0.5">
              {g.items.map(({ to, icon: Icon, label }) => {
                const active = owner === to && !onAction;
                return (
                  <li key={to}>
                    <NavLink to={to} title={collapsed ? label : undefined} aria-label={collapsed ? label : undefined}
                      aria-current={active ? 'page' : undefined}
                      onClick={mobile ? close : undefined} onMouseEnter={() => preloadRoute(to)} onFocus={() => preloadRoute(to)} data-nav-item={to}
                      className={row(active)}>
                      {active && <span aria-hidden className="absolute inset-y-2 left-0 rounded-r-pill border-l-line-strong border-jz-brand" data-rail-active-bar />}
                      <Icon size={20} className={cx('flex-none', active ? 'text-jz-ink' : 'text-jz-ink-2 group-hover:text-jz-ink')} aria-hidden />
                      {!collapsed && <span className="truncate">{label}</span>}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      <div className="mt-4 flex-none space-y-0.5 border-t border-jz-border bg-jz-rail px-3 pb-2 pt-2" data-rail-footer>
        <QueueDeviceEntry collapsed={collapsed} />
        {!mobile && (
          <button type="button" onClick={toggle} data-nav-collapse={collapsed ? 'expand' : 'collapse'}
            aria-label={collapsed ? '展开导航' : '收起导航'} title={collapsed ? '展开导航' : '收起导航'}
            className={cx('flex h-jz-nav-action w-full items-center gap-3 rounded-control text-label text-jz-ink-2 transition-colors duration-fast hover:bg-jz-hover hover:text-jz-ink',
              collapsed ? 'justify-center px-0' : 'px-3')}>
            {collapsed ? <ChevronsRight size={20} aria-hidden /> : <ChevronsLeft size={20} aria-hidden />}
            {!collapsed && <span>收起导航</span>}
          </button>
        )}
        {mobile && <div className="truncate px-3 pt-1 font-mono text-meta text-jz-muted" data-app-version title="版本">{__APP_VERSION__}</div>}
      </div>
    </nav>
  );

  if (!mobile) return rail;
  return (
    <div className="fixed inset-0 z-50 flex bg-jz-scrim/50 modal-overlay-in" onMouseDown={close} data-nav-drawer>
      {rail}
    </div>
  );
};
