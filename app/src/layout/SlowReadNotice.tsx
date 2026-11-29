// The shell's slow-read notice (V3 Phase 10): when a read has gone 2 s without an answer, one status line at the top
// of the content says the data is still being read. Pages that state their own slow read (`[data-slow]`) keep theirs
// and this line stays hidden, so a page never shows two. It never claims anything about the data itself.
import React, { useEffect, useState } from 'react';
import { oldestPendingRead, subscribePendingReads } from '@/services/pendingReads';

export const SLOW_AFTER_MS = 2000;

export const SlowReadNotice: React.FC = () => {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    let timer: number | undefined;
    const check = () => {
      window.clearTimeout(timer);
      const t = oldestPendingRead();
      if (t == null) { setSlow(false); return; }
      const left = t + SLOW_AFTER_MS - Date.now();
      if (left > 0) { setSlow(false); timer = window.setTimeout(check, left + 20); return; }
      setSlow(!document.querySelector('[data-slow]'));
      timer = window.setTimeout(check, 500);
    };
    const off = subscribePendingReads(check);
    check();
    return () => { off(); window.clearTimeout(timer); };
  }, []);
  if (!slow) return null;
  return (
    <div role="status" className="flex-none border-b border-jz-border bg-jz-surface-2 px-4 py-1.5 text-meta text-jz-ink-2" data-slow-global>
      仍在读取：接口超过 2 秒没有响应，数据到达后会自动显示。可以稍候，或检查网络与服务状态。
    </div>
  );
};
