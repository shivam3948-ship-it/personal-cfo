'use client';
// What stays on this phone, and everything Munim records or sends, as a picture and short labels (D-171). The upload screen
// shows the picture above its button; the details open in place there and on the You page. Each label must stay true of
// lib/eventNames.ts (what is counted), /api/ask/relay (what Ask sends) and lib/eventStore.ts (how long it is kept): change them
// together. tests/upload-privacy.test.ts holds the pairs.
import { useEffect, useState, type ReactNode } from 'react';
import { usageOff } from '@/lib/telemetry';

const Icon = ({ d, size = 20, color = 'var(--link)' }: { d: string; size?: number; color?: string }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none', display: 'block' }}><path d={d} /></svg>;
const DOC = 'M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM14 3v5h5M9 13h6M9 17h4';
const PHONE = 'M8 2.5h8A2 2 0 0 1 18 4.5v15a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2zM10.5 18.5h3';
const CLOUD = 'M7 18.5a4.5 4.5 0 0 1-.6-8.96 6 6 0 0 1 11.5 1.5A3.8 3.8 0 0 1 17.5 18.5zM3.5 3.5l17 17';
const TAP = 'M4 5h16v11H4zM9 20h6M12 16v4', CHAT = 'M5 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z', GEAR = 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4', ALERT = 'M12 4 2.5 20h19zM12 10v4.5M12 17.3v.2';
const MIC = 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21', FAMILY = 'M8.5 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19c.4-3 2.5-5 5.5-5s5.1 2 5.5 5M16.5 11.5a2.5 2.5 0 1 0 0-5M17.5 14.2c2 .5 3.2 2.2 3.5 4.800';

/** The PDF goes to this phone and no further. */
export function StaysHere({ hi }: { hi: boolean }) {
  const L = (en: string, h: string) => (hi ? h : en);
  const spot = (icon: ReactNode, label: string, strong = false) => <span style={{ display: 'grid', justifyItems: 'center', alignContent: 'start', gap: 6, fontSize: 13, lineHeight: 1.25, textAlign: 'center', color: strong ? 'var(--ink)' : 'var(--ink2)', fontWeight: strong ? 600 : 400 }}><span style={{ height: 56, display: 'grid', placeItems: 'center' }}>{icon}</span>{label}</span>;
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 24px 1.2fr 24px 1fr', alignItems: 'start' }}>
        {spot(<Icon d={DOC} size={36} />, L('Your PDF', 'आपकी PDF'))}
        <span aria-hidden="true" style={{ height: 56, display: 'grid', placeItems: 'center' }}><Icon d="M3 12h17M15 7l5 5-5 5" size={22} /></span>
        {spot(<span style={{ width: 56, height: 56, borderRadius: 18, background: 'var(--btn)', display: 'grid', placeItems: 'center' }}><Icon d={PHONE} size={34} color="var(--on-btn)" /></span>, L('Read on this phone', 'इसी फ़ोन पर पढ़ी जाती है'), true)}
        <span aria-hidden="true" style={{ height: 56, display: 'grid', placeItems: 'center' }}><i style={{ width: 20, borderTop: '2px dashed var(--muted)' }} /></span>
        {spot(<Icon d={CLOUD} size={36} color="var(--muted)" />, L('Never uploaded', 'कभी अपलोड नहीं'))}
      </div>
      <b className="serif" style={{ fontSize: 20, lineHeight: 1.25, textAlign: 'center' }}>{L('Your statement stays on this phone', 'आपका स्टेटमेंट इसी फ़ोन पर रहता है')}</b>
    </div>
  );
}

