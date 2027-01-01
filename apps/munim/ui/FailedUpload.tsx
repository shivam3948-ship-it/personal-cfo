'use client';
// The screen for a statement Munim couldn't read (mock v1, approved 23 Dec; D-124). The reason is recorded by itself, so nobody
// is asked to copy or send anything. It says what was recorded, in the person's words. With usage counts off nothing was
// recorded, and one tap sends this report only.
import { useEffect, useState } from 'react';
import { reportOnce, usageOff } from '@/lib/telemetry';
import type { UploadFail } from '@/lib/local/readAny';
import { trySample } from './trySample';

type Word = [en: string, hi: string];
const BANK: Record<string, string> = { hdfc: 'HDFC', sbi: 'SBI', canara: 'Canara', federal: 'Federal Bank', axis: 'Axis', icici: 'ICICI' };
export const TEST: Record<string, Word> = {
  table: ['a table with a balance column', 'बैलेंस कॉलम वाली टेबल'], savings: ['a savings account', 'सेविंग्स अकाउंट'], rows: ['transactions', 'लेन-देन'], direction: ['money in and out matching their columns', 'आए और गए पैसे का अपने कॉलम से मेल'],
  ends: ['the opening and closing balances', 'शुरुआती और आख़िरी बैलेंस'], all_read: ['every amount in the table', 'टेबल की हर रक़म'], unread: ['every transaction line', 'लेन-देन की हर लाइन'], account: ['the account number', 'अकाउंट नंबर'],
  title: ['the statement’s title', 'स्टेटमेंट का शीर्षक'], total_due: ['the total due', 'कुल बकाया'], timed_rows: ['rows with a date and time', 'तारीख़ और समय वाली लाइनें'], bank_name: ['the bank’s name', 'बैंक का नाम'],
  columns: ['the column headings', 'कॉलम के नाम'], opening: ['the opening balance', 'शुरुआती बैलेंस'], cheque_rows: ['cheque lines', 'चेक वाली लाइनें'], summary: ['the summary', 'समरी'], two_dates: ['rows with two dates', 'दो तारीख़ वाली लाइनें'],
  walk: ['the running balance', 'चलता बैलेंस'], counts: ['the number of transactions', 'लेन-देन की गिनती'], totals: ['the totals', 'कुल जोड़'], closing: ['the closing balance', 'आख़िरी बैलेंस'], equation: ['the total due adding up', 'कुल बकाया का जोड़'], debits: ['money out', 'गया पैसा'], credits: ['money in', 'आया पैसा'], dates: ['real dates', 'सही तारीख़ें'], in_period: ['dates inside the period', 'अवधि के अंदर की तारीख़ें'], order: ['rows in date order', 'तारीख़ के क्रम में लाइनें'], no_rows: ['any transactions', 'कोई लेन-देन'],
};
const DATE: Record<string, Word> = { 'dd mon yyyy': ['day, month name, year', 'दिन, महीने का नाम, साल'], 'dd-mon-yyyy': ['day-month name-year', 'दिन-महीने का नाम-साल'], 'dd mon yy': ['day, month name, short year', 'दिन, महीने का नाम, छोटा साल'], none: ['none found', 'नहीं मिली'] };

