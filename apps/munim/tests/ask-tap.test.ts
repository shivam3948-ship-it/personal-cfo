import { describe, it, expect } from 'vitest';
import { markAskTap, takeAskTap, onOpen, showsMic, saveVoiceChoice, voiceChoice } from '@/ui/askTapCore';

describe('Ask Munim opens listening (D-134)', () => {
  it('only a fresh tap counts, and only once: a reload, a shared link or going back opens quietly', () => {
    expect(takeAskTap()).toBe(false);
    markAskTap(1000); expect(takeAskTap(2000)).toBe(true); expect(takeAskTap(2100)).toBe(false);
    markAskTap(1000); expect(takeAskTap(60_000)).toBe(false);
  });
  it('the microphone starts by itself only after a yes to the notice', () => {
    expect(onOpen(true, null)).toBe('notice');
    expect(onOpen(true, 'yes')).toBe('listen');
    expect(onOpen(true, 'type')).toBe('quiet');
    expect(onOpen(true, 'quiet')).toBe('quiet'); // switched off on the You page
    for (const c of [null, 'yes', 'quiet', 'type'] as const) expect(onOpen(false, c)).toBe('quiet');
  });
  it('a link that shows a mic starts it; a written question does not', () => {
    const link = (self: boolean, inside: boolean) => ({ matches: () => self, querySelector: () => (inside ? ({} as Element) : null) });
    expect(showsMic(link(true, false))).toBe(true); expect(showsMic(link(false, true))).toBe(true); expect(showsMic(link(false, false))).toBe(false);
  });
  it('the yes holds for this visit when the phone cannot store it', () => {
    saveVoiceChoice('yes'); expect(voiceChoice()).toBe('yes'); // no localStorage in this test: memory only
  });
});
