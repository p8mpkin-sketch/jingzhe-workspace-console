import { useEffect } from 'react';
import { subscribeDomainEvents } from '@/services/domainEvents';
import { listDevices } from '@/services/pentestService';
import { usePentest } from '@/stores/pentest';
import type { DevicesRead } from '@/stores/pentest';

/**
 * The single 8 s device poll of the app. It writes the shared `usePentest.devices` value that the rail entry,
 * the device flyout and the workbench read; nothing else polls the device list for the shell.
 * (Until V3 this lived in the top bar next to a device pill; the pill is gone, the poll is unchanged.)
 */
let pollNow: (() => void) | null = null;

/** Re-run the same poll once now (the 系统 › 设备 retry). Sends the poll's own GET; nothing when the poll is not mounted. */
export function refreshDevices(): void { pollNow?.(); }

export function useDevicePoll(): void {
  useEffect(() => {
    let dead = false;
    const poll = async () => {
      try {
        const ds = await listDevices(true);
        if (!dead) usePentest.getState().setDevices(Array.isArray(ds) ? ds : []);
      } catch (e: any) {
        // The rail keeps the last known list; the read state records the failure (display only).
        if (!dead) usePentest.getState().setDevicesFailed({ status: Number(e?.status) || 0, message: String(e?.message || '请求失败') });
      }
    };
    pollNow = poll;
    poll();
    const t = setInterval(poll, 8000);
    // DeviceHub invalidation; the 8s interval remains as a fallback.
    const off = subscribeDomainEvents(['device.snapshot_changed'], poll);
    return () => {
      dead = true; clearInterval(t); off();
      if (pollNow === poll) pollNow = null;
    };
  }, []);
}

/** What the device count may say, from the shell poll's read state (E5): a count only for a list that was read. */
export type DeviceReadState = 'loading' | 'denied' | 'unread' | 'online' | 'none';
export function deviceReadState(dr: DevicesRead, count: number): DeviceReadState {
  if (!dr.settled) return 'loading';
  if (dr.error) return dr.error.status === 401 || dr.error.status === 403 ? 'denied' : 'unread';
  return count > 0 ? 'online' : 'none';
}
/** The count as text: the number when it was read, otherwise 读取中 / 无权限 / 未读取. */
export function deviceCountText(dr: DevicesRead, count: number): string {
  const st = deviceReadState(dr, count);
  return st === 'loading' ? '读取中' : st === 'denied' ? '无权限' : st === 'unread' ? '未读取' : String(count);
}
