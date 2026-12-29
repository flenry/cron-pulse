'use client';

import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ComponentProps, CSSProperties, KeyboardEvent, PointerEvent, ReactNode, RefObject } from 'react';
import { digitCells, isAtRest, springStep } from './spring';
import type { SpringName, SpringState } from './spring';

const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const wantsLessMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function useSprings(targets: number[], apply: (values: number[]) => void, { spring = 'glide', precision = 0.001 }: { spring?: SpringName; precision?: number } = {}) {
  const states = useRef<SpringState[]>([]);
  const applyLatest = useRef(apply);
  const key = targets.join(' ');
  useBrowserLayoutEffect(() => { applyLatest.current = apply; });
  useBrowserLayoutEffect(() => {
    const goals = key === '' ? [] : key.split(' ').map(Number);
    const snap = () => {
      states.current = goals.map((x) => ({ x, v: 0 }));
      applyLatest.current(goals);
    };
    if (states.current.length !== goals.length || wantsLessMotion()) { snap(); return; }
    let frame = 0;
    let before = performance.now();
    const tick = (now: number) => {
      const seconds = Math.max(0, now - before) / 1000;
      before = now;
      states.current = states.current.map((state, i) => springStep(state, goals[i]!, spring, seconds));
      if (states.current.every((state, i) => isAtRest(state, goals[i]!, precision))) { snap(); return; }
      applyLatest.current(states.current.map((state) => state.x));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [key, spring, precision]);
}

function RollingDigit({ digit }: { digit: number }) {
  const strip = useRef<HTMLSpanElement>(null);
  const [first] = useState(digit);
  useSprings([digit], ([y]) => { strip.current!.style.transform = `translateY(${-y! * 10}%)`; });
  return (
    <span className="k-digit">
      <b>{digit}</b>
      <span ref={strip} style={{ transform: `translateY(${-first * 10}%)` }}>
        {Array.from({ length: 10 }, (_, n) => <span key={n}>{n}</span>)}
      </span>
    </span>
  );
}

export function RollingNumber({ value, format = String }: { value: number; format?: (value: number) => string }) {
  const text = format(value);
  return (
    <span className="k-rolling">
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {digitCells(text).map((cell) => 'digit' in cell ? <RollingDigit key={cell.place} digit={cell.digit} /> : <span key={cell.place}>{cell.text}</span>)}
      </span>
    </span>
  );
}

function SwapLabel({ options, shown }: { options: string[]; shown: string }) {
  return <span className="k-swap">{options.map((option) => <span key={option} data-shown={option === shown || undefined} aria-hidden={option !== shown}>{option}</span>)}</span>;
}

export function CopyButton({ value, label = 'Copy', copied = 'Copied', failed = 'Not copied', className = 'k-btn-secondary', ...props }: Omit<ComponentProps<'button'>, 'value' | 'onClick' | 'children'> & { value: string; label?: string; copied?: string; failed?: string }) {
  const [shown, setShown] = useState(label);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (attempt === 0) return;
    const timer = setTimeout(() => setShown(label), 1600);
    return () => clearTimeout(timer);
  }, [attempt, label]);
  const copy = async () => {
    let result = copied;
    try { await navigator.clipboard.writeText(value); } catch { result = failed; }
    setShown(result);
    setAttempt((n) => n + 1);
  };
  return (
    <>
      <button type="button" className={`k-btn ${className}`} {...props} onClick={copy}><SwapLabel options={[label, copied, failed]} shown={shown} /></button>
      <span className="sr-only" role="status">{shown === label ? '' : shown}</span>
    </>
  );
}

