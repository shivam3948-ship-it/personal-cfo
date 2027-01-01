# 42 · Design principles, and the psychology behind each decision (28 Oct 2026)

**What this is:** the one place that says *why* Munim looks and behaves the way it does. Each principle names the decision it drove and where it is written down. DECISIONS.md stays the log of what was decided; this file is the reasoning across decisions. Update both together.

**Honesty rule for this file:** a principle marked *named* is called that in the source doc. One marked *our label* is a standard name we've put on a choice the docs describe in other words. None of these principles has been tested with Munim's users yet (no interviews so far, D-054); they are reasoned choices, not findings.

## 1. Design goals, in priority order (Shivam, 19 Oct; docs/38)
1. **Cognitive load:** one decision at a time.
2. **Motor load:** fewest taps, big targets, thumb-friendly.
3. **Visual load:** fewest boxes and colours on screen.

When two goals conflict, the higher one wins: e.g. a second tap is accepted (motor) to keep a screen to one decision (cognitive), which is why the money path sits one tap behind "Why this?" instead of on Today (D-037).

## 2. Product principles
| Principle | What it means in Munim | Source |
|---|---|---|
| The user stays in control; no dark patterns | Every ask has an equal "Not now"; declining costs nothing (the streak still counts); no confirmshaming, no pre-selected options, no fake urgency, no "everyone is doing it" unless measured; one autopay ask a day at most, capped after 5 declines | docs/37 §3 |
| Numbers come from code, never from the AI | The engine computes every figure; Ask's answer is checked against the tool results before it's shown or spoken | AGENTS rule 2, D-058 |
| Show the math | Every big number can be opened to see how it was computed; statements show the check they passed | docs/38, D-047 |
| Your statements stay on your phone | Read in the browser; only filtered results reach the AI; no sign-up | D-036, D-049, D-050 |
| Honest fake doors | A feature that isn't built says "Coming soon", records the intent, and says plainly what doesn't work yet ("Munim doesn't move your money yet") | docs/37, D-063 |
| Sample data is always labelled | A banner says "Sample data · a made-up family" on every screen that shows it | D-049 |
| Design for the earlier stage | One user grows from saver to investor; when needs conflict, the first-time saver wins | D-035, D-054 |
| Education, not advice, before the licence | Your own funds named as facts; never told to buy, sell, switch or stop one; new money by category; "For education only, not investment advice." | D-051, D-066 |
| Clean and familiar over stylish | WhatsApp-like plainness for tier-2/3 users; no glassmorphism | Shivam, 22 Oct |
| Hindi-first, voice-first | Every screen in Hindi; the check-in can be done by voice | D-054, docs/40 |
| Check consequences before acting | Reversible and harmless: try it; otherwise confirm first | Shivam, 22 Oct |

