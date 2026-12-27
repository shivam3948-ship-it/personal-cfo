// Rendered per visit, so the example answer always names the sample family's latest month (D-120, D-137).
import Welcome from '@/ui/Welcome';
import { welcomeCard } from '@/lib/welcomeCard';

export const dynamic = 'force-dynamic';
// The server can't know someone has been here before (that lives on their phone), so the first step would flash before the You
// page opens. This runs before the page is drawn and keeps it hidden for them; it reads whether a profile exists, nothing else.
// /welcome?again shows the first steps to someone who has been through them (testing).
const SEEN = `try{if(!/[?&]again\\b/.test(location.search)&&localStorage.getItem('munim_profile'))document.head.insertAdjacentHTML('beforeend','<style>.wel-first,.wel-band{visibility:hidden}</style>')}catch(e){}`;
export default async function Page() { return <><script dangerouslySetInnerHTML={{ __html: SEEN }} /><Welcome example={await welcomeCard()} /></>; }
