// Caption session: turns recogniser results into stable, readable caption lines.
//
// A recogniser streams partial results (still changing) and final results
// (committed). Partials replace each other on screen; finals are kept in the
// transcript. Glossary fixes and speaker colours are applied here, so the
// same logic runs whatever speech engine produced the text.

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

  constructor(entries = {}) {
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
}

// Gives each speaker id a stable name and colour, in order of first appearance.
class SpeakerTable {
  #index = new Map();

  label(speakerId) {
    if (speakerId == null) return null;
    if (!this.#index.has(speakerId)) this.#index.set(speakerId, this.#index.size);
    const i = this.#index.get(speakerId);
    return {
      id: speakerId,
      name: `Speaker ${i + 1}`,
      colour: SPEAKER_COLOURS[i % SPEAKER_COLOURS.length],
    };
  }
}

export class CaptionSession {
  #glossary;
  #maxLines;
  #speakers = new SpeakerTable();
  #committed = [];
  #partial = null;

  constructor({ glossary = new Glossary(), maxLines = 3 } = {}) {
    if (!Number.isInteger(maxLines) || maxLines < 1) {
      throw new RangeError('maxLines must be a positive integer');
    }
    this.#glossary = glossary;
    this.#maxLines = maxLines;
  }

  // result: { text, final, lang?, start?, end?, speaker? }  (times in seconds)
  push(result) {
    if (!result || typeof result.text !== 'string') {
      throw new TypeError('result.text must be a string');
    }
    const text = this.#glossary.apply(result.text.trim());
    const line = {
      text,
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
}
