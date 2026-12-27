// The fixed words that say why a statement couldn't be read (D-124). Kept apart from the readers so the usage events, which are on
// every page, can check a value against these lists without loading the readers.
export const BANKS = ['hdfc', 'sbi', 'canara', 'federal', 'axis', 'icici'] as const;
export type Bank = (typeof BANKS)[number];
export const LAYOUT_TESTS = ['title', 'total_due', 'timed_rows', 'bank_name', 'columns', 'opening', 'cheque_rows', 'summary', 'two_dates'] as const;
export type LayoutTest = (typeof LAYOUT_TESTS)[number];
export const DATE_STYLES = ['dd/mm/yyyy', 'dd-mm-yyyy', 'dd/mm/yy', 'dd-mm-yy', 'dd mon yyyy', 'dd-mon-yyyy', 'dd mon yy', 'yyyy-mm-dd', 'none'] as const;
export type DateStyle = (typeof DATE_STYLES)[number];
/** What the any-bank reader has to prove before a statement is used (anyBank.ts), in fixed words. */
export const ANY_TESTS = ['table', 'savings', 'rows', 'walk', 'direction', 'ends', 'all_read', 'unread', 'account', 'dates', 'in_period', 'order'] as const;
export type AnyTest = (typeof ANY_TESTS)[number];
