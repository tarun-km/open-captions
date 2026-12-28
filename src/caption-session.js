// Caption session: turns recogniser results into stable, readable caption lines.
//
// A recogniser streams partial results (still changing) and final results
// (committed). Partials replace each other on screen; finals are kept in the
// transcript. Glossary fixes and speaker colours are applied here, so the
// same logic runs whatever speech engine produced the text.

import { foldKey } from './loanwords.js';
import { writeWord } from './script.js';

// Words the recogniser was less sure of than this are marked on screen.
export const UNSURE_BELOW = 0.6;

// Up to 4 speakers get distinct colours (v1 target is 2-4 speakers).
export const SPEAKER_COLOURS = Object.freeze(['#FFD54F', '#4FC3F7', '#A5D6A7', '#F48FB1']);

// A "word character" for matching: letters, combining marks (Devanagari matras
// are marks, not letters), and digits.
const WORD_CHAR = '[\\p{L}\\p{M}\\p{N}]';

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Replaces known misrecognitions with the right term, whole words only.
// Rules are applied in the order the entries were given.
export class Glossary {
  #rules;
  #phrases;

  constructor(entries = {}) {
    this.#phrases = Object.entries(entries)
      .map(([from, to]) => ({ keys: from.trim().split(/\s+/).filter(Boolean).map(foldKey), to: String(to) }))
      .filter(({ keys }) => keys.length > 0)
      .sort((a, b) => b.keys.length - a.keys.length);
    this.#rules = Object.entries(entries)
      .map(([from, to]) => [from.trim(), String(to)])
      .filter(([from]) => from.length > 0)
      .map(([from, to]) => ({
        pattern: new RegExp(`(?<!${WORD_CHAR})${escapeRegExp(from)}(?!${WORD_CHAR})`, 'giu'),
        to,
      }));
  }

  apply(text) {
    let out = text;
    for (const { pattern, to } of this.#rules) {
      out = out.replace(pattern, () => to);
    }
    return out;
  }

  // The same for recogniser words, keeping confidence. Spelling variants
  // match too (अकाऊंट and अकाउंट), and the longest entry wins.
  applyWords(words) {
    const keys = words.map((w) => foldKey(w.word));
    const out = [];
    for (let i = 0; i < words.length;) {
      const hit = this.#phrases.find((p) => p.keys.every((k, n) => k === keys[i + n]));
      if (hit) {
        out.push({ word: hit.to, heard: words.slice(i, i + hit.keys.length).map((w) => w.word).join(' '), conf: 1 });
        i += hit.keys.length;
      } else {
        out.push({ word: words[i].word, conf: words[i].conf ?? 1 });
        i += 1;
      }
    }
    return out;
  }
}

function splitWords(text) {
  return text.split(/\s+/).filter(Boolean).map((word) => ({ word, conf: 1 }));
}

// The line as it should be read, in the chosen script (see script.js).
export function lineText(line, mode = 'devanagari') {
  return line.words.map((w) => writeWord(w.word, mode)).join(' ');
}

// Gives each speaker id a stable name and colour, in order of first appearance.
class SpeakerTable {
  #known = new Map();
  #defaultName;

  constructor(defaultName) {
    this.#defaultName = defaultName;
  }

  // Lines share one object per speaker, so a rename reaches every line.
  label(speakerId) {
    if (speakerId == null) return null;
    if (!this.#known.has(speakerId)) {
      const index = this.#known.size;
      this.#known.set(speakerId, {
        id: speakerId,
        index,
        name: this.#defaultName(index + 1),
        colour: SPEAKER_COLOURS[index % SPEAKER_COLOURS.length],
      });
    }
    return this.#known.get(speakerId);
  }

  get all() {
    return [...this.#known.values()];
  }
}

export class CaptionSession {
  #glossary;
  #maxLines;
  #speakers;
  #nextId = 1;
  #committed = [];
  #partial = null;

  constructor({ glossary = new Glossary(), maxLines = 3, speakerName = (n) => `Speaker ${n}` } = {}) {
    if (!Number.isInteger(maxLines) || maxLines < 1) {
      throw new RangeError('maxLines must be a positive integer');
    }
    this.#glossary = glossary;
    this.#maxLines = maxLines;
    this.#speakers = new SpeakerTable(speakerName);
  }

  set glossary(glossary) {
    this.#glossary = glossary;
  }

  // result: { text, final, words?, lang?, start?, end?, speaker? }
  // Times are in seconds; words are { word, conf } with conf from 0 to 1.
  push(result) {
    if (!result || typeof result.text !== 'string') {
      throw new TypeError('result.text must be a string');
    }
    const words = result.words
      ? this.#glossary.applyWords(result.words)
      : splitWords(this.#glossary.apply(result.text.trim()));
    const text = words.map((w) => w.word).join(' ');
    const line = {
      id: this.#nextId++,
      text,
      words,
      lang: result.lang ?? null,
      start: result.start ?? null,
      end: result.end ?? null,
      speaker: this.#speakers.label(result.speaker ?? null),
    };

    if (result.final) {
      this.#partial = null;
      if (text) this.#committed.push(line);
    } else {
      this.#partial = text ? line : null;
    }
    return line;
  }

  // What the screen should show now: the last few committed lines plus the
  // line still being recognised.
  view() {
    return {
      lines: this.#committed.slice(-this.#maxLines),
      partial: this.#partial,
    };
  }

  get transcript() {
    return [...this.#committed];
  }

  get speakers() {
    return this.#speakers.all;
  }

  renameSpeaker(speakerId, name) {
    const speaker = this.speakers.find((s) => s.id === speakerId);
    if (speaker && name.trim()) speaker.name = name.trim();
  }

  // Corrections from the reader. Each returns the changed line, or null.
  assignSpeaker(lineId, speakerId) {
    const line = this.#find(lineId);
    if (line) line.speaker = this.#speakers.label(speakerId);
    return line;
  }

  fixWord(lineId, index, replacement) {
    const line = this.#find(lineId);
    const old = line?.words[index];
    if (!old || !replacement.trim()) return null;
    line.words[index] = { word: replacement.trim(), heard: old.heard ?? old.word, conf: 1 };
    line.text = line.words.map((w) => w.word).join(' ');
    return line;
  }

  #find(lineId) {
    return this.#committed.find((l) => l.id === lineId) ?? null;
  }
}
