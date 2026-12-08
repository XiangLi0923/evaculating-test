import { createContext, useContext, useEffect, useId, useRef, type FormEvent, type ReactNode } from 'react';
import { decimal, money } from './format.ts';

export const SaveError = createContext('');

export function Pill({ tone = 'neutral', children }: { tone?: 'neutral' | 'safe' | 'danger' | 'warn' | 'demo'; children: ReactNode }) {
  return <span className={'pill ' + tone}><span className="pill-dot" />{children}</span>;
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={'card ' + className}>{children}</section>;
}

export function SectionHead({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return <div className="section-head"><div><h2>{title}</h2>{description && <p>{description}</p>}</div>{children}</div>;
}

export function Field({ label, value, onChange, unit, placeholder, confirmZero = false, invalid = false, disabled = false, type = 'text', className = '' }: {
  label: string; value: string; onChange: (next: string) => void; unit?: string; placeholder?: string;
  confirmZero?: boolean; invalid?: boolean; disabled?: boolean; type?: string; className?: string;
}) {
  const id = useId();
  const waiting = confirmZero && value.trim() === '';
  return <div className={['field', className, waiting || invalid ? 'field-warn' : ''].join(' ')}>
    <label htmlFor={id}>{label}</label>
    <div className="field-control">
      {unit && <span className="unit" aria-hidden="true">{unit}</span>}
      <input id={id} value={value} onChange={e => onChange(e.target.value)} disabled={disabled}
        type={type} inputMode={unit ? 'decimal' : undefined} maxLength={unit ? 18 : 240}
        placeholder={waiting ? '待确认' : placeholder} aria-invalid={invalid || undefined}
        data-advance={type === 'text' ? '' : undefined} />
      {waiting && <button type="button" className="zero-btn" title={'确认' + label + '为零'} onClick={() => onChange('0')}>确认 0</button>}
    </div>
  </div>;
}

export function SelectField({ label, value, options, onChange, className = '' }: {
  label: string; value: string; options: readonly string[] | readonly { value: string; label: string }[];
  onChange: (next: string) => void; className?: string;
}) {
  const id = useId();
  return <div className={'field ' + className}>
    <label htmlFor={id}>{label}</label>
    <select id={id} value={value} onChange={e => onChange(e.target.value)}>
      {options.map(option => typeof option === 'string' ? <option key={option}>{option}</option>
        : <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  </div>;
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (next: boolean) => void }) {
  return <label className="toggle"><input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} /><span>{label}</span></label>;
}

export function Group({ title, children }: { title: string; children: ReactNode }) {
  return <details className="input-group" open><summary>{title}</summary><div className="group-content">{children}</div></details>;
}

export function Dialog({ title, onClose, children, drawer = false, wide = false }: {
  title: string; onClose: () => void; children: ReactNode; drawer?: boolean; wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const error = useContext(SaveError);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);
  return <dialog ref={ref} aria-labelledby={id} className={drawer ? 'drawer' : wide ? 'modal modal-wide' : 'modal'}
    onCancel={e => { e.preventDefault(); onClose(); }}
    onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="dialog-inner">
      <header className="dialog-head"><h2 id={id}>{title}</h2><button className="icon-button" onClick={onClose} aria-label="关闭">×</button></header>
      <div className="dialog-body">{error && <p className="notice error" role="alert">{error}</p>}{children}</div>
    </div>
  </dialog>;
}

export function Submit({ children, submit, className = 'form-stack' }: {
  children: ReactNode; submit: () => void | Promise<void>; className?: string;
}) {
  const run = (event: FormEvent) => { event.preventDefault(); void submit(); };
  return <form className={className} onSubmit={run}>{children}</form>;
}

export function Empty({ title, note, children, art = false }: { title: string; note?: string; children?: ReactNode; art?: boolean }) {
  return <div className={'empty' + (art ? ' empty-art' : '')}>
    {art && <div className="chest-art" aria-hidden="true" />}
    <strong>{title}</strong>{note && <p>{note}</p>}{children}
  </div>;
}

export function MoneyMetric({ label, value, note, tone = '' }: { label: string; value: number | null | undefined; note?: string; tone?: string }) {
  return <div className={'metric ' + tone}><span>{label}</span><strong>{money(value)}</strong>{note && <small>{note}</small>}</div>;
}

interface ChartPoint { price: number; profit: number }

export function Sensitivity({ points, threshold }: { points: ChartPoint[]; threshold: number | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current;
    if (!element || points.length < 2) return;
    const draw = () => {
      const width = element.clientWidth;
      const height = element.clientHeight;
      if (width < 120 || height < 60) return;
      const dpr = window.devicePixelRatio || 1;
      element.width = width * dpr;
      element.height = height * dpr;
      const ctx = element.getContext('2d');
      if (!ctx) return;
      ctx.scale(dpr, dpr);
      const left = 54, right = width - 18, top = 10, bottom = height - 25;
      const values = points.map(p => p.profit);
      if (threshold != null) values.push(threshold);
      const lo = Math.min(...values);
      const hi = Math.max(...values);
      const pad = Math.max((hi - lo) * 0.1, 0.01);
      const y = (profit: number) => bottom - ((profit - lo + pad) / (hi - lo + 2 * pad)) * (bottom - top);
      const x = (i: number) => left + i / (points.length - 1) * (right - left);
      ctx.font = '10px ui-monospace, monospace';
      ctx.textAlign = 'right';
      for (const value of [hi, (hi + lo) / 2, lo]) {
        ctx.strokeStyle = '#262a31';
        ctx.beginPath(); ctx.moveTo(left, y(value)); ctx.lineTo(right, y(value)); ctx.stroke();
        ctx.fillStyle = '#a1a1aa'; ctx.fillText(decimal(value, Math.abs(value) < 10 ? 1 : 0), left - 8, y(value) + 3, left - 9);
      }
      const gradient = ctx.createLinearGradient(0, top, 0, bottom);
      gradient.addColorStop(0, 'rgba(16,185,129,.25)'); gradient.addColorStop(1, 'rgba(16,185,129,.015)');
      ctx.beginPath();
      points.forEach((p, i) => i === 0 ? ctx.moveTo(x(i), y(p.profit)) : ctx.lineTo(x(i), y(p.profit)));
      ctx.lineTo(right, bottom); ctx.lineTo(left, bottom); ctx.closePath();
      ctx.fillStyle = gradient; ctx.fill();
      if (threshold != null) {
        ctx.setLineDash([4, 4]); ctx.strokeStyle = '#55d6a3';
        ctx.beginPath(); ctx.moveTo(left, y(threshold)); ctx.lineTo(right, y(threshold)); ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.beginPath();
      points.forEach((p, i) => i === 0 ? ctx.moveTo(x(i), y(p.profit)) : ctx.lineTo(x(i), y(p.profit)));
      ctx.lineWidth = 2; ctx.strokeStyle = '#39d39e'; ctx.stroke();
      ctx.fillStyle = '#a1a1aa';
      ctx.textAlign = 'center';
      for (const i of [...new Set([0, Math.floor(points.length / 2), points.length - 1])]) {
        ctx.fillText('¥' + decimal(points[i].price, 0), x(i), bottom + 18, 75);
      }
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(element);
    return () => observer.disconnect();
  }, [points, threshold]);
  return points.length < 2 ? <div className="chart-empty"><div /><div /><div /><span>完成参数录入后显示利润曲线</span></div>
    : <canvas ref={canvas} className="sensitivity" role="img"
      aria-label={'利润敏感度。落槌价从 ' + money(points[0].price) + ' 到 ' + money(points.at(-1)?.price) + '，预计利润从 ' + money(points[0].profit) + ' 到 ' + money(points.at(-1)?.profit)} />;
}
