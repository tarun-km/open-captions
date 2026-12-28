import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeWord } from '../src/script.js';
import { foldKey, toEnglish } from '../src/loanwords.js';
import { foldedTokens, tokens, wordErrors } from '../src/wer.js';

const line = (text, mode) => text.split(' ').map((w) => writeWord(w, mode)).join(' ');

test('mixed mode writes English words in English and keeps Hindi', () => {
  assert.equal(line('मीटिंग में प्रोजेक्ट की रिपोर्ट सेव करना है', 'mixed'), 'meeting में project की report save करना है');
});

test('roman mode writes everything in English letters', () => {
  assert.equal(line('अब हम देखेंगे कि मीटिंग में क्या करना है', 'roman'), 'ab ham dekhenge ki meeting mein kya karna hai');
  assert.equal(line('पढ़ना लड़का ज़रूरत पानी', 'roman'), 'parhna larka zaroorat paani');
  assert.doesNotMatch(line('संस्थापित क्रमबद्ध ज्ञान ऋषि १२', 'roman'), /[\u0900-\u097F]/);
});

test('devanagari mode and words already in English are left alone', () => {
  assert.equal(writeWord('मीटिंग', 'devanagari'), 'मीटिंग');
  assert.equal(writeWord('Sakina', 'roman'), 'Sakina');
});

test('spelling variants of a loanword are the same word', () => {
  assert.equal(toEnglish('अकाऊंट'), 'account');
  assert.equal(foldKey('कम्प्यूटर'), foldKey('कंप्यूटर'));
  assert.equal(foldKey('डाॅक्टर'.normalize()), foldKey('डाॅक्टर'));
});

test('everyday Hindi words are not turned into English', () => {
  for (const word of ['मेल', 'बस', 'पास', 'कि', 'की', 'है', 'पर', 'सही', 'लोग', 'काम', 'बात']) assert.equal(toEnglish(word), null, word);
});

test('word error rate counts insertions, deletions and changes', () => {
  assert.equal(wordErrors(['a', 'b', 'c'], ['a', 'x', 'c']), 1);
  assert.equal(wordErrors(['a', 'b'], []), 2);
  assert.equal(wordErrors([], ['a']), 1);
  assert.equal(wordErrors(tokens('ab, cd.'), tokens('ab cd')), 0);
  assert.equal(wordErrors(foldedTokens('send पर क्लिक'), foldedTokens('सेंड पर click')), 0);
});
