// Two short scripts that run while the page is still arriving, before any of the app's code has loaded (D-175). They read this
// phone's profile and theme and send nothing about them: the only request is the one the screen makes anyway, started sooner.
// Written as strings because they run on their own; tests/faster-pages.test.ts checks they agree with the code they repeat.

/** The screens whose figures come from /api/view, by address. */
export const VIEW_OF: [string, string][] = [['^/$', 'today'], ['^/invest$', 'invest'], ['^/invest/xray$', 'xray'], ['^/spends$', 'spends'], ['^/spends/transactions$', 'transactions'], ['^/spends/category/', 'category'], ['^/credit$', 'credit']];

/** In the head: a first visit goes to Welcome (D-049), and anyone else's figures are asked for now. A test link (?sample=, ?mode=,
 *  #advice=) changes who is asking, so those wait for ui/TestSwitches. */
export const EARLY = `try{(function(){var l=location;if(/[?&](sample|mode|advice|owner)=/.test(l.search)||/(advice|owner)=/.test(l.hash))return;
var raw=localStorage.getItem('munim_profile');if(!raw){if(l.pathname==='/')l.replace('/welcome');return}
var p=JSON.parse(raw),m=${JSON.stringify(VIEW_OF)};for(var i=0;i<m.length;i++)if(new RegExp(m[i][0]).test(l.pathname)){
var u='/api/view/'+m[i][1]+(p.start==='mine'?'?base=empty':''),q=fetch(u,{cache:'no-store'});q.catch(function(){});window.__munimView={url:u,p:q};return}})()}catch(e){}`;

/** First in the body: the theme, so a dark phone doesn't flash light. The same order as resolveTheme (lib/local/theme.ts). */
export const THEME = `try{(function(){var s=sessionStorage.getItem('munim_theme'),q=/[?&]theme=(dark|light|auto)\\b/.exec(location.search);s=q?(q[1]==='auto'?null:q[1]):s;
var v=s||localStorage.getItem('munim_theme_pref');if(v!=='dark'&&v!=='light')v=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.body.className='t-'+v})()}catch(e){}`;
