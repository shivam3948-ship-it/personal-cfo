'use client';
// Onboarding (D-049): language → how to start → first name → add a statement. No sign-up: the answers stay on this phone
// (lib/local/profile.ts). "Look around first" goes straight to the sample family; "Use my statements" never shows it
// unless asked. Opening it again (the "You" button on Today) shows the You page: language, theme, name, your data (29 Oct).
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { getProfile, saveProfile, cleanName, type Lang, type Profile } from '@/lib/local/profile';
import { getThemePref, setThemePref, type ThemePref } from '@/lib/local/theme';
import { track } from '@/lib/analytics';
import { saveVoiceChoice, voiceChoice, type VoiceChoice } from '@/ui/askTapCore';
import { deleteSent, noticeShown, privacySignal, usageOff } from '@/lib/telemetry';
import { go } from '@/ui/nav';
import { useTheme } from '@/ui/Screen';
import { WhatMunimGets } from '@/ui/UploadPrivacy';
import { WelcomePictures } from '@/ui/WelcomePictures';
import type { WelcomeCard } from '@/lib/welcomeCard';

type Step = 'you' | 'lang' | 'start' | 'name' | 'add';
const T = {
  en: {
    startQ: 'How would you like to start?', mine: 'Use my statements', mineD: 'Bank, card and mutual fund statements. Munim reads them on this phone; nothing is uploaded.',
    sample: 'Look around first', sampleD: 'See Munim with a made-up family’s money. Add yours any time.', privacy: 'No sign-up. Your statements stay on this phone and you can delete them any time.', usage: 'Munim sends counts of which screens and answers get used, and notes why a file couldn’t be read, never your numbers. Questions asked about the sample family are kept for 90 days to improve answers, with any names or amounts you type.', usageOff: 'Usage counts are off.', usageSignal: 'Your browser asks sites not to track, so Munim sends no usage counts.',
    nameQ: 'What should Munim call you?', namePh: 'First name', nameNote: 'Only your first name. It stays on this phone.', preview: 'Munim will greet you like this', hello: (n: string) => `Welcome, ${n}`, helloNone: 'Welcome',
    previewSub: 'Here’s your money today.', addQ: 'Add a statement', addSub: 'Start with one. More months make the comparisons better.',
    bank: 'Bank and card statements', bankD: 'HDFC, SBI, Canara and Federal Bank savings · HDFC, Axis and ICICI credit cards', bankBtn: 'Choose statement PDF',
    cas: 'Mutual funds (CAS)', casD: 'CAMS or MF Central, detailed, full history', casBtn: 'Choose CAS PDF', checked: '✓ Each file is checked against its own totals before Munim uses it.',
    later: 'I’ll do this later', cont: 'Continue', skip: 'Skip', back: 'Back',
    you: 'You', langH: 'Language', themeH: 'Look', phone: 'Like my phone', light: 'Light', dark: 'Dark', nameH: 'Name', noName: 'Not given', change: 'Change',
    voiceH: 'When you tap Ask Munim', voiceOn: 'Mic turns on', voiceOff: 'Mic stays off',
    sentH: 'What this phone sent', sentD: 'Deletes the counts and sample-family questions sent so far.', sentOn: 'Counting carries on after that.', sentOff: 'This phone sends no counts now. You can delete anything it sent earlier. Problem reports you chose to send can’t be linked to this phone, so they aren’t deleted here.', sentBtn: 'Delete what this phone sent',
    sent: { busy: 'Deleting…', deleted: 'Deleted.', later: 'Couldn’t delete it just now. Munim will try again the next time you open the app.', none: 'Munim found nothing to delete from this phone.' },
    dataH: 'Your data', addData: 'Add or remove statements', useMine: 'Show my statements', useSample: 'Show the sample family', showing: (m: boolean) => (m ? 'Showing your statements' : 'Showing the sample family'), done: 'Done',
  },
  hi: {
    startQ: 'कैसे शुरू करना चाहेंगे?', mine: 'मेरे स्टेटमेंट से', mineD: 'बैंक, कार्ड और म्यूचुअल फ़ंड के स्टेटमेंट। मुनीम इन्हें इसी फ़ोन पर पढ़ता है; कुछ भी अपलोड नहीं होता।',
    sample: 'पहले देख लूँ', sampleD: 'एक काल्पनिक परिवार के पैसों के साथ मुनीम देखें। अपना कभी भी जोड़ें।', privacy: 'कोई साइन-अप नहीं। आपके स्टेटमेंट इसी फ़ोन पर रहते हैं, कभी भी मिटा सकते हैं।', usage: 'मुनीम यह गिनती भेजता है कि कौन सी स्क्रीन और जवाब इस्तेमाल हुए, और कोई फ़ाइल क्यों नहीं पढ़ी जा सकी, आपके आँकड़े कभी नहीं। नमूना परिवार के बारे में पूछे गए सवाल 90 दिन तक रखे जाते हैं, ताकि जवाब बेहतर हों; उनमें लिखे नाम या रक़म भी।', usageOff: 'इस्तेमाल की गिनती बंद है।', usageSignal: 'आपका ब्राउज़र साइटों से ट्रैक न करने को कहता है, इसलिए मुनीम इस्तेमाल की गिनती नहीं भेजता।',
    nameQ: 'मुनीम आपको किस नाम से बुलाए?', namePh: 'पहला नाम', nameNote: 'सिर्फ़ पहला नाम। यह इसी फ़ोन पर रहता है।', preview: 'मुनीम ऐसे बात करेगा', hello: (n: string) => `नमस्ते, ${n}`, helloNone: 'नमस्ते',
    previewSub: 'यह रहा आज आपका पैसा।', addQ: 'एक स्टेटमेंट जोड़ें', addSub: 'एक से शुरू करें। ज़्यादा महीने, बेहतर तुलना।',
    bank: 'बैंक और कार्ड स्टेटमेंट', bankD: 'HDFC, SBI, केनरा और फ़ेडरल बैंक बचत खाता · HDFC, एक्सिस और ICICI क्रेडिट कार्ड', bankBtn: 'स्टेटमेंट PDF चुनें',
    cas: 'म्यूचुअल फ़ंड (CAS)', casD: 'CAMS या MF Central, डिटेल्ड, पूरी हिस्ट्री', casBtn: 'CAS PDF चुनें', checked: '✓ हर फ़ाइल उसके अपने टोटल से मिलाई जाती है, तभी मुनीम उसे इस्तेमाल करता है।',
    later: 'बाद में करूँगा', cont: 'आगे बढ़ें', skip: 'छोड़ें', back: 'पीछे',
    you: 'आप', langH: 'भाषा', themeH: 'रंग-रूप', phone: 'फ़ोन जैसा', light: 'हल्का', dark: 'गहरा', nameH: 'नाम', noName: 'नहीं दिया', change: 'बदलें',
    voiceH: '“मुनीम से पूछें” दबाने पर', voiceOn: 'माइक चालू हो', voiceOff: 'माइक बंद रहे',
    sentH: 'इस फ़ोन ने क्या भेजा', sentD: 'अब तक भेजी गई गिनती और नमूना परिवार पर पूछे सवाल मिट जाएँगे।', sentOn: 'इसके बाद भी गिनती चलती रहेगी।', sentOff: 'यह फ़ोन अभी कोई गिनती नहीं भेजता। पहले भेजा गया सब कुछ आप मिटा सकते हैं। आपने ख़ुद जो रिपोर्ट भेजी थी, वह इस फ़ोन से जोड़ी नहीं जा सकती, इसलिए यहाँ से नहीं मिटती।', sentBtn: 'इस फ़ोन से भेजा हुआ मिटाएँ',
    sent: { busy: 'मिटा रहे हैं…', deleted: 'मिट गया।', later: 'अभी नहीं मिट पाया। अगली बार ऐप खोलने पर मुनीम फिर कोशिश करेगा।', none: 'इस फ़ोन से मिटाने को कुछ नहीं मिला।' },
    dataH: 'आपका डेटा', addData: 'स्टेटमेंट जोड़ें या हटाएँ', useMine: 'मेरे स्टेटमेंट दिखाएँ', useSample: 'नमूना परिवार दिखाएँ', showing: (m: boolean) => (m ? 'आपके स्टेटमेंट दिख रहे हैं' : 'नमूना परिवार दिख रहा है'), done: 'हो गया',
  },
};

