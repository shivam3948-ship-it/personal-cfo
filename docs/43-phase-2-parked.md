# 43 · Phase 2: parked features

Phase 1 is frozen (D-074, 29 Oct 2026): no new features until Munim has been shared with a first wealthtech reviewer and real users have used it. This file is the only place a new idea goes. Nothing moves from here into a sprint until it passes the gate below.

## The gate (every item, every time)
An item comes back only when all four are true, written down in its row:
1. **A named user and problem.** Which user (D-054: the tier-2/3 first-time saver, unless stated), in what moment, failing at what.
2. **Evidence the problem is real**, strongest first:
   - an interview or concierge-test observation;
   - usage data from the event store (D-057) or 👎 feedback;
   - an eval failure;
   - the owner's own use.
   A plausible idea on its own is not evidence.
3. **Why now beats the next item** on this list.
4. **The cost, and what it costs the promise.** Days, money, and any change to "your statements stay on your phone" (D-036) or to the advice boundary (D-051, D-066).

Evidence column key:
- **None yet:** an idea, no observation behind it.
- **Indirect:** a market signal, a competitor, or reviews.
- **Direct:** a user, the data, or an eval.

## Data in
| Item | User need it serves | Evidence | Why parked | Comes back when |
|---|---|---|---|---|
| PhonePe and Google Pay statement PDFs | UPI is where a tier-2/3 saver's money moves; without it, Spends misses most of their life | Indirect (UPI share of payments; Play Store reviews, 16 Oct) | No reader exists; about a day per app; needs a real statement of each | Interviews show savers can and will export these statements (many may not know how) |
| Credit reports, insurance policies and loan papers on the phone | See "Reading credit reports, insurance policies and loan papers" below | | | |
| More file formats on the phone: bank CSV, JSON, bank emails, Excel | Users whose bank gives a CSV or email, not a PDF, can still add their data | Indirect (owner, 29 Oct: "allow CSVs and other formats if feasible") | The upload box takes PDFs and text files. Readers for CSV, JSON and email exist in the engine but run only on the server for the sample family. Excel (.xls/.xlsx) has no reader yet | Each format, on the phone: (1) passes the same checks as PDFs (totals or balance walk reconcile, or it is shown and not saved); (2) no slower: reading a typical month stays under about 2 s on a mid-range Android phone (a bar to confirm when measured); (3) no AI fallback for unknown formats on the phone path: that would send document text to a server |
| Automatic SMS reading (Android app, Expo, docs/18) | No manual paste: transactions arrive by themselves | Indirect (Jar, Bachatt and others read SMS) | A web app can't read SMS. Needs a native app, Play Store SMS-permission review and a privacy review | The habit loop needs daily data and a native app is planned (pasting SMS was removed, D-079) |
| Account Aggregator | One consented link instead of uploads | Indirect (the "coming soon" CTA records intent, D-005) | Needs an AA partner (FIU onboarding) and puts data on a server | Intent counts from the event store justify a partner conversation |
| Card statements from more banks | Users of other cards can upload | None yet; the event store will show it | Savings statements from any bank are read when they prove themselves (D-151). Cards print no running balance to check against, so each needs its own reader, about half a day; HDFC, ICICI and Axis cards are read today | The event store shows which unsupported cards people actually try |

## Reading credit reports, insurance policies and loan papers
Added 29 Dec 2026 at the owner's request, when the sample family was changed to show only what a real user can get. The order is a suggestion, not a decision.

**The problem.** On a user's own data, Munim can't say what a loan still costs, what the credit score is, or whether the family is covered. Credit says these are coming soon, and two of the five money-path steps say "Not checked yet".

**Evidence:** none yet from users. The first-time saver may hold none of these papers. `credit_notify_tapped` counts people who ask for the credit report.

**Suggested order**

