// "Add a statement" opens the phone's file picker straight away (D-162), once the upload screen has been seen (D-171). The files chosen are handed to the upload page in
// memory: never stored, never sent, and forgotten if the page reloads.
export const ACCEPT = 'application/pdf,.pdf,.txt,.xml,text/plain,text/xml';
let picked: File[] = [];
export function giveFiles(files: Iterable<File>) { picked = [...files]; }
/** The files, once: the second call gets none. */
export function takeFiles(): File[] { const f = picked; picked = []; return f; }

/** Links to the upload page that open the picker. `data-add="page"` keeps one as a plain link (the You page's "Add or remove"). */
export const opensPicker = (a: Pick<HTMLAnchorElement, 'pathname' | 'origin' | 'dataset'>, here: Pick<Location, 'pathname' | 'origin'>) =>
  a.origin === here.origin && a.pathname === '/invest/add' && here.pathname !== '/invest/add' && a.dataset.add !== 'page';
