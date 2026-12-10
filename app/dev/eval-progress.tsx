// Dev-only gallery of the session-overview evaluation progress block (served by `vite dev` at /v2/dev/eval-progress.html).
// Not an app route and not part of the production build. `?state=` picks one state, `?theme=dark` the dark theme.
import React from 'react';
import ReactDOM from 'react-dom/client';
import '../src/styles/index.css';
import { EvaluationProgress, type EvaluationProgressData } from '../src/features/pentest/EvaluationProgress';

const FULL: EvaluationProgressData = {
  engagement: { id: 269, status: 'running', startedAt: '2026-12-10T09:12:00+08:00' },
  coverage: { total: 148, confirmed: 9, negative: 71, checked: 96, unchecked: 52, blocked: 4, percent: 65 },
  attention: { pendingReviews: 7, uncheckedAreas: ['导出组件', '网络配置', 'WebView 接口', '本地存储', '深层链接'], unclassifiedAssets: 3 },
  classification: [
    { label: '账号与会话', count: 18 }, { label: '网络通信', count: 22 }, { label: '本地存储', count: 15 }, { label: '组件暴露', count: 31 },
    { label: 'WebView', count: 12 }, { label: '加固与完整性', count: 6 }, { label: '第三方 SDK', count: 27 }, { label: '权限', count: 11 },
    { label: '日志', count: 6 },
  ],
};
const STATES: Record<string, { data?: EvaluationProgressData | null; loading?: boolean; error?: string | null }> = {
  ready: { data: FULL },
  partial: {
    data: {
      engagement: { status: 'running' },
      coverage: { total: 148, confirmed: null, negative: null, checked: 96, unchecked: null, blocked: null },
      attention: { pendingReviews: 7, uncheckedAreas: null, unclassifiedAssets: null },
      classification: null,
      missing: { attention: '未检查评估面与未分类资产：当前会话数据未提供。', classification: '当前会话数据未提供模块分类。' },
    },
  },
  paused: { data: { ...FULL, engagement: { status: 'paused', startedAt: '2026-12-10T09:12:00+08:00', pausedAt: '2026-12-10T10:40:00+08:00' } } },
  completed: { data: { ...FULL, engagement: { status: 'completed' }, coverage: { ...FULL.coverage, checked: 148, unchecked: 0, percent: 100 }, attention: { pendingReviews: 0, uncheckedAreas: [], unclassifiedAssets: 0 } } },
  loading: { loading: true },
  error: { error: '运行状态与发现均未能读取' },
  empty: { data: { engagement: null } },
};

function Gallery() {
  const p = new URLSearchParams(location.search);
  const dark = p.get('theme') === 'dark';
  React.useEffect(() => { document.documentElement.classList.toggle('dark', dark); }, [dark]);
  const s = STATES[p.get('state') || 'ready'] || STATES.ready;
  const slow = () => new Promise<void>((r) => setTimeout(r, Number(p.get('delay') || 1500)));
  return (
    <div className="min-h-screen bg-jz-canvas p-3">
      <EvaluationProgress {...s} onStart={slow} onPause={slow} onResume={slow} onOpenCoverage={slow} onOpenReviews={slow} onRetry={slow} />
    </div>
  );
}
ReactDOM.createRoot(document.getElementById('root')!).render(<Gallery />);
