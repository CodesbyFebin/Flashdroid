import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, X } from 'lucide-react';
import type { LogLine } from '../lib/app';

export const Logo: React.FC<{ size?: number; className?: string }> = ({ size = 26, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinejoin="round"
    strokeLinecap="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M12 2.3 20.4 7v10L12 21.7 3.6 17V7z" />
    <path d="M13.4 6.6 8.7 13.2h2.9l-.9 4.4 4.7-6.6h-2.9z" fill="currentColor" stroke="none" />
  </svg>
);

export const Card: React.FC<{ children: React.ReactNode; className?: string; style?: React.CSSProperties }> = ({
  children,
  className = '',
  style,
}) => (
  <div className={`glass min-w-0 p-3.5 ${className}`} style={style}>
    {children}
  </div>
);

export const Head: React.FC<{ children: React.ReactNode; icon?: React.ReactNode; right?: React.ReactNode }> = ({
  children,
  icon,
  right,
}) => (
  <div className="mb-2.5 flex items-center justify-between gap-2">
    <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
      {icon && <span className="text-neon">{icon}</span>}
      {children}
    </div>
    {right}
  </div>
);

export const Pill: React.FC<{ children: React.ReactNode; tone?: 'green' | 'amber' | 'red' | 'dim' }> = ({
  children,
  tone = 'green',
}) => {
  const map = {
    green: 'text-neon border-[rgba(45,255,143,.45)] bg-[rgba(45,255,143,.08)]',
    amber: 'text-amber border-[rgba(255,176,46,.45)] bg-[rgba(255,176,46,.08)]',
    red: 'text-danger border-[rgba(255,84,112,.45)] bg-[rgba(255,84,112,.08)]',
    dim: 'text-muted border-[rgba(45,255,143,.18)] bg-[rgba(4,16,8,.6)]',
  } as const;
  return (
    <span
      className={`rounded border px-1.5 py-[2px] font-term text-[9px] font-bold uppercase tracking-[0.08em] ${map[tone]}`}
    >
      {children}
    </span>
  );
};

export const Toggle: React.FC<{
  label?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}> = ({ label, value, onChange, disabled }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={() => onChange(!value)}
    className="flex items-center gap-2 text-[10px] font-term uppercase tracking-[0.1em] text-muted disabled:opacity-50"
  >
    {label}
    <span
      className={`relative h-[18px] w-[34px] rounded-full border transition ${value ? 'border-[rgba(45,255,143,.5)] bg-[rgba(45,255,143,.25)]' : 'border-[rgba(45,255,143,.18)] bg-[rgba(255,255,255,.06)]'}`}
    >
      <span
        className={`absolute top-[2px] h-3 w-3 rounded-full transition-all ${value ? 'right-[2px] bg-bright shadow-[0_0_8px_rgba(0,255,65,.8)]' : 'left-[2px] bg-faint'}`}
      />
    </span>
  </button>
);

export const SegBar: React.FC<{ pct: number; cells?: number; h?: number; className?: string }> = ({
  pct,
  cells = 32,
  h = 12,
  className = '',
}) => {
  const on = Math.round((Math.max(0, Math.min(100, pct)) / 100) * cells);
  return (
    <div className={`seg ${className}`} style={{ height: h }} aria-label={`${Math.round(pct)} percent`}>
      {Array.from({ length: cells }).map((_, i) => (
        <span key={i} className={i < on ? 'on' : ''} />
      ))}
    </div>
  );
};

export const KV: React.FC<{ k: string; v: React.ReactNode; tone?: 'ok' | 'warn' | 'dim' }> = ({ k, v, tone }) => (
  <div className="flex items-center justify-between gap-3 border-b border-[rgba(45,255,143,.07)] py-1 last:border-0">
    <span className="text-[11px] text-muted">{k}</span>
    <span
      className={`text-right font-term text-[11px] ${tone === 'ok' ? 'text-neon' : tone === 'warn' ? 'text-amber' : 'text-[#e8fff1]'}`}
    >
      {v}
    </span>
  </div>
);

const LVL: Record<string, string> = {
  OK: 'text-bright',
  INFO: 'text-[#9fb8a9]',
  WARN: 'text-amber',
  ERR: 'text-danger',
  CMD: 'text-[#cfe9d8]',
  SYS: 'text-[#4fd1a5]',
};

export const LogRows: React.FC<{ logs: LogLine[]; lines?: number }> = ({ logs, lines }) => {
  const shown = lines ? logs.slice(-lines) : logs;
  return (
    <>
      {shown.map((l) => (
        <div key={l.id} className="whitespace-pre-wrap break-words">
          <span className="text-faint">[{l.time}]</span>{' '}
          <span className={`font-bold ${LVL[l.level] || 'text-[#9fb8a9]'}`}>[{l.level}]</span>{' '}
          <span className="text-[#d9f2e3]">{l.msg}</span>
        </div>
      ))}
    </>
  );
};

export const Terminal: React.FC<{
  logs: LogLine[];
  height?: number;
  lines?: number;
  autoScroll?: boolean;
  className?: string;
}> = ({ logs, height = 196, lines, autoScroll = true, className = '' }) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (autoScroll && ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [logs, autoScroll]);
  return (
    <div
      ref={ref}
      className={`term-scroll overflow-y-auto rounded-lg border border-[rgba(45,255,143,.18)] bg-[rgba(1,8,3,.94)] px-3 py-2.5 font-term text-[11.5px] leading-[1.7] ${className}`}
      style={{ height }}
    >
      <LogRows logs={logs} lines={lines} />
    </div>
  );
};

