// "Ask Munim" was tapped (D-134): the next Ask sheet opens listening. Only a tap on a link to Ask sets this, so a reload, a
// shared link or the back button opens Ask quietly. Kept in memory, never stored: a new page load forgets it.
let at = 0;
const FRESH_MS = 10_000; // a tap that took longer than this to open Ask is no longer "just now"
export function markAskTap(now = Date.now()) { at = now; }
/** True once per tap. */
export function takeAskTap(now = Date.now()): boolean { const ok = at > 0 && now - at < FRESH_MS; at = 0; return ok; }

/** Only links that show a mic start one. A written question ("Do I need both funds?") opens Ask quietly. */
export const showsMic = (a: Pick<Element, 'matches' | 'querySelector'>) => a.matches('.orb-teal') || !!a.querySelector('.orb-teal, svg');

/** What this phone's user said to the voice notice: 'yes' (Ask opens listening), 'quiet' (yes to voice, but only from the mic
 *  button: the switch on the You page), 'type' (they prefer typing), or null (not asked yet). */
export type VoiceChoice = 'yes' | 'quiet' | 'type' | null;
const KEY = 'munim_voice_ok';
export function voiceChoice(): VoiceChoice {
  try { const v = localStorage.getItem(KEY); if (v === 'yes' || v === 'quiet' || v === 'type') return v; } catch { /* private mode */ }
  return memory;
}
let memory: VoiceChoice = null; // private mode, or storage full: this visit only
export function saveVoiceChoice(v: 'yes' | 'quiet' | 'type') { memory = v; try { localStorage.setItem(KEY, v); } catch { /* private mode */ } }

/** What Ask does when it opens. */
export function onOpen(tapped: boolean, choice: VoiceChoice): 'listen' | 'notice' | 'quiet' {
  if (!tapped || choice === 'type' || choice === 'quiet') return 'quiet';
  return choice === 'yes' ? 'listen' : 'notice';
}
