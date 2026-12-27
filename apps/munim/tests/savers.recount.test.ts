// Free: counts repeated reminder offers in a saved results file, to compare before and after (D-178).
//   EVAL_RECOUNT=path/to/savers.json npx vitest run tests/savers.recount.test.ts
import { it } from 'vitest';
import fs from 'node:fs';
import { reminderCount, type Chat } from '../evals/savers/chat';

const files = (process.env.EVAL_RECOUNT ?? '').split(',').filter(Boolean);
it.skipIf(!files.length)('repeated reminder offers', () => {
  for (const f of files) {
    const chats = (JSON.parse(fs.readFileSync(f, 'utf8')) as { results: Chat[] }).results;
    console.log(f, JSON.stringify(reminderCount(chats)));
    for (const t of [...new Set(chats.map((c) => c.task))]) { const r = reminderCount(chats.filter((c) => c.task === t)); console.log(`  ${t}: ${r.again} of ${r.replies} replies, in ${r.inChats} of ${r.chats} chats`); }
  }
});
