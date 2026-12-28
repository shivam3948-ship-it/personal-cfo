# 38 · Today screen: layout rules (19 Oct 2026)

**Renamed (D-173, 27 Dec 2026):** the screen is **Home** (होम) and its check-in card is **Today** (आज). "Today" below means the screen, except where it says check-in card. The card stays short enough that net worth shows under it on a 360×640 screen: "Coming soon" shares the topic's line, "Why this?" shares the amount's line, and two answers share a row when both fit.

**Status:** design rules. Nothing is built yet.
- Mock: "Today v11" on the Munim v2 design canvas (v8–v10 kept for comparison). It has Tweaks for `scenario`, `bills`, `theme` and `state`.
- Autopay logic: docs/37.

## Design goals, in priority order (user, 19 Oct)
1. **Minimise cognitive load.** One decision at a time.
2. **Minimise motor load.** Fewest taps, big targets, thumb-friendly.
3. **Minimise visual load.** Fewest boxes and colours on screen.

## Look (user choice, 19 Oct): Monsoon colours + editorial restraint
- **Colours:**
  - mist background (#F2F7F6), white cards with hairline borders (no heavy shadows);
  - one teal (#0F5E58) for **every** primary button and link. Teal text always means "you can tap this" (D-154, 24 Dec; it used to mark good news too). Good news is in the normal text colour, and its words, plus sign or ✓ carry it. Icons, chart lines and bars, progress marks and the Munim name may be teal, because the rule is about text;
  - marigold (#F2A93B) for rewards (the streak, the flame and the "All done" state), and its amber shades for "look at this" (D-154): a warning, a figure that is worse than it should be, the sample banner. Never for a menu icon: Goals, FIRE, Insurance and Family are neutral. **Never on a button** (v11, 19 Oct): against a white card marigold measures 2.0:1, under the 3:1 minimum for a button's edge (WCAG 1.4.11), while teal measures 7.6:1. This made the autopay button, the most important one, the weakest on screen.
- **Type:** serif display (Noto Serif + Noto Serif Devanagari) for the verdict and big numbers, IBM Plex Sans for everything else. A sans display is the fallback if the serif tests poorly.
- **Superseded looks** (kept on the canvas for comparison): Sunrise (v4–v8) and editorial white (v9).
- **Glass Night:** night mode only, not a default.
- **Voice button (Von Restorff, v13):** the "Ask Munim" orb stays **teal**, the brand colour, and stands out by **form and motion** instead of hue.
  - It's the only raised circle breaking the nav line, and the only element with a luminous gradient (other teal is flat).
  - It's the only moving element on screen: a slow light ring rotates around it, and stops under reduced motion.
  - It has a stronger glow and the only bold label in the nav.
  - **Why teal:** it keeps three colours (teal, marigold, neutrals). Indigo, tried in v12, isolated it by hue, which is the strongest cue, but it added a fourth colour.
  - **Risk:** the orb shares a hue with the teal primary button just above it. If tests show people miss it, go back to v12 indigo. Both are on the canvas board "Voice button".
  - **Motion rule (proposal):** the ring runs until the user has asked Munim 3 times, then only on days with something new to ask about. Motion that never stops becomes noise.

## Dark mode and screen states (v11, 19 Oct)
- **Dark is the same Monsoon system, not Glass Night.** Every colour is a named token with a light and a dark value. The mock's token sheet is the source for the build's CSS variables.
  - Dark values: background #0B1413, card #14201E, ink #E6F0EE, muted #93ABA6, button #5CC2B4 with dark text #06201C, link #7ED3C7.
  - Marigold stays #F2A93B in both themes.
  - All text pairs were checked in code at 4.5:1 or better: muted on card is 6.0:1 light and 6.9:1 dark, and the button is 7.6:1 light and 7.8:1 dark.
- **Every screen has the same four states,** switchable in Tweaks:
  - **ready.**
  - **loading:** a skeleton in the screen's own shape plus one plain line saying what's happening. No spinners.
  - **error:** keep the last good data on screen with a time stamp and a Retry, wherever there is data to keep. Never blank a screen that had numbers. Use a full error card only when nothing is cached.
  - **empty:** say when the thing will exist and what unlocks it. Give one button, never a dead end.
- **Built per component during the build, not in the mock:** skeleton timing (show after 300 ms), retry backoff, offline cache rules.
- **Event names for every screen:** docs/39.

## Section order (dynamic)
| Context | Order |
|---|---|
| A bill is **due soon** | Verdict → **Today's check-in** (the bill is one of the 3 cards) → Big picture → Recaps → Tools |
| A bill is **pending, not urgent** | Verdict → Today's check-in → Big picture → **Pending bills** → Recaps → Tools |
| **All bills paid** this cycle | Verdict → Today's check-in → Big picture → Recaps → **Paid bills** (quiet, no card) → Tools |
| **Sunday** / **salary day** | The check-in card is replaced by the Sunday Money Call / "Close your month" card, which counts as that day's check-in |

- **"Due soon" = due within 3 days** ⚠ (a proposal; tune with data).
- A due-soon bill takes the check-in's "One fix" slot: an unpaid bill beats a subscription leak.
- If several bills are due soon, show the earliest one; the rest are listed on the card.

## Check-in card rules
- **One card at a time.** Progress is shown as 3 small dots in the card header (tappable, 44 px hit area), not as buttons.
- **Each card:** a kicker, a title, one line of detail, **one full-width primary button**, and **one quiet text option**. Nothing else on the card should look tappable.

| Card | Primary | Secondary (text) |
|---|---|---|
| Save (autopay off) | Set up autopay | Two equal text options: **Save once** · **Not now** (user control, no dark patterns; docs/37 §2–3). "Save once" picks no amount for the user: the sheet asks "How much, just this once?" |
| Yesterday | Looks right | Something's off? |
| One fix | e.g. Show me how to cancel | I still use it |
| Bill due soon | Pay now | Add to calendar for tomorrow (D-122) |

- **Advance:** any action completes the card and moves to the next one automatically.
- **See or change your answers (v12):**
  - "All done" has a "See or change today's answers" button.
  - The dots open any card, done or not.
  - A done card shows "✓ Done", the choice made ("You chose: Not now") and **Change**, which brings the buttons back.
  - **Lock rule:** if money already moved (a payment or a one-time save once those are live), Change is replaced by one line saying why it can't be undone here and where to go (e.g. "Payments are final · see receipt"). Everything else stays changeable until midnight.
  - On Sunday and salary day, the recap card has "Do today's 3 cards instead".
- **Order** (D-181, 28 Dec; it changes D-147, where Save came last): the auto-save card, then a question or one fix, then the latest spending day. With nothing to ask or fix, the spending day comes straight after auto-save. Two things still come before auto-save: a bill due within 3 days, and card debt. The insurance and "ready to invest" cards share the Save slot but aren't auto-save, so they stay last. On your own statements the bill and the card debt don't have a first card yet: the bill shows in its own row on the same screen.
- **Amount:** pre-set to ₹50 a day. The amount chips sit in the autopay setup sheet, not on the card (v11), so the card has only two tappable things. "Change or stop anytime" is said in that sheet, not on the card (D-173, D-181).
- **Label honesty:** the button reads "Set up autopay", not "Turn on autopay", because it opens a setup step (today a fake door: "Reserve my autopay", marked Coming soon).

## "Something's off?" on Yesterday's card (v14, 19 Oct)
Before v14 the button only closed the card, so the user's correction went nowhere. Now it opens a sheet. Every path ends with the number updated on the spot, an undo, and a return to the check-in.

1. **What's off?**
   - **A transaction is wrong** → pick it (Zomato ₹626 / YouTube Premium ₹149) → what's wrong:
     - **Wrong category** → choose a category (nothing pre-selected), then **Change this one** (primary) or **Change all Zomato orders** (a rule, only if the user picks it; editable later in Spends).
     - **Shared, or someone will pay me back** → left out of everyday spending, still listed in Spends.
     - **Charged twice** → the copy is left out, with how to get a refund (merchant first, then bank).
     - **I didn't make this** → fraud path.
   - **Something's missing** → amount pills plus Other (editable) and what it was for → added to yesterday, and points to adding that account's statement.
   - **I didn't make a payment** → fraud path directly, one tap from the top.
   - "See how ₹775 was worked out": the sources and the as-of time.
2. **Fraud path:**
   - block the card or UPI in the bank app (or call the number on the card);
   - report on 1930 or cybercrime.gov.in ⚠ (national cyber-fraud helpline; verify before launch), straight after the bank (D-179);
   - do it today.
   - Munim never shows a bank phone number it hasn't verified and never asks for a PIN, OTP or card number.
   - "I've reported it" marks the transaction disputed and leaves it out of spending.
   - ⚠ The RBI rules on customer liability for unauthorised transactions depend on how fast it's reported. The copy says "reporting quickly limits what you can lose" until the exact current rule is verified.
3. **Done:**
   - "Yesterday is updated: ₹149 (was ₹775, ₹626 less)", in code.
   - One line on what changed and where to undo it.
   - "Back to check-in" completes the card. The card then shows "Updated by you: …" and the usual "You chose · Change".
- The usual day is recalculated overnight, not on the spot, so the comparison never jumps mid-session.
- Corrections feed categorisation only for that user's own rules (no silent learning across users in Phase 1).
- **Where corrections live (proposal, 19 Oct):** Spends owns transaction corrections. It has one correction component, and the check-in opens the same component as a sheet, so Today never navigates away.
  - The sheet adds "See all of yesterday in Spends" for anyone who wants the full list.
  - Rules made here ("all Zomato orders") are listed and editable in Spends.
  - The fraud path stays in the sheet: speed beats context.

## Today borrows, tabs own (proposal, 19 Oct)
Each tab owns the components for its kind of money. Today's check-in only borrows them as sheets, so the user never leaves the check-in, and each action has one source of truth.

| Check-in card | Owning tab | Component Today opens as a sheet | "See more" link in the sheet |
|---|---|---|---|
| Yesterday / "Something's off?" | **Spends** | Transaction fix (recategorise, shared, charged twice, fraud, add missing) | "See all of yesterday in Spends" |
| Save (autopay off) | **Invest** (the savings pot lives here) | Autopay setup · Save once (amount pills + Other) | "See your savings in Invest" |
| Save receipt (autopay on) | **Invest** | Pause · Change amount · Top-up (underspend) | "See your savings in Invest" |
| Salary-day raise (month close) | **Invest** | Raise autopay | (inside Close your month) |
| Bill due soon | **Credit** | Pay now · Remind me | "See all bills in Credit" |
| One fix (subscription leak) | **Spends** | Keep or cancel, how to cancel | "See all subscriptions in Spends" |

- **Invest tab "Savings" section owns:**
  - the pot's balance and history (every autopay debit, one-time save and top-up, each with its source);
  - the controls (pause, change amount, stop);
  - the destination (docs/37 §8, undecided);
  - the "Saving looks wrong?" fix: a missed or failed debit, an amount that doesn't match the bank, a double debit.
  - The investments section follows the same rule for statement problems: "Holdings look wrong?" → a statement out of date or a missing folio → add a newer CAS.
- **Pre-licence boundary (AGENTS.md rule 1):** the Invest tab's savings sheets move or schedule the user's own money. They never recommend a fund or product, and the destination is shown as a fact, not a pick.
- **Why:** one component per action, so a fix in the check-in and a fix in the tab can't drift apart. The check-in stays a 60-second ritual, and the tabs hold the depth.

## Money path on Today (D-037, 21 Oct)
- **The path (D-036):** starter buffer → pay off costly debt → emergency fund (6 months of essential spend; the savings balance counts) → term and health insurance check → invest. It is guidance, never a gate.
- **Not shown on Today.** The user's step only changes which cards the check-in picks. For example, on the debt step the Save card's ask becomes "Pay ₹X extra on your card", not autopay.
- **"Why this?"** on every step-driven card opens the full path, showing where the user is.
- **Finishing a step** = a celebration card in the check-in.
- **The full path** lives in the Invest tab.
- **Options rejected:** a path strip on Today (clutter; feels stuck during long steps); fully hidden (the advice feels random, and there's no sense of progress).
- **Mock (Today v16, Tweaks `moneyStep`), card 1 by step:**
  - **Buffer and emergency fund:** the Save card shows the goal's progress (e.g. "Emergency fund: ₹1,41,764 of ₹2,40,000").
  - **Debt:** "₹48,200 carried on your card · about ₹1,687 interest this month", with **Plan an extra payment** (amount pills plus Other; a reminder only, no money moves), Save instead, and Not now.
  - **Insurance:** "✓ Emergency fund ready · Do you have term and health insurance?", with Yes, both / Not sure / No. Not sure and No lead to general guidance plus a reminder.
  - **Invest:** "You're ready to start investing".
  - Sample numbers: essential spend ₹40,000 a month; interest = balance × 3.5% (computed in code). The card rate is illustrative; use the user's actual rate from the statement.

## Verdict line
- One sentence plus one short reason, computed by rules, not by the AI. Examples:
  - "Bills covered · spent below a usual day"
  - "Card bill due in 2 days, and you can cover it"
  - "All bills paid · spent below a usual day"

## Open
- Whether Tools stay on Today or move behind a "More" row (visual load).
- Thumb-zone test: is the check-in's primary button reachable one-handed on a 6.1" phone?

## Phase 2 (not now): variable daily actions, so the check-in never gets boring
**Why:** the same three cards every day become wallpaper within a few weeks.
- Variety keeps the habit alive.
- The variety must come from **real changes in the user's money**, never from invented urgency or slot-machine tricks.
- **Layout stays fixed.** The card structure and the three slots never change, so cognitive load stays low.

**Card pool.** Every card needs a real number from the user's data and "Show the math".
| Type | Examples |
|---|---|
| Spending | Yesterday review · a category spiking against a usual week · a first-time merchant · weekend vs weekday |
| Saving | Turn on autopay · save the underspend · goal milestone · salary-day raise (docs/37) |
| Bills and credit | Bill due soon · card usage over 30% of the limit · EMI tomorrow · check your autopay mandates |
| Leaks | Membership with no matching orders, asked as "Still using it?" (D-146) · price rise (only when an email says so; Munim can't read emails yet, D-153) · duplicate charge · bank fees |
| Investments (weekly at most) | Regular-plan cost · SIP date · statement refresh reminder |
| Protection | Policy renewal · nominee missing · cover check |
| Learn in 60 seconds | One idea tied to their data, e.g. "What's an expense ratio? Yours cost ~₹8,349 a year" |
| Guess and reveal | "Guess last week's food delivery spend" → the real number |
| Celebrate | ₹1,000 saved · 30-day streak · a subscription cancelled |
| Family | A parent's SIP or premium due (with consent, docs/11) |

**Three slots, each with a job:**
1. **Must do:** the most urgent item (a bill due soon, or Save while autopay is off).
2. **Best fix:** the highest rupee impact this month.
3. **Fresh:** a rotating learn, guess, insight or celebration card.

**Picking logic (proposal):**
- `score = urgency × rupee impact × freshness × personal fit`.
- **Freshness:** a card type shown in the last N days ranks lower.
- **Personal fit:** types the user skips often rank lower, and types they act on rank higher.
- **Guardrails:**
  - no two cards of the same type on one day;
  - at most one learn or guess card a day;
  - no investment cards more than weekly;
  - on a quiet day, show **2 cards**, never filler.

**Measure:**
- check-in completion rate;
- D7 and D30 retention;
- skip rate by card type;
- time to finish;
- "Something's off?" rate (a trust signal).

A/B test the "Fresh" slot against a fixed slot before rolling it out.

**Rhythm rule (user, 19 Oct):** daily actions vary; weekly and monthly recaps keep a **fixed structure**, so they can be compared over time.
- Sunday call: always the same 5 beats in the same order. Only the numbers and the closing "one decision" change.
- Month close: always the same 6 steps, with the report card showing the last 3 months side by side.