/** Everything Munim records or sends, opening in place. */
export function WhatMunimGets({ hi }: { hi: boolean }) {
  const [off, setOff] = useState(false); useEffect(() => { setOff(usageOff()); }, []);
  const L = (en: string, h: string) => (hi ? h : en);
  const head = (t: string) => <b style={{ fontSize: 14.5, fontWeight: 600 }}>{t}</b>;
  const small = { fontSize: 13, color: 'var(--muted)' } as const;
  const fact = (v: string, k: string) => <span style={{ display: 'grid', gap: 1, textAlign: 'center', alignContent: 'start' }}><b style={{ fontSize: 15.5, fontWeight: 600 }}>{v}</b><span style={small}>{k}</span></span>;
  const tile = (d: string, t: string, s?: string) => <span style={{ display: 'flex', gap: 10, alignItems: 'center', minHeight: 32, fontSize: 14 }}><Icon d={d} /><span>{t}{s && <span style={{ ...small, display: 'block' }}>{s}</span>}</span></span>;
  const sent = (d: string, what: string, to: string) => <span style={{ display: 'grid', gridTemplateColumns: '20px minmax(0, 1fr) 16px auto', gap: 8, alignItems: 'center', fontSize: 14 }}><Icon d={d} /><span>{what}</span><Icon d="M4 12h15M14 7l5 5-5 5" size={16} color="var(--muted)" /><b style={{ fontWeight: 600 }}>{to}</b></span>;
  const box = { display: 'grid', gap: 10, padding: '14px 0', borderTop: '1px solid var(--hair2)' } as const;
  return (
    <details className="gets" style={{ borderRadius: 14, background: 'var(--tint)', padding: '0 14px' }}>
      <style>{'.gets summary{list-style:none}.gets summary::-webkit-details-marker{display:none}.gets summary::after{content:"+";font-size:20px}.gets[open] summary::after{content:"–"}'}</style>
      <summary style={{ minHeight: 44, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 14, fontWeight: 600, color: 'var(--link)', cursor: 'pointer' }}>{L('What Munim records and sends', 'मुनीम क्या दर्ज करता, भेजता है')}</summary>
      {!off && <div style={box}>
        {head(L('From an upload, only this', 'अपलोड से सिर्फ़ इतना'))}
        <div style={{ background: 'var(--card)', borderRadius: 12, padding: '10px 6px', display: 'grid', gridTemplateColumns: '1fr 1fr 1fr' }}>
          {fact('HDFC', L('bank and type', 'बैंक और प्रकार'))}{fact('42', L('transactions', 'लेन-देन'))}{fact('✓', L('read or not', 'पढ़ा या नहीं'))}
        </div>
        <span style={small}>{L('An example. If a file can’t be read: why, its pages, and if it had a password.', 'यह उदाहरण है। फ़ाइल न पढ़ी जाए तो: वजह, पेज, और पासवर्ड था या नहीं।')}</span>
      </div>}
      <div style={box}>
        {head(off ? L('Usage counts are off on this phone', 'इस फ़ोन पर इस्तेमाल की गिनती बंद है') : L('As you use Munim', 'मुनीम इस्तेमाल करते समय'))}
        {!off && <>
          {tile(TAP, L('Screens and buttons you use', 'कौन सी स्क्रीन और बटन दबाए'))}
          {tile(GEAR, L('Language and look you pick', 'चुनी हुई भाषा और रंग-रूप'))}
          {tile(CHAT, L('How each answer did', 'हर जवाब कैसा रहा'), L('time, cost, topic, checks, 👍 👎', 'समय, ख़र्च, विषय, जाँच, 👍 👎'))}
          {tile(ALERT, L('That the app broke, if it does', 'ऐप में गड़बड़ी हुई, सिर्फ़ इतना'))}
          <span style={small}>{L('No name on it. Deleted within 180 days, or any time on the You page.', 'इस पर आपका नाम नहीं। 180 दिन में मिट जाता है, या “आप” पेज से कभी भी मिटाएँ।')}</span>
        </>}
      </div>
      <div style={box}>
        {head(L('Never recorded', 'कभी दर्ज नहीं होता'))}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{(hi ? ['नाम', 'रक़म', 'खाता नंबर', 'किसे पैसे दिए', 'अपने पैसों पर सवाल'] : ['Name', 'Amounts', 'Account number', 'Who you paid', 'Questions on your money']).map((x) => <span key={x} style={{ background: 'var(--card)', borderRadius: 999, padding: '5px 11px', fontSize: 13.5 }}><span aria-hidden="true" style={{ color: 'var(--muted)' }}>✕ </span>{x}</span>)}</div>
      </div>
      <div style={box}>
        {head(L('Sent only when you ask Munim', 'सिर्फ़ मुनीम से पूछने पर भेजा जाता है'))}
        {sent(CHAT, L('Your question, and the totals, shops and funds it needs', 'आपका सवाल, और उसके लिए ज़रूरी टोटल, दुकानें और फ़ंड'), 'Claude AI')}
        {sent(MIC, L('Your voice, and answers read aloud', 'आपकी आवाज़, और बोलकर सुनाए जवाब'), L('Sarvam*', 'Sarvam*'))}
        <span style={small}>{L('Munim first removes the account numbers and people’s names it finds, and keeps no copy. *Or your browser’s speech service.', 'मुनीम को जो खाता नंबर और लोगों के नाम मिलें, उन्हें पहले हटाता है, और कॉपी नहीं रखता। *या आपके ब्राउज़र की स्पीच सर्विस।')}</span>
        {tile(FAMILY, L('Questions on the sample family', 'नमूना परिवार पर पूछे सवाल'), L('kept 90 days, with what you type', '90 दिन रखे जाते हैं, लिखी हर बात के साथ'))}
      </div>
    </details>
  );
}
