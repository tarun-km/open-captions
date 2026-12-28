import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SpeakerGuesser, distance, voicePrint } from '../src/speakers.js';
import { AudioHistory } from '../src/audio-history.js';

const RATE = 16000;

// A buzz at the given pitch through one resonance: a crude vowel.
function voice(pitch, formant, seconds = 1.5) {
  const out = new Float32Array(RATE * seconds);
  let y1 = 0; let y2 = 0;
  const r = 0.96;
  for (let i = 0; i < out.length; i++) {
    const pulse = i % Math.round(RATE / pitch) === 0 ? 1 : 0;
    const y = pulse + 2 * r * Math.cos((2 * Math.PI * formant) / RATE) * y1 - r * r * y2;
    y2 = y1; y1 = y;
    out[i] = y * 0.2;
  }
  return out;
}

test('a voice print separates two voices and matches the same voice', () => {
  const a = voicePrint(voice(110, 600), RATE);
  const again = voicePrint(voice(113, 610), RATE);
  const b = voicePrint(voice(220, 1100), RATE);
  assert.ok(distance(a, again) < distance(a, b) / 2);
});

test('silence and very short sounds give no print', () => {
  assert.equal(voicePrint(new Float32Array(RATE), RATE), null);
  assert.equal(voicePrint(voice(110, 600, 0.2), RATE), null);
  assert.equal(voicePrint(new Float32Array(0), RATE), null);
});

test('the guesser alternates between two people and keeps short lines with the last one', () => {
  const g = new SpeakerGuesser({ maxSpeakers: 2 });
  const a = voice(110, 600); const b = voice(220, 1100);
  assert.deepEqual([a, b, a, new Float32Array(100), b].map((x) => g.guess(x, RATE)), ['voice-1', 'voice-2', 'voice-1', 'voice-1', 'voice-2']);
});

test('the guesser never makes more people than allowed', () => {
  const g = new SpeakerGuesser({ maxSpeakers: 2, threshold: 1 });
  const ids = [[0, 0], [9, 9], [30, 30], [60, 0]].map((p) => g.guessPrint(p));
  assert.equal(new Set(ids).size, 2);
});

test('a correction teaches the guesser a new voice', () => {
  const g = new SpeakerGuesser({ maxSpeakers: 2, threshold: 100 });
  assert.equal(g.guessPrint([0, 0]), 'voice-1');
  assert.equal(g.guessPrint([9, 9]), 'voice-1');
  g.correct([9, 9], 'person-2');
  assert.equal(g.guessPrint([9, 8]), 'person-2');
});

test('audio history cuts by time across blocks and forgets old audio', () => {
  const h = new AudioHistory(10, 2);
  for (let b = 0; b < 5; b++) h.push(Float32Array.from({ length: 10 }, (_, i) => b * 10 + i));
  assert.deepEqual([...h.slice(3.8, 4.2)], [38, 39, 40, 41]);
  assert.deepEqual([...h.slice(0, 1)], []);
  assert.equal(h.slice(4.5, 99).length, 5);
});