## 3. Psychological principles used
| Principle | In one line | Where Munim uses it | Named or our label | Source |
|---|---|---|---|---|
| Cognitive load | People can weigh only a few things at once | One check-in card at a time; the card layout never changes, only its content | Named | docs/38 |
| Von Restorff (isolation) effect | The one thing that differs is the one remembered | The Ask orb stands out by form and motion (raised, moving ring, bold label), not a new colour; proposed: the motion stops after 3 uses so it doesn't become noise | Named | docs/38 (v13), D-034, D-042 |
| Fogg Behavior Model (prompt × ability × motivation) | A behaviour happens when a prompt meets enough ability and motivation | Prompts on income days and bill dates; ability via voice, ₹10 steps, one card at a time; motivation via streak, safety-net progress, leaks in rupees | Named | docs/13 §8 |
| Habit and streaks | Repetition at a cue builds a habit; a visible streak rewards it | The streak counts check-ins, not money saved, so autopay users still open the app; a failed debit says "your streak is safe" | Named | docs/37 |
| Defaults and automation | People tend to stick with the default; automation removes the daily decision | Autopay is the main ask on the Save card, with "Save once" always beside it | Our label | docs/37 |
| Save More Tomorrow | Commit to save more at the moment income arrives, not now | Salary-day prompt to raise autopay by ₹10, once a month at most | Named | docs/37 §3 |
| Loss aversion and rupee framing | A loss in rupees moves people more than a gain or a percentage | "₹8,349 a year in fees", "your money earned less than your funds" | Named | docs/13, D-051 |
| Avoiding nagging (habituation) | A repeated ask stops being seen, then annoys | One ask a day; after 5 declines ask only on a good day (salary day, below-usual spend, a 3-day streak) | Our label | docs/37 §3 |
| Variable reward, honestly | Novelty keeps a habit alive; manufactured novelty erodes trust | Phase 2 card pool changes with real money events, never invented urgency or slot-machine tricks | Our label | docs/38 Phase 2 |
| Celebrating milestones | Marking a finished step reinforces it | Finishing a money-path step becomes a celebration card ("Card cleared! Next: …") | Our label | D-037 |
| Progressive disclosure | Show the next thing; keep the rest one tap away | Money path behind "Why this?"; "What you can change" on Spends collapsed by default | Our label | D-037, docs/41 |
| Conservation of complexity (Tesler's law) | Some complexity can't be removed, only moved; move it to the system | One upload button: Munim classifies the files, not the user; each file says what happened to it | Our label (Shivam: "we are transferring the complexity from user to the system") | D-068 |
| Trust through transparency | People act on numbers they can check | "Show the math"; statements rejected unless they reconcile; SMS rows marked provisional | Our label | docs/38, D-047, D-055 |
| Commitment by stated intent | Saying "tell me" is a small commitment and a demand signal | "Reserve my autopay" and "Tell me when it's ready" on every fake door; the phone remembers so it doesn't ask twice | Our label | docs/37, D-063 |

## 4. UX frameworks and methods used
| Framework | How it was used | Source |
|---|---|---|
| Jobs to be done | The saver's job ("when money comes in, help me put a little aside first, in my language") sets the priority of every journey | docs/11 §7, docs/13 |
| Five whys / problem depth | Used to get from "people don't save" to the real problem and probability of behaviour change | docs/13 |
| Fogg Behavior Model | Designing prompts, ability and motivation for the daily check-in (above) | docs/13 §8 |
| Dark-pattern checklist | Confirmshaming, pre-selection, fake urgency, hidden alternatives: all ruled out | docs/37 §3 |
| WCAG 2.1 AA | Marigold kept off buttons (2.0:1 on white, under the 3:1 minimum for UI edges, 1.4.11); teal at 7.6:1 for every primary button. Our own rule on top: tap targets of 44px or more | docs/38 |
| Thumb zone | Primary actions low and reachable one-handed (open: test on a 6.1" phone) | docs/38 (open) |
| Fake-door testing | Unbuilt features show a door that records demand before building | docs/37, docs/39, D-063 |
| Options with a logged decision | Every non-trivial choice compares 2–4 options and records the rejected ones in DECISIONS.md | DECISIONS.md |
| Side-by-side versions | Earlier versions stay next to the new one on the design canvas for comparison | Shivam, 19 Oct |
| Evals as a gate | AI behaviour changes must pass grounding, advice and privacy gates | tech/AI_EVALS.md, D-061 |

## 5. Decisions and the principle behind each
| Decision | Date | The question | What we chose | Principle applied |
|---|---|---|---|---|
| D-033 | 19 Oct | One look or several? | Monsoon + editorial everywhere, token-based dark mode, four screen states | Visual load; consistency |
| D-034 / D-042 | 19, 22 Oct | Where does voice live? | One Ask orb in the nav, on every screen; no in-card Ask buttons | Von Restorff; cognitive load |
| D-035 | 19 Oct | Savers or investors? | One user in stages; design for the earlier stage | Jobs to be done |
| D-037 | 21 Oct | Show the money path on Today? | No: it picks the cards; "Why this?" opens it; steps get a celebration | Progressive disclosure; cognitive load; celebration |
| D-038 / D-039 | 21 Oct | What is Spends for, and how big is the chart? | "Where did my money go and what can I change"; a medium chart labelled directly, no legend | Visual load; colour never alone (accessibility) |
| D-041 | 21 Oct | Invest: next move or portfolio first? | Investing first with a CAS, next move without one | Design for the user's stage |
| D-049 | 22 Oct | Sign-up first? | No sign-up: language first, sample data labelled | Cognitive and motor load; trust |
| D-051 | 23 Oct | How far does advice go? | Categories only, the education disclaimer | Trust; regulation |
| D-052 | 23 Oct | When is a subscription "unused"? | Only when statements prove it; otherwise ask "Still using it?" (since 24 Dec never "unused", always the question, D-146) | Trust through transparency |
| D-057 | 26 Oct | How do we learn if answers help? | Thumbs + a fixed-list reason; usage counts only, disclosed on Welcome (the switch was removed on 23 Dec, D-140) | Privacy |
| D-058 | 26 Oct | Stream voice token by token? | No: check the whole answer, then speak it sentence by sentence | Trust (no unchecked number spoken) |
| D-060 | 28 Oct | Home-screen icon? | Yes, मु on teal | Habit (a cue on the home screen); Hindi-first |
| D-062 | 28 Oct | One version or two? | AI on and AI off from one config | User and builder control |
| D-063 | 28 Oct | What happens on a coming-soon button? | A "Coming soon" sheet, "Tell me when it's ready", intent recorded | Honest fake doors; commitment |
| D-064 | 28 Oct | Should people see whether AI answered? | Always: 'AI (Claude)' or 'rules, no AI' on every answer | Trust through transparency (AI disclosure); visual load (one word on an existing line) |
| D-066 | 28 Oct | Advice for some people, not all? | A private unlock key per browser; picks from an owner-curated list; an honest not-registered disclaimer (adviser and distributor); outside it, a removed instruction is replaced by a plain no-licence line, not silence | User and builder control; trust through transparency (say what it is, and say why something was left out) |
| D-068 | 28 Oct | Should people sort their own files? | No: one 'Choose files' button; Munim works out which file is which; one result line per file | Conservation of complexity (move it from the user to the system); cognitive and motor load (one decision, one tap) |

## 6. Open design questions
- Do people miss the Ask orb because it shares the teal of the button above it? If tests say yes, go back to indigo (docs/38).
- Should Tools (Goals, FIRE, Insurance, Family) stay on Today or move behind a "More" row (visual load)?
- The streak rules and the autopay frequency caps are proposals; tune them with data (docs/37).
- Is the primary button reachable one-handed on a 6.1" phone?
- Every "our label" principle above is untested with users; the concierge test is the first evidence.


## Settings live where the app already points (D-080, 29 Oct)
The avatar's label already said "language, name and your data", so the You page sits behind it rather than adding a new control to every screen. Principle: keep a signifier's promise (Don Norman's "signifiers" from *The Design of Everyday Things*; the name is from that source). Each choice applies at once with no Save button, which keeps a reversible setting cheap to try (our label: "undo is the confirmation").


## Conversation, not commands (D-082, 30 Oct)
Voice works like a phone call, not a walkie-talkie: one tap starts it, turns hand over on silence, and the user can interrupt. Principle: turn-taking in conversation (Sacks, Schegloff and Jefferson's 1974 paper on turn-taking; the name is from that source): people expect to take the floor by speaking, not by pressing a button, and to cut in when they've heard enough. The 8-second quiet ending is our label: "the call ends when nobody talks".


## Show the shape first, then the rows (D-087, 2 Nov)
"What you own" leads with one bar of the money by type, then each fund with its share, gain and yearly return. Principle: overview first, details on demand (Shneiderman's visual information-seeking mantra, 1996; the name is from that source).


## A button for every voice action (D-090, 7 Nov)
While Munim speaks in a conversation, the text box becomes one wide "Tap to talk" button: cutting in no longer depends on the microphone noticing you. Principle: user control and freedom, the "clearly marked emergency exit" (Nielsen's 10 usability heuristics, 1994; the name is from that source). It sits where the thumb already is and is as wide as the bar, so it is quick to hit (Fitts's law, 1954; the name is from that source). Voice stays the first way to cut in; the button is the one that always works (our label: "voice first, tap always").


## One row, one sheet per card (D-092, 8 Nov)
Today keeps a single "Card bill" row (the total left to pay across cards, the earliest due date, whether the bank balance covers it); tapping it opens one block per card. Principle: progressive disclosure, the summary first and the detail on request (Nielsen Norman Group's term; the name is from that source). The minimum-only cost sits next to the minimum itself, at the moment of choosing what to pay, because a cost is weighed when it is visible at the decision point (our label: "the price beside the button"). Nothing alarming is said before it is true: no interest or late-fee warning until the due date has passed, and "not seen" instead of "missed" when Munim can't see every account.


## Credit: the total first, then what's due, then each thing (D-094, 8 Nov)
The Credit tab opens on one number, what you owe, then the next few payments by date, then each card and loan. Principle: answer the question the user came with before the detail (our label: "the total, the next step, the parts"), the same inverted pyramid used in news writing (the name is a common journalism term, not from a UX source). Due dates are chips at the start of each row because the date is what decides urgency (recognition over recall, Nielsen's heuristic; the name is from that source). The share of salary going to EMIs is shown without a verdict: no sourced threshold fits this user, so Munim states the fact and doesn't grade it.


## Two modes, never mixed (D-097, 15 Nov)
On your own data, every screen starts from an empty frame and shows only what you added; a screen with nothing of yours says what to add, and a screen built only for the sample family says so, instead of quietly filling the gap with the sample. Principle: data provenance must be unambiguous; a reader should never have to work out which numbers are theirs (our label: "every figure is yours or none is"). It follows the match between system and the real world and error-prevention heuristics (Nielsen's; the names are from that source): a stranger's balance beside your fund returns is an error the user can't detect. The Sample data bar still marks every sample screen, so the sample can never pass for your money either.


## The disclaimer is read, not heard (D-099, 15 Nov)
In voice, Munim says only the answer; the disclaimer stays written under the conversation. Principle: in a voice interface every second of speech costs attention, so spoken output carries only what the listener needs to act on now, and standing information lives on screen (our label: "say the answer, show the small print"). It applies the aesthetic and minimalist design heuristic (Nielsen's; the name is from that source): repeated boilerplate competes with the answer for the listener's short-term memory.



## Say what you're doing, not "one second" (D-104, 15 Nov)
While Munim works on a voice answer, it says what it is looking at ("आने वाले बिल और EMI देख रहा हूँ।"), driven by the tool that is actually running, instead of a fixed "one second" or silence. At most two such lines a turn, never repeated, and none once the answer has started. Principle: during a wait, show the work honestly; a status that names the real step tells the user the question was understood before the answer arrives (our label: "narrate the real step"). It applies the visibility of system status heuristic (Nielsen's; the name is from that source) and the labour illusion, where people value a service more when they can see the work behind a wait (Buell and Norton, "The Labor Illusion", Management Science, 2011; the name is from that source). The lines carry no figures, product names or instructions, so they can't say anything the answer checks would have stopped; the owner's ask, 15 Nov: "Instead of a short filler we can actually tell what the agent is trying to do".


## Wait for the rest of the question (D-106, 15 Nov)
After a pause, Munim answers at once only if what it heard reads as a finished question or request; a statement ("मेरा फंड गिर रहा है।") gets a short wait for the "क्या करूँ?" that usually follows. Principle: don't take the floor at the first pause; in conversation a turn ends when the speaker's point is complete, not when they breathe (our label: "a pause is not a full stop"). It follows turn-taking research in conversation analysis, where speakers project the end of a turn from its grammar and intonation, not silence alone (Sacks, Schegloff and Jefferson, "A Simplest Systematics for the Organization of Turn-Taking for Conversation", Language, 1974; the name is from that source). A fixed wait after every turn would honour the same principle at the cost of every answer.
Update (D-131, 23 Dec): speech now ends after about 0.6 s of quiet instead of 0.06 s, because words cut mid-sentence were misheard; being heard right is worth half a second. The microphone also closes itself after 8 s of quiet whatever happened before. Principle: a listening microphone is always visible and never outlasts the conversation (visibility of system status, Nielsen's; the name is from that source).


## Answer first, one caution at most (D-107, 15 Nov)
Munim answers the question before anything else, keeps at most one short caution and never opens with what it can't do; when a user asks whether to sell a falling fund, it gives the facts that decide it and what the choice depends on, and leaves the choice with them. Principle: the user came for an answer, so it goes first, and caveats are rationed so the one that matters is heard (our label: "answer, then the one caution"). It applies the inverted pyramid (the most important information first; the name is a common journalism term, not from a UX source) and the aesthetic and minimalist design heuristic (Nielsen's; the name is from that source): every extra caution competes with the answer for attention, especially in speech.


## Say less, offer more (D-108, 16 Nov)
In voice, Munim says the first two sentences of an answer and then asks "और बताऊँ?"; a yes speaks the rest, and the full answer is always on screen. Principle: speech is linear and can't be skimmed, so the listener gets the answer and chooses whether to hear the detail (our label: "say less, offer more"). It applies progressive disclosure (the name is a common interaction-design term, used by the Nielsen Norman Group; not our label) and the limits of working memory for spoken lists (Cowan's "magical number four", Behavioral and Brain Sciences, 2001; the name is from that source): two or three spoken facts are about what a listener can hold.

## One screen, one job, one primary button (D-110, 8 Dec)
Invest answers one question first (how are my investments doing?) and offers one filled button (see the X-ray); everything else is a one-line row that opens its own sheet. The X-ray does the same with what your money earned. Principle: fewer equal-weight choices means less to read before acting, so the main action is obvious (our label: "one screen, one job"). It applies Hick's law (choice time grows with the number of options; the name is the common term for Hick, 1952, and Hyman, 1953) and visual hierarchy with a single primary call to action (a common interaction-design term, used by the Nielsen Norman Group; not our label). Removing "Step 3 of 5" from the tab follows the same idea: a progress counter belongs where the journey is, not on a screen about your portfolio.

## Show the comparison, label what's made up (D-111, 8 Dec)
The Invest chart puts your money and the same money in a Nifty 50 index fund on one axis, with a legend and the end value of each line, and the dashed index line doesn't rely on colour alone. The caption says the funds are made up, the index prices are real and in-between values are estimated. Principle: a comparison is only useful if the reader knows what is real (our label: "label what's made up"). It applies anchoring to a reference point (the benchmark gives the return a meaning; reference points are from prospect theory, Kahneman and Tversky, 1979) and redundant encoding for colour-blind readers (a common data-visualisation practice; not our label).

## Say what happened, and only that (D-115, D-118; 10 Dec, logged 23 Dec)
A door to something unbuilt says "coming soon" on the button itself, records the tap as "Count me in", and answers "Noted". It never says "moved to savings", "we'll remind you" or "we'll tell you the day it's live", because none of those happen. Principle: *Honest fake doors* (our label, §2), applied through *visibility of system status* (Nielsen's usability heuristic 1, a named source): what the screen reports must match what the system did. Framework: fake-door testing (named; §4), with the honesty rule ours.

## Floors for reading and tapping (D-116; 10 Dec, logged 23 Dec)
No text under 13 px and no control under 44 px. The 44 px target is named: it is Apple's Human Interface Guidelines minimum and WCAG 2.1 success criterion 2.5.5 (level AAA). The 13 px text floor is our own rule: WCAG sets contrast and resize requirements but no minimum size. Principle: motor load and visual load (§1), for a first-time saver on a small Android phone.

## Nothing chosen for you (D-117; 10 Dec, logged 23 Dec)
Welcome opens with no language selected. Principle: no pre-selected options, from our dark-pattern checklist (docs/37 §3). The psychology behind it is the *default effect* (named, behavioural economics): people keep the option already chosen, so a pre-selected language would decide for the people least likely to change it.

## The next date, then the total, then the parts (D-119; 10 Dec, logged 23 Dec)
Credit opens on what is due before payday, then what you owe, then each card and loan one tap away. This replaces "the total, the next step, the parts". Principles: *progressive disclosure* (Nielsen Norman Group's term, named) and *show the math* (our label, §2). The cover line appears only when it is true as written: a wrong "covered ✓" is worse than no line (our rule, from D-092).

## One name, one number (D-112, D-113; 23 Dec)
A figure has one definition, computed in one place, and one name on every screen and in every answer: the starter buffer (bank balance against 1 month of essentials) and the emergency fund (bank balance plus liquid, debt and arbitrage funds against 6 months). Ask says "emergency fund" because the screens do. Principles: *consistency and standards* (Nielsen's usability heuristic 4, named) and *trust through transparency* (our label, §3): the same person seeing "1 month" in Ask and "3.4 of 6" on Invest stops believing both. The engineering rule behind it, a *single source of truth*, is a named practice; "one name, one number" is our label.

## Say what you read (D-114; 23 Dec)
When the AI is unavailable, Munim's fallback names every kind of document it answers from, the fund statement included, answers what the engine can compute, and says plainly what it cannot judge without the AI. Principle: *trust through transparency* (our label, §3) and *help users recognise, diagnose and recover from errors* (Nielsen's usability heuristic 9, named): a fallback is an error state, so it says what still works.

## The sample family lives in the present (D-120; 23 Dec)
The sample family's dates move forward by whole months, so a first-time visitor never reads advice about a deadline that passed weeks ago. Amounts stay the same; only dates move. Principles: *match between the system and the real world* (Nielsen's usability heuristic 2, named) and *trust through transparency* (our label, §3): what is real keeps its real date, so the Nifty chart still ends on the day of its last index price.

## The steps sit beside what they describe (D-130; 23 Dec)
The 5 steps are on Invest, in one section with the emergency fund (Now) and insurance (Next), not on Today. For the sample family only so far; they are not shown on your own data. Principle: group what belongs together, and show progress where it can be acted on (our label: "steps beside their subject"). It applies the Gestalt *law of proximity* (named; perceptual psychology), because the strip and its two rows read as one thing, and *progressive disclosure* (named; Nielsen Norman Group), because the other steps stay behind "See all 5 steps". The strip's current part fills with the person's own progress and there is no "3 of 5" counter, so a long step still shows movement. That is meant to draw on the *goal-gradient effect* (named; Hull, 1932: effort rises as a goal gets closer); we haven't tested that it does so here.

## Show what was saved, where it matters (D-121, D-122; 23 Dec)
A goal saved in Ask shows on Invest beside the emergency fund, and a reminder or draft shows under the answer that made it. Principles: *visibility of system status* (Nielsen's usability heuristic 1, named), because "saved" with nothing to see reads as broken; *user control and freedom* (heuristic 3, named), because a goal can be removed and a draft read before it is opened; and *trust through transparency* (our label, §3): the card says that your calendar does the reminding, not Munim, and goals have no progress bar because Munim doesn't know the progress.

The calendar button opens the calendar each phone can open, and names Google before the tap (D-133). Principles: *match between system and the real world* (Nielsen's heuristic 2, named), because "Add to calendar" that ends in a downloads folder breaks its own label; *informed choice before data leaves the phone* (our label, from the privacy promise).

Today's Goals button opens the saved goals; with none, it says how to set one and links to Ask (D-141, 23 Dec). Principles: *visibility of system status* again, because "Coming soon" on something that already works is false, and *recognition rather than recall* (heuristic 6, named), because the empty state shows a sentence to say instead of leaving people to guess what Ask understands.

A goal's monthly amount always comes with the day it starts, and counts only the 1sts that are really left (D-143, 23 Dec). Principles: *visibility of system status* (heuristic 1, named), because an amount without a start date can't be checked, and "round towards safe" (our label): when a count is unclear, the plan asks for slightly more, never too little.

Update (D-138, 23 Dec): the file is now a quiet "Use another calendar" link, named for who needs it instead of for the file. Principles: one main action per card (our label for *aesthetic and minimalist design*, Nielsen's heuristics) and *user control and freedom*.

## Hindi all the way through (D-136; 23 Dec)
Dates in the recent list on Spends are in Hindi too, and a test renders the tabs and their sheets to catch English months. Principle: *consistency and standards* (Nielsen's heuristics); one English word in a Hindi list reads as unfinished to a Hindi-first saver.

## Say what Munim can't see (D-135; 23 Dec)
A past-due card bill whose payment isn't in the statements is shown as "₹X, if not paid yet", never as ₹0 owed. Principle: *visibility of system status* (Nielsen's heuristics), applied to doubt as well as to facts; "say what Munim can't see" is our label. The certain total and the uncertain bill are never added together.

## Keep the month you picked (D-132; 23 Dec)
On Spends, "See all transactions" stays in a past month and opens that month's list; Back returns to the same month. Principles: *consistency and standards* (Nielsen's usability heuristic 4, named), because a button that comes and goes reads as broken, and *visibility of system status* (heuristic 1, named), because the list says which month it shows. The month is changed in one place only, the menu on Spends (our label: "one control per choice").

## A failure says what happened, whose fault it isn't, and what to do next (D-124; 23 Dec)
The screen for a statement Munim can't read used to ask the person to copy diagnostics and send them, with no way to send. Now the reason is recorded by itself, the screen says they did nothing wrong, and it offers another file or the sample family. Principles: *help users recognise, diagnose and recover from errors* (Nielsen's usability heuristic 9, named), *transferring the complexity from user to system* (the owner's words, 28 Oct; close to Tesler's law of conservation of complexity, named), and *trust through transparency* (our label, §3): "What was recorded" lists the exact words, in the person's language.

## Name the wrong file, only when it's clear (D-190; 1 Jan)
A file that is clearly something else is told "This isn't a bank statement or CAS" and what to choose instead. When Munim can't tell, it says that. Principles: *help users recognise, diagnose and recover from errors* (Nielsen's usability heuristic 9, named), and "don't say more than the data knows" (our label): telling someone with a real statement that it isn't one is the worse mistake, so any hint of a statement stops the claim.

## The owner's page: what needs you first, then one role at a time (D-123, D-126; 23 Dec)
Health checks do the real thing instead of saying a key is set, because fallbacks that protect the saver had hidden two outages from the owner: *visibility of system status* (Nielsen's usability heuristic 1, named) and "no silent fallback" (our label). The dashboard opens with what needs attention, then splits by role (Business, Product, AI quality, Health and cost) so each tab answers one kind of question in a screen or two: *progressive disclosure* (named; Nielsen Norman Group). Small numbers are shown as "3 of 4", not 75%, and a day with nothing to measure is a gap in the line, not a zero (our label: "don't say more than the data knows"). The headline counts people using their own money, not visitors, so it can't be raised by people who only look around (our label: "count value, not visits").

## One tap to talk (D-134, 23 Dec)
The Ask Munim button shows a mic, so tapping it starts the conversation; the welcome steps move on when you choose, with no Continue. Principle: a control does what its picture says, and a choice is its own confirmation (our labels). It applies the interaction-cost idea (every tap and every decision is effort; the term is Nielsen Norman Group's) to the primary user, for whom talking is easier than typing. The limit is consent: the mic never starts before a yes to the voice notice, never without a fresh tap, and always shows that it is listening with ■ and "Type instead" beside it (visibility of system status and user control and freedom, Nielsen's; the names are from that source).

## Show the answer before asking anything (D-137; 23 Dec)
Welcome opens with a real example of what Munim does, then asks one question. Principles: *show, don't tell* (our label), for someone who has never used a money app and can't picture one from a language list; *match between system and the real world* (Nielsen's heuristic 2, named), because the headline is the question people ask, in their words; and *consistency and standards* (heuristic 4, named), because the example is the same card Ask gives, so Welcome promises nothing Munim can't do. The two language buttons are the same size and colour, so neither is suggested (D-117).

In Ask a spending answer leads with the total, then the parts as bars. People compare lengths from a common baseline more accurately than most other marks (Cleveland and McGill, 1984, named), and the exact rupees sit beside each bar. The card stays out of answers about anything else, and words the card already says aren't repeated under it (Nielsen's heuristic 8, aesthetic and minimalist design, named). We haven't tested either screen with savers yet.

## Fits the phone it is on (D-139, 23 Dec)
Nothing on a card has a fixed width wider than the smallest phone we support (320), so a card never pushes the page sideways. The Spends chart scales with its card and its labels are placed as a share of it. On your own statements the chart names the month and its last date instead of "This month" and "Today", because statements can be weeks old. Principles: *visibility of system status* (Nielsen's usability heuristic 1, named) for the honest dates, and "one thing gets the room" (our label) for the voice notice, which replaces the opening heading on short phones.

## The sample shows what you would get (D-153, 24 Dec)
The sample family has no findings that need an email, because Munim can't read one. A first charge is shown as a first charge, with "did you start this?". Principle: *visibility of system status* (Nielsen's usability heuristic 1, named), and "no inference without evidence" (the owner's rule, our label).

## Say what matters before yes, the rest one tap away (D-149, 24 Dec)
Ask's voice notice says what you need to decide (where your voice goes, that it isn't kept, that the mic stays on while Munim speaks, when it stops, what turns it on next time) and puts the rest under "More about voice". Principles: *progressive disclosure* (Nielsen Norman Group's term, named), and *Fitts's law* (named) for a sheet only as tall as its content, which keeps every choice near the thumb. Nothing that would change your answer may sit behind the tap: that limit is our own rule.

## Open with one thing you can do now (D-147, 24 Dec; the card order was changed by D-181)
Today opens with a question that takes one tap, not with a card marked "Coming soon", and shows about half the words it did. Principles: *aesthetic and minimalist design* (Nielsen's usability heuristic 8, named): each extra line competes with the one that matters; *recognition rather than recall* (heuristic 6, named): the question names the charge and the amount. The two answers look the same, because Munim has no evidence for either; a brighter button would push one. That last part is our own rule, not a named framework.

## State the fact, then ask (D-146, 24 Dec)
A statement shows that a charge repeats, not whether the service is used. So Munim gives the charge (or "no Swiggy orders since…") and asks "Still using it?", and the sample family sees the same card as everyone else. Principles: *match between system and the real world* (Nielsen's usability heuristic 2, named), because only the person knows if they use it, and "no inference without evidence" (the owner's rule, our label).

## Say what deleting does, and what it doesn't (D-145, 23 Dec)
"Delete what this phone sent" sits on the You page as a quiet text button below "Your data", because it is rarely needed. The words beside it say that counting carries on, so nobody takes it for an off switch, and it reports what happened, a failed try included. Principle: *visibility of system status* (Nielsen's usability heuristic 1, named), and honest limits (our label).

## Savings are said with their parts (D-144; 23 Dec)
Ask says what was saved and then the two parts, left over and invested, so the figure can be matched to "Left" and "Invested" on Spends. Principle: *consistency and standards* (Nielsen's usability heuristic 4, named). Naming the parts so a total can be checked is our own rule, not a named framework.

## One total everywhere, with each part named (D-142; 23 Dec)
Money invested is in the month's total on every screen, as its own part called "Invested", not left out of it. Principle: *consistency and standards* (Nielsen's usability heuristic 4, named): the same month must not show two totals. Tagging the money instead of hiding it is *mental accounting* (Thaler, named): people sort money by what it is for, so an investment has its own label beside spending. The headline says "Went out" because invested money left the account but was not spent.

## One finding first, the rest one tap away (D-148, 24 Dec)
The X-ray opens on what your money earned, then one finding in full (your funds against their index), then a row each for the others. Principles: *progressive disclosure* (Nielsen Norman Group's term, named) and *Hick's law* (named; see D-110): one full card and four rows ask for less choosing than five equal cards. The paired bars follow "Show the comparison, label what's made up" (our label, D-111), and the rupee gap carries a plus or minus sign so colour is never the only signal. A button that does nothing is removed, not restyled (*Say what happened, and only that*, our label, D-118).

## The gap first, and buttons you can always reach (D-150, 24 Dec)
The insurance sheet opens on the one figure that is short of a common yardstick, drawn as two bars from the same baseline, then a row each for the other policies. The dashed bar is a rule of thumb, not something you own, so it is drawn as an outline and named in words. The two buttons stay in a fixed bar, so no one has to scroll to find them. Principles: *progressive disclosure* (Nielsen Norman Group's term, named), as on the X-ray (D-148); comparing lengths from a common baseline (Cleveland and McGill, 1984, named); and "a caveat that changes the meaning stays visible" (our label), for the co-pay and "not guaranteed". We haven't tested it with savers yet.

## The main number looks the same on every tab (D-152, 24 Dec)
Today, Spends and Invest show their main number in Noto Serif at 32px, and the tab titles are one size. Principle: *consistency and standards* (Nielsen's usability heuristic 4, named): the same kind of thing should look the same, so the eye finds it without searching. Choosing the largest size that still fits a crore on a 360px phone is our own rule, not a named framework.

## One meaning per colour (D-154, 24 Dec)
Teal text means "you can tap this" and nothing else. Amber means "look at this", and marigold stays on rewards. Good news is in the normal text colour, because its words, plus sign or ✓ already say it. Before, "₹21,478 less than October" looked the same as the link "Back to December", and the Goals icon had the colour of a warning. Principles: *consistency and standards* (Nielsen's usability heuristic 4, named), *signifiers* (Don Norman's term, named): a colour that says "tap" must not sit on something that can't be tapped, and colour is never the only signal (WCAG 1.4.1, named). This comes from reading our own screens; we haven't tested it with savers.

## A control does what it says, or it isn't there (D-155, 24 Dec)
On Month close and the Sunday call, every button and link now leads somewhere, and nothing says a thing happened (autopay saving, a voice speaking) that didn't. Principles: *match between system and the real world* and *visibility of system status* (Nielsen's usability heuristics 2 and 1, named). "No inference without evidence" is the owner's rule (our label), applied here to screens and to email drafts, which speak as the user.

## Say "not checked yet", don't hide it (D-156; 24 Dec)
On your own data the money path and the growth chart always have their place on Invest, and a part Munim can't confirm says so and why. Principles: *visibility of system status* (Nielsen's usability heuristic 1, named), because a missing section reads as a removed feature; and *trust through transparency* (our label, §3), because "Not checked yet" claims nothing, while a tick or a ₹0 would. Unchecked steps use stripes as well as words, so the state doesn't rely on colour alone.
The tax line follows the same rule after a sale this year (D-159): "Not checked yet" and the reason, because an amount that ignores the sale would be wrong.

"What you owe" on Credit follows the same rule (D-160): when Munim can see a card bill was paid but not the card, it says "Not checked yet" and names the statement to add. Where a figure must be given anyway, it errs on the safe side: a card bill with no card statement counts in full towards monthly essentials, so the emergency fund can look too small but never too big.

## Figures on one screen add up, and nothing sits on top of them (D-157, 24 Dec)
Month close lists what came in and where it went, and the rows give the amount left over, the same amount Ask gives. The mic has its own place in the bottom bar instead of floating over the last row. Principles: *consistency and standards* (Nielsen's usability heuristic 4, named); "the reader can check the sum" is our label. We checked it at 360x640 in English and Hindi; we haven't tested it with savers.

## Say what the money is, and what we can't tell (D-158, 24 Dec)
Spends still counts every rupee that came in, and one short muted line under it says how much isn't counted as income. The money sheet lists each item under its own heading. The first version listed the kinds on the card too; the owner found it too much text, so the detail waits for a tap (*progressive disclosure*, Nielsen Norman Group's term, named). Principles: *match between system and the real world* (Nielsen's usability heuristic 2, named): people don't call a loan income. "No inference without evidence" is the owner's rule (our label), so money from a person is named as that and nothing more. In Ask, one month has one figure, and a shortfall is said in words instead of a minus sign, so it can't be read as positive. We checked it at 360x640 in English and Hindi with made-up statements; we haven't tested it with savers.

## One tap to your files (D-162, 24 Dec)
"Add a statement" opens the file picker itself instead of a page with another button. Principles: *flexibility and efficiency of use* and *user control and freedom* (Nielsen's usability heuristics 7 and 3, named): the common path loses a step, and closing the picker leads to the page with the help. The cost: people see the picker before the list of banks. We checked it in Chromium at phone and laptop sizes in English and Hindi; we haven't tested it with savers or on an iPhone.

## A total shows what went into it (D-168, 24 Dec)
With more than one bank, the starter buffer lists each balance and its date, and says what was left out. Principle: *visibility of system status* (Nielsen's usability heuristic 1, named): people can check the sum against their own bank apps. "Say what isn't counted, in the place the number dropped" is our label. With one bank the line stays away, so there is nothing extra to read.

## A number says what it is (D-165, 24 Dec)
When a finding has two amounts, here the gains and the tax they would save, both are given and each is named. Principle: *match between system and the real world* (Nielsen's usability heuristic 2, named): people act on what the number is called. "Never one unnamed amount next to a title about another" is our label.

## Name it only when it can mean one thing (D-164, 24 Dec)
A note the bank cut to "rapi" becomes Rapido; "rap" stays with the person paid. Principle: *recognition rather than recall* (Nielsen's usability heuristic 6, named): people know the ride, not the driver's name. "A blank is better than a wrong name" is our label.

## Welcome in two pictures (D-163, 24 Dec)
Welcome shows what Munim does as two pictures instead of a list of figures: how investments grew, then the month's money as boxes to count. Principles: *show, don't tell* (our label), and *recognition rather than recall* (Nielsen's usability heuristic 6, named): names, amounts and boxes sit together, so there is no colour key to match. The pictures move only when the person swipes, because a carousel that moves by itself takes away control (*user control and freedom*, Nielsen's heuristic 3, named). The cost: on a phone the second picture is seen only by those who swipe, and investments come first although our first user may have none. Not tested with savers yet.

## Name what you compare with (D-166, 24 Dec)
Each index bar on the X-ray carries its index's name at the end of the bar, not in the legend, because the index changes from fund to fund. Principles: direct labelling (a common charting practice, named) and *recognition rather than recall* (Nielsen's usability heuristic 6, named). When the same name shows two different numbers, the reason sits above the bars, not behind a tap ("a caveat that changes the meaning stays visible", our label, D-150). The card folds from its title, which stays in reach while the list scrolls (*user control and freedom*, Nielsen's heuristic 3, named). We haven't tested it with savers yet.

## Show it, don't explain it (D-167, 24 Dec)
The X-ray gives each finding a picture, one number and a few words, and keeps the working one tap away. Principles: *progressive disclosure* (Nielsen Norman Group's term, named), direct labelling (a common charting practice, named) and "bars that are compared share one scale" (our label): the FD bar and your money, and every fund and its index, use the same scale. The caveats that change the meaning stay visible ("on your dates in each fund", "past, not a forecast", "made-up funds"); only the longer explanation waits for a tap. We checked it at 320 and 360 px in English and Hindi; we haven't tested it with savers.

## Say what stays, and what doesn't, where the file is chosen (D-171, 26 Dec)
The upload screen makes its promise above the button, where the worry is, and the full list of what Munim records and sends opens in the same place. Principles: *trust through transparency* (our label, section 3) and *progressive disclosure* (Nielsen Norman Group's term, named). The link says "records and sends", so the promise about the file isn't read as a promise that nothing is ever sent. The promise is a picture, and an upload's record is shown as an example instead of described ("show it, don't explain it", D-167). Checked at 320 and 360 px in English and Hindi; not tested with savers.

## A sheet keeps its heading and its way out (D-172, 27 Dec)
Every sheet stops short of the top of the screen and scrolls inside, so its heading and close button are there when it opens, on any phone height. Principle: *user control and freedom* (Nielsen's usability heuristic 3, named): the way out is in sight as soon as the sheet opens.

## Home, with a card called Today (D-173, 27 Dec)
The tab is Home, a word people know from other apps, and the check-in card on it is Today, so each name says what it holds: net worth isn't about today, the check-in is. Principle: *match between the system and the real world* (Nielsen's usability heuristic 2, named). The headline drops "today", because the card under it now says it. The card is shorter, so the next thing on the screen shows: *aesthetic and minimalist design* (heuristic 8, named). No action was removed, and "Coming soon" and "Munim doesn't move your money yet" stay visible. The cost: "Change or stop anytime" and "6 months of essentials" now wait one tap away, in the autopay sheet and "Why this?". Checked at 320, 360 and 390 px in English and Hindi; not tested with savers.

## Name each line where it ends (D-174, 27 Dec; replaced by D-176)
The Invest chart has no legend: "You", "Nifty 50" and "Put in" sit at the right-hand ends of their lines, each with a small sample of its line so colour is never the only clue. Principles: direct labelling (a common charting practice, named) and *recognition rather than recall* (Nielsen's usability heuristic 6, named). The total is said once and the card is shorter, so the next thing on the screen shows: *aesthetic and minimalist design* (heuristic 8, named). The cost: the chart is narrower. Checked at 320, 360 and 412 px in English and Hindi, with amounts in crores and with lines that finish close together; not tested with savers.

## A tap answers at once (D-175, 27 Dec)
A tapped link or button dims the moment a finger is on it, and a link stays dimmed until its screen is there. Tabs open in place, and a screen already seen comes back without its loading outline. Principles: *visibility of system status* (Nielsen's usability heuristic 1, named) and the 0.1-second limit for feeling that the system reacts instantly (Nielsen's response-time limits, named). The look at rest is unchanged. Measured on a slowed-down test phone, not timed with savers.

## One even row of names under the chart (D-176, 27 Dec)
The Invest chart's three names sit in one row below it, evenly spread, each with a sample of its line, its name and its amount. The owner picked this over names at the lines' ends (D-174). Principles: *consistency* (Nielsen's usability heuristic 4, named), because the order never changes with the figures, and alignment and proximity (common layout principles, named): each amount sits right under its name. The line samples differ in dash as well as colour, so colour is never the only clue. The cost: you match names to lines yourself, and "You" often repeats the total above. Checked at 320, 360 and 412 px in English and Hindi, light and dark, with amounts above ₹10 crore and the longer "Put in, minus taken out": one row at 360 and up; at 320 px that longer name moves to a second row. Not tested with savers.

## A chat moves on (D-178, 27 Dec)
Ask uses what the person already said, makes each offer once, and keeps its advice in the same order through a chat, owning up when it has to change. Principles: *be relevant, and say as much as is needed and no more* (Grice's maxims of relation and quantity, named) and *consistency* (Nielsen's usability heuristic 4, named). "Own the change out loud" is our label.

## One next step after a fraud (D-179, 27 Dec)
Ask gives the same two calls in the same order every time: the bank, then 1930. Principles: *consistency* (Nielsen's usability heuristic 4, named) and one clear next step for a person under stress (our label).

## Auto-save opens the check-in (D-181, 28 Dec)
The owner chose to put the saving habit in the card everyone sees. Principle: *serial position effect* (a named finding in memory research: the first item in a list is remembered best), applied here to a set of cards, which is our reading. The cost: the first card is again one that isn't live, so "Coming soon" and "Munim doesn't move your money yet" stay on it, and "Not now" is as easy as before. Net worth still shows under the card at 360×640 in English and Hindi, so the line for someone with no savings target yet was shortened. Not tested with savers.

## Say "all good", don't leave a gap (D-182, 28 Dec)
When no Regular plan is found, the X-ray says so in one quiet line instead of only leaving the cost tile out, because a missing tile can't be told from a check that wasn't done. Principle: *visibility of system status* (Nielsen's usability heuristic 1, named). It is a line, not a tile, and isn't counted as a finding, because there is nothing to act on.

## One main place to save (D-183, 28 Dec)
Spends' main screen no longer offers to save; Home's auto-save card does. (A category well above its usual still offers to set aside what you skip.) Spends answers where the money went, and "below your usual pace" now sits right on top of the graph that shows it. Principles: *aesthetic and minimalist design* (Nielsen's usability heuristic 8, named) and *proximity* (a Gestalt principle, named). "One main place to save" is our label. The cost: Spends no longer turns a cheaper month into an amount to save. Not tested with savers.

## Money in one company, then the pair (D-184, 29 Dec)
The overlap tile leads with rupees in a named company, not with "56% same stocks", because an amount in a company people know needs no explaining. The most alike pair comes next, and up to five pairs wait behind a tap. Funds Munim couldn't read are named under it. Principles: *progressive disclosure* (Nielsen Norman Group's term, named) and *visibility of system status* (Nielsen's usability heuristic 1, named). "Company first" is our label. The cost: the tile answers "how much is in one company?" before "do my funds overlap?". Not tested with savers.

## The sample and your own data are the same screen (D-186, 29 Dec; replaces the insurance sheet of D-150)
The sample family has no credit score, loan balance or cover gap, because no one can add those papers yet. Where they stood, the sample says "Not checked yet", in the same words and place as on your own data, and a total names what it leaves out ("Loans aren't counted in this yet"). Principles: *visibility of system status* (Nielsen's usability heuristic 1, named) and "no inference without evidence" (the owner's rule, our label). The cost: the demo shows less. Not tested with savers.

## Health is a need, not a leak (D-188, 29 Dec)
Medicines and doctors get their own row, so the biggest unavoidable surprise in a month isn't hidden inside "Shops & businesses". Munim shows it and never suggests cutting it. Principle: *match between the system and the real world* (Nielsen's usability heuristic 2, named): people say "medicines", not "shops". "A need, not a leak" is our label. The cost: one more category in a list that is already long, so it appears only when there is some.

## True on any day, for anyone (D-189, 29 Dec)
A screen can be right on the day it is drawn and wrong two weeks later: a bill "due" on a date that has gone, a "yesterday" that isn't, a loss described as a gain with a minus sign, or ₹0 for a bank nobody added. Home now words each of these from the data and the phone's date, and Ask opens an answer at its first line. Principles: *match between system and the real world* and *visibility of system status* (Nielsen's usability heuristics 2 and 1, named). "True on any day" is our label. The cost at first: for most of each month the sample Home showed no card bill. Since 1 Jan it says "due in 9 days", counted from the family's own day, as Credit does (D-191): *consistency* (Nielsen's heuristic 4, named). Your own bills keep their dates. Not tested with savers.
