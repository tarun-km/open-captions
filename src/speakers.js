// Guesses who is speaking from the sound of the voice, on the device.
//
// Each caption line gets a small "voice print": the average spectral shape
// (MFCC) and the pitch of its voiced parts. Lines with similar prints get the
// same speaker. This is a simple method, not a trained speaker model: it is a
// guess, and the app always lets the reader correct it.

const FRAME = 0.025;
const HOP = 0.01;
const MELS = 24;
const COEFFS = 12;

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j]] = [re[j], re[i]];
  }
  for (let len = 2; len <= n; len <<= 1) {
    const angle = (-2 * Math.PI) / len;
    for (let k = 0; k < len / 2; k++) {
      const cos = Math.cos(angle * k);
      const sin = Math.sin(angle * k);
      for (let a = k; a < n; a += len) {
        const b = a + len / 2;
        const x = re[b] * cos - im[b] * sin;
        const y = re[b] * sin + im[b] * cos;
        re[b] = re[a] - x; im[b] = im[a] - y;
        re[a] += x; im[a] += y;
      }
    }
  }
}

function melBands(size, sampleRate) {
  const mel = (f) => 1127 * Math.log(1 + f / 700);
  const hz = (m) => 700 * (Math.exp(m / 1127) - 1);
  const top = mel(Math.min(sampleRate / 2, 7600));
  const low = mel(100);
  const edges = Array.from({ length: MELS + 2 }, (_, i) => (hz(low + ((top - low) * i) / (MELS + 1)) * size) / sampleRate);
  return Array.from({ length: MELS }, (_, b) => {
    const [a, c, z] = edges.slice(b, b + 3);
    const bins = [];
    for (let k = Math.ceil(a); k < z; k++) bins.push([k, k < c ? (k - a) / (c - a) : (z - k) / (z - c)]);
    return bins;
  });
}

function pitch(samples, at, sampleRate) {
  const size = Math.round(0.04 * sampleRate);
  if (at + size > samples.length) return 0;
  const minLag = Math.floor(sampleRate / 350);
  const maxLag = Math.floor(sampleRate / 70);
  let best = 0;
  let bestLag = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let dot = 0; let a = 0; let b = 0;
    for (let i = at; i < at + size - lag; i++) {
      dot += samples[i] * samples[i + lag];
      a += samples[i] ** 2;
      b += samples[i + lag] ** 2;
    }
    const r = dot / Math.sqrt(a * b + 1e-12);
    // Slightly prefer short lags, so the pitch is not read an octave too low.
    if (r > best + 0.02) { best = r; bestLag = lag; }
  }
  return best > 0.6 ? sampleRate / bestLag : 0;
}

// Returns an array of numbers, or null when there is too little speech.
export function voicePrint(samples, sampleRate) {
  const size = Math.round(FRAME * sampleRate);
  const hop = Math.round(HOP * sampleRate);
  const n = 2 ** Math.ceil(Math.log2(size));
  const bands = melBands(n, sampleRate);

  const starts = [];
  for (let at = 0; at + size <= samples.length; at += hop) {
    let energy = 0;
    for (let i = at; i < at + size; i++) energy += samples[i] ** 2;
    starts.push({ at, energy });
  }
  const loudest = Math.max(0, ...starts.map((s) => s.energy));
  const speech = starts.filter((s) => s.energy > loudest * 0.02);
  if (loudest < 1e-4 || speech.length < 40) return null;

  const sum = new Float64Array(COEFFS);
  const pitches = [];
  speech.forEach(({ at }, index) => {
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    for (let i = 0; i < size; i++) {
      const emphasised = samples[at + i] - 0.97 * (i ? samples[at + i - 1] : 0);
      re[i] = emphasised * (0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (size - 1)));
    }
    fft(re, im);
    const logs = bands.map((bins) => Math.log(bins.reduce((t, [k, w]) => t + w * (re[k] ** 2 + im[k] ** 2), 1e-10)));
    for (let c = 0; c < COEFFS; c++) {
      let t = 0;
      for (let b = 0; b < MELS; b++) t += logs[b] * Math.cos((Math.PI * (c + 1) * (b + 0.5)) / MELS);
      sum[c] += t * Math.sqrt(2 / MELS);
    }
    if (index % 4 === 0) {
      const f0 = pitch(samples, at, sampleRate);
      if (f0) pitches.push(f0);
    }
  });

  pitches.sort((a, b) => a - b);
  const median = pitches.length ? pitches[pitches.length >> 1] : 160;
  return [...sum].map((v) => v / speech.length).concat(12 * Math.log2(median / 160) * PITCH_WEIGHT);
}

const PITCH_WEIGHT = 0.6;
// Tuned on real Hindi and Hinglish clips; see docs/mvp/04-measurements.md.
const NEW_SPEAKER_DISTANCE = 3.5;

export function distance(a, b) {
  return Math.sqrt(a.reduce((t, v, i) => t + (v - b[i]) ** 2, 0));
}

export class SpeakerGuesser {
  #max;
  #threshold;
  #voices = []; // { id, print, count }
  #last = null;

  constructor({ maxSpeakers = 2, threshold = NEW_SPEAKER_DISTANCE } = {}) {
    this.#max = maxSpeakers;
    this.#threshold = threshold;
  }

  // Returns a speaker id for this stretch of speech. Very short lines ("haan")
  // carry too little voice to judge, so they stay with the last speaker.
  guess(samples, sampleRate) {
    return this.guessPrint(voicePrint(samples, sampleRate));
  }

  guessPrint(print) {
    if (!print) return this.#last;
    let nearest = null;
    let gap = Infinity;
    for (const voice of this.#voices) {
      const d = distance(voice.print, print);
      if (d < gap) { gap = d; nearest = voice; }
    }
    if (!nearest || (gap > this.#threshold && this.#voices.length < this.#max)) {
      nearest = { id: `voice-${this.#voices.length + 1}`, print, count: 1 };
      this.#voices.push(nearest);
    } else {
      this.#learn(nearest, print);
    }
    this.#last = nearest.id;
    return nearest.id;
  }

  // The reader said this line belongs to someone else: learn from it.
  correct(print, speakerId) {
    if (!print) return;
    const voice = this.#voices.find((v) => v.id === speakerId);
    if (voice) this.#learn(voice, print, 3);
    else this.#voices.push({ id: speakerId, print, count: 3 });
  }

  #learn(voice, print, weight = 1) {
    voice.count += weight;
    const rate = weight / Math.min(voice.count, 12);
    voice.print = voice.print.map((v, i) => v + (print[i] - v) * rate);
  }
}
