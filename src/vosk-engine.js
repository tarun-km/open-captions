// Offline speech recognition in the browser with Vosk (WebAssembly).
// All audio stays on the device: samples go to a web worker in this page.

const ENGINE_URL = new URL('../vendor/vosk.js', import.meta.url).href;
const MODEL_URL = new URL('../vendor/model-hi.tar.gz', import.meta.url).href;

let modelPromise = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const el = document.createElement('script');
    el.src = src;
    el.onload = resolve;
    el.onerror = () => reject(new Error('engine-missing'));
    document.head.append(el);
  });
}

// Loads the model once; later calls share it. Rejects with 'engine-missing'
// when `npm run setup` has not been run.
export function loadModel() {
  modelPromise ??= (async () => {
    if (!globalThis.Vosk) await loadScript(ENGINE_URL);
    // The engine never answers when the model file is missing, so look first.
    // Offline this request fails, and the engine uses its own stored copy.
    const found = await fetch(MODEL_URL, { method: 'HEAD' }).catch(() => null);
    if (found && !found.ok) throw new Error('engine-missing');
    return globalThis.Vosk.createModel(MODEL_URL, -1);
  })().catch((err) => {
    modelPromise = null;
    throw err instanceof Error ? err : new Error('engine-failed');
  });
  return modelPromise;
}

// Vosk gives words with a confidence from 0 to 1 and times from the start of
// the stream. Turned into the result shape CaptionSession expects.
export function toResult(result) {
  const words = (result.result ?? []).map(({ word, conf, start, end }) => ({ word, conf, start, end }));
  return {
    text: result.text ?? '',
    final: true,
    words,
    start: words[0]?.start ?? null,
    end: words.at(-1)?.end ?? null,
  };
}

// One continuous stretch of audio.
export class VoskStream {
  #recogniser;
  #sampleRate;
  #pending = 0;
  #waiters = [];

  constructor(model, sampleRate, onResult) {
    this.#sampleRate = sampleRate;
    this.#recogniser = new model.KaldiRecognizer(sampleRate);
    this.#recogniser.setWords(true);
    const settle = () => {
      this.#pending -= 1;
      for (const wake of this.#waiters.splice(0)) wake();
    };
    this.#recogniser.on('result', ({ result }) => {
      onResult(toResult(result));
      settle();
    });
    this.#recogniser.on('partialresult', ({ result }) => {
      onResult({ text: result.partial ?? '', final: false });
      settle();
    });
  }

  // Chunks sent but not decoded yet: how far captions are behind.
  get pending() {
    return this.#pending;
  }

  push(samples) {
    this.#pending += 1;
    this.#recogniser.acceptWaveformFloat(samples, this.#sampleRate);
  }

  async drain(max = 0) {
    while (this.#pending > max) await new Promise((r) => this.#waiters.push(r));
  }

  async finish() {
    await this.drain();
    this.#pending += 1;
    this.#recogniser.retrieveFinalResult();
    await this.drain();
    this.#recogniser.remove();
  }
}
