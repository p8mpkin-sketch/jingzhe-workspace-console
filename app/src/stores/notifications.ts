import { create } from 'zustand';
import { api, getToken } from '@/services/api';
import { createBackoff } from '@/services/backoff';
import { subscribeDomainEvents } from '@/services/domainEvents';

/** R121: 站内实时通知中心 store——SSE 流(后端 /api/notifications/stream,token 走 query,
 * pentest events/stream R23 P0-3 同款先例)+ REST 兜底拉取。Toast 由本 store 持有队列,
 * NotificationBell 渲染(顶栏铃铛下拉=通知面板)。 */

export interface NotifItem {
  id: number;
  kind: string;              // task | security | danger | ai | system
  level: string;             // info | success | warning | danger
  title: string;
  body?: string;
  link?: string;
  created_at: number;        // epoch 秒(后端 REAL)
  read_at: number | null;
}

interface NotificationsState {
  items: NotifItem[];        // 最近 50 条(后端 LIMIT 50)
  unread: number;
  live: boolean;             // SSE 连接态(断线 EventSource 自动重连,onopen 翻回)
  es: EventSource | null;
  toasts: NotifItem[];       // 新到通知浮卡(最多 3 张,自动消失由组件定时器驱动)
  connect: () => void;
  disconnect: () => void;
  refresh: (toast?: boolean) => Promise<void>;
  markRead: (id: number) => Promise<void>;
  markAllRead: () => Promise<void>;
  dismissToast: (id: number) => void;
}

const MAX_TOASTS = 3;
const backoff = createBackoff();
let cancelRetry: () => void = () => {};
let streamToken = '';

export const useNotifications = create<NotificationsState>((set, get) => ({
  items: [],
  unread: 0,
  live: false,
  es: null,
  toasts: [],

  connect: () => {
    const token = getToken();
    if (!token) return;
    // One owner: a second connect() with the same token while a stream is open or opening is a no-op.
    const cur = get().es;
    if (cur && cur.readyState !== EventSource.CLOSED && streamToken === token) return;
    cur?.close();
    cancelRetry();
    streamToken = token;
    get().refresh();
    const off = subscribeDomainEvents(['notification.created'], () => {
      backoff.alive();
      void get().refresh(true);
    });
    set({ live: true, es: null });
    // Keep the unsubscribe reachable from disconnect().
    (get() as any).__offDomain = off;
  },

  disconnect: () => { streamToken = ''; cancelRetry(); backoff.reset(); (get() as any).__offDomain?.(); (get() as any).__offDomain = null; set({ es: null, live: false }); },

  refresh: async (toast = false) => {
    try {
      const d = await api<{ items: NotifItem[]; unread: number }>('/api/notifications?limit=50');
      set((st) => {
        const incoming = d.items || [];
        if (!toast) return { items: incoming, unread: d.unread || 0 };
        const seen = new Set(st.items.map((x) => x.id));
        const fresh = incoming.filter((x) => !seen.has(x.id));
        return {
          items: incoming, unread: d.unread || 0,
          toasts: [...fresh.slice(0, MAX_TOASTS), ...st.toasts].slice(0, MAX_TOASTS),
        };
      });
    } catch { /* 未登录/网络瞬断静默,下次 connect/动作再刷 */ }
  },

  markRead: async (id) => {
    try {
      const d = await api<{ unread: number }>('/api/notifications/read', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: [id] }),
      });
      set((st) => ({
        unread: d.unread ?? st.unread,
        items: st.items.map((x) => (x.id === id && !x.read_at ? { ...x, read_at: Date.now() / 1000 } : x)),
      }));
    } catch { /* 静默: 下次 refresh 校正 */ }
  },

  markAllRead: async () => {
    try {
      const d = await api<{ unread: number }>('/api/notifications/read', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ all: true }),
      });
      set((st) => ({
        unread: 0,
        items: st.items.map((x) => (x.read_at ? x : { ...x, read_at: Date.now() / 1000 })),
      }));
    } catch { /* 静默 */ }
  },

  dismissToast: (id) => set((st) => ({ toasts: st.toasts.filter((t) => t.id !== id) })),
}));

// R78-1③ 先例: 验收/排障调试句柄
if (typeof window !== 'undefined') (window as any).__notifStore = useNotifications;
