// Saves transcripts, words and settings on this device only.
// `storage` is anything with getItem / setItem / removeItem (localStorage).

const KEYS = { transcripts: 'bolo.transcripts', glossary: 'bolo.glossary', settings: 'bolo.settings', seeded: 'bolo.seeded' };

export const DEFAULT_SETTINGS = Object.freeze({
  language: 'en', // app language: 'en' | 'hi'
  script: 'mixed', // see script.js
  textSize: 34, // caption size in px
  theme: 'dark', // 'dark' | 'bright'
  people: 2, // 1 turns speaker labels off
  keepTranscripts: true,
});

export const TEXT_SIZES = Object.freeze([22, 28, 34, 42, 52, 64]);

export class Store {
  #storage;

  constructor(storage) {
    this.#storage = storage;
  }

  #read(key, fallback) {
    try {
      return JSON.parse(this.#storage.getItem(key)) ?? fallback;
    } catch {
      return fallback;
    }
  }

  #write(key, value) {
    this.#storage.setItem(key, JSON.stringify(value));
  }

  get settings() {
    return { ...DEFAULT_SETTINGS, ...this.#read(KEYS.settings, {}) };
  }

  updateSettings(changes) {
    this.#write(KEYS.settings, { ...this.settings, ...changes });
    return this.settings;
  }

  // Newest first.
  get transcripts() {
    return this.#read(KEYS.transcripts, []).sort((a, b) => b.createdAt - a.createdAt);
  }

  // Throws when the device is out of space, so the app can say so.
  saveTranscript(transcript) {
    const others = this.#read(KEYS.transcripts, []).filter((t) => t.id !== transcript.id);
    this.#write(KEYS.transcripts, [...others, transcript]);
  }

  deleteTranscript(id) {
    this.#write(KEYS.transcripts, this.#read(KEYS.transcripts, []).filter((t) => t.id !== id));
  }

  // { heard: written }
  get glossary() {
    return this.#read(KEYS.glossary, {});
  }

  addWord(heard, written) {
    this.#write(KEYS.glossary, { ...this.glossary, [heard.trim()]: written.trim() });
  }

  deleteWord(heard) {
    const { [heard]: _, ...rest } = this.glossary;
    this.#write(KEYS.glossary, rest);
  }

  // Adds the sample data once, on first use.
  seed({ transcripts, glossary }) {
    if (this.#read(KEYS.seeded, false)) return;
    for (const t of transcripts) this.saveTranscript(t);
    for (const [heard, written] of Object.entries(glossary)) this.addWord(heard, written);
    this.#write(KEYS.seeded, true);
  }

  deleteEverything() {
    this.#storage.removeItem(KEYS.transcripts);
    this.#storage.removeItem(KEYS.glossary);
  }
}
