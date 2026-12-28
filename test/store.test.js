import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, Store } from '../src/store.js';

function memory(initial = {}) {
  const data = new Map(Object.entries(initial));
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) };
}

test('settings start from defaults and keep changes', () => {
  const storage = memory();
  new Store(storage).updateSettings({ textSize: 52 });
  assert.deepEqual(new Store(storage).settings, { ...DEFAULT_SETTINGS, textSize: 52 });
});

test('transcripts are replaced by id, sorted newest first, and deleted', () => {
  const s = new Store(memory());
  s.saveTranscript({ id: 'a', createdAt: 1, lines: [] });
  s.saveTranscript({ id: 'b', createdAt: 2, lines: [] });
  s.saveTranscript({ id: 'a', createdAt: 1, lines: ['x'] });
  assert.deepEqual(s.transcripts.map((t) => [t.id, t.lines.length]), [['b', 0], ['a', 1]]);
  s.deleteTranscript('b');
  assert.deepEqual(s.transcripts.map((t) => t.id), ['a']);
});

test('samples are added once and stay deleted', () => {
  const s = new Store(memory());
  const samples = { transcripts: [{ id: 's', createdAt: 1 }], glossary: { क: 'K' } };
  s.seed(samples);
  s.deleteEverything();
  s.seed(samples);
  assert.equal(s.transcripts.length, 0);
  assert.deepEqual(s.glossary, {});
});

test('words can be added and removed', () => {
  const s = new Store(memory());
  s.addWord(' सकीना ', ' Sakina ');
  assert.deepEqual(s.glossary, { सकीना: 'Sakina' });
  s.deleteWord('सकीना');
  assert.deepEqual(s.glossary, {});
});

test('damaged data does not stop the app; a full device is reported', () => {
  assert.deepEqual(new Store(memory({ 'bolo.settings': '{oops' })).settings, { ...DEFAULT_SETTINGS });
  const full = { ...memory(), setItem() { throw new Error('QuotaExceededError'); } };
  assert.throws(() => new Store(full).saveTranscript({ id: 'a' }));
});