type Case = { head: Word; body: Word };
const READS: Word = ['It reads savings statements from HDFC, SBI, Canara and Federal Bank, cards from HDFC, Axis and ICICI, and the CAMS or KFintech CAS.', 'यह HDFC, SBI, Canara और Federal Bank के सेविंग्स स्टेटमेंट, HDFC, Axis और ICICI कार्ड, और CAMS या KFintech का CAS पढ़ता है।'];
export function caseOf(f: UploadFail): Case {
  const bank = f.bank && f.bank !== 'not_listed' ? BANK[f.bank] : '';
  switch (f.why) {
    case 'layout': return { head: [`This ${bank} layout is new to Munim`, `${bank} का यह फ़ॉर्मैट मुनीम के लिए नया है`], body: [`You did nothing wrong. Munim can’t read this kind of ${bank} statement yet.`, `ग़लती आपकी नहीं है। मुनीम अभी इस तरह का ${bank} स्टेटमेंट नहीं पढ़ सकता।`] };
    case 'scan': return { head: ['This PDF is a photo of a page', 'यह PDF पेज की फ़ोटो है'], body: ['Munim reads text, and this file has none. Try the PDF straight from your bank’s site or email.', 'मुनीम टेक्स्ट पढ़ता है, और इस फ़ाइल में टेक्स्ट नहीं है। बैंक की वेबसाइट या ईमेल से सीधे PDF लेकर कोशिश करें।'] };
    case 'empty': return { head: ['This file is empty', 'यह फ़ाइल ख़ाली है'], body: ['It may not have downloaded fully. Try downloading it again.', 'शायद यह पूरी डाउनलोड नहीं हुई। इसे फिर से डाउनलोड करें।'] };
    case 'unreadable': return { head: ['This file didn’t open', 'यह फ़ाइल नहीं खुली'], body: ['It may be damaged or cut short. Try downloading it again.', 'शायद फ़ाइल ख़राब है या अधूरी है। इसे फिर से डाउनलोड करें।'] };
    case 'cas_no_funds': return { head: ['Munim couldn’t find any funds in it', 'मुनीम को इसमें कोई फ़ंड नहीं मिला'], body: ['This doesn’t look like a detailed CAS from CAMS or KFintech.', 'यह CAMS या KFintech का डिटेल्ड CAS नहीं लगता।'] };
    case 'not_statement': return { head: ['This isn’t a bank statement or CAS', 'यह बैंक स्टेटमेंट या CAS नहीं है'], body: ['It looks like a different document. Choose a bank or card statement PDF, or your mutual fund CAS.', 'यह कोई और दस्तावेज़ लगता है। बैंक या कार्ड स्टेटमेंट की PDF चुनें, या अपने म्यूचुअल फ़ंड का CAS।'] };
    default: return { head: ['Munim can’t read this file', 'मुनीम यह फ़ाइल नहीं पढ़ सकता'], body: [`It may not be a statement, or it’s one Munim doesn’t know yet. ${READS[0]}`, `शायद यह स्टेटमेंट नहीं है, या ऐसा है जिसे मुनीम अभी नहीं जानता। ${READS[1]}`] };
  }
}
/** The recorded words, as the person reads them. */
export function recorded(f: UploadFail, hi: boolean): [string, string][] {
  const w = (x: Word) => x[hi ? 1 : 0], tests = (s?: string) => (s ? s.split(',').map((t) => (TEST[t] ? w(TEST[t]) : t)).join(', ') : '');
  const file = [f.file === 'pdf' ? 'PDF' : w(['not a PDF', 'PDF नहीं है']), f.pages ? (hi ? `${f.pages} पेज` : `${f.pages} page${f.pages === 1 ? '' : 's'}`) : '', w(f.locked ? ['had a password', 'पासवर्ड था'] : ['no password', 'पासवर्ड नहीं था'])].filter(Boolean).join(', ');
  return [
    ...(f.bank ? [[w(['Bank', 'बैंक']), f.bank === 'not_listed' ? w(['not one Munim reads', 'जिसे मुनीम नहीं पढ़ता']) : `${BANK[f.bank]}${f.format ? ` ${w(f.format.endsWith('_card') ? ['credit card', 'क्रेडिट कार्ड'] : ['savings', 'सेविंग्स'])}` : ''}`] as [string, string]] : []),
    [w(['File', 'फ़ाइल']), file],
    ...(f.failed ? [[w(f.why === 'totals' ? ['Didn’t match', 'मेल नहीं खाया'] : ['Not found', 'नहीं मिला']), tests(f.failed)] as [string, string]] : []),
    ...(f.passed ? [[w(f.why === 'totals' ? ['Matched', 'मेल खाया'] : ['Found', 'मिला']), tests(f.passed)] as [string, string]] : []),
    ...(f.tried ? [[w(['Couldn’t confirm', 'पक्का नहीं हो सका']), tests(f.tried)] as [string, string]] : []),
    ...(f.dates ? [[w(['Date style', 'तारीख़ का तरीक़ा']), DATE[f.dates] ? w(DATE[f.dates]) : f.dates] as [string, string]] : []),
  ];
}

/** Shown only when usage counts are off (the browser asks not to be tracked, or turned off before D-140), so nothing was recorded: one tap sends these reports and nothing else. */
export function ReportButton({ fails, hi, style }: { fails: UploadFail[]; hi: boolean; style: React.CSSProperties }) {
  const [s, setS] = useState<'ask' | 'sending' | 'sent' | 'failed'>('ask');
  if (s === 'sent') return <p role="status" style={{ margin: 0, fontSize: 14, color: 'var(--ink2)', textAlign: 'center' }}>{hi ? 'रिपोर्ट मिल गई। धन्यवाद।' : 'Reported. Thank you.'}</p>;
  return <>
    <button type="button" disabled={s === 'sending'} style={{ ...style, background: 'transparent', color: 'var(--link)', boxShadow: 'inset 0 0 0 1.5px var(--link)' }}
      onClick={async () => { setS('sending'); setS((await reportOnce(fails.map((f) => ({ ...f })))) ? 'sent' : 'failed'); }}>{s === 'sending' ? (hi ? 'भेज रहे हैं…' : 'Sending…') : hi ? 'यह समस्या बताएँ' : 'Report this problem'}</button>
    {s === 'failed' && <p role="alert" style={{ margin: 0, fontSize: 14, color: 'var(--err-ink)', textAlign: 'center' }}>{hi ? 'रिपोर्ट नहीं भेजी जा सकी। थोड़ी देर बाद फिर कोशिश करें।' : 'The report didn’t go through. Try again in a while.'}</p>}
  </>;
}