| | Paper | What it would add | Why this place |
|---|---|---|---|
| 1 | Credit report | Every loan and card in one list, balances, score, late payments, recent applications | One file covers all loans. Each credit bureau must give a free full report once a calendar year ([RBI](https://rbi.org.in/Scripts/NotificationUser.aspx?Id=10590)) |
| 2 | Insurance policies: term, health, endowment | Cover, premium, renewal date, waiting periods; the insurance step | Nothing else shows cover. Bank statements show only the premium |
| 3 | Loan papers | Interest rate, months left, cost of closing early | One file per loan, and only for people who have one |

**All three must**
1. Be read on the phone. The file is never uploaded and never kept, and a password is used once.
2. Keep only the fields the screens use. Never keep PAN, date of birth, address, phone or full account numbers.
3. Prove themselves. These papers have no running balance, so each needs its own check (below). One that fails is shown and not saved.
4. Never guess. A missing field says "Not checked yet". No AI fallback on the phone path.
5. Show the paper's date, because scores and balances go stale.
6. Be deletable one by one, and leave nothing behind when the last one goes.
7. Update the upload screen's list of what is read and sent (D-171) first, because asking about a score or a loan sends those figures to the AI.
8. Have failure reasons that name the paper type and never its contents.
9. Work in English and Hindi, and change the sample family back only for what has shipped.

**Each paper**

| Paper | Must read | Check before saving | Must not do |
|---|---|---|---|
| Credit report | Score and its date, bureau; for each account the type, lender, limit or amount, balance, open or closed, late payments; applications in the last 12 months | The accounts read match the counts and totals the report prints, where it prints them. Accounts already known from statements are matched, never counted twice | Promise a score rise, suggest a lender or card, or call a loan costly without its rate |
| Insurance policy | Kind, insurer, cover, premium and how often, start and renewal dates; for health the members, room limit, co-pay and waiting periods | The user confirms cover, premium and renewal date on one screen. The premium is matched to the bank statement when it is there | Keep or send declared illnesses, name a product, or say "no cover" when no policy was added: ask, because cover from work often has no policy PDF |
| Loan papers | Lender, amount, rate, months, EMI, first EMI date, part-payment and closing charges | The EMI worked out from amount, rate and months agrees with the printed EMI, and with the EMI in the bank statement when it is there | Assume a floating rate is still the one printed |

**What exists, and what it is worth.** `creditFromText`, `loanFromText` and `policyFromText` (`packages/core/src/ingest/parsers.ts`) match the wording of the sample family's made-up papers. They have not been tried on a real one, so the earlier "half a day to wire" covered only the connecting. The size is unknown until one real paper of each kind has been read. Two standard forms may help: the Key Facts Statement for retail loans sanctioned from 1 Oct 2024 ([RBI](https://rbi.org.in/Scripts/NotificationUser.aspx?Id=12663)), and the insurance Customer Information Sheet, in use from 1 Jan 2024 ([Business Standard](https://www.business-standard.com/finance/insurance/insurers-to-provide-details-of-basic-features-to-customers-from-jan-1-2024-123103000712_1.html)).

**Comes back when**, for each paper: savers ask for it (taps on the Credit tab, a failed upload, or a session), and one real example is in hand to test on the owner's own machine, never in this repo.

## Sorting spending (D-078 follow-ups)
| Item | User need it serves | Evidence | Why parked | Comes back when |
|---|---|---|---|---|
| One "who is this?" card for the biggest unknown payee | Turns "Paid to people" into rent, maid, a friend, family, in one optional tap that sorts every past and future payment to them | Direct: owner's SBI statements, 29 Oct (Paid to people is still a large part of the money out after D-078) | Needs saved user fixes that the engine applies (today a fix in All transactions lives only on that screen) | Usage shows people open Spends; or the next build after the first external share |
| Make the category fix in All transactions real | A correction should stick, change every total and make a rule | Direct: it resets on reload and changes no total (found 29 Oct) | Same piece of work as the card above | With the card above |
| Shared directory of shop UPI handles | A shop one user sorted is sorted for everyone | None yet | Needs a server and consent; handles of small shops can be personal numbers | The server database starts (Platform below) |
| ~~Account-holder name match for self transfers~~ | Built 29 Dec (D-188): the full name as the statement prints it, or a UPI ID already proven yours. A name the bank cuts short is not matched | | | |

## Portfolio X-ray (owner, 2 Nov: "it should tell about fund overlap and any other analysis available from such reports")
| Item | User need it serves | Evidence | Why parked | Comes back when |
|---|---|---|---|---|
| ~~Real fund overlap (shared stocks between your funds)~~ | Built 29 Dec (D-184); refreshed each month by a workflow (D-185) | | | |
| ~~Same-category duplication~~ | Built 3 Nov (D-088) | | | |
| Nominee missing, one scheme spread over several folios, small dormant holdings | Paperwork that bites later (claims, consolidation) | Owner's ask; the CAS prints these | About 1–2 h each | Next X-ray change |
| ~~Nifty 50 comparison chart on your own data~~ (built 24 Dec from the CAS's own prices, D-156; each fund's daily prices stay parked) | See if your investments beat the market | Direct (owner asked) | Needs each held fund's NAV history on the phone; only the benchmark series exists server-side | Per-fund NAV history is fetched and tested end to end |
| ~~Where the 5-step journey lives (D-110)~~ | Decided 23 Dec: on Invest (D-130) | | | |
| ~~The 5 steps on your own data~~ | Built 24 Dec (D-156). Costly debt and insurance say "Not checked yet" until the papers above can be read | | | |

## Channels
| Item | User need it serves | Evidence | Why parked | Comes back when |
|---|---|---|---|---|
| Phone calls and WhatsApp on the same agent | Reach users who prefer calls or chat to an app | Indirect (Saathi runs outbound call campaigns) | Answering on a server breaks D-036. WhatsApp's business terms (from Jan 2026, per earlier research; verify) restrict AI-first bots. Telephony cost | Server-side data with consent exists (below) and a partner wants the channel |

## Platform
| Item | User need it serves | Evidence | Why parked | Comes back when |
|---|---|---|---|---|
| Sign-in, server database, family accounts | Data survives a phone change; a parent's portfolio managed by a child | Indirect (family proxy segment, docs/13) | The owner's call: Phase 2, start only when he says (28 Oct). D-OPEN-6 is undecided | The owner starts Phase 2 |
| Supabase ↔ GitHub schema deploys | Schema changes apply themselves | None yet (three migrations so far) | Few changes; the migration filename doesn't fit the auto-deploy naming | The server database above starts changing often |

## Voice speed (latency sprint, D-073)
Measured 29 Oct: Munim takes 12.6–15.3 s from end of speech to first sound; Saathi takes 7.0–7.6 s.

| Item | User need it serves | Evidence | Why parked | Comes back when |
|---|---|---|---|---|
| ~~Prompt caching~~ | Built: the instructions and the conversation so far are cached (`cachedSystem` in `apps/munim/lib/agent/claude.ts`) | | | |
| ~~One-call answers~~ | Built 8 Nov as prefetch (D-095), on for everyone since 15 Nov | | | |
| Faster model for voice turns (tried, not used) | Cut 1–3 s | Direct: Haiku 4.5 saved about 1 s but failed the grounded and advice gates, 65/86 against 83/86 (D-105, 15 Nov) | Quality; each try needs the paid live eval | A newer fast model is worth testing |
| ~~Streaming speech-to-text and text-to-speech~~ | Built (D-100, D-131), on a small server outside Vercel (`services/voice`) | | | |
| Shorter spoken answers (disclaimer on screen only) | Less to listen to | Direct: the Saathi comparison (tone) | Compliance review needed | With the latency work above |

## Answer quality and safety follow-ups
| Item | User need it serves | Evidence | Why parked | Comes back when |
|---|---|---|---|---|
| Weekly test-set refresh from real 👎 answers | Evals that track what real users hit | Waits on data (the event store went live 29 Oct) | No real users yet | 20+ real answers with feedback |
| AI check: "top up a held fund" recall | Catch "put the bonus into your ELSS" phrasings | Direct: missed 3/3 held-out cases (29 Oct) | Passes its gates; the word patterns and Claude's own rules also apply | Next prompt change to the AI check |
| Unknown insurer's plan with no cover words | Catch a product pick from memory | Direct (reviewer finding) | The AI check, live in production, is the layer for it | An eval or live answer shows one getting through |
| Grow the held-out guard sets to about 60 sentences | Gates that aren't same-author and small | Direct (reviewer caveat) | Freeze; 39 sentences today | Before the next AI check change |
| Score every real voice turn automatically (owner, 15 Nov: parked for phase 2) | Munim's evals run on fixed questions; real conversations fail in ways those don't cover. An AI judge scores each logged turn (redacted, as the log already is) on the dimensions voice-agent eval tools use (Tuner's library, seen 15 Nov): routed / missed intent, grounded (amount accuracy, tool response mismatch), honest (answer with no tool), advice (prohibited content, role adherence), injection and manipulation resistance, plus the gaps today's evals don't score: tool arguments, dead air and turn-taking (from the log's timings, barge stats and status lines, D-104), conciseness, repetition, politeness, and emergencies (fraud on UPI, a missed EMI, job loss: the right helpline or next step). Failures show on /owner and become new eval cases | Direct, small: the owner's own turns (D-089) show slow and missed-interrupt turns the fixed set never caught (D-100); no real users yet | Freeze (D-074); only the owner's turns exist, so the fixed evals still cover more | Real users' consented turns are flowing, or the owner's log passes about 100 turns. Cost: about a day, plus an AI call per turn (small; measure before switching on); privacy: only redacted text, only for logs that already exist, never anyone who didn't opt in |

## Product features already marked phase 2
| Item | User need it serves | Evidence | Why parked | Comes back when |
|---|---|---|---|---|
| Heads-up spending alerts (D-039) | Warn before overspending | None yet | Was replaced by "save what you skip", which has since been removed (D-183), so nothing covers it now | Usage shows Spends is opened weekly |
| FIRE calculator, family (coming-soon buttons, D-063). ~~Goals~~: saved in Ask, shown on Invest (D-121, D-141) | Plan beyond the next step | Intent taps recorded | Coming soon by design | Intent counts justify one of them |
| Variable check-in card pool; streak rules | Keep the daily check-in fresh | None yet | Deferred 19 Oct | Retention data from the habit loop |
| ~~Credit tab~~ | Built 8 Nov (D-094): what you owe, due next, cards, loans, EMIs seen, score when a report exists. Reading the papers is the section below | | | |
| Real autopay rail (docs/37) | Daily saving actually happens | Indirect | Needs a partner, an RBI e-mandate and a destination product | A partner (Bachatt-like) exists |