export default function Welcome({ example = null }: { example?: WelcomeCard | null }) {
  useTheme();
  const [step, setStep] = useState<Step>('lang');
  const [usage, setUsageOn] = useState(true); const [signal, setSignal] = useState(false); // usage counts: said here, no switch (D-140); a phone that turned them off earlier stays off
  useEffect(() => { setUsageOn(!usageOff()); setSignal(privacySignal()); }, []);
  const [sent, setSent] = useState<'busy' | 'deleted' | 'later' | 'none' | null>(null); // "Delete what this phone sent" (D-145)
  const notice = useRef<HTMLSpanElement>(null);
  useEffect(() => { // events only leave the phone once most of this notice has really been on screen (on a short phone it can start below it)
    if (step !== 'start' || signal || !notice.current) return; // with the browser's signal on, the line says something else, so it isn't the notice
    if (typeof IntersectionObserver === 'undefined') { noticeShown(); return; }
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.intersectionRatio >= 0.6)) { noticeShown(); io.disconnect(); } }, { threshold: 0.6 });
    io.observe(notice.current); return () => io.disconnect();
  }, [step, signal]);
  const [lang, setLang] = useState<Lang>('en');
  const [picked, setPicked] = useState(false); // nothing is pre-selected on the language step: the primary user is Hindi-first (D-054)
  const [start, setStart] = useState<Profile['start']>('mine'); const [startPicked, setStartPicked] = useState(false);
  const [name, setName] = useState('');
  const [had, setHad] = useState<Profile | null>(null);
  const [theme, setTheme] = useState<ThemePref>('auto');
  const [voice, setVoice] = useState<VoiceChoice>(null); useEffect(() => { setVoice(voiceChoice()); }, []);
  const setVoiceNow = (v: 'yes' | 'quiet') => { setVoice(v); saveVoiceChoice(v); };
  useLayoutEffect(() => { // before it is drawn: opened from Home, the first step must not flash
    const p = getProfile(); setHad(p); setTheme(getThemePref());
    if (p) { setLang(p.lang); setPicked(true); setStart(p.start); setName(p.name ?? ''); if (!/[?&]again\b/.test(location.search)) setStep('you'); }
    track('onboarding_opened', { again: !!p });
  }, []);
  const t = T[lang];
  const save = (patch: Partial<Profile>) => {
    const p: Profile = { lang, start, name: cleanName(name), doneAt: had?.doneAt ?? new Date().toISOString(), ...patch };
    saveProfile(p); return p;
  };
  // one tap answers a question and moves on (D-134); ‹ goes back to change it
  const pickLang = (l: Lang) => { setLang(l); setPicked(true); setStep('start'); track('onboarding_lang', { lang: l }); };
  const pickStart = (v: Profile['start']) => {
    setStart(v); setStartPicked(true); track('onboarding_start', { start: v });
    if (v === 'sample') { save({ start: 'sample' }); go('/'); return; }
    setStep('name');
  };
  const next = () => { save({}); track('onboarding_name', { given: !!cleanName(name) }); setStep(had ? 'you' : 'add'); };
  const dots = { you: 0, lang: 1, start: 2, name: 3, add: 4 }[step];
  // the You page saves each change at once (no Continue): language and data source in the profile, the look in this browser
  const setLangNow = (l: Lang) => { setLang(l); save({ lang: l }); track('you_changed', { what: 'lang', value: l }); };
  const setThemeNow = (v: ThemePref) => { setTheme(v); setThemePref(v); track('you_changed', { what: 'theme', value: v }); };
  const setStartNow = (v: Profile['start']) => { setStart(v); save({ start: v }); track('you_changed', { what: 'start', value: v }); };
  const shown = cleanName(name);

  return (
    <main lang={lang === 'hi' ? 'hi' : 'en'} style={S.page}>
      <style>{CSS}</style>
      {(step === 'lang' || step === 'start') && <div className={`wel-band wel-band-${step}`} aria-hidden="true"><i /><i /></div>}
      <div {...(step === 'lang' ? { className: 'wel-first' } : { style: S.col })}>
        {step !== 'lang' && step !== 'you' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: -12 }}>
            <button type="button" aria-label={t.back} onClick={() => setStep(step === 'add' ? 'name' : step === 'name' ? (had ? 'you' : 'start') : 'lang')} style={S.chev}><Line d="m15 6-6 6 6 6" size={24} /></button>
            <div aria-hidden="true" style={{ display: 'flex', gap: 6 }}>{[1, 2, 3, 4].map((i) => <i key={i} style={{ width: 22, height: 4, borderRadius: 2, background: i <= dots ? 'var(--btn)' : 'var(--hair2)' }} />)}</div>
          </div>
        )}

        {step === 'you' && (<>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <a href="/" aria-label={t.back} style={{ ...S.back, display: 'grid', placeItems: 'center', textDecoration: 'none' }}>‹</a>
            <h1 className="serif" style={{ ...S.h1, margin: 0 }}>{t.you}</h1>
          </div>
          <section aria-label={t.langH} style={{ display: 'grid', gap: 10 }}>
            <b style={S.label}>{t.langH}</b>
            <div role="radiogroup" aria-label={t.langH} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <Chip on={lang === 'hi'} onPick={() => setLangNow('hi')} label="हिंदी" lang="hi" />
              <Chip on={lang === 'en'} onPick={() => setLangNow('en')} label="English" lang="en" />
            </div>
          </section>
          <section aria-label={t.themeH} style={{ display: 'grid', gap: 10 }}>
            <b style={S.label}>{t.themeH}</b>
            <div role="radiogroup" aria-label={t.themeH} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
              <Chip on={theme === 'auto'} onPick={() => setThemeNow('auto')} label={t.phone} />
              <Chip on={theme === 'light'} onPick={() => setThemeNow('light')} label={t.light} />
              <Chip on={theme === 'dark'} onPick={() => setThemeNow('dark')} label={t.dark} />
            </div>
          </section>
          {(voice === 'yes' || voice === 'quiet') && ( // only after a yes to the voice notice (D-134)
            <section aria-label={t.voiceH} style={{ display: 'grid', gap: 10 }}>
              <b style={S.label}>{t.voiceH}</b>
              <div role="radiogroup" aria-label={t.voiceH} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <Chip on={voice === 'yes'} onPick={() => setVoiceNow('yes')} label={t.voiceOn} />
                <Chip on={voice === 'quiet'} onPick={() => setVoiceNow('quiet')} label={t.voiceOff} />
              </div>
            </section>
          )}
          <section style={{ ...S.card, display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ display: 'grid', gap: 2, flex: 1 }}><span style={S.muted}>{t.nameH}</span><b style={{ fontSize: 17 }}>{shown || t.noName}</b></span>
            <button type="button" onClick={() => setStep('name')} style={S.ghost}>{t.change}</button>
          </section>
          <section style={{ ...S.card, display: 'grid', gap: 10 }}>
            <span style={S.muted}>{t.dataH} · {t.showing(start === 'mine')}</span>
            <a href="/invest/add" data-add="page" style={S.btn}>{t.addData}</a>
            <button type="button" onClick={() => setStartNow(start === 'mine' ? 'sample' : 'mine')} style={S.ghost}>{start === 'mine' ? t.useSample : t.useMine}</button>
          </section>
          <section aria-label={t.sentH} style={{ display: 'grid', gap: 8 }}>
            <b style={S.label}>{t.sentH}</b>
            <WhatMunimGets hi={lang === 'hi'} />
            <button type="button" disabled={sent === 'busy'} onClick={async () => { setSent('busy'); setSent(await deleteSent()); }} style={{ ...S.ghost, justifySelf: 'start', padding: 0 }}>{t.sentBtn}</button>
            <span style={S.muted}>{usage && !signal ? `${t.sentD} ${t.sentOn}` : t.sentOff}</span>
            <span role="status" style={{ ...S.muted, color: 'var(--ink2)' }}>{sent ? t.sent[sent] : ''}</span>
          </section>
        </>)}

        {step === 'lang' && (<>
          <div className="wel-logo">
            <span className="orb-teal" aria-hidden="true" style={{ position: 'relative', width: 26, height: 26, borderRadius: '50%' }} />
            <span className="serif" style={{ fontSize: 24, color: 'var(--link)' }}>Munim</span>
          </div>
          <div className="wel-title">
            <h1 className="serif" lang="hi">अपने पैसे के<br />बारे में पूछिए।</h1>
            <b className="serif">Ask about your money.</b>
          </div>
          {example && <WelcomePictures example={example} />}
          <div className="wel-pick">
            <b style={{ fontSize: 15, fontWeight: 600, textAlign: 'center' }}><span lang="hi">अपनी भाषा चुनें</span> · Choose your language</b>
            <div role="group" aria-label="Language" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
              <button type="button" lang="hi" aria-pressed={picked && lang === 'hi'} onClick={() => pickLang('hi')} style={S.lang}>हिंदी</button>
              <button type="button" lang="en" aria-pressed={picked && lang === 'en'} onClick={() => pickLang('en')} style={S.lang}>English</button>
            </div>
            <span style={{ ...S.muted, textAlign: 'center' }}><span lang="hi">बाद में भी बदल सकते हैं</span> · You can change this later</span>
          </div>
        </>)}

        {step === 'start' && (<>
          <h1 className="serif wel-q">{t.startQ}</h1>
          <div role="group" aria-label={t.startQ} style={{ display: 'grid', gap: 10 }}>
            <Pick on={startPicked && start === 'mine'} onPick={() => pickStart('mine')} icon={<Line d="M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM14 3v5h5M9 13h6M9 17h4" />} title={t.mine} sub={t.mineD} />
            <Pick on={startPicked && start === 'sample'} onPick={() => pickStart('sample')} icon={<Line d="M2 12c1-1.5 5-6 10-6s9 4.5 10 6c-1 1.5-5 6-10 6S3 13.5 2 12zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z" />} title={t.sample} sub={t.sampleD} />
          </div>
          <div style={{ display: 'flex', gap: 10, padding: '2px 4px 0', fontSize: 15, fontWeight: 500 }}>
            <span style={{ color: 'var(--link)', flex: 'none' }}><Line d="M7.5 11h9A2.5 2.5 0 0 1 19 13.5v5a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 18.5v-5A2.5 2.5 0 0 1 7.5 11zM8 11V7.5a4 4 0 0 1 8 0V11" size={20} /></span>
            <span>{t.privacy}</span>
          </div>
          <div className="wel-notice" style={{ marginTop: 'auto', borderTop: '1px solid var(--hair2)', padding: '12px 4px 0', display: 'grid', fontSize: 13.5, color: 'var(--muted)' }}>
            <span ref={notice}>{signal ? t.usageSignal : usage ? t.usage : t.usageOff}</span>
          </div>
        </>)}

        {step === 'name' && (<>
          <h1 className="serif" style={S.h1}>{t.nameQ}</h1>
          <input value={name} onChange={(e) => setName(e.target.value.slice(0, 24))} placeholder={t.namePh} aria-label={t.namePh} autoComplete="given-name" autoCapitalize="words" enterKeyHint="next"
            onKeyDown={(e) => { if (e.key === 'Enter') next(); }} style={S.input} />
          <span style={S.muted}>{t.nameNote}</span>
          <div style={{ ...S.card, display: 'grid', gap: 6, marginTop: 8 }}>
            <span style={S.muted}>{t.preview}</span>
            <b style={{ fontSize: 17 }}>{shown ? t.hello(shown) : t.helloNone}</b>
            <span style={{ fontSize: 15, color: 'var(--ink2)' }}>{t.previewSub}</span>
          </div>
        </>)}

        {step === 'add' && (<>
          <h1 className="serif" style={S.h1}>{t.addQ}</h1>
          <span style={{ fontSize: 15, color: 'var(--ink2)' }}>{t.addSub}</span>
          <div style={{ ...S.card, display: 'grid', gap: 10 }}>
            <b style={{ fontSize: 16 }}>{t.bank}</b><span style={S.muted}>{t.bankD}</span>
            <a href="/invest/add" onClick={() => track('onboarding_add', { kind: 'statement' })} style={S.btn}>{t.bankBtn}</a>
          </div>
          <div style={{ ...S.card, display: 'grid', gap: 10 }}>
            <b style={{ fontSize: 16 }}>{t.cas}</b><span style={S.muted}>{t.casD}</span>
            <a href="/invest/add" onClick={() => track('onboarding_add', { kind: 'cas' })} style={{ ...S.btn, background: 'var(--card)', color: 'var(--link)', boxShadow: 'inset 0 0 0 1.5px var(--btn)' }}>{t.casBtn}</a>
          </div>
          <span style={S.muted}>{t.checked}</span>
        </>)}

        {step !== 'lang' && step !== 'start' && <div style={{ marginTop: 'auto', display: 'grid', gap: 4 }}>
          {step === 'you' && <a href="/" style={S.btn}>{t.done}</a>}
          {step === 'name' && <button type="button" onClick={next} style={{ ...S.btn, border: 0, cursor: 'pointer' }}>{t.cont}</button>}
          {step === 'name' && <button type="button" onClick={() => { setName(''); save({ name: null }); setStep('add'); }} style={S.ghost}>{t.skip}</button>}
          {step === 'add' && <a href="/" onClick={() => track('onboarding_later')} style={{ ...S.ghost, textDecoration: 'none', display: 'grid', placeItems: 'center' }}>{t.later}</a>}
        </div>}
      </div>
    </main>
  );
}

