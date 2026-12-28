// Collects microphone samples into 128 ms blocks and hands them to the page.
class MicBlocks extends AudioWorkletProcessor {
  #block = new Float32Array(Math.round(sampleRate * 0.128));
  #filled = 0;

  process([input]) {
    const samples = input[0];
    if (!samples) return true;
    let at = 0;
    while (at < samples.length) {
      const take = Math.min(samples.length - at, this.#block.length - this.#filled);
      this.#block.set(samples.subarray(at, at + take), this.#filled);
      this.#filled += take;
      at += take;
      if (this.#filled === this.#block.length) {
        this.port.postMessage(this.#block);
        this.#filled = 0;
      }
    }
    return true;
  }
}
registerProcessor('mic-blocks', MicBlocks);
