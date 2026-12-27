'use client';
// Streaming voice through Munim's relay (D-100): the microphone streams to speech-to-text the whole conversation, Sarvam's
// own speech detection says when you start and stop, and answers are voiced as audio streams back. Replaces the
// record → upload → transcribe → voice-each-sentence loop when the relay is reachable; AskLive falls back to that loop
// when it isn't. Audio is never stored: it passes through the relay to Sarvam and is gone.

export interface StreamHandlers {
  onVadStart?: () => void; onVadEnd?: () => void; onText?: (text: string, lang: string | null) => void;
  onLevel?: (v: number) => void; onClose?: (why: string) => void; onFirstAudio?: (id: string) => void; onSaid?: (id: string) => void;
}

const MIC_RATE = 16000, OUT_RATE = 24000;

/** Words Munim was saying, heard back through the microphone, are not a question (echo the phone didn't cancel). */
export function isEcho(heard: string, saying: string): boolean {
  const w = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').split(/\s+/).filter((x) => x.length > 1);
  const h = w(heard), say = new Set(w(saying));
  // a short interruption ("सितंबर का बताओ", "stop") often repeats a word Munim just said: it's never echo (15 Nov, the owner:
  // "interruption is not working always"); echo is a long stretch of Munim's own sentence
  if (h.length < 4 || !say.size) return false;
  return h.filter((x) => say.has(x)).length / h.length >= 0.75;
}

/** End of turn (D-106): does this transcript read as a finished question or request? A pause after a statement ("मेरा स्मॉल
 *  कैप फंड गिर रहा है।") usually means more is coming ("क्या मुझे बेच देना चाहिए?"), so Munim waits a moment instead of answering
 *  half the question (teardown, 15 Nov: both runs answered the first half). Short replies ("हाँ", "ok") are complete. */
const WH = /\b(?:what|where|when|why|how|which|who|whom|whose|tell|show|give|help|explain|check|list|remind|kya|kyaa|kahan|kahaan|kitna|kitni|kitne|kaise|kab|kyun|kyon|kaun|batao|bataiye|bataye|dikhao|dikhaiye|samjhao)\b/i;
const AUX_FIRST = /^(?:is|are|am|was|were|do|does|did|will|can|could|would|should|shall|may)\b/i; // "Is it safe", not "It is falling"
const HI = /(?<![\p{L}\p{M}])(?:क्या|कहाँ|कहां|कितना|कितनी|कितने|कैसे|कैसा|कैसी|कब|क्यों|कौन|बताओ|बताइए|बताइये|बताएं|बताएँ|बताना|बता|दिखाओ|दिखाइए|समझाओ|समझाइए|चाहिए|सकता|सकती|सकते)(?![\p{L}\p{M}])/u;
const SHORT_REPLY = /^(?:(?:ok|okay)\s+)?(?:thanks|thank you|stop|wait|repeat|again|hello|hi|रुको|रुकिए|फिर से|धन्यवाद|शुक्रिया|नमस्ते|ruko|phir se|dhanyavaad|shukriya|namaste)[\s.!।,]*$/i;
export function turnComplete(text: string): boolean {
  const t = text.trim(); if (!t) return false;
  // one or two words are complete only when they are a known short reply; "Cap." is a piece of a longer question (D-131)
  if (t.split(/\s+/).length <= 2 && (SAYS_YES.test(t) || SAYS_NO.test(t) || SHORT_REPLY.test(t))) return true;
  const last = (t.split(/(?<=[.?!।])\s+/).filter(Boolean).at(-1) ?? t).trim();
  return /[?？]/.test(last) || WH.test(last) || AUX_FIRST.test(last) || HI.test(last);
}
/** The relay says speech ended about 0.6 s after the sound stops (`negative_frames_count` in services/voice/src/session.ts). */
const SPEECH_END_MS = 576;
/** Speech this long over Munim's voice is the user cutting in: 0.85 s of sound, plus the time it takes to be told it stopped, so
 *  a cough never ends an answer that must be said whole (D-108, D-131). */
export const CUT_IN_MS = 850 + SPEECH_END_MS;
export const TURN_WAIT_MS = 900; // how long a statement waits for the rest of the question

/** Ends a conversation after a stretch of real quiet (D-131), so the microphone can't stay on behind the user's back. It looks at
 *  the conversation itself every half second instead of waiting for each step to restart a timer: a step that was skipped, or
 *  a noise that never became words, used to leave the microphone on until the user tapped stop. */
