// How caption words are written on screen. The recogniser writes everything in
// Devanagari, including English words. Many people read mixed speech more
// easily with English words in English letters, and some read Hindi only in
// Roman letters.
//
//   'mixed'       अब file को save करें
//   'roman'       ab file ko save karen
//   'devanagari'  अब फाइल को सेव करें

import { toEnglish } from './loanwords.js';

export const SCRIPT_MODES = Object.freeze(['mixed', 'roman', 'devanagari']);

const CONSONANTS = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'n', च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'n',
  ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n', त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm', य: 'y', र: 'r', ल: 'l', ळ: 'l', व: 'v',
  श: 'sh', ष: 'sh', स: 's', ह: 'h',
};
const NUKTA = { क: 'q', ख: 'kh', ग: 'g', ज: 'z', ड: 'r', ढ: 'rh', फ: 'f', य: 'y' };
const VOWELS = {
  अ: 'a', आ: 'aa', इ: 'i', ई: 'ee', उ: 'u', ऊ: 'oo', ऋ: 'ri', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au', ऑ: 'o', ऍ: 'e',
};
const SIGNS = {
  'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'e',
};
const VIRAMA = '\u094D';
const COMMON = { मैं: 'main', में: 'mein', है: 'hai', हैं: 'hain', यह: 'yeh', वह: 'woh', ये: 'ye', वे: 've', नहीं: 'nahin', हाँ: 'haan', हां: 'haan', और: 'aur', क्या: 'kya', कि: 'ki', की: 'ki', भी: 'bhi', जी: 'ji', थी: 'thi', करें: 'karein' };

function romanWord(word) {
  if (COMMON[word]) return COMMON[word];
  const chars = [...word.normalize('NFD')];
  // Units of { c: consonant, v: vowel }; v 'A' is the unwritten vowel.
  const units = [];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (CONSONANTS[ch]) {
      let c = CONSONANTS[ch];
      if (chars[i + 1] === '\u093C') { c = NUKTA[ch] ?? c; i++; }
      let v = 'A';
      if (chars[i + 1] === VIRAMA) { v = ''; i++; } else if (SIGNS[chars[i + 1]]) { v = SIGNS[chars[i + 1]]; i++; }
      units.push({ c, v });
    } else if (VOWELS[ch]) units.push({ c: '', v: VOWELS[ch] });
    else if (ch === '\u0902' || ch === '\u0901') units.push({ c: 'n', v: '', nasal: true });
    else if (/[०-९]/.test(ch)) units.push({ c: String(ch.codePointAt(0) - 0x966), v: '' });
    else if (!/\p{M}/u.test(ch)) units.push({ c: ch, v: '' });
  }
  // The unwritten vowel is silent at the end of a word, and in the middle when
  // it sits between two vowel sounds (करना is "karna").
  const last = units.length - 1;
  if (last > 0 && units[last].v === 'A' && units[last - 1].v !== '') units[last].v = '';
  for (let i = last - 1; i > 0; i--) {
    const next = units[i + 1];
    if (units[i].v === 'A' && units[i - 1].v !== '' && next.c && !next.nasal && next.v !== '') units[i].v = '';
  }
  return units
    .map(({ c, v }, i) => {
      if (v === 'A') return `${c}a`;
      // Long vowels are usually written short at the end of a word: karna, pani.
      if (i === last && i > 0) return c + ({ aa: 'a', ee: 'i', oo: 'u' }[v] ?? v);
      return c + v;
    })
    .join('');
}

export function writeWord(word, mode = 'mixed') {
  if (mode === 'devanagari' || !/[\u0900-\u097F]/.test(word)) return word;
  const english = toEnglish(word);
  if (english) return english;
  return mode === 'roman' ? word.replace(/[\u0900-\u097F]+/g, romanWord) : word;
}
