// Word error rate: how many words must be inserted, deleted or changed to turn
// the caption into what was said, divided by the number of words said.

import { writeWord } from './script.js';
import { foldKey } from './loanwords.js';

export function tokens(text) {
  return text.replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
}

// Treats "send" and "सेंड" as the same word, and ignores spelling variants.
export function foldedTokens(text) {
  return tokens(text).map((w) => foldKey(writeWord(w, 'mixed')));
}

export function wordErrors(reference, hypothesis) {
  let row = hypothesis.map((_, i) => i + 1);
  row.unshift(0);
  reference.forEach((ref, i) => {
    const next = [i + 1];
    hypothesis.forEach((hyp, j) => {
      next.push(Math.min(row[j] + (ref === hyp ? 0 : 1), row[j + 1] + 1, next[j] + 1));
    });
    row = next;
  });
  return row.at(-1);
}
