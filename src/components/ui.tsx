import { useEffect, useRef, useState, type ReactNode } from 'react';
import { fmtDate, dayKey } from '../lib/dates';
import { BackIcon, CloseIcon, GearIcon } from './Icons';

export function Header({
  title,
  onBack,
  onGear,
  onClose,
}: {
  title: string;
  onBack?: () => void;
  onGear?: () => void;
  onClose?: () => void;
}) {
  return (
    <header className="hdr">
      <div className="hdr-side hdr-start">
        {onGear && (
          <button className="icon-btn" onClick={onGear} aria-label="הגדרות">
            <GearIcon size={26} />
          </button>
        )}
      </div>
      <h1>{title}</h1>
      <div className="hdr-side hdr-end">
        {onBack && (
          <button className="icon-btn" onClick={onBack} aria-label="חזרה">
            <BackIcon size={26} />
          </button>
        )}
        {onClose && (
          <button className="icon-btn" onClick={onClose} aria-label="סגירה">
            <CloseIcon size={26} />
          </button>
        )}
      </div>
    </header>
  );
}

export function Sheet({ children, onClose, title }: { children: ReactNode; onClose: () => void; title: string }) {
  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
      <div className="sheet-glow" />
      <Header title={title} onClose={onClose} />
      {children}
    </div>
  );
}

export function Dialog({
  title,
  text,
  confirm,
  cancel = 'ביטול',
  danger,
  onConfirm,
  onCancel,
  children,
}: {
  title: string;
  text?: string;
  confirm: string;
  cancel?: string | null;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="dlg-back" onClick={onCancel}>
      <div className="dlg" role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <h2>{title}</h2>
        {text && <p>{text}</p>}
        {children}
        <div className="dlg-btns">
          <button className={`btn ${danger ? 'btn-danger' : 'btn-grad'}`} onClick={onConfirm}>
            {confirm}
          </button>
          {cancel && (
            <button className="btn btn-ghost" onClick={onCancel}>
              {cancel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      className={`tgl${on ? ' on' : ''}`}
      onClick={() => onChange(!on)}
    >
      <span />
    </button>
  );
}

function openPicker(el: HTMLInputElement | null) {
  try {
    el?.showPicker?.();
  } catch {
    el?.focus();
  }
}

/** ערך מוצג עם input מקורי שקוף מעליו (בורר תאריך/שעה של אנדרואיד) */
export function PickerValue({
  type,
  value,
  display,
  onChange,
  max,
  className = '',
  label,
}: {
  type: 'date' | 'time';
  value: string;
  display: string;
  onChange: (v: string) => void;
  max?: string;
  className?: string;
  label: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <span className={`pick ${className}`} onClick={() => openPicker(ref.current)}>
      <span>{display}</span>
      <input
        ref={ref}
        type={type}
        value={value}
        max={max}
        aria-label={label}
        onChange={(e) => e.target.value && onChange(e.target.value)}
      />
    </span>
  );
}

export function dateLabel(k: string): string {
  const today = dayKey(new Date());
  if (k === today) return 'היום';
  const y = new Date();
  y.setDate(y.getDate() - 1);
  if (k === dayKey(y)) return 'אתמול';
  return fmtDate(k);
}

export function SelectValue<T extends string | number>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { v: T; l: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  const cur = options.find((o) => o.v === value);
  return (
    <span className="pick">
      <span>{cur?.l ?? ''}</span>
      <select
        aria-label={label}
        value={String(value)}
        onChange={(e) => {
          const o = options.find((x) => String(x.v) === e.target.value);
          if (o) onChange(o.v);
        }}
      >
        {options.map((o) => (
          <option key={String(o.v)} value={String(o.v)}>
            {o.l}
          </option>
        ))}
      </select>
    </span>
  );
}

/** שדה מספר שנשמר ביציאה מהשדה */
export function NumberValue({
  value,
  onChange,
  decimals = 0,
  min = 0,
  max = 999,
  nullable,
  placeholder = '—',
  label,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  decimals?: number;
  min?: number;
  max?: number;
  nullable?: boolean;
  placeholder?: string;
  label: string;
}) {
  const fmt = (v: number | null) => (v == null ? '' : decimals ? v.toFixed(decimals) : String(v));
  const [text, setText] = useState(fmt(value));
  useEffect(() => setText(fmt(value)), [value]); // eslint-disable-line
  const commit = () => {
    const n = parseFloat(text.replace(',', '.'));
    if (!Number.isFinite(n)) {
      if (nullable) onChange(null);
      else setText(fmt(value));
      return;
    }
    const f = 10 ** decimals;
    const v = Math.min(max, Math.max(min, Math.round(n * f) / f));
    setText(fmt(v));
    if (v !== value) onChange(v);
  };
  return (
    <input
      className="num-in"
      aria-label={label}
      inputMode={decimals ? 'decimal' : 'numeric'}
      value={text}
      placeholder={placeholder}
      onChange={(e) => setText(e.target.value)}
      onFocus={(e) => e.target.select()}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  );
}

export function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="row">
      <div className="row-l">
        <span>{label}</span>
        {hint && <small>{hint}</small>}
      </div>
      <div className="row-v">{children}</div>
    </div>
  );
}
