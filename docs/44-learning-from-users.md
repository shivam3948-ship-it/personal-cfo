# 44 · How Munim learns from people without reading their money

Decided by the owner on 23 Dec 2026 (D-127). These are product rules, not legal advice.

**The rule: record what happened, never what someone typed or owns.**

| | The rule | What the code does (23 Dec 2026) |
|---|---|---|
| Behaviour | Count named steps, such as "opened Ask" or "added a file". No session recordings or heatmaps, because they can capture balances on screen. | Every event and every property it may carry is on a fixed list (`apps/munim/lib/eventNames.ts`). Anything else is dropped on the phone and again on the server. There is no recording or heatmap tool in the app. |
| Failures | Store a fixed reason, never the file. | `upload_failed` holds words from fixed lists, such as "SBI, summary block not found", and a page count (D-124). That includes the bank's name, when it is one Munim reads. A statement that is read records its bank and type and how many rows it had. A crash records that it happened, not its message. |
| Answer quality | Check each answer as it is given and keep only the result. | `answer` keeps whether the figures matched, whether the AI or the rules answered, the wait and the cost. It also keeps the language, the model, whether it was your data or the sample family's, and which of Munim's tools ran (such as the loans summary), which hints at the topic but never says what was asked. `feedback` keeps thumbs up or down and a reason from a fixed list. |
| Safety | No names, amounts or question text. Hide any group too small to stay anonymous. | Usage events carry none of these. Welcome says what is counted before anything is sent, but the app has no switch to turn it off (D-140). "Delete what this phone sent" on the You page deletes that phone's counts and saved questions so far, and counting carries on (D-145). Otherwise they go after 180 days. Browsers that ask not to be tracked send nothing by themselves. The owner's dashboard shows totals. Where it splits people into groups, a group of 1 to 4 shows as "<5". |

## Where question text is kept today
Two places, both outside the usage events:

1. **Questions to the sample family.** The question and answer, and which tools ran with what inputs, are kept for 90 days, so mistakes can be fixed. Patterns that look like account, card, PAN and phone numbers, emails and UPI ids are removed first. A name or an amount someone types there is not, and pattern matching can miss things. The Welcome screen says so. Not kept when the browser asks not to be tracked, or on a phone that turned usage counts off before the switch was removed. "Delete what this phone sent" on the You page deletes them sooner. Questions about your own statements are never kept this way. The owner decided on 23 Dec 2026 to keep this as an exception to the rule until six first-time savers have tried Munim, to see what people really ask.
2. **The owner's own conversations** (D-089), from browsers marked with the owner's key, and no one else's.

## Good to know
- The upload screen lists what is recorded and sent, in plain words (`apps/munim/ui/UploadPrivacy.tsx`, D-171). Change it whenever this page or `lib/eventNames.ts` changes.
- Whole totals, such as new people or people on their own money this week, are shown even when small, and so are counts of answers and uploads. So a small group's size can sometimes be worked out by subtraction. Only the owner sees this page, and it holds no names or ids.
- "Report this problem" is one tap by someone whose browser asks not to be tracked, or who turned usage counts off before the switch was removed. It sends the same fixed words once, under an id made for that report. Because it can't be linked to a phone, "Delete what this phone sent" doesn't cover it. Like all events it is deleted after 180 days.
- Failed uploads are listed one by one for the owner. Each line holds a day, fixed words and a page count. It is one person's upload, so while there are few users the owner may be able to guess whose.