export const QUIET_MS = 8000;
const SPEECH_MAX_MS = 60_000; // a speech start whose end never arrives stops counting as speech after a minute
export class QuietWatch {
  private timer: ReturnType<typeof setInterval> | null = null;
  private last = 0; private speechAt: number | null = null;
  /** busy: Munim is thinking, talking or waiting for the rest of a question. */
  constructor(private busy: () => boolean, private onQuiet: () => void, private now: () => number = () => Date.now()) {}
  /** Starts watching, or gives a fresh stretch of quiet when already watching. */
  start() { this.last = this.now(); if (!this.timer) this.timer = setInterval(() => this.check(), 500); }
  speech(on: boolean) { this.speechAt = on ? this.now() : null; this.last = this.now(); }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; this.speechAt = null; }
  private check() {
    const t = this.now();
    if (this.busy() || (this.speechAt !== null && t - this.speechAt < SPEECH_MAX_MS)) { this.last = t; return; }
    if (t - this.last >= QUIET_MS) { this.stop(); this.onQuiet(); }
  }
}

/** The voice for one sentence (D-108): Devanagari → Hindi; Hindi written in Roman script ("Aapka kharcha 18,400 hai") → Hindi too,
 *  which Sarvam reads as Hindi ("रुपये", "5 नवंबर") where the English voice said "rupees" and "5th November" (Hinglish bench,
 *  16 Nov); plain English → English. Hinglish = at least two common Hindi words that English doesn't use. */
const HINGLISH = /\b(?:hai|hain|aap|aapka|aapki|aapke|apna|apni|mera|meri|mere|kya|kyun|nahi|nahin|ka|ki|ke|ko|se|mein|raha|rahi|rahe|karo|karein|kijiye|karna|chahiye|sakte|sakta|liye|paisa|paise|kharcha|kharch|bachat|mahine|mahina|abhi|agar|toh|bhi|aur|accha|achha|thoda|zyada|jyada|kitna|kitne|kab|kaise|lagega|hoga|jaana|wala|wali)\b/gi;
export function voiceLang(sentence: string, fallback: 'hi' | 'en'): 'hi' | 'en' {
  if (/[\u0900-\u097F]/.test(sentence)) return 'hi';
  if (!/[a-z]/i.test(sentence)) return fallback;
  const hits = new Set((sentence.match(HINGLISH) ?? []).map((w) => w.toLowerCase()));
  return hits.size >= 2 ? 'hi' : 'en';
}

/** Short spoken answers (D-108): the voice says the first sentences, then offers the rest; the whole answer stays on screen.
 *  Never on an answer about investments or insurance, or one that carries a licence or guard line: those are said whole, so the
 *  balancing line ("it depends on when you need the money") and the guard's reason are always heard (compliance review, 16 Nov). */
export const SPOKEN_MAX = 2;
const WHOLE = /\b(?:funds?|SIPs?|ELSS|index|stocks?|shares?|portfolio|invest\w*|policy|policies|insurance|surrender|premium|licen[cs]e|adviser|advisor|SEBI|AMFI|NAV|returns?)\b|फ़ंड|फंड|एसआईपी|SIP|निवेश|शेयर|स्टॉक|पोर्टफोलियो|पॉलिसी|बीमा|प्रीमियम|लाइसेंस|सलाहकार|रिटर्न/i;
export const sayWhole = (text: string) => WHOLE.test(text);
export const spokenMax = (text: string) => (sayWhole(text) ? Infinity : SPOKEN_MAX);
export const MORE_ASK = { hi: 'और बताऊँ?', en: 'Want to hear more?' } as const;
/** A short yes or no to "और बताऊँ?". Anything longer is a new question. */
export const SAYS_YES = /^(?:हाँ|हां|हा|जी|जी हाँ|हाँ जी|हां जी|ज़रूर|जरूर|बताओ|बताइए|बताइये|और बताओ|और बताइए|aur batao|batao|haan|haan ji|han|ha|ji|yes|yeah|yep|yup|sure|ok|okay|go on|tell me more|more)[\s.!।,]*(?:please|प्लीज़)?[\s.!।]*$/i;
export const SAYS_NO = /^(?:नहीं|नही|ना|बस|रहने दो|no|nope|nah|bas|nahi|nahin|that'?s all|that'?s it|no thanks)[\s.!।,]*(?:thanks|thank you|धन्यवाद)?[\s.!।]*$/i;

/** Split what Munim will voice into what it says now and what it offers to say next. */
export function splitSpoken(rest: string[], alreadySaid: number, max: number): { now: string[]; later: string[] } {
  const room = Math.max(0, max - alreadySaid);
  return { now: rest.slice(0, room), later: rest.slice(room) };
}

