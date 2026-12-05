// One shared EventSource for all domain-event subscribers (task/project/device/notification).
// The browser limits concurrent HTTP/1.1 connections per origin; separate streams starve API reads.
import { getToken } from '@/services/api';

type Handler = (type: string, data: any) => void;
interface Sub { events: readonly string[]; handler: Handler }
const subs = new Set<Sub>();
let es: EventSource | null = null;
let token = '';
let open = false;

const EVENTS = [
  'task.created', 'task.status_changed', 'task.execution_changed', 'task.result_ready',
  'task.progress', 'project.created', 'project.updated', 'project.deleted',
  'notification.created', 'device.snapshot_changed',
] as const;

function connect() {
  const t = getToken();
  if (!t || typeof EventSource === 'undefined') return;
  if (es && token === t) return;
  es?.close();
  token = t;
  open = false;
  const src = new EventSource(`/api/events/stream?token=${encodeURIComponent(t)}`);
  src.onopen = () => { open = true; };
  src.onerror = () => { open = false; }; // EventSource reconnects automatically.
  for (const name of EVENTS) {
    src.addEventListener(name, (m) => {
      let data: any = {};
      try { data = JSON.parse((m as MessageEvent).data || '{}'); } catch { /* comment frame */ }
      for (const s of [...subs]) if (s.events.includes(name)) s.handler(name, data);
    });
  }
  es = src;
}

export function subscribeDomainEvents(events: readonly string[], handler: Handler): () => void {
  const sub: Sub = { events, handler };
  subs.add(sub);
  connect();
  return () => { subs.delete(sub); };
}

export function closeDomainEvents(): void {
  subs.clear();
  es?.close(); es = null; token = ''; open = false;
}
