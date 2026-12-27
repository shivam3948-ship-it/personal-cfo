'use client';
// Small charts for the owner's dashboard (D-126): one colour for amounts, red only for something wrong, and every value in words.
import { useRef, useState } from 'react';

const val = (n: number | 'few') => (n === 'few' ? 0 : n);
/** 'few' = fewer than 5 people: said in words, with no bar to measure. */
export const Bars = ({ rows, bad, fmt = String }: { rows: [label: string, n: number | 'few', note?: string][]; bad?: boolean; fmt?: (n: number) => string }) => {
  const max = Math.max(1, ...rows.map((r) => val(r[1])));
  return <ul className="od-bars">{rows.map(([k, n, note]) => <li key={k}><span>{k}</span><i style={{ width: `${(100 * val(n)) / max}%`, background: bad ? 'var(--err-ink)' : undefined }} aria-hidden /><b>{n === 'few' ? '<5' : fmt(n)}</b>{note && <small>{note}</small>}</li>)}</ul>;
};

/** Upright columns, the last one stronger. Labels: a value on every column, and a word under it. */
export const Columns = ({ values, labels, name }: { values: number[]; labels: string[]; name: string }) => {
  const max = Math.max(1, ...values);
  return <div className="od-cols" role="img" aria-label={`${name}: ${values.map((v, i) => `${labels[i]} ${v}`).join(', ')}`}>{values.map((v, i) => <div key={i} aria-hidden><b>{v}</b><i style={{ height: `${(68 * v) / max}%` }} /><span>{labels[i]}</span></div>)}</div>;
};

const nice = (m: number) => { if (m <= 0) return 1; const p = 10 ** Math.floor(Math.log10(m)); return [1, 2, 4, 5, 10].map((k) => k * p).find((x) => x >= m)!; };
type Series = (number | null)[];
/** A line per day. A day with nothing to measure is a gap, never a zero. Point or use the arrow keys to read a day. */
export function Line({ days, a, b, name, say, tick, max: fixed, fill }: { days: string[]; a: Series; b?: Series; name: string; say: (i: number) => string; tick: (v: number) => string; max?: number; fill?: boolean }) {
  const [at, setAt] = useState<number | null>(null), ref = useRef<SVGSVGElement>(null);
  const n = days.length, W = 600, H = 170, L = 52, max = fixed ?? nice(Math.max(0, ...[...a, ...(b ?? [])].map((v) => v ?? 0)));
  const x = (i: number) => L + 8 + ((W - L - 20) * i) / Math.max(1, n - 1), y = (v: number) => 10 + (H - 40) * (1 - v / max);
  const runs = (s: Series) => s.reduce<number[][]>((o, v, i) => { if (v === null) o.push([]); else o.at(-1)!.push(i); return o; }, [[]]).filter((r) => r.length);
  const draw = (s: Series, stroke: string, dash?: string) => runs(s).map((r) => (r.length === 1 ? <circle key={r[0]} cx={x(r[0])} cy={y(s[r[0]]!)} r={4} fill={stroke} /> : <polyline key={r[0]} points={r.map((i) => `${x(i)},${y(s[i]!)}`).join(' ')} fill="none" stroke={stroke} strokeWidth={2.5} strokeLinejoin="round" strokeDasharray={dash} />));
  const move = (cx: number) => { const r = ref.current!.getBoundingClientRect(); setAt(Math.max(0, Math.min(n - 1, Math.round((((cx - r.left) / r.width) * W - L - 8) / ((W - L - 20) / Math.max(1, n - 1)))))); };
  const marks = [0, Math.floor((n - 1) / 2), n - 1];
  return (
    <div>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="od-line" role="img" tabIndex={0} aria-label={`${name}. ${days.map((_, i) => say(i)).join('. ')}`} onPointerMove={(e) => move(e.clientX)} onPointerDown={(e) => move(e.clientX)} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
        onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); setAt((v) => Math.max(0, Math.min(n - 1, (v ?? n) + (e.key === 'ArrowLeft' ? -1 : 1)))); } }}>
        {[0, max / 2, max].map((v) => <g key={v}><line x1={L} x2={W} y1={y(v)} y2={y(v)} stroke="var(--hair)" /><text x={0} y={y(v) + 5}>{tick(v)}</text></g>)}
        {marks.map((i, k) => <text key={k} x={x(i)} y={H - 4} textAnchor={k === 0 ? 'start' : k === 2 ? 'end' : 'middle'}>{shortDay(days[i])}</text>)}
        {fill && runs(a).filter((r) => r.length > 1).map((r) => <polygon key={r[0]} points={`${x(r[0])},${y(0)} ${r.map((i) => `${x(i)},${y(a[i]!)}`).join(' ')} ${x(r.at(-1)!)},${y(0)}`} fill="var(--btn)" opacity={0.1} />)}
        {b && draw(b, 'var(--muted)', '6 5')}{draw(a, 'var(--btn)')}
        {at !== null && <line x1={x(at)} x2={x(at)} y1={10} y2={H - 30} stroke="var(--ink2)" />}
      </svg>
      <p className="od-s" aria-live="polite" style={{ minHeight: 20 }}>{at === null ? ' ' : say(at)}</p>
    </div>
  );
}
export const shortDay = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