export const LiveDot: React.FC<{ label?: string }> = ({ label = 'LIVE' }) => (
  <span className="inline-flex items-center gap-1.5 font-term text-[9px] font-bold uppercase tracking-[0.12em] text-neon">
    <span className="pulse-dot h-[6px] w-[6px] rounded-full bg-bright shadow-[0_0_8px_rgba(0,255,65,.9)]" />
    {label}
  </span>
);

export const Rain: React.FC<{ intensity?: number; paused?: boolean }> = ({ intensity = 0.5, paused = false }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const glyphs =
      'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン0123456789ABCDEF';
    const font = 14;
    let cols: number[] = [];
    let raf = 0;
    let last = 0;
    const fit = () => {
      cv.width = window.innerWidth;
      cv.height = window.innerHeight;
      cols = Array.from({ length: Math.floor(cv.width / font) }, () => Math.random() * -40);
    };
    fit();
    window.addEventListener('resize', fit);
    const frame = (ts: number) => {
      raf = requestAnimationFrame(frame);
      if (paused || ts - last < 55) return;
      last = ts;
      ctx.fillStyle = 'rgba(0,0,0,.10)';
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.font = `${font}px monospace`;
      for (let i = 0; i < cols.length; i++) {
        const ch = glyphs[Math.floor(Math.random() * glyphs.length)];
        const y = cols[i] * font;
        ctx.fillStyle = Math.random() > 0.985 ? 'rgba(190,255,215,.9)' : `rgba(45,255,143,${0.22 + intensity * 0.3})`;
        ctx.fillText(ch, i * font, y);
        if (y > cv.height && Math.random() > 0.975) cols[i] = 0;
        cols[i]++;
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', fit);
    };
  }, [intensity, paused]);
  return (
    <canvas ref={ref} className="pointer-events-none fixed inset-0 -z-0 h-full w-full opacity-60" aria-hidden="true" />
  );
};