/** Float samples (−1..1) to 16-bit little-endian PCM. */
export function toPcm16(f: Float32Array): ArrayBuffer {
  const out = new Int16Array(f.length);
  for (let i = 0; i < f.length; i++) { const s = Math.max(-1, Math.min(1, f[i])); out[i] = s < 0 ? s * 0x8000 : s * 0x7fff; }
  return out.buffer;
}

/** Sarvam's linear16 chunk to float samples; a chunk may carry a WAV header, which is skipped. */
export function pcm16ToFloat(b: Uint8Array): Float32Array {
  const off = b.length > 44 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 ? 44 : 0; // "RIFF"
  const n = Math.floor((b.length - off) / 2), dv = new DataView(b.buffer, b.byteOffset + off, n * 2), out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = dv.getInt16(i * 2, true) / 0x8000;
  return out;
}

export class StreamVoice {
  private static failed = false;
  private ws: WebSocket;
  private h: StreamHandlers;
  private mic: { ctx: AudioContext; stream: MediaStream; proc: ScriptProcessorNode } | null = null;
  private out: AudioContext; private gain: GainNode;
  private sources = new Set<AudioBufferSourceNode>(); private nextAt = 0;
  private current: string | null = null; private firstSent = new Set<string>(); private saidIds = new Set<string>();
  private drainWaiters: (() => void)[] = [];
  private lastAudioAt = 0; private lastAddAt = 0;
  private firstHook: { id: string; f: () => void } | null = null;
  closed = false;

  private constructor(ws: WebSocket, h: StreamHandlers) {
    this.ws = ws; this.h = h;
    this.out = new AudioContext({ sampleRate: OUT_RATE }); this.gain = this.out.createGain(); this.gain.connect(this.out.destination);
    void this.out.resume().catch(() => {});
    ws.onmessage = (e) => this.onMessage(e.data);
    ws.onclose = () => { if (!this.closed) { this.closed = true; this.teardown(); this.h.onClose?.('closed'); } };
  }

  /** Opens a session, or null when streaming isn't available (no relay set up, refused, or unreachable within 4 s). */
  static async open(h: StreamHandlers): Promise<StreamVoice | null> {
    if (StreamVoice.failed) return null; // tried on this page and it didn't work: don't make every tap wait again
    try {
      const j = await fetch('/api/voice', { cache: 'no-store' }).then((r) => r.json());
      if (!j.stream) return null;
      const ws = new WebSocket(`${j.url}?t=${encodeURIComponent(j.ticket)}`);
      const ok = await new Promise<boolean>((res) => {
        const timer = setTimeout(() => res(false), 4000);
        ws.onmessage = (e) => { try { if (JSON.parse(String(e.data)).t === 'ready') { clearTimeout(timer); res(true); } } catch { /* not json */ } };
        ws.onerror = () => { clearTimeout(timer); res(false); }; ws.onclose = () => { clearTimeout(timer); res(false); };
      });
      if (!ok) { StreamVoice.failed = true; try { ws.close(); } catch { /* ignore */ } return null; }
      return new StreamVoice(ws, h);
    } catch { return null; }
  }

  private send(m: object | ArrayBuffer) { if (this.ws.readyState === WebSocket.OPEN) this.ws.send(m instanceof ArrayBuffer ? m : JSON.stringify(m)); }

  private onMessage(data: unknown) {
    let m: { t?: string; e?: string; text?: string; lang?: string | null; id?: string; b64?: string };
    try { m = JSON.parse(String(data)); } catch { return; }
    if (m.t === 'vad') { if (m.e === 'start') this.h.onVadStart?.(); else this.h.onVadEnd?.(); }
    else if (m.t === 'text' && m.text) this.h.onText?.(m.text, m.lang ?? null);
    else if (m.t === 'audio' && m.id && m.b64 && m.id === this.current) this.play(m.id, m.b64);
    else if (m.t === 'said' && m.id) { this.saidIds.add(m.id); if (m.id === this.current) this.said++; this.h.onSaid?.(m.id); this.checkDrain(); }
  }

  /** Starts streaming the microphone (echo cancellation on). Call inside the tap that starts the conversation. */
  async startMic(lang: 'hi' | 'en' | 'auto' = 'auto') {
    this.send({ t: 'listen', lang });
    if (this.mic) return;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    if (this.closed) { stream.getTracks().forEach((t) => t.stop()); return; } // ended while the phone was asking for the microphone
    const ctx = new AudioContext({ sampleRate: MIC_RATE }); await ctx.resume().catch(() => {});
    if (this.closed) { stream.getTracks().forEach((t) => t.stop()); void ctx.close().catch(() => {}); return; }
    const src = ctx.createMediaStreamSource(stream);
    const proc = ctx.createScriptProcessor(1024, 1, 1); const mute = ctx.createGain(); mute.gain.value = 0;
    proc.onaudioprocess = (e) => {
      const f = e.inputBuffer.getChannelData(0);
      let s = 0; for (let i = 0; i < f.length; i++) s += f[i] * f[i];
      this.h.onLevel?.(Math.min(1, Math.sqrt(s / f.length) * 6));
      this.send(toPcm16(f));
    };
    src.connect(proc); proc.connect(mute); mute.connect(ctx.destination);
    this.mic = { ctx, stream, proc };
  }

