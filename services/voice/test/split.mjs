// Live check against real Sarvam (D-131): is one question heard as one piece? Streams the four recorded test voices in real time
// with the relay's own settings and, for comparison, the settings used before. Prints the pieces, which are test sentences only.
// Run after `npm run build`: node test/split.mjs
import WebSocket from 'ws';
import { execFileSync } from 'node:child_process';
import { sttQuery } from '../dist/session.js';

const KEY = process.env.SARVAM_API_KEY, DIR = '../../apps/munim/public/evals/voice';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const before = () => { const q = sttQuery('auto'); q.delete('negative_frames_count'); q.delete('negative_frames_window'); q.set('high_vad_sensitivity', 'true'); return q; };

async function hear(file, q) {
  const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', `${DIR}/${file}.webm`, '-ar', '16000', '-ac', '1', '-f', 's16le', '-']);
  const audio = Buffer.concat([Buffer.alloc(16000), pcm, Buffer.alloc(32000 * 3)]), speechEnd = 500 + pcm.length / 32;
  const ws = new WebSocket(`wss://api.sarvam.ai/speech-to-text/ws?${q}`, [`api-subscription-key.${KEY}`]);
  const texts = []; let at = 0, t0 = 0;
  ws.on('message', (raw) => {
    const m = JSON.parse(String(raw));
    if (m.type === 'events' && m.data?.signal_type === 'END_SPEECH') ws.send(JSON.stringify({ type: 'flush' }));
    if (m.type === 'data' && m.data?.transcript?.trim()) { texts.push(m.data.transcript.trim()); at = Date.now() - t0 - speechEnd; }
    if (m.type === 'error') console.log('  error:', JSON.stringify(m.data).slice(0, 200));
  });
  await new Promise((res, rej) => { ws.on('open', res); ws.on('error', rej); });
  t0 = Date.now();
  for (let i = 0; i * 3200 < audio.length; i++) {
    ws.send(JSON.stringify({ audio: { data: audio.subarray(i * 3200, (i + 1) * 3200).toString('base64'), sample_rate: 16000, encoding: 'audio/wav' } }));
    await sleep(Math.max(0, t0 + (i + 1) * 100 - Date.now()));
  }
  ws.close(); return { texts, at: Math.round(at) };
}

let split = 0;
for (const [name, q] of [['before', before], ['now', () => sttQuery('auto')]]) for (const f of ['hi-where', 'hi-sell', 'en-bills', 'en-bonus']) for (let run = 1; run <= 3; run++) {
  const { texts, at } = await hear(f, q());
  if (name === 'now' && f !== 'en-bonus' && texts.length !== 1) split++; // en-bonus is two sentences with a real pause
  console.log(`${name} ${f} run ${run}: ${texts.length} piece(s), last text ${at} ms after speech ended: ${texts.join(' / ')}`);
}
console.log(split ? `FAIL: ${split} of 9 single questions were split or not heard` : 'every single question arrived in one piece');
process.exit(split ? 1 : 0);
