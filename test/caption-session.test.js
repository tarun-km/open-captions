import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CaptionSession, Glossary, SPEAKER_COLOURS } from '../src/caption-session.js';
import { formatSrtTime, toPlainText, toSrt } from '../src/export.js';
import { ScriptedEngine, runEngine } from '../src/engine.js';

test('partial results replace each other and are not committed', () => {
  const s = new CaptionSession();
  s.push({ text: 'aaj', final: false });
  s.push({ text: 'aaj hum', final: false });
  assert.equal(s.view().partial.text, 'aaj hum');
  assert.equal(s.transcript.length, 0);

  s.push({ text: 'aaj hum padhenge', final: true });
  assert.equal(s.view().partial, null);
  assert.deepEqual(s.transcript.map((l) => l.text), ['aaj hum padhenge']);
});

test('empty final results are dropped and clear the partial line', () => {
  const s = new CaptionSession();
  s.push({ text: 'hello', final: false });
  s.push({ text: '   ', final: true });
  assert.equal(s.view().partial, null);
  assert.equal(s.transcript.length, 0);
});

test('view shows only the last maxLines committed lines', () => {
  const s = new CaptionSession({ maxLines: 2 });
  for (const t of ['one', 'two', 'three']) s.push({ text: t, final: true });
  assert.deepEqual(s.view().lines.map((l) => l.text), ['two', 'three']);
  assert.equal(s.transcript.length, 3);
});

test('glossary replaces whole words only, case-insensitively', () => {
  const g = new Glossary({ mitocondria: 'mitochondria' });
  assert.equal(g.apply('Mitocondria, mitocondria!'), 'mitochondria, mitochondria!');

  const short = new Glossary({ ka: 'KA' });
  assert.equal(short.apply('kaam ka'), 'kaam KA');
});

test('glossary handles Devanagari words with matras', () => {
  const g = new Glossary({ 'पढ़': 'padh' });
  assert.equal(g.apply('पढ़ना और पढ़'), 'पढ़ना और padh');
});

test('glossary treats regex characters in entries literally', () => {
  const g = new Glossary({ 'c++': 'C++' });
  assert.equal(g.apply('i like c++ a lot'), 'i like C++ a lot');
});

test('speakers get names and colours in order of first appearance', () => {
  const s = new CaptionSession();
  const a = s.push({ text: 'x', speaker: 'mic-7', final: true });
  const b = s.push({ text: 'y', speaker: 'mic-2', final: true });
  const a2 = s.push({ text: 'z', speaker: 'mic-7', final: true });
  assert.equal(a.speaker.name, 'Speaker 1');
  assert.equal(b.speaker.name, 'Speaker 2');
  assert.equal(a2.speaker.name, 'Speaker 1');
  assert.equal(a.speaker.colour, SPEAKER_COLOURS[0]);
  assert.equal(b.speaker.colour, SPEAKER_COLOURS[1]);
});

test('lines without a speaker have no speaker label', () => {
  const s = new CaptionSession();
  assert.equal(s.push({ text: 'hi', final: true }).speaker, null);
});

test('push rejects results without text', () => {
  const s = new CaptionSession();
  assert.throws(() => s.push({ final: true }), TypeError);
  assert.throws(() => new CaptionSession({ maxLines: 0 }), RangeError);
});

test('formatSrtTime pads and rounds correctly', () => {
  assert.equal(formatSrtTime(0), '00:00:00,000');
  assert.equal(formatSrtTime(3661.5), '01:01:01,500');
  assert.equal(formatSrtTime(59.9996), '00:01:00,000');
  assert.throws(() => formatSrtTime(-1), RangeError);
});

test('toSrt numbers blocks and skips untimed lines', () => {
  const s = new CaptionSession();
  s.push({ text: 'first', start: 0, end: 1.5, speaker: 'A', final: true });
  s.push({ text: 'no timing', final: true });
  s.push({ text: 'second', start: 2, end: 3, final: true });
  assert.equal(
    toSrt(s.transcript),
    '1\n00:00:00,000 --> 00:00:01,500\nSpeaker 1: first\n\n' +
      '2\n00:00:02,000 --> 00:00:03,000\nsecond\n',
  );
});

test('toPlainText prefixes speaker names', () => {
  const s = new CaptionSession();
  s.push({ text: 'hello', speaker: 'A', final: true });
  s.push({ text: 'hi', final: true });
  assert.equal(toPlainText(s.transcript), 'Speaker 1: hello\nhi\n');
  assert.equal(toPlainText([]), '');
});

test('runEngine feeds a scripted engine through the glossary and returns the transcript', async () => {
  const engine = new ScriptedEngine([
    { text: 'mitocondria', final: false },
    { text: 'Mitocondria is the powerhouse', speaker: 'A', start: 0, end: 2, final: true },
  ]);
  const views = [];
  const session = new CaptionSession({ glossary: new Glossary({ mitocondria: 'mitochondria' }) });
  const transcript = await runEngine(engine, session, (v) => views.push(v));

  assert.equal(views.length, 2);
  assert.equal(views[0].partial.text, 'mitochondria');
  assert.deepEqual(transcript.map((l) => l.text), ['mitochondria is the powerhouse']);
});
