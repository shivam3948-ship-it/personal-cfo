'use client';
// Welcome's two example pictures (D-163): investments first, then the month's money as boxes to count. Swiped by hand on a
// phone, never by themselves; one above the other on a laptop. Both languages, because none is chosen yet.
import { useRef, useState, type ReactNode } from 'react';
import type { SpendKind, WelcomeCard, WelcomeInvest, WelcomeSpends } from '@/lib/welcomeCard';

const KIND: Record<SpendKind, [string, string, string]> = { // Hindi, English, icon
  everyday: ['रोज़मर्रा', 'Everyday', 'M2 4h2.300L5 7m0 0 1.5 8.500h11L20 7zM9 20h.01M16 20h.01'],
  fixed: ['किराया, EMI, बीमा', 'Fixed', 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6'],
  family: ['परिवार को', 'Family', 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3.5 2.5-6 6-6s6 2.5 6 6M16 5.500a3 3 0 0 1 0 5.500M18 14.500c2 .8 3 2.8 3 5.5'],
  other: ['अन्य', 'Others', 'M6 12h.01M12 12h.01M18 12h.01'],
  invested: ['निवेश', 'Invested', 'M12 21v-9M12 13c0-4 3-6 8-6 0 4-3 6-8 6zM12 10c0-3-2.5-5-7-5 0 3.5 2.5 5 7 5z'],
  tax: ['टैक्स', 'Taxes', 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6'],
};

function Card({ hi, en, amount, children }: { hi: string; en: string; amount: string; children: ReactNode }) {
  return (
    <section className="wp-card">
      <div className="wp-head"><span className="wp-muted"><span lang="hi">{hi}</span> · {en}</span><b className="serif">{amount}</b></div>
      {children}
    </section>
  );
}

function Invest({ d }: { d: WelcomeInvest }) {
  const area = (k: 1 | 2) => `M0 100L${d.points.map((p) => `${p[0] * 300} ${100 - p[k] * 100}`).join('L')}L300 100Z`;
  return (
    <Card hi="निवेश आज" en="Investments today" amount={d.value}>
      <svg className="wp-chart grow" viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true"><path d={area(2)} fill="var(--orb1)" /><path d={area(1)} fill="var(--btn)" /></svg>
      <div className="wp-line"><span><i className="wp-key" aria-hidden="true" /><span lang="hi">लगाया</span> <span className="wp-muted">· Put in</span> <b>{d.cost}</b></span><span className="wp-muted">{d.since} → <span lang="hi">आज</span></span></div>
      <span className="wp-small"><span lang="hi">उदाहरण है, वादा नहीं। ग्राफ़ अनुमानित है।</span><br />Example, not a promise. Line is estimated.</span>
    </Card>
  );
}

function Spends({ d }: { d: WelcomeSpends }) {
  return (
    <Card hi={`${d.monthHi} में गए`} en={`Went out in ${d.month}`} amount={d.total}>
      <ul className="wp-rows">
        {d.rows.map((r) => (
          <li key={r.kind}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={KIND[r.kind][2]} /></svg>
            <span className="wp-name"><span lang="hi">{KIND[r.kind][0]}</span> <span className="wp-muted">· {KIND[r.kind][1]}</span></span>
            <b>{r.amount}</b>
            <span className="wp-boxes" aria-hidden="true">{r.boxes.map((f, i) => <i key={i}><i style={{ width: `${f * 100}%` }} /></i>)}</span>
          </li>
        ))}
      </ul>
      <span className="wp-small"><i className="wp-key" aria-hidden="true" /><span lang="hi">एक खाना</span> · One box = {d.box}</span>
    </Card>
  );
}

export function WelcomePictures({ example }: { example: WelcomeCard }) {
  const rail = useRef<HTMLDivElement>(null);
  const [second, setSecond] = useState(false);
  const { invest, spends } = example;
  const flip = () => rail.current?.scrollTo({ left: second ? 0 : rail.current.scrollWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  return (
    <div className="wp" role="group" aria-label="Examples from a made-up family">
      <style>{CSS}</style>
      <div ref={rail} className={invest ? 'wp-rail' : 'wp-rail wp-one'} onScroll={(e) => { const r = e.currentTarget; setSecond(r.scrollLeft > (r.scrollWidth - r.clientWidth) / 2); }}>
        {invest && <Invest d={invest} />}
        <Spends d={spends} />
      </div>
      <div className="wp-foot">
        <span><span lang="hi">एक काल्पनिक परिवार</span> · A made-up family</span>
        {invest && <button type="button" className="wp-dots" onClick={flip} aria-label={second ? 'Show investments' : 'Show spends'}><i className={second ? '' : 'on'} /><i className={second ? 'on' : ''} /></button>}
      </div>
    </div>
  );
}

// 360x640 is the smallest phone we design for: both pictures end above the language buttons there.
const CSS = `
.wp{display:grid;gap:10px;min-width:0}
.wp-rail{display:grid;grid-auto-flow:column;grid-auto-columns:calc(100% - 26px);gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;scroll-padding:0 20px;margin:0 -20px;padding:1px 20px;scrollbar-width:none}
.wp-rail::-webkit-scrollbar{display:none}.wp-one{grid-auto-columns:100%}
.wp-card{scroll-snap-align:start;display:flex;flex-direction:column;gap:12px;box-sizing:border-box;min-width:0;padding:18px;border-radius:24px;background:var(--card);box-shadow:0 0 0 1px var(--hair);font-variant-numeric:tabular-nums}
.wp-head{display:grid;gap:2px}.wp-head b{font-size:32px;line-height:1.15}
.wp-muted{color:var(--muted)}.wp-head .wp-muted{font-size:14px}
.wp-card b:not(.serif){font-weight:600}
.wp-chart{display:block;width:100%;height:150px;border-radius:0 0 12px 12px}
.wp-line{display:flex;justify-content:space-between;gap:8px;font-size:14px}
.wp-small{font-size:13px;color:var(--muted);margin-top:auto}
.wp-key{display:inline-block;width:11px;height:11px;border-radius:3px;background:var(--btn);margin-right:6px}
.wp-rows{list-style:none;margin:0;padding:0;display:grid;gap:12px}
.wp-rows li{display:grid;grid-template-columns:28px 1fr auto;column-gap:10px;row-gap:4px;align-items:center;font-size:14.5px;line-height:1.25}
.wp-rows svg{grid-row:1/3;width:26px;height:26px;color:var(--ink2)}
.wp-boxes{grid-column:2/4;display:flex;gap:4px}
.wp-boxes>i{flex:0 1 34px;height:16px;border-radius:4px;overflow:hidden;background:var(--tint2)}.wp-boxes>i>i{display:block;height:100%;background:var(--btn)}
.wp-foot{display:flex;justify-content:space-between;align-items:center;font-size:13px;color:var(--ink2)}
.wp-dots{display:flex;align-items:center;justify-content:center;gap:6px;width:44px;height:44px;margin:-13px -6px -13px 0;padding:0;border:0;background:none;cursor:pointer}
.wp-dots i{width:8px;height:8px;border-radius:4px;background:var(--hair2);transition:width .2s}.wp-dots i.on{width:20px;background:var(--btn)}
@media (max-height:700px){
.wp{gap:6px}.wp-card{padding:10px 14px;gap:7px}.wp-head{gap:0}.wp-head .wp-muted{font-size:13px}.wp-head b{font-size:25px}
.wp-chart{height:100px}.wp-rows{gap:5px}.wp-rows li{font-size:14px;row-gap:2px}.wp-boxes>i{height:11px}.wp-small{font-size:12.5px}
}
@media (min-width:900px){
.wp-rail{grid-auto-flow:row;grid-auto-columns:100%;overflow:visible;margin:0;padding:0}.wp-dots{display:none}
}
@media (prefers-reduced-motion:reduce){.wp-dots i{transition:none}}`;
