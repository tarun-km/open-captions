// Keeps the last stretch of audio so a finished line can be cut out of it to
// hear who was speaking. Older audio is dropped; nothing is written to disk.
export class AudioHistory {
  #sampleRate;
  #limit;
  #blocks = []; // { at, samples }
  #end = 0;

  constructor(sampleRate, seconds = 60) {
    this.#sampleRate = sampleRate;
    this.#limit = seconds * sampleRate;
  }

  push(samples) {
    this.#blocks.push({ at: this.#end, samples });
    this.#end += samples.length;
    while (this.#blocks[0].at + this.#blocks[0].samples.length < this.#end - this.#limit) this.#blocks.shift();
  }

  // Samples between two times in seconds from the start.
  slice(start, end) {
    const from = Math.max(Math.round(start * this.#sampleRate), this.#blocks[0]?.at ?? 0);
    const to = Math.min(Math.round(end * this.#sampleRate), this.#end);
    const out = new Float32Array(Math.max(0, to - from));
    for (const { at, samples } of this.#blocks) {
      const a = Math.max(from, at);
      const b = Math.min(to, at + samples.length);
      if (a < b) out.set(samples.subarray(a - at, b - at), a - from);
    }
    return out;
  }
}