const WHY_NOTED: Partial<Record<UploadFail['why'], Word>> = { totals: ['The balances didn’t add up', 'बैलेंस का जोड़ नहीं मिला'], password: ['No password entered', 'पासवर्ड नहीं डाला गया'], cas_summary: ['A summary CAS', 'समरी CAS'], cas_partial: ['Part of the history', 'आधा इतिहास'] };
const caseWhy = (f: UploadFail): Word => WHY_NOTED[f.why] ?? caseOf(f).head;
/** What is recorded about these failures, wherever one shows (D-124). `shows`: also say why, on screens that list several files. */
export function Recorded({ fails, hi, off, shows }: { fails: UploadFail[]; hi: boolean; off: boolean; shows?: boolean }) {
  return (
      <details className="rec" style={{ background: 'var(--tint)', borderRadius: 14, padding: '0 14px' }}>
        <summary style={{ minHeight: 44, display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 14.5, fontWeight: 600, color: 'var(--link)', cursor: 'pointer' }}>{off ? (hi ? 'क्या दर्ज होगा' : 'What we’d record') : hi ? 'मुनीम क्या दर्ज करता है' : 'What Munim notes'}</summary>
        <dl style={{ margin: 0, display: 'grid', gap: 8, paddingBottom: 10 }}>{fails.map((f, n) => <div key={n} style={{ display: 'grid', gap: 8, ...(n ? { borderTop: '1px solid var(--hair2)', paddingTop: 8 } : {}) }}>{[...(shows ? [[hi ? 'क्यों' : 'Why', caseWhy(f)[hi ? 1 : 0]] as [string, string]] : []), ...recorded(f, hi)].map(([k, v]) => <div key={k} style={{ display: 'grid', gridTemplateColumns: '104px minmax(0, 1fr)', gap: 10, fontSize: 14 }}><dt style={{ color: 'var(--muted)' }}>{k}</dt><dd style={{ margin: 0 }}>{v}</dd></div>)}</div>)}</dl>
        <p style={{ margin: 0, paddingBottom: 12, fontSize: 13.5, color: 'var(--ink2)' }}>{hi ? 'आपकी फ़ाइल, नाम, रक़म या खाता नंबर कभी नहीं।' : 'Never your file, name, amounts or account number.'}</p>
      </details>
  );
}

export function FailedUpload({ fail, hi, onRetry, S }: { fail: UploadFail; hi: boolean; onRetry: () => void; S: Record<string, React.CSSProperties> }) {
  const [off, setOff] = useState(false); useEffect(() => { setOff(usageOff()); }, []);
  const c = caseOf(fail), i = hi ? 1 : 0, other = fail.why === 'not_statement';
  const note: Word = off ? ['Usage counts are off on this phone, so nothing was recorded. You can still report it.', 'इस फ़ोन पर इस्तेमाल की गिनती बंद है, इसलिए कुछ दर्ज नहीं हुआ। आप चाहें तो बता सकते हैं।'] : other ? ['Munim notes why, never the file.', 'मुनीम सिर्फ़ वजह दर्ज करता है, फ़ाइल कभी नहीं।'] : ['Munim notes why, so we can fix it.', 'मुनीम इसकी वजह दर्ज करता है, ताकि हम इसे ठीक कर सकें।'];
  return (
    <section role="alert" style={S.card}>
      <span style={S.warnTag}>{other ? (hi ? 'दूसरी फ़ाइल चाहिए' : 'Wrong file') : hi ? 'अभी नहीं पढ़ सकते' : 'Can’t read this yet'}</span>
      <b className="serif" style={{ fontSize: 22, lineHeight: 1.25 }}>{c.head[i]}</b>
      <span style={S.sub}>{c.body[i]} {note[i]}</span>
      <Recorded fails={[fail]} hi={hi} off={off} shows={other} />
      <button type="button" onClick={onRetry} style={S.primary}>{hi ? 'दूसरी फ़ाइल आज़माएँ' : 'Try another file'}</button>
      {off && <ReportButton fails={[fail]} hi={hi} style={S.primary} />}
      <button type="button" onClick={() => trySample('/')} style={S.link}>{hi ? 'सैंपल डेटा से देखें' : 'Look around with sample data'}</button>
    </section>
  );
}