export function HoldButton({ label, holding = 'Keep holding', again = 'Press again to confirm', done, onConfirm, milliseconds = 900, className = 'k-btn-secondary', disabled, ...props }: Omit<ComponentProps<'button'>, 'onClick' | 'children'> & { label: string; holding?: string; again?: string; done: string; onConfirm: () => void; milliseconds?: number }) {
  const [state, setState] = useState<'idle' | 'holding' | 'again' | 'done'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const confirm = () => { clearTimeout(timer.current); setState('done'); onConfirm(); };
  const start = () => {
    if (disabled || state === 'holding' || state === 'done') return;
    clearTimeout(timer.current);
    setState('holding');
    timer.current = setTimeout(confirm, milliseconds);
  };
  const cancel = () => {
    if (state !== 'holding') return;
    clearTimeout(timer.current);
    setState('idle');
  };
  const isHoldKey = (event: KeyboardEvent) => event.key === ' ' || event.key === 'Enter';
  const pressWithoutHolding = () => {
    if (state === 'again') { confirm(); return; }
    if (state !== 'idle') return;
    setState('again');
    timer.current = setTimeout(() => setState('idle'), 5000);
  };
  const text = { idle: label, holding, again, done }[state];
  return (
    <>
      <button
        type="button"
        {...props}
        disabled={disabled}
        aria-disabled={state === 'done' || undefined}
        className={`k-btn k-hold ${className}`}
        data-state={state}
        style={{ ...props.style, '--k-hold': `${milliseconds}ms` } as CSSProperties}
        onPointerDown={(event: PointerEvent<HTMLButtonElement>) => {
          if (event.button !== 0) return;
          if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
          start();
        }}
        onPointerMove={(event: PointerEvent<HTMLButtonElement>) => {
          const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
          if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) cancel();
        }}
        onPointerUp={cancel}
        onPointerLeave={cancel}
        onPointerCancel={cancel}
        onBlur={cancel}
        onContextMenu={(event) => event.preventDefault()}
        onKeyDown={(event) => { if (isHoldKey(event)) { event.preventDefault(); if (!event.repeat) start(); } }}
        onKeyUp={(event) => { if (isHoldKey(event)) { event.preventDefault(); cancel(); } }}
        onClick={(event) => { if (event.detail === 0) pressWithoutHolding(); }}
      >
        <SwapLabel options={[label, holding, again, done]} shown={text} />
      </button>
      <span className="sr-only" role="status">{state === 'again' || state === 'done' ? text : ''}</span>
    </>
  );
}

export interface PlanOption<Value extends string> { value: Value; label: string; note?: string }

