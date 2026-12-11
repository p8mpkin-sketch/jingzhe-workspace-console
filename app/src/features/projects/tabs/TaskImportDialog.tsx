import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, FileSearch, ListPlus } from 'lucide-react';
import { api } from '@/services/api';
import { Button, Checkbox, Dialog, EmptyState, ErrorState, SearchField, SkeletonLoader } from '@/components/ui';

type TaskRow = {
  id: number;
  kind?: string;
  app_name?: string;
  package?: string;
  status?: string;
  updated_at?: number;
  task_id?: number;
};

/**
 * Import a finished audit/unpack task into the project inventory.
 *
 * This is intentionally a read of the existing task list plus one explicit
 * POST; it never copies an APK or starts another analysis.
 */
export const TaskImportDialog: React.FC<{
  open: boolean;
  pid: number;
  existingTaskIds: Set<number>;
  onClose: () => void;
  onImported: (count: number) => void;
}> = ({ open, pid, existingTaskIds, onClose, onImported }) => {
  const [rows, setRows] = useState<TaskRow[] | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!open) return;
    let dead = false;
    setRows(null); setError(''); setQ(''); setSelected(new Set());
    api<any>('/api/tasks?limit=2000').then((raw) => {
      if (dead) return;
      const list: TaskRow[] = Array.isArray(raw) ? raw : (raw?.tasks || raw?.items || []);
      setRows(list.filter((t) => t.status === 'done' && (t.kind === 'audit' || t.kind === 'unpack')));
    }).catch((e: any) => { if (!dead) setError(e?.message || '任务列表没有读到'); });
    return () => { dead = true; };
  }, [open, reloadKey]);

  const filtered = useMemo(() => {
    const list = rows || [];
    const v = q.trim().toLowerCase();
    if (!v) return list;
    return list.filter((t) => (`#${t.id} ${t.app_name || ''} ${t.package || ''} ${t.kind || ''}`).toLowerCase().includes(v));
  }, [rows, q]);

  const toggle = (id: number) => setSelected((prev) => {
    const n = new Set(prev);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });

  const doImport = async () => {
    if (!selected.size) return;
    setBusy(true); setError('');
    try {
      const r = await api<any>(`/api/pentest/projects/${pid}/apps/from-tasks`, {
        method: 'POST', body: JSON.stringify({ task_ids: Array.from(selected) }),
      });
      onImported(Number(r?.imported || 0));
      onClose();
    } catch (e: any) {
      setError(e?.message || '导入失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title="从已完成任务导入" widthClass="w-full max-w-2xl"
      description="选择已经完成的审计或脱壳任务，直接写入项目应用清单；不会重新上传 APK，也不会重新跑分析。"
      footer={<>
        <Button variant="secondary" onClick={onClose} disabled={busy}>取消</Button>
        <Button icon={<ListPlus size={15} aria-hidden />} loading={busy} disabled={!selected.size || busy} onClick={doImport}>
          导入 {selected.size || ''} 个任务
        </Button>
      </>}>
      <div className="space-y-3" data-task-import>
        <SearchField value={q} onValueChange={setQ} label="搜索已完成任务" placeholder="搜索 #任务 / 应用 / 包名" />
        {rows === null && !error ? <SkeletonLoader variant="table" rows={4} /> : error ? (
          <ErrorState title="任务列表没有读到" message={error} onRetry={() => setReloadKey((n) => n + 1)} />
        ) : filtered.length === 0 ? (
          <EmptyState compact icon={FileSearch} title="没有可导入的已完成任务"
            cause={q ? '当前搜索没有匹配项。' : '这里只列出已完成（done）的审计或脱壳任务。'} />
        ) : (
          <div className="max-h-[52vh] overflow-y-auto rounded-card border border-jz-border" role="group" aria-label="可导入任务">
            {filtered.map((t) => {
              const already = existingTaskIds.has(t.id);
              const on = selected.has(t.id);
              return (
                <div key={t.id} className="flex items-start gap-3 border-b border-jz-border px-3 py-2.5 last:border-b-0 hover:bg-jz-surface-2/40">
                  <Checkbox checked={on} disabled={already || busy} onChange={() => toggle(t.id)} aria-label={`选择任务 #${t.id}`} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-mono text-meta text-jz-muted">#{t.id}</span>
                      <span className="truncate text-label font-medium text-jz-ink">{t.app_name || t.package || '未命名任务'}</span>
                      <span className="rounded-tag bg-jz-surface-2 px-1.5 py-0.5 text-meta text-jz-muted">{t.kind || 'task'}</span>
                    </div>
                    <div className="mt-0.5 truncate font-mono text-meta text-jz-muted" title={t.package || ''}>{t.package || '无包名'}</div>
                  </div>
                  {already ? <span className="flex items-center gap-1 text-meta text-jz-teal"><CheckCircle2 size={13} aria-hidden />已导入</span> : null}
                </div>
              );
            })}
          </div>
        )}
        <p className="text-meta text-jz-ink-2">导入后应用状态取任务的真实终态；已有报告的任务会标记为报告就绪。</p>
      </div>
    </Dialog>
  );
};
