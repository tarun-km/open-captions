// Measures caption accuracy on public Hindi and Hinglish clips, in Chrome.
//   npm run evaluate            (needs npm run setup, Chrome, and internet once)
//
// Clips, from addyo07/noisy-hinglish-asr on Hugging Face:
// - the first 90 of `hinglish_clean` (MUCS spoken tutorials). Many transcripts
//   in this set do not line up with their audio, so its error rate reads high.
// - the first 30 of `read_hi` (FLEURS, read Hindi), with reliable transcripts.
// They are kept in vendor/eval and are not part of this repository.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { startServer } from './serve.mjs';
import { SpeakerGuesser, voicePrint } from '../src/speakers.js';
import { foldedTokens, tokens, wordErrors } from '../src/wer.js';

const CACHE = new URL('../vendor/eval/', import.meta.url);
const SOURCE = 'https://datasets-server.huggingface.co/rows?dataset=addyo07/noisy-hinglish-asr&config=golden_v1';

async function clips() {
  await mkdir(CACHE, { recursive: true });
  const pages = await Promise.all([['hinglish_clean', 0], ['hinglish_clean', 30], ['hinglish_clean', 60], ['read_hi', 0]].map(async ([split, offset]) => {
    const file = new URL(`${split}-${offset}.json`, CACHE);
    try {
      return JSON.parse(await readFile(file, 'utf8'));
    } catch {
      const res = await fetch(`${SOURCE}&split=${split}&offset=${offset}&length=30`);
      if (!res.ok) throw new Error(`test clips: ${res.status}`);
      const page = { split, ...(await res.json()) };
      await writeFile(file, JSON.stringify(page));
      return page;
    }
  }));
  return pages.flatMap((p) => p.rows.map(({ row }) => ({ mixed: p.split !== 'read_hi', wav: row.audio.bytes, said: row.transcription, person: row.speaker_id })));
}

// Runs in the page.
async function recognise(clipsInPage) {
  const { VoskStream, loadModel } = await import('/src/vosk-engine.js');
  const model = await loadModel();
  const out = [];
  for (const { wav } of clipsInPage) {
    const bytes = Uint8Array.from(atob(wav), (c) => c.charCodeAt(0));
    const audio = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(bytes.buffer);
    const samples = audio.getChannelData(0);
    const words = [];
    const began = performance.now();
    const stream = new VoskStream(model, 16000, (r) => r.final && words.push(...r.words));
    for (let at = 0; at < samples.length; at += 2048) stream.push(samples.slice(at, at + 2048));
    await stream.finish();
    out.push({ words, seconds: audio.duration, took: (performance.now() - began) / 1000 });
  }
  return out;
}

const all = await clips();
const server = await startServer(8097);
const browser = await chromium.launch({ channel: 'chrome' });
const TABS = 4;
const perTab = (await Promise.all(Array.from({ length: TABS }, async (_, n) => {
  const page = await (await browser.newContext()).newPage();
  await page.goto('http://localhost:8097/app/');
  return page.evaluate(recognise, all.filter((_, i) => i % TABS === n));
})));
const results = all.map((_, i) => perTab[i % TABS][Math.floor(i / TABS)]);
await browser.close();
server.close();

const percent = (a, b) => `${((100 * a) / b).toFixed(1)}%`;
function wer(split, pick) {
  let errors = 0; let count = 0;
  all.forEach((clip, i) => {
    if (!pick(clip)) return;
    const said = split(clip.said);
    errors += wordErrors(said, split(results[i].words.map((w) => w.word).join(' ')));
    count += said.length;
  });
  return `${percent(errors, count)} of ${count} words`;
}
console.log(`Clips: ${all.length}, ${Math.round(results.reduce((t, r) => t + r.seconds, 0))} s of speech`);
for (const [name, pick] of [['Hinglish tutorials', (c) => c.mixed], ['Read Hindi', (c) => !c.mixed]]) {
  console.log(`${name}: word error rate ${wer(foldedTokens, pick)} (exact spelling: ${wer(tokens, pick)})`);
}

// Does the dotted underline point at real mistakes?
let marked = 0; let markedWrong = 0; let plain = 0; let plainWrong = 0;
all.forEach((clip, i) => {
  const said = new Set(foldedTokens(clip.said));
  for (const w of results[i].words) {
    const wrong = !foldedTokens(w.word).every((x) => said.has(x));
    if (w.conf < 0.6) { marked += 1; markedWrong += wrong; } else { plain += 1; plainWrong += wrong; }
  }
});
console.log(`Underlined words that were wrong:       ${percent(markedWrong, marked)} of ${marked}`);
console.log(`Other words that were wrong:            ${percent(plainWrong, plain)} of ${plain}`);

// Speaker guess: every pair of people with 3 or more clips, taking turns.
const people = {};
all.filter((c) => c.mixed).forEach(({ wav, person }) => {
  const b = Buffer.from(wav, 'base64');
  const at = b.indexOf('data') + 8;
  const samples = Float32Array.from({ length: (b.length - at) >> 1 }, (_, i) => b.readInt16LE(at + 2 * i) / 32768);
  const print = voicePrint(samples, 16000);
  if (print) (people[person] ??= []).push(print);
});
const groups = Object.values(people).filter((p) => p.length >= 3).map((p) => p.slice(0, 6));
let right = 0; let lines = 0;
groups.forEach((a, i) => groups.slice(0, i).forEach((b) => {
  const guesser = new SpeakerGuesser({ maxSpeakers: 2 });
  const got = [];
  for (let k = 0; k < 6; k++) [a, b].forEach((p, who) => p[k] && got.push([who, guesser.guessPrint(p[k])]));
  const same = got.filter(([who, id]) => (who === 0) === (id === 'voice-1')).length;
  right += Math.max(same, got.length - same);
  lines += got.length;
}));
console.log(`Speaker guess right, two people:        ${percent(right, lines)} of ${lines} lines (${groups.length} people, all pairs)`);
const slow = results.map((r) => r.took / r.seconds).sort((x, y) => x - y);
console.log(`Time to decode 1 s of speech:           ${slow[slow.length >> 1].toFixed(2)} s on this computer, ${TABS} at once`);