export function PlanSwitch<Value extends string>({ legend, options, value, onChange }: { legend: string; options: PlanOption<Value>[]; value: Value; onChange: (value: Value) => void }) {
  const name = useId();
  const box = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  const [place, setPlace] = useState<number[]>([]);
  useBrowserLayoutEffect(() => {
    const measure = () => {
      const chosen = box.current!.querySelector<HTMLElement>('label:has(:checked)');
      if (chosen) setPlace([chosen.offsetLeft, chosen.offsetWidth]);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, [value]);
  useSprings(place, ([x, width]) => {
    if (x === undefined) return;
    pill.current!.style.transform = `translateX(${x}px)`;
    pill.current!.style.width = `${width}px`;
  }, { precision: 0.1 });
  return (
    <fieldset className="k-plan">
      <legend className="sr-only">{legend}</legend>
      <div ref={box} data-ready={place.length > 0 || undefined}>
        <span ref={pill} className="k-plan-pill" aria-hidden="true" />
        {options.map((option) => (
          <label key={option.value}>
            <input type="radio" name={name} value={option.value} checked={option.value === value} onChange={() => onChange(option.value)} />
            <span>{option.label}{option.note ? <> <small>{option.note}</small></> : null}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function NumberStepper({ label, value, onChange, min = 0, max = 99, step = 1, format }: { label: string; value: number; onChange: (value: number) => void; min?: number; max?: number; step?: number; format?: (value: number) => string }) {
  const text = format ? format(value) : String(value);
  const change = (by: number) => {
    const next = Math.min(max, Math.max(min, value + by));
    if (next !== value) onChange(next);
  };
  return (
    <div className="k-stepper" role="group" aria-label={label}>
      <button type="button" className="k-btn k-btn-secondary" aria-label={`Less: ${label}`} aria-disabled={value <= min} onClick={() => change(-step)}>−</button>
      <output aria-live="polite"><RollingNumber value={value} format={() => text} /></output>
      <button type="button" className="k-btn k-btn-secondary" aria-label={`More: ${label}`} aria-disabled={value >= max} onClick={() => change(step)}>+</button>
    </div>
  );
}

export interface CheckItem { id: string; label: string; done: boolean }

export function CheckList({ label, items, onToggle }: { label: string; items: CheckItem[]; onToggle: (id: string, done: boolean) => void }) {
  return (
    <ul className="k-checklist" aria-label={label}>
      {items.map((item) => (
        <li key={item.id}>
          <label>
            <input type="checkbox" checked={item.done} onChange={(event) => onToggle(item.id, event.target.checked)} />
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9" pathLength={1} /></svg>
            <span><span>{item.label}</span></span>
          </label>
        </li>
      ))}
    </ul>
  );
}

export interface MeterPart { label: string; value: number }

export function StorageMeter({ label, parts, total, format }: { label: string; parts: MeterPart[]; total: number; format: (value: number) => string }) {
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const used = parts.reduce((sum, part) => sum + part.value, 0);
  const whole = Math.max(total, used) || 1;
  useSprings(parts.map((part) => part.value / whole), (shares) => {
    let start = 0;
    shares.forEach((share, i) => {
      const bar = bars.current[i];
      if (bar) bar.style.transform = `translateX(${start * 100}%) scaleX(${Math.max(0, share)})`;
      start += Math.max(0, share);
    });
  });
  return (
    <div className="k-meter" role="group" aria-label={label} data-picking={picked !== null || undefined}>
      <p><strong>{format(used)}</strong> <span>of {format(total)}</span></p>
      <div aria-hidden="true">
        {parts.map((part, i) => <span key={part.label} ref={(node) => { bars.current[i] = node; }} className={`k-shade-${(i % 4) + 1}`} data-picked={picked === part.label || undefined} onPointerEnter={() => setPicked(part.label)} onPointerLeave={() => setPicked(null)} />)}
      </div>
      <ul>
        {parts.map((part, i) => (
          <li key={part.label} data-picked={picked === part.label || undefined} onPointerEnter={() => setPicked(part.label)} onPointerLeave={() => setPicked(null)}>
            <i className={`k-shade-${(i % 4) + 1}`} aria-hidden="true" />{part.label} <span>{format(part.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface OpenTip { text: string; trigger: HTMLElement }
interface TipGroupValue { show: (tip: OpenTip) => void; hide: () => void }
const TipContext = createContext<TipGroupValue | null>(null);

function TipSurface({ tip, group }: { tip: OpenTip; group: RefObject<HTMLSpanElement | null> }) {
  const surface = useRef<HTMLSpanElement>(null);
  const words = useRef<HTMLSpanElement>(null);
  const [place, setPlace] = useState<number[]>([]);
  useBrowserLayoutEffect(() => {
    const [from, at, size] = [group.current!, tip.trigger, words.current!].map((node) => node.getBoundingClientRect()) as [DOMRect, DOMRect, DOMRect];
    const room = document.documentElement.clientWidth - size.width - 8;
    const x = Math.max(8, Math.min(room, at.left + at.width / 2 - size.width / 2)) - from.left;
    const y = (at.top > size.height + 16 ? at.top - size.height - 8 : at.bottom + 8) - from.top;
    setPlace([x, y, size.width, size.height]);
  }, [tip, group]);
  useSprings(place, ([x, y, width, height]) => {
    if (x === undefined) return;
    Object.assign(surface.current!.style, { transform: `translate(${x}px, ${y}px)`, width: `${width}px`, height: `${height}px` });
  }, { precision: 0.1 });
  return <span ref={surface} className="k-tip" aria-hidden="true"><span key={tip.text} ref={words}>{tip.text}</span></span>;
}

export function TipGroup({ children, className }: { children: ReactNode; className?: string }) {
  const group = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [open, setOpen] = useState<OpenTip | null>(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!open) return;
    const close = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape') setOpen(null); };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [open]);
  const [value] = useState<TipGroupValue>(() => ({
    show: (tip) => { clearTimeout(timer.current); setOpen(tip); },
    hide: () => { clearTimeout(timer.current); timer.current = setTimeout(() => setOpen(null), 120); },
  }));
  return (
    <TipContext.Provider value={value}>
      <span ref={group} className={`k-tips ${className ?? ''}`} onPointerEnter={() => clearTimeout(timer.current)} onPointerLeave={value.hide}>
        {children}
        {open ? <TipSurface tip={open} group={group} /> : null}
      </span>
    </TipContext.Provider>
  );
}

export function TipButton({ tip, children, className = 'k-btn-secondary', ...props }: ComponentProps<'button'> & { tip: string }) {
  const group = useContext(TipContext);
  const id = useId();
  if (!group) throw new Error('TipButton needs a TipGroup around it');
  const show = (event: { currentTarget: HTMLElement }) => group.show({ text: tip, trigger: event.currentTarget });
  return (
    <>
      <button type="button" className={`k-btn ${className}`} aria-describedby={id} {...props} onPointerEnter={show} onFocus={show} onBlur={group.hide}>{children}</button>
      <span id={id} hidden>{tip}</span>
    </>
  );
}
