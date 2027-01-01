import { ANY_TESTS, BANKS, DATE_STYLES, LAYOUT_TESTS } from '@core/ingest/layoutWords';
// Usage event names, designed with each screen (D-031). Each comment lists the only props that event may carry.
export const EVENTS = {
  screen_viewed: 'screen_viewed',               // { screen, data } whose money it showed: mine | sample | none (D-125)
  view_load_failed: 'view_load_failed',         // { screen }
  math_opened: 'math_opened',                   // { screen, figure }
  home_top_item_tapped: 'home_top_item_tapped', // { reason, position }
  home_call_started: 'home_call_started',       // {}
  home_tile_tapped: 'home_tile_tapped',         // { tile }
  credit_notify_tapped: 'credit_notify_tapped', // {} fake door: interest in the Credit tab
  cas_add_opened: 'cas_add_opened',             // {}
  cas_read: 'cas_read',                         // { result } (never amounts, names or how many funds)
  cas_deleted: 'cas_deleted',
  statement_read: 'statement_read',             // { format, ok, rows } (never amounts or descriptions)
  files_added: 'files_added',                   // { files, bank, cas, sms, unknown, skipped } one upload of several files (counts only)
  upload_failed: 'upload_failed',               // { why, file, pages, locked, bank, format, passed, failed, tried, dates, via } fixed words only (D-124)
  checkin_done: 'checkin_done',                 // { data } all of today's check-in cards answered (D-125)
  app_error: 'app_error',                       // { kind } the app broke on this phone; never the message (D-125)
  statement_deleted: 'statement_deleted',                   // {}
  ask_opened: 'ask_opened',                     // { ctx } (D-042: is Ask found from sub-screens?)
  voice_started: 'voice_started',               // { ctx, mode }
  answer_listened: 'answer_listened',           // { ctx, how: tap | auto }
  onboarding_opened: 'onboarding_opened',       // { again } (D-049)
  onboarding_lang: 'onboarding_lang',           // { lang }
  onboarding_start: 'onboarding_start',         // { start: mine | sample }
  onboarding_name: 'onboarding_name',           // { given } (never the name)
  onboarding_add: 'onboarding_add',             // { kind: statement | cas }
  onboarding_later: 'onboarding_later',         // {}
  you_changed: 'you_changed',                   // { what, value } a setting on the You page (29 Oct)
  switched_to_sample: 'switched_to_sample',     // {}
  sample_bar_add_tapped: 'sample_bar_add_tapped', // {}
  sub_answered: 'sub_answered',                 // { answer } (never the merchant) (D-052)
  ask_sent: 'ask_sent',                         // { ctx, turn, via } (never the question text)
  sms_read: 'sms_read',                         // { messages, rows, added, otp, unreadable } (never text, amounts or names) (D-055)
  sms_deleted: 'sms_deleted',                   // {}
  fake_door_shown: 'fake_door_shown',           // { feature } a "coming soon" sheet opened (D-063)
  fake_door_notify_tapped: 'fake_door_notify_tapped', // { feature } "tell me when it's ready" (D-063)
} as const;
export type EventName = keyof typeof EVENTS;

/** The only props each event may carry, and what kind of value (D-057). Anything else is dropped on the phone and again
 *  on the server, so a new field can't slip personal data out without a change here.
 *  { anyOf: [..] }: a comma-separated list, each one of these values.
 *  num / bool: numbers and booleans · token: a lowercase id-like word (screen, tool, model) · [..]: one of these values. */
export type PropKind = 'num' | 'bool' | 'token' | readonly string[] | { anyOf: readonly string[] };
const DATA = ['mine', 'sample', 'none'] as const;
export const FORMATS = ['hdfc_savings', 'sbi_savings', 'canara_savings', 'federal_savings', 'hdfc_card', 'axis_card', 'icici_card'] as const;
/** Why an upload failed (D-124). layout: a bank Munim reads, printed in a way it doesn't know · totals: read, but didn't add up
 *  · not_statement: clearly another document (D-190) · not_supported: a statement Munim doesn't read, or it can't tell. */