export const CheckRow: React.FC<{
  on: boolean;
  title: string;
  detail?: string;
  right?: React.ReactNode;
  onClick?: () => void;
}> = ({ on, title, detail, right, onClick }) => (
  <div
    onClick={onClick}
    className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 ${onClick ? 'cursor-pointer hover:bg-[rgba(45,255,143,.05)]' : ''}`}
  >
    <span
      className={`flex h-[17px] w-[17px] shrink-0 items-center justify-center rounded-full border ${on ? 'border-[rgba(45,255,143,.5)] bg-[rgba(45,255,143,.16)] text-neon' : 'border-[rgba(255,84,112,.45)] text-danger'}`}
    >
      {on ? <Check size={10} /> : <X size={10} />}
    </span>
    <span className="min-w-0 flex-1">
      <span className="block text-[11.5px] font-semibold text-[#e8fff1]">{title}</span>
      {detail && <span className="block truncate text-[10px] text-muted">{detail}</span>}
    </span>
    {right}
  </div>
);

export const ConfirmWord: React.FC<{
  title: string;
  word: string;
  warning?: string;
  steps?: { step: string; expect?: string; abort?: string }[];
  dataLoss?: string;
  rollback?: string;
  onDone: (ok: boolean) => void;
}> = ({ title, word, warning, steps, dataLoss, rollback, onDone }) => {
  const [typed, setTyped] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  const ready = !word || typed.trim() === word;
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="glass max-h-[88vh] w-full max-w-2xl overflow-auto p-5">
        <div className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-amber">
          <AlertTriangle size={14} /> {title}
        </div>
        {warning && <p className="mb-2 text-[12px] text-amber">{warning}</p>}
        {steps && steps.length > 0 && (
          <ol className="mb-3 list-decimal space-y-1 pl-5 text-[11.5px] leading-relaxed text-muted">
            {steps.map((s, i) => (
              <li key={i}>
                <span className="text-[#dff6e8]">{s.step}</span>
                {s.expect ? <span className="text-faint"> → {s.expect}</span> : null}
              </li>
            ))}
          </ol>
        )}
        {dataLoss && (
          <p className="text-[11px] text-muted">
            <b className="text-[#dff6e8]">Data loss:</b> {dataLoss}
          </p>
        )}
        {rollback && (
          <p className="text-[11px] text-muted">
            <b className="text-[#dff6e8]">Rollback:</b> {rollback}
          </p>
        )}
        {word ? (
          <>
            <p className="mt-3 text-[11px] text-muted">
              Type <b className="font-term text-neon">{word}</b> to authorise. The server re-checks the word and every
              gate before it touches the device.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input
                ref={ref}
                data-testid="confirm-input"
                className="inp max-w-[220px] font-term"
                placeholder={word}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && ready) onDone(true);
                }}
              />
              <button
                data-testid="confirm-go"
                className="btn btn-bright"
                disabled={!ready}
                onClick={() => onDone(true)}
              >
                Execute
              </button>
              <button data-testid="confirm-cancel" className="btn" onClick={() => onDone(false)}>
                Cancel
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="mt-3 text-[11px] text-muted">
              This operation does not write to the device, so no word is required — approving it still records a
              receipt.
            </p>
            <div className="mt-2 flex gap-2">
              <button data-testid="confirm-go" className="btn btn-bright" onClick={() => onDone(true)}>
                Approve
              </button>
              <button data-testid="confirm-cancel" className="btn" onClick={() => onDone(false)}>
                Cancel
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export const Toasts: React.FC<{ toasts: { id: number; msg: string; tone: 'ok' | 'warn' | 'err' }[] }> = ({
  toasts,
}) => (
  <div className="pointer-events-none fixed bottom-14 right-4 z-[90] flex flex-col gap-2">
    {toasts.map((t) => (
      <div
        key={t.id}
        className={`toast-in glass max-w-sm px-3 py-2 text-[11.5px] ${t.tone === 'err' ? 'text-danger' : t.tone === 'warn' ? 'text-amber' : 'text-neon'}`}
      >
        {t.msg}
      </div>
    ))}
  </div>
);

export const Empty: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="py-2 text-[11.5px] text-muted">{children}</p>
);
