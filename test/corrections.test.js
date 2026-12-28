import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CaptionSession, Glossary, lineText } from '../src/caption-session.js';
import { toPlainText } from '../src/export.js';
import { PACKS } from '../src/packs.js';

const heard = (text, conf = 1) => text.split(' ').map((word) => ({ word, conf }));

test('glossary works on recogniser words: phrases, spelling variants, confidence', () => {
  const g = new Glossary({ 'कार्बन डाइऑक्साइड': 'carbon dioxide', अकाउंट: 'A/C' });
  const out = g.applyWords([...heard('कार्बन डाइऑक्साइड'), ...heard('अकाऊंट'), ...heard('गैस', 0.3)]);
  assert.deepEqual(out.map((w) => w.word), ['carbon dioxide', 'A/C', 'गैस']);
  assert.equal(out[0].heard, 'कार्बन डाइऑक्साइड');
  assert.equal(out[2].conf, 0.3);
});

test('fixing a word keeps what was heard and clears the doubt', () => {
  const s = new CaptionSession();
  const line = s.push({ text: '', words: [...heard('एक्सचेंज', 0.4), ...heard('द्वारा')], final: true });
  s.fixWord(line.id, 0, 'Xfig');
  assert.equal(line.text, 'Xfig द्वारा');
  assert.deepEqual(line.words[0], { word: 'Xfig', heard: 'एक्सचेंज', conf: 1 });
  assert.equal(s.fixWord(line.id, 9, 'x'), null);
  assert.equal(s.fixWord(line.id, 0, '  '), null);
});

test('renaming a person changes all their lines; moving a line changes one', () => {
  const s = new CaptionSession();
  const a = s.push({ text: 'x', speaker: 'v1', final: true });
  const b = s.push({ text: 'y', speaker: 'v1', final: true });
  s.renameSpeaker('v1', 'Asha');
  assert.deepEqual([a.speaker.name, b.speaker.name], ['Asha', 'Asha']);
  s.assignSpeaker(b.id, 'v2');
  assert.deepEqual([a.speaker.name, b.speaker.name], ['Asha', 'Speaker 2']);
  s.renameSpeaker('v1', '   ');
  assert.equal(a.speaker.name, 'Asha');
});

test('export follows the chosen script', () => {
  const s = new CaptionSession();
  const line = s.push({ text: '', words: heard('मीटिंग है'), final: true });
  assert.equal(lineText(line, 'roman'), 'meeting hai');
  assert.equal(toPlainText([line], 'mixed'), 'meeting है\n');
});

test('packs have no empty entries', () => {
  for (const pack of Object.values(PACKS)) {
    for (const [from, to] of Object.entries(pack)) assert.ok(from.trim() && to.trim());
  }
});
