// The shell's slow-read notice (V3 Phase 10, narrowed in the visual rework): when a first-load read of the page has gone
// 2 s without an answer, one status line at the top of the content names what is still being read ("正在读取：项目列表").
// It counts only the page's first reads (services/pendingReads): polls, the shell's own reads and long connections never
// raise it, so it cannot cover a poll's own stale state. It goes away as soon as those reads are answered; when part of
// the page has already arrived it drops to a quiet inline line. Pages that state their own slow read (`[data-slow]`)
// keep theirs and this line stays hidden, so a page never shows two. It never claims anything about the data itself.
import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Clock } from 'lucide-react';
import { answeredPageReads, beginPageReads, pendingPageReads, subscribePendingReads } from '@/services/pendingReads';

export const SLOW_AFTER_MS = 2000;

type Slow = { labels: string[]; waited: number; partial: boolean } | null;

export const SlowReadNotice: React.FC = () => {
  const { pathname } = useLocation();
  const [slow, setSlow] = useState<Slow>(null);
  // A new page starts a new count (search parameters are the same page).
  useEffect(() => { beginPageReads(); }, [pathname]);
  useEffect(() => {
    let timer: number | undefined;
    const check = () => {
      window.clearTimeout(timer);
      const now = Date.now();
      const late = pendingPageReads().filter((r) => now - r.start >= SLOW_AFTER_MS);
      if (!late.length) {
        setSlow(null);
        const next = pendingPageReads()[0];
        if (next) timer = window.setTimeout(check, next.start + SLOW_AFTER_MS - now + 20);
        return;
      }
      if (document.querySelector('[data-slow]')) { setSlow(null); timer = window.setTimeout(check, 500); return; }
      const labels = [...new Set(late.map((r) => r.label))];
      setSlow({ labels, waited: Math.floor((now - late[0].start) / 1000), partial: answeredPageReads() > 0 });
      timer = window.setTimeout(check, 500);
    };
    const off = subscribePendingReads(check);
    check();
    return () => { off(); window.clearTimeout(timer); };
  }, []);
  if (!slow) return null;
  const what = slow.labels.slice(0, 3).join('、') + (slow.labels.length > 3 ? ` 等 ${slow.labels.length} 项` : '');
  return slow.partial ? (
    <div role="status" className="flex flex-none items-center gap-2 px-jz-page py-1 text-meta text-jz-ink-2" data-slow-global="partial" data-slow-items={slow.labels.join('|')}>
      <Clock size={14} className="flex-none text-jz-muted" aria-hidden />
      仍在读取：{what}（已等待 <span className="font-mono tnum">{slow.waited}</span> 秒），其余内容已显示。
    </div>
  ) : (
    <div role="status" className="flex flex-none items-center gap-2 border-b border-jz-border bg-jz-surface-2 px-jz-page py-2 text-label text-jz-ink" data-slow-global="first" data-slow-items={slow.labels.join('|')}>
      <Clock size={16} className="flex-none text-jz-ink-2" aria-hidden />
      <span>正在读取：<span className="font-medium">{what}</span>（已等待 <span className="font-mono tnum">{slow.waited}</span> 秒）。接口超过 2 秒没有响应，数据到达后会自动显示。</span>
    </div>
  );
};