export const UPLOAD_WHY = ['not_statement', 'not_supported', 'layout', 'totals', 'scan', 'empty', 'password', 'unreadable', 'cas_summary', 'cas_partial', 'cas_no_funds'] as const;
export const TOTAL_TESTS = ['walk', 'counts', 'totals', 'closing', 'equation', 'debits', 'credits', 'dates', 'in_period', 'order', 'no_rows'] as const;
const CTX = ['xray', 'invest', 'spends', 'credit', 'today'] as const;
const FEATURES = ['autopay', 'save_once', 'topup', 'save_now', 'bill_pay', 'card_extra', 'goals', 'fire', 'insurance', 'family'] as const; // goals: older taps only, the button works since D-141
export const PROPS: Record<EventName | 'answer' | 'feedback' | 'voice_turn', Record<string, PropKind>> = {
  screen_viewed: { screen: 'token', data: DATA }, view_load_failed: { screen: 'token' }, math_opened: { screen: 'token', figure: 'token' },
  home_top_item_tapped: { reason: 'token', position: 'num' }, home_call_started: {}, home_tile_tapped: { tile: 'token' }, credit_notify_tapped: {},
  cas_add_opened: {}, cas_read: { result: ['summary', 'partial', 'unknown', 'mismatch', 'done', 'unreadable', 'unrecognised', 'wrong_password', 'needs_password', 'older'] }, cas_deleted: {},
  upload_failed: { why: UPLOAD_WHY, file: ['pdf', 'text'], pages: 'num', locked: 'bool', bank: [...BANKS, 'not_listed'], format: FORMATS, passed: { anyOf: LAYOUT_TESTS }, failed: { anyOf: [...LAYOUT_TESTS, ...TOTAL_TESTS] as readonly string[] }, tried: { anyOf: ANY_TESTS }, dates: DATE_STYLES, via: ['auto', 'report'] },
  checkin_done: { data: DATA }, app_error: { kind: ['error', 'promise'] },
  statement_read: { format: 'token', ok: 'bool', rows: 'num' }, statement_deleted: {},
  files_added: { files: 'num', bank: 'num', cas: 'num', sms: 'num', unknown: 'num', skipped: 'num' },
  ask_opened: { ctx: CTX }, voice_started: { ctx: CTX, mode: ['server', 'browser'], talk: 'bool' },
  answer_listened: { ctx: CTX, how: ['tap', 'auto'], pieces: 'num', voice: ['sarvam', 'browser', 'none'], first_ms: 'num' },
  onboarding_opened: { again: 'bool' }, onboarding_lang: { lang: ['hi', 'en'] }, onboarding_start: { start: ['mine', 'sample'] }, onboarding_name: { given: 'bool' },
  onboarding_add: { kind: ['statement', 'cas'] }, onboarding_later: {}, you_changed: { what: ['lang', 'theme', 'start'], value: ['hi', 'en', 'auto', 'light', 'dark', 'mine', 'sample'] }, switched_to_sample: {}, sample_bar_add_tapped: {},
  sub_answered: { answer: ['yes', 'no', 'later'] }, ask_sent: { ctx: CTX, turn: 'num', via: ['text', 'voice'] },
  sms_read: { messages: 'num', rows: 'num', added: 'num', otp: 'num', unreadable: 'num' }, sms_deleted: {},
  fake_door_shown: { feature: FEATURES, first: 'bool' }, fake_door_notify_tapped: { feature: FEATURES },
  answer: { id: 'token', engine: ['claude', 'offline'], model: 'token', prompt: 'token', tools: 'token', steps: 'num', ms: 'num', grounded: 'bool', checked: 'num', unverified: 'num',
    lang: ['hi', 'en'], data: ['sample', 'mine'], where: ['server', 'phone', 'phone+relay'], fallback: 'bool', repaired: 'bool',
    guard: ['ai', 'rules', 'rules_fallback', 'none'], guard_ms: 'num', // which advice check ran (D-069) and how long it took
    via: ['voice', 'typed'], cost_uinr: 'num' }, // cost: the model and the advice check, in micro-rupees (D-125)
  feedback: { id: 'token', vote: ['up', 'down'], reason: ['wrong_number', 'not_answered', 'hard_to_follow'], data: ['sample', 'mine'] },
  voice_turn: { id: 'token', stt: ['stream', 'server', 'browser', 'none'], stt_ms: 'num', agent_ms: 'num', speak_ms: 'num', total_ms: 'num', voice: ['stream', 'sarvam', 'browser', 'none'], pieces: 'num', lang: ['hi', 'en'], data: ['sample', 'mine'], // stream: the fast path (D-125)
    cost_uinr: 'num', stt_uinr: 'num', tts_uinr: 'num', cut_in: ['voice', 'tap', 'none'], cut_need: 'num', cut_peak: 'num' }, // D-089 cost estimate in micro-rupees; D-090 cut-in listener
};
