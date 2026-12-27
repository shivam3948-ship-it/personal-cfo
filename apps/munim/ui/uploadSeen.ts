// The first "Add a statement" on this phone opens the upload screen, so people read what stays on the phone before they choose a
// file; after that the picker opens straight away (D-171). Remembered in this browser only, and never sent.
const SEEN = 'munim_upload_seen';
let seen = false;
export const uploadSeen = () => { try { return seen || localStorage.getItem(SEEN) === '1'; } catch { return seen; } };
export function markUploadSeen() { seen = true; try { localStorage.setItem(SEEN, '1'); } catch { /* private mode: this visit only */ } }
