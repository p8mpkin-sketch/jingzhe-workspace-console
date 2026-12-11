import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, FileDown, FileSpreadsheet, FileText, SearchX, Wand2 } from 'lucide-react';
import { api, getToken } from '@/services/api';
import { AsyncBoundary, Button, Checkbox, EmptyState, Field, Pagination, SearchField, Select } from '@/components/ui';
import { ReportTable } from '@/features/reports/ReportTable';
import { projectItem } from '@/features/reports/reportScopes';
import type { ProjectReport } from '@/features/reports/reportScopes';
import type { ProjectCtx } from '../ProjectDetailPage';
import { pagesOf, slice } from '../projectModel';

const REPORT_CONTENTS = ['封面与目录页码', '应用全量清单', '重点发现总表', '密钥、签名与加固', '逐应用证据图', '误报与待复核', '覆盖与限制', '证据索引'];
const StepMark: React.FC<{ n: number }> = ({ n }) => (
  <span aria-hidden className="grid h-5 w-5 flex-none place-items-center rounded-tag border border-jz-border-strong font-mono text-meta text-jz-ink-2">{n}</span>
);

/** Project reports: generate, then history and download. A project-scoped view; the report workspace is /reports. */
export const ReportsTab: React.FC<{ ctx: ProjectCtx }> = ({ ctx }) => {
  const { id, apps, reports, busy, setBusy, say, template, setTemplate, useLlm, setUseLlm, download } = ctx;
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const all = reports.data ?? [];
  const appRows = apps.data ?? [];
  const done = appRows.filter((x) => x.status === 'done').length;
  const latest = all[0];
  const filtered = useMemo(() => { const v = q.trim().toLowerCase(); return all.filter((r) => !v || (('#' + r.id) + r.kind + r.template + r.status).toLowerCase().includes(v)); }, [all, q]);
  const shown = slice(filtered, Math.min(page, pagesOf(filtered.length, 8)), 8);
  useEffect(() => { setPage(1); }, [q]);

  const gen = async () => {
    setBusy('report:portfolio:');
    try {
      const r = await api<any>(`/api/pentest/projects/${id}/reports`, { method: 'POST', body: JSON.stringify({ kind: 'portfolio', app_id: undefined, template, use_llm: useLlm }) });
      say(`报告已生成：${r.pages || '-'} 页。`);
      await reports.reload();
      if (r.id) await download(r.id, 'pdf');
    } catch (e: any) { say('生成失败：' + (e?.message || e), true); } finally { setBusy(''); }
  };

  const downloadAgent = async () => {
    try {
      const res = await fetch(`/api/pentest/projects/${id}/agent-xlsx`, {
        headers: { Authorization: 'Bearer ' + (getToken() || '') },
      });
      if (!res.ok) { say(`Agent XLSX 下载失败：HTTP ${res.status}`, true); return; }
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `project-${id}-agent.xlsx`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch (e: any) { say('Agent XLSX 下载失败：' + (e?.message || e), true); }
  };

  const downloadBundle = async () => {
    if (!latest) return;
    try {
      const res = await fetch(`/api/pentest/projects/${id}/reports/${latest.id}/bundle`, {
        headers: { Authorization: 'Bearer ' + (getToken() || '') },
      });
      if (!res.ok) { say(`报告包下载失败：HTTP ${res.status}`, true); return; }
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `project-${id}-report-${latest.id}-bundle.zip`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch (e: any) { say('报告包下载失败：' + (e?.message || e), true); }
  };

  // The shared report table, fixed to this project (not in the URL); the rows are this page's own read.
  const items = shown.map((r) => projectItem({ ...r, pid: id, projectName: '' }));
  const onDownload = (r: ProjectReport, format: 'pdf' | 'docx' | 'xlsx' | 'zip') => { download(r.id, format); };

  return (
    <section className="jz-pane overflow-hidden rounded-card" data-report-workflow>
      <div className="border-b border-jz-border px-4 py-4" data-report-step="generate">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <StepMark n={1} /><h2 className="text-label font-semibold text-jz-ink">生成项目总报告</h2>
          <p className="text-meta text-jz-muted">生成后自动下载 PDF，并出现在下方历史的第一行。</p>
        </div>
        <div className="mt-3 grid items-end gap-4 desktop:grid-cols-[minmax(220px,300px)_1fr_auto]">
          <Field label="模板">
            {(ids) => (
              <Select ids={ids} value={template} onChange={(e) => setTemplate(e.target.value)}>
                <option value="technical">技术证据版</option><option value="executive">管理层摘要</option><option value="forensic">取证版</option>
              </Select>
            )}
          </Field>
          <Checkbox checked={useLlm} onChange={(e) => setUseLlm(e.target.checked)} label="使用 LLM 撰写叙述（可选）"
            hint={apps.data ? `报告正文不含明文密钥。当前覆盖 ${appRows.length} 个应用，${done} 个已完成。` : '报告正文不含明文密钥。'} />
          <Button icon={<Wand2 size={16} aria-hidden />} loading={busy === 'report:portfolio:'} disabled={!!busy || !appRows.length} onClick={gen}
            title={appRows.length ? undefined : '清单里还没有应用'} data-report-generate>生成报告</Button>
        </div>
        <details className="group mt-3">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-control text-label text-jz-ink-2 hover:text-jz-ink [&::-webkit-details-marker]:hidden">
            <ChevronDown size={14} aria-hidden className="transition-transform duration-base group-open:rotate-180" />报告包含 {REPORT_CONTENTS.length} 个章节
          </summary>
          <ul className="mt-2 grid gap-x-4 gap-y-1.5 text-label text-jz-ink-2 sm:grid-cols-2 desktop:grid-cols-4" aria-label="报告包含的章节">
            {REPORT_CONTENTS.map((x) => <li key={x} className="flex items-center gap-1.5"><Check size={14} className="flex-none text-jz-muted" aria-hidden />{x}</li>)}
          </ul>
        </details>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5" data-report-step="history">
        <StepMark n={2} /><h2 className="text-label font-semibold text-jz-ink">历史与下载</h2>
        <p className="mr-auto font-mono text-mono tnum text-jz-muted">{reports.data ? `${filtered.length} / ${all.length}` : ''}</p>
        <SearchField value={q} onValueChange={setQ} label="搜索报告" className="w-56 max-w-full" />
        <Button size="sm" variant="secondary" icon={<FileDown size={14} aria-hidden />} onClick={downloadBundle}
          disabled={!latest} title={latest ? '下载最新项目报告：Markdown + DOCX + XLSX ZIP' : '还没有报告'} data-report-bundle>导出报告包</Button>
        <Button size="sm" variant="secondary" icon={<FileSpreadsheet size={14} aria-hidden />} onClick={downloadAgent}
          disabled={!latest || !appRows.length}
          title={!appRows.length ? '清单里还没有应用，先生成项目报告' : !latest ? '还没有项目报告，先生成报告' : 'Agent 提取版工作簿（16/21，综合 F1 80.5）'} data-agent-xlsx>Agent XLSX</Button>
      </div>
      <div className="border-t border-jz-border">
        <AsyncBoundary loading={reports.loading} error={reports.error} stale={reports.stale} onRetry={reports.reload}
          empty={!shown.length}
          emptyState={all.length ? <EmptyState compact icon={SearchX} title="没有匹配的报告" /> : <EmptyState compact icon={FileText} title="还没有报告" cause="在上方生成第一份项目总报告。" />}>
          <ReportTable rows={items} label="报告历史" context="project" latestId={latest?.id} onDownload={onDownload} />
          <Pagination page={page} pageSize={8} total={filtered.length} onPage={setPage} />
        </AsyncBoundary>
      </div>
    </section>
  );
};
