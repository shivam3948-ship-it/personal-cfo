import { describe, expect, it } from 'vitest';
import { checkNumbers } from '@core/agent/guard';
import { holderNames, maskCounterparty, redact, redactDeep } from '@core/privacy/redact';
import { detectLang, forSpeech, parseAmountRupees } from '@core/agent/lang';

describe('number guard', () => {
  const results = [{ spend: '₹92,510', saving: '₹6,739', rate: '11.25%', months: 5, outstanding: '₹2,24,000' }];
  it('accepts figures that come from tool results, incl. lakh forms and small counts', () => {
    expect(checkNumbers('You spent ₹92,510; switching saves ₹6,739 at 11.25%, about 2.24 lakh left, 5 EMIs.', results).ok).toBe(true);
    expect(checkNumbers('आपने ₹92,510 खर्च किए, 11.25 प्रतिशत पर।', results).ok).toBe(true);
  });
  it('flags invented numbers', () => {
    const r = checkNumbers('You could save ₹15,000 a year.', results);
    expect(r.ok).toBe(false); expect(r.unverified).toEqual(['₹15,000']);
  });
  it('ignores years', () => { expect(checkNumbers('By 2027 you will be fine.', results).ok).toBe(true); });
});

describe('privacy', () => {
  it('redacts PAN, phone, email, account numbers, UPI handles and holder names', () => {
    const t = 'Name: Rohan Mehta PAN ABCPE1234F call 9876543210 mail rohan@example.com a/c 123456789012 upi rajesh.k@okaxis';
    const r = redact(t, { names: holderNames([t]) });
    for (const bad of ['ABCPE1234F', '9876543210', 'rohan@example.com', '123456789012', 'rajesh.k@okaxis', 'Rohan', 'Mehta']) expect(r).not.toContain(bad);
    expect(redact('write to billing@lingopro.example')).toContain('billing@lingopro.example'); // fictional business contacts stay
  });
  it('masks person-to-person counterparties', () => {
    expect(maskCounterparty('UPI/P2P/RAJESH KUMAR/rajesh.k@okaxis/House rent')).toContain('[PERSON]');
  });
});

describe('language helpers', () => {
  it('detects Hindi in Devanagari and Hinglish', () => {
    expect(detectLang('मेरा पैसा कहाँ जा रहा है?')).toBe('hi');
    expect(detectLang('mera paisa kahan ja raha hai')).toBe('hi');
    expect(detectLang('Where is my money going?')).toBe('en');
    expect(detectLang('anything', 'en')).toBe('en');
  });
  it('parses spoken amounts', () => {
    expect(parseAmountRupees('50 hazaar prepay')).toBe(50000);
    expect(parseAmountRupees('1.5 lakh')).toBe(150000);
    expect(parseAmountRupees('५० हज़ार')).toBe(50000);
    expect(parseAmountRupees('₹40,000')).toBe(40000);
    expect(parseAmountRupees('kya main loan jaldi chuka sakta hoon')).toBeNull();
  });
  it('makes text speakable', () => {
    expect(forSpeech('EMI ₹10,181 on 2026-10-20, rate 13.5%', 'en')).toBe('EMI 10,181 rupees on 20 October, rate 13.5 percent');
    expect(forSpeech('**₹12,601** बचेंगे', 'hi')).toBe('12,601 रुपये बचेंगे');
  });
});

describe('redact: gaps found in the 23 Dec reviews', () => {
  it.each([
    'My account is 50100012345678.', '50100012345678, then', 'acct 50100012345678,and', 'A/c,50100012345678 ok', 'no.50100012345678', '“50100012345678.”', '50100012345678...', '5010 0000 0456 78', '५०१०००१२३४५६७८', 'मेरा खाता 50100012345678।',
    '1234 5678 9012', '4111–1111–1111–1111', '4111 1111 1111 1111', '4111111111111111', 'folio 12345678', 'Folio No: 1234567/89', 'फ़ोलियो नंबर 12345678',
    '98765 43210', '9876543210,9123456789', '50100012345678,50100012345679', '50100012345678,12 Jan', '98765 43210', '4000 1250 5000 0000', 'Rs 98765 43210', '98765–43210', '123 456 789 012', 'folio is 12345678', 'abcpe 1234 f', 'abc@ybl', 'ramesh@ybl-ok', '41111111 11111111', '4111 11111111 1111', '12345678/12 months', '\u095eोलियो 12345678', 'my folio is 12345678', 'e-folio 12345678', 'ABCDE 1234 A', 'ABCDE 2012 F', '1.9876543210', '9876543210.5', 'acct 50100012345678.2', '1.98765 43210', 'folio-no. 12345678', 'folio was 12345678', 'फ़ोलियो है 12345678', '१२३४५६७८/९०', '+91 98765-43210', '987 654 3210', '9876 543 210', '(98765) 43210', '098765 43210', '98765  43210', 'ph.98765 43210', '९८७६५ ४३२१०', '9876543210,', '+919876543210',
    'pay ramesh@ptsbi.', 'a.b@waicici now', 'रमेश@ptsbi', 'r@ptsbi', 'ramesh@ptsbi-', 'ramesh@ybl', '9876543210@ybl', 'x@example.com', 'ABCDE1234F', 'ABCDE 1234 F',
  ])('hides %s', (t) => { const out = redact(t); expect(out).toMatch(/\[(NUMBER|PHONE|CARD|UPI-ID|PAN|EMAIL)\]/); expect(out).not.toMatch(/[0-9०-९]{4}|@/); });
  it.each([
    '₹12,34,567.50 on 15 Dec', 'billing@lingopro.example', 'worth 98,765 today', '₹60000-70000 salary', '₹ 75000 81000', 'between 60000-70000', '75000 80000', '1500 2000 2500 3000', '2000 2100 2200', 'since 2024 I saved', 'Can I save if I spend 5000 a month on rent?', 'about 1500 a month', 'My portfolio is 125000, is that good?', 'Portfolio: 250000', 'mera portfolio 50000 hai', 'my portfolio was 125000 last year', 'मेरा पोर्टफोलियो है 125000', 'meri kamai 8000 h', 'mere paisa 5000 h', 'spend 4000 p.m. on rent', 'spend 2500 k', 'costs 3500 u think?', '50000/12 mahine', '100000/3 yrs', 'spent 2500 I think', 'Is about 4000 a good amount?', '150 200 250 300', '₹50000/12 months', '10000/5 years', 'grew by 0.0712345678', '₹1500.50 and 2.5%', '01/11/2026 to 30-11-2026', '10@each', 'SIP of 5000 for 12 months', '₹५०,००० महीना',
  ])('leaves %s alone', (t) => expect(redact(t)).toBe(t));
  it('structured data has its keys cleaned too', () => expect(JSON.stringify(redactDeep({ '9876543210': 1, 'ramesh@ybl': 'x', '50100012345678': { a: 1 } }))).not.toMatch(/\d{4}|@/));
  it('structured data keeps its numbers and shape', () => expect(redactDeep({ paise: 12345678901, list: [1, 'call 98765 43210'], on: true, none: null })).toEqual({ paise: 12345678901, list: [1, 'call [PHONE]'], on: true, none: null }));
});
