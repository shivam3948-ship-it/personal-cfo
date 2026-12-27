'use client';
// The owner's page: the dashboard, one tab per role (D-126), and the owner's own conversations (the turn log, D-089). Not linked
// from the app; the APIs behind it refuse every browser that hasn't been marked with #owner=<key>.
import { useEffect, useState } from 'react';
import { useTheme } from '@/ui/Screen';
import { useHealth } from '@/ui/HealthStrip';
import { AiQuality, Business, HealthCost, Needs, Product, type Part } from '@/ui/OwnerDash';
import { TurnLog } from '@/ui/TurnLog';
import type { Stats, Tab } from '@/lib/ownerStats';
import './owner.css';

type Loaded = { at: string; capped: boolean; week: Stats; month: Stats };
type Key = Tab | 'log';
const TABS: [Key, string][] = [['business', 'Business'], ['product', 'Product'], ['ai', 'AI quality'], ['health', 'Health and cost'], ['log', 'My conversations']];

export default function Owner() {
  useTheme();
  const [data, setData] = useState<Loaded | { error: string; stranger?: boolean } | null>(null), [tab, setTab] = useState<Key>('business'), [range, setRange] = useState<7 | 28>(7), [part, setPart] = useState<Part>('status');
  const [checks, loadChecks] = useHealth();
  const load = () => fetch('/api/owner/stats', { cache: 'no-store' }).then(async (r) => setData(r.ok ? await r.json() : { stranger: r.status === 404, error: (await r.json().catch(() => ({}))).error ?? 'Could not load the numbers.' })).catch(() => setData({ error: 'You seem to be offline.' }));
  useEffect(() => { const t = new URLSearchParams(location.search).get('tab'); if (TABS.some(([k]) => k === t)) setTab(t as Key); void load(); }, []);
  const go = (t: Key, p?: Part) => { setTab(t); if (p) setPart(p); const u = new URL(location.href); u.searchParams.set('tab', t); history.replaceState(null, '', u); document.getElementById(`tab-${t}`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); };
  if (data && 'stranger' in data && data.stranger) return <main className="od"><h1>Owner page</h1><p className="od-s">This page is for the owner’s browser. To mark this one as yours, open the app once with <code>#owner=&lt;your key&gt;</code> at the end of the address.</p></main>;
  const s = data && 'week' in data ? (range === 7 ? data.week : data.month) : null;
  const keys = (e: React.KeyboardEvent) => { const i = TABS.findIndex(([k]) => k === tab), n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : -1; if (n >= 0 && n < TABS.length) { e.preventDefault(); go(TABS[n][0]); document.getElementById(`tab-${TABS[n][0]}`)?.focus(); } };
  return (
    <main className="od">
      <header><h1>Munim</h1>{tab !== 'log' && <div className="od-seg" role="group" aria-label="Period">{([7, 28] as const).map((n) => <button key={n} type="button" aria-pressed={range === n} onClick={() => setRange(n)}>{n} days</button>)}</div>}</header>
      <div className="od-tabs" role="tablist" aria-label="Dashboard" onKeyDown={keys}>{TABS.map(([k, name]) => <button key={k} id={`tab-${k}`} role="tab" type="button" aria-selected={tab === k} aria-controls="od-panel" tabIndex={tab === k ? 0 : -1} onClick={() => go(k)}>{name}</button>)}</div>
      <div id="od-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'log' ? <TurnLog /> : !data ? <p role="status" className="od-s">Counting…</p> : 'error' in data ? <><p role="status" className="od-s">{data.error} <button type="button" className="od-link" onClick={() => { setData(null); void load(); }}>Try again</button></p></> : s && <>
          <Needs s={s} checks={checks} tab={tab} go={go} />
          {data.capped && <p className="od-s">There are more events than this page reads, so the oldest are missing and long-term figures are too low.</p>}
          {tab === 'business' && <Business s={s} />}{tab === 'product' && <Product s={s} />}{tab === 'ai' && <AiQuality s={s} />}{tab === 'health' && <HealthCost s={s} checks={checks} load={loadChecks} part={part} setPart={setPart} />}
          <details className="od-s"><summary>How these are counted</summary>“&lt;5” means fewer than 5 people: small groups aren’t numbered, so no one can be picked out. Counts phones, not names: a new phone or a cleared browser counts as a new person. Anyone who turned usage counts off before 23 Dec 2026, when that choice was removed, or whose browser asks not to be tracked, is missing. Your own visits are missing for the same reason if your browser sends that signal.</details>
        </>}
      </div>
    </main>
  );
}
