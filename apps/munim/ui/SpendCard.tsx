// What went out in a month, as a card with bars (D-137). Ask shows it above a spending answer.
import type { SpendCardData } from '@/lib/spendCard';

const W = { en: { out: (m: string, c: boolean) => `Went out in ${m}${c ? '' : ' (part of the month)'}`, big: 'Biggest spends', spending: 'spending' },
  hi: { out: (m: string, c: boolean) => `${m} में गए${c ? '' : ' (महीने का कुछ हिस्सा)'}`, big: 'सबसे बड़े खर्च', spending: 'खर्च' } };
const muted = { fontSize: 14, color: 'var(--muted)' };

export function SpendCard({ card, lang }: { card: SpendCardData; lang: 'hi' | 'en' }) {
  const w = W[lang], other = card.committed !== '₹0';
  return (
    <div lang={lang} style={{ display: 'grid', gap: 14, borderRadius: 22, padding: 18, color: 'var(--ink)', background: 'var(--tint)', fontVariantNumeric: 'tabular-nums' }}>
      <div style={{ display: 'grid', gap: 2 }}>
        <span style={muted}>{w.out(card.month, card.complete)}</span>
        <b className="serif" style={{ fontSize: 32, lineHeight: 1.15 }}>{card.total}</b>
        {other && <span style={{ fontSize: 14.5, color: 'var(--ink2)' }}>{card.spend} {w.spending} · {card.committed} {card.committedOf[lang]}</span>}
      </div>
      <div style={{ display: 'grid', gap: 11 }}>
        <span style={muted}>{w.big}</span>
        {card.top.map((x, i) => (
          <div key={x.en} style={{ display: 'grid', gap: 5 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 15 }}>
              <span>{x[lang]}</span>
              <b style={{ fontWeight: 600 }}>{x.amount}</b>
            </div>
            <span aria-hidden="true" style={{ display: 'block', height: 8, borderRadius: 4, background: 'var(--card)' }}>
              <span className="grow" style={{ display: 'block', height: 8, borderRadius: 4, background: 'var(--btn)', width: `${x.width}%`, animationDelay: `${0.15 + i * 0.12}s` }} /></span>
          </div>
        ))}
      </div>
    </div>
  );
}
