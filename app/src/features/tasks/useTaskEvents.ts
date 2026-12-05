import { useEffect, useRef } from 'react';
import { subscribeDomainEvents } from '@/services/domainEvents';

export const TASK_EVENTS = [
  'task.created', 'task.status_changed', 'task.execution_changed',
  'task.result_ready', 'task.progress', 'project.updated',
] as const;

export const PROJECT_EVENTS = ['project.created', 'project.updated', 'project.deleted'] as const;

/** Shared outbox subscription; one EventSource is owned by services/domainEvents. */
export function useTaskEvents(reload: () => void, events: readonly string[] = TASK_EVENTS): void {
  const reloadRef = useRef(reload);
  const eventsRef = useRef(events);
  reloadRef.current = reload;
  eventsRef.current = events;
  const key = events.join('|');
  useEffect(() => {
    let timer = 0;
    const off = subscribeDomainEvents(eventsRef.current, () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => reloadRef.current(), 300);
    });
    return () => { window.clearTimeout(timer); off(); };
  }, [key]);
}