function Chip({ on, onPick, label, lang }: { on: boolean; onPick: () => void; label: string; lang?: string }) {
  return (
    <button type="button" role="radio" aria-checked={on} onClick={onPick} lang={lang}
      style={{ minHeight: 48, borderRadius: 14, border: 0, cursor: 'pointer', fontFamily: 'inherit', fontSize: 15, fontWeight: 600,
        background: on ? 'var(--tint)' : 'var(--card)', boxShadow: on ? '0 0 0 2px var(--btn)' : '0 0 0 1px var(--hair2)', color: 'var(--ink)' }}>{on ? '✓ ' : ''}{label}</button>
  );
}

function Pick({ on, onPick, icon, title, sub, lang }: { on: boolean; onPick: () => void; icon: ReactNode; title: string; sub: string; lang?: string }) {
  return (
    <button type="button" aria-pressed={on} onClick={onPick} lang={lang}
      style={{ display: 'flex', gap: 14, alignItems: 'center', minHeight: 84, padding: 16, borderRadius: 20, border: 0, textAlign: 'left', cursor: 'pointer', width: '100%',
        background: on ? 'var(--tint)' : 'var(--card)', boxShadow: on ? '0 0 0 2px var(--btn)' : '0 0 0 1px var(--hair2)', color: 'var(--ink)' }}>
      <span aria-hidden="true" style={{ flex: 'none', width: 44, height: 44, borderRadius: 14, background: on ? 'var(--card)' : 'var(--tint)', color: 'var(--link)', display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 18 }}>{icon}</span>
      <span style={{ display: 'grid', gap: 3, flex: 1 }}><b style={{ fontSize: 17, fontWeight: 600 }}>{title}</b><span style={{ fontSize: 14, color: 'var(--ink2)' }}>{sub}</span></span>
      <span style={{ color: 'var(--link)', flex: 'none' }}><Line d={on ? 'm5 12.5 4.5 4.5L19 7.5' : 'm9 6 6 6-6 6'} size={20} /></span>
    </button>
  );
}

