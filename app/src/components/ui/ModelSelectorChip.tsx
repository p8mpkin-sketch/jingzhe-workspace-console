import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Zap } from 'lucide-react';

/**
 * R104-1 ③: 模型路由胶囊下拉(纯前端组件)。
 * 选项数据一律由消费方经 props.options 传入, 本组件不内置任何端点/请求/默认模型语义;
 * 厂商小图标=首字母徽章(消费方可传 vendor; 亦可经 options 外部渲染自绘图标需求由
 * vendorIcon 覆盖); 低延迟绿色指示点由 option.lowLatency 真值门控——无数据不亮, 不假造。
 * 弹出卡片磨砂质感(backdrop-blur + jz-surface token), ESC/点外关闭。
 */
export interface ModelOption {
  id: string;
  label: string;
  /** 厂商名: 徽章取首字母, 并入悬浮 title */
  vendor?: string;
  /** 低延迟→绿色指示点(真值门控) */
  lowLatency?: boolean;
}

const VendorBadge: React.FC<{ vendor?: string; label?: string }> = ({ vendor, label }) => {
  const ch = (vendor || label || '?').trim().charAt(0).toUpperCase();
  return (
    <span
 aria-hidden
 className="w-4 h-4 flex-none rounded-pill bg-jz-surface-2 border border-jz-border inline-flex items-center justify-center text-meta font-semibold leading-none text-jz-muted"
 >
      {ch}
    </span>
  );
};

export const ModelSelectorChip: React.FC<{
 options: ModelOption[];
 value: string | null;
 onChange: (id: string) => void;
 disabled?: boolean;
 placeholder?: string;
 className?: string;
 /** R104-4: 贴视口底的输入坞场景下拉向下必被裁切——true=向上展开(默认 false,既有消费方零影响) */
 dropUp?: boolean;
}> = ({ options, value, onChange, disabled = false, placeholder = '选择模型', className = '', dropUp = false }) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
 const current = options.find((o) => o.id === value) || null;

 useEffect(() => {
 if (!open) return;
 const onDown = (e: MouseEvent) => {
 if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
 };
 const onKey = (e: KeyboardEvent) => {
   const opts = Array.from(rootRef.current?.querySelectorAll<HTMLElement>('[role="option"]') || []);
   const at = opts.indexOf(document.activeElement as HTMLElement);
   if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && opts.length) {
     e.preventDefault();
     opts[e.key === 'ArrowDown' ? (at + 1) % opts.length : (at <= 0 ? opts.length - 1 : at - 1)].focus();
     return;
   }
   if (e.key !== 'Escape') return;
   const inside = at >= 0;
   setOpen(false);
   if (inside) rootRef.current?.querySelector<HTMLElement>('button[aria-haspopup="listbox"]')?.focus();
 };
 // On open, focus goes to the selected option (or the first one).
 const raf = window.requestAnimationFrame(() => {
   const list = rootRef.current?.querySelector<HTMLElement>('[role="listbox"]');
   if (!list || list.contains(document.activeElement)) return;
   (list.querySelector<HTMLElement>('[role="option"][aria-selected="true"]') || list.querySelector<HTMLElement>('[role="option"]'))?.focus();
 });
 document.addEventListener('mousedown', onDown);
 document.addEventListener('keydown', onKey);
 return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.cancelAnimationFrame(raf);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`relative inline-block ${className}`} data-model-chip={open ? 'open' : 'closed'}>
      <button
 type="button"
 disabled={disabled}
 aria-haspopup="listbox"
 aria-expanded={open}
 onClick={() => setOpen((v) => !v)}
 className="inline-flex items-center gap-1.5 pl-1 pr-2 py-1 rounded-pill bg-jz-surface/70 border border-jz-border
 font-mono text-meta text-jz-ink-2 hover:border-jz-brand/50
 disabled:opacity-50 disabled:cursor-not-allowed transition-colors min-w-0 max-w-full"
 >
        <VendorBadge vendor={current?.vendor} label={current?.label} />
        <span className="truncate max-w-[180px]">{current?.label ?? placeholder}</span>
        {current?.lowLatency && (
          <Zap data-low-latency-dot size={14} aria-label="低延迟" role="img" className="flex-none text-jz-teal"><title>低延迟</title></Zap>
        )}
        <ChevronDown size={11} className={`flex-none transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div
 role="listbox"
 data-model-chip-menu
 className={`absolute left-0 z-50 min-w-[220px] max-h-64 overflow-auto rounded-control border border-jz-border
 bg-jz-surface/85 backdrop-blur-md shadow-card p-1 modal-panel-in
 ${dropUp ? 'bottom-full mb-1.5' : 'mt-1.5'}`}
 >
          {options.length === 0 && (
            <div className="px-2 py-1.5 text-meta text-jz-muted">无可用选项</div>
 )}
 {options.map((o) => (
            <button
 key={o.id}
 type="button"
 role="option"
 aria-selected={o.id === value}
 onClick={() => { onChange(o.id); setOpen(false); rootRef.current?.querySelector<HTMLElement>('button[aria-haspopup="listbox"]')?.focus(); }}
 className={`w-full flex items-center gap-1.5 px-2 py-1.5 rounded-control text-left text-meta font-mono transition-colors
 ${o.id === value ? 'bg-jz-surface-2 text-jz-ink' : 'text-jz-ink-2 hover:bg-jz-surface-2/60'}`}
 >
              <VendorBadge vendor={o.vendor} label={o.label} />
              <span className="truncate flex-1" title={o.vendor ? `${o.vendor} · ${o.label}` : o.label}>{o.label}</span>
              {o.lowLatency && <span className="inline-flex flex-none items-center gap-0.5 text-meta text-jz-teal"><Zap size={12} aria-hidden />低延迟</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