  stopMic() {
    const m = this.mic; this.mic = null; this.send({ t: 'unlisten' });
    if (m) { m.proc.disconnect(); m.stream.getTracks().forEach((t) => t.stop()); void m.ctx.close().catch(() => {}); }
  }

  private finishing = 0;
  private pieces = 0; private said = 0;
  /** Starts a new answer (stopping any other): pieces are added as they are ready, and finish() waits for them to play. */
  begin(id: string, onFirst?: () => void) {
    this.stopVoice(); this.current = id; this.firstHook = onFirst ? { id, f: onFirst } : null; this.gain.gain.value = 1; this.pieces = 0; this.said = 0;
  }
  add(id: string, text: string, lang: 'hi' | 'en') { if (id !== this.current || !text.trim()) return; this.send({ t: 'say', id, text, lang }); this.pieces++; this.lastAddAt = performance.now(); }
  /** Resolves when every piece added has been voiced and played, or the answer was stopped. */
  finish(id: string): Promise<void> {
    const t0 = performance.now(); this.finishing++;
    return new Promise<void>((resolve) => {
      // done when every piece was voiced and has played, or (if the voice service doesn't confirm each piece) when audio
      // stopped arriving 1.5 s ago and has all played; never later than a minute
      const tick = () => {
        const drained = this.out.currentTime >= this.nextAt - 0.02, now = performance.now();
        // a piece added since the last audio is still being voiced: the "checking…" line played seconds ago and must not count (D-131)
        const quiet = this.firstSent.has(id) && (this.lastAudioAt > this.lastAddAt ? now - this.lastAudioAt > 1500 : now - this.lastAddAt > 5000);
        if (this.current !== id || (drained && (this.said >= this.pieces || quiet)) || now - t0 > 60_000) { resolve(); return; }
        setTimeout(tick, 60);
      };
      tick();
    }).finally(() => { this.finishing--; });
  }
  /** Voices a whole answer at once. */
  speak(id: string, pieces: string[], lang: 'hi' | 'en', onFirst?: () => void): Promise<void> {
    this.begin(id, onFirst); for (const p of pieces) this.add(id, p, lang); return this.finish(id);
  }

  private play(id: string, b64: string) {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const f = pcm16ToFloat(bin); if (!f.length) return;
    const buf = this.out.createBuffer(1, f.length, OUT_RATE); buf.copyToChannel(f, 0);
    const s = this.out.createBufferSource(); s.buffer = buf; s.connect(this.gain);
    const at = Math.max(this.out.currentTime + 0.03, this.nextAt);
    s.start(at); this.nextAt = at + buf.duration; this.sources.add(s);
    s.onended = () => { this.sources.delete(s); this.checkDrain(); };
    this.lastAudioAt = performance.now();
    if (!this.firstSent.has(id)) { this.firstSent.add(id); this.h.onFirstAudio?.(id); if (this.firstHook?.id === id) this.firstHook.f(); }
  }

  private checkDrain() { if (!this.sources.size) { const w = this.drainWaiters.splice(0); w.forEach((f) => f()); } }

  get playing() { return this.sources.size > 0; }
  /** An answer is still being said, including the short gaps between its pieces. */
  get answering() { return this.finishing > 0 || this.playing; }
  /** You may be cutting in: Munim's voice drops to a fifth until it's clear (Saathi-style ducking). */
  duck(on: boolean) { this.gain.gain.setTargetAtTime(on ? 0.2 : 1, this.out.currentTime, 0.03); }

  /** Stops Munim mid-word (you cut in, or a new answer started). */
  stopVoice() {
    if (this.current) this.send({ t: 'stop' });
    this.current = null;
    for (const s of this.sources) { try { s.stop(); } catch { /* already ended */ } }
    this.sources.clear(); this.nextAt = 0; this.checkDrain();
  }

  private teardown() { this.stopMic(); this.stopVoice(); void this.out.close().catch(() => {}); }
  close() { if (this.closed) return; this.closed = true; this.teardown(); try { this.ws.close(); } catch { /* ignore */ } }
}