/** A line icon in the current colour. */
function Line({ d, size = 22 }: { d: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: 'block' }}><path d={d} /></svg>;
}

// The first two steps sit on a quiet band. It is as wide as the column (S.col), so on a laptop it doesn't stretch
// across the window; there the first step has two columns instead, words and buttons beside the pictures, and the band fills the
// page (D-163). On a short phone the pictures shrink and the language buttons stay in reach at the bottom.
const CSS = `
.wel-band{position:absolute;left:0;right:0;top:0;max-width:480px;margin:0 auto;background:var(--band);overflow:hidden}
.wel-band-lang{height:500px}.wel-band-start{height:252px}
.wel-band i{position:absolute;border-radius:50%}
.wel-band i:first-child{right:-70px;top:-90px;width:260px;height:260px;background:var(--band2)}
.wel-band i:last-child{right:26px;top:182px;width:48px;height:48px;background:var(--band3)}
.wel-first{position:relative;max-width:480px;min-height:100dvh;margin:0 auto;padding:24px 20px;box-sizing:border-box;display:flex;flex-direction:column;gap:16px}
.wel-logo{display:flex;align-items:center;gap:14px;padding-left:8px}
.wel-title{display:grid;gap:8px;margin:18px 0 12px}
.wel-title h1{margin:0;font-size:36px;line-height:1.25;letter-spacing:-.01em}
.wel-title b{font-size:20px;line-height:1.3;color:var(--ink2)}
.wel-q{margin:0;height:164px;box-sizing:border-box;padding:0 60px 8px 0;display:flex;align-items:flex-end;flex:none;font-size:34px;line-height:1.25;letter-spacing:-.01em}
.wel-pick{margin-top:auto;display:grid;gap:12px;position:sticky;bottom:0;padding:12px 0 24px;margin-bottom:-24px;background:var(--bg)}
@media (max-height:780px){
.wel-title{margin:4px 0 0}.wel-title h1{font-size:30px}
.wel-band-lang{height:440px}.wel-band-start{height:176px}.wel-band i:last-child{display:none}
.wel-q{height:92px;font-size:28px}
}
@media (max-height:700px){
.wel-title b{font-size:16px}.wel-first{gap:12px}
.wel-band-start{height:128px}.wel-q{height:52px;font-size:25px;padding-right:0}
.wel-band-lang{height:360px}
}
@media (min-width:900px){
.wel-band-lang{max-width:none;height:100%}
.wel-first{max-width:960px;padding:32px 24px;display:grid;grid-template:"logo pics" 1fr "title pics" auto "pick pics" 1fr / 1fr 420px;gap:20px 80px}
.wel-logo{grid-area:logo;align-self:end}.wel-title{grid-area:title;margin:0}.wel-title h1{font-size:48px}.wel-title b{font-size:24px}
.wel-first .wp{grid-area:pics;align-self:center}.wel-pick{grid-area:pick;align-self:start;position:static;margin:0;padding:12px 0 0;background:none;max-width:400px}
}`;

