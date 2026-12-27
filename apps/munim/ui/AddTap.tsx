'use client';
// One tap from any "Add a statement" link to the file picker (D-162), after the first time (D-171). Browsers open a picker only during a tap, so it opens
// here, on the page that was tapped, and the upload page then reads what was chosen. Closing the picker without a file goes to
// the upload page too: which banks work, "How do I get my CAS?" and the button to try again are there.
import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { ACCEPT, giveFiles, opensPicker } from './addTapCore';
import { uploadSeen } from './uploadSeen';

export function AddTap() {
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const input = picker.current; if (!input) return;
    let waiting = false; // the picker was asked for and hasn't answered: an older browser may not say it was closed, or may not open one
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a'); if (!a || (a.target && a.target !== '_self') || !opensPicker(a, location)) return;
      if (!uploadSeen()) return; // the first time, the link opens the upload screen as it says (D-171)
      if (waiting) { waiting = false; return; } // second tap with no answer to the first: open the page, as the link says
      e.preventDefault(); waiting = true; router.prefetch('/invest/add'); input.click();
    };
    const open = () => { waiting = false; giveFiles(input.files ?? []); input.value = ''; router.push('/invest/add'); }; // no reload: it would lose the files
    document.addEventListener('click', onClick); input.addEventListener('change', open); input.addEventListener('cancel', open);
    return () => { document.removeEventListener('click', onClick); input.removeEventListener('change', open); input.removeEventListener('cancel', open); };
  }, [router]);
  return <input ref={picker} type="file" multiple accept={ACCEPT} hidden aria-hidden="true" tabIndex={-1} />;
}