const S: Record<string, CSSProperties> = {
  page: { position: 'relative', minHeight: '100dvh', background: 'var(--bg)', color: 'var(--ink)', fontFamily: "'IBM Plex Sans', 'IBM Plex Sans Devanagari', system-ui, sans-serif", lineHeight: 1.4 },
  col: { position: 'relative', maxWidth: 480, minHeight: '100dvh', margin: '0 auto', padding: '24px 20px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 16 },
  h1: { margin: '8px 0 0', fontSize: 27, lineHeight: 1.2 },
  card: { background: 'var(--card)', borderRadius: 22, boxShadow: '0 0 0 1px var(--hair)', padding: 18 },
  muted: { fontSize: 13.5, color: 'var(--muted)' },
  label: { fontSize: 14, fontWeight: 600, color: 'var(--ink2)' },
  btn: { minHeight: 52, borderRadius: 999, background: 'var(--btn)', color: 'var(--on-btn)', fontSize: 16, fontWeight: 600, display: 'grid', placeItems: 'center', textDecoration: 'none', fontFamily: 'inherit' },
  ghost: { minHeight: 44, border: 0, background: 'transparent', color: 'var(--link)', fontWeight: 600, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' },
  lang: { minHeight: 60, border: 0, borderRadius: 999, background: 'var(--btn)', color: 'var(--on-btn)', fontSize: 19, fontWeight: 600, cursor: 'pointer' },
  chev: { width: 44, height: 44, border: 0, background: 'transparent', color: 'var(--ink)', display: 'grid', placeItems: 'center', cursor: 'pointer' },
  back: { width: 40, height: 40, marginLeft: -10, border: 0, background: 'transparent', fontSize: 28, color: 'var(--ink)', cursor: 'pointer' },
  input: { font: "500 20px 'IBM Plex Sans', 'IBM Plex Sans Devanagari', system-ui, sans-serif", border: 0, borderBottom: '2px solid var(--btn)', background: 'transparent', padding: '10px 2px', color: 'var(--ink)', outline: 'none' },
};
