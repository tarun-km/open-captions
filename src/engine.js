// Speech engine interface.
//
// An engine is anything with `async *stream()` that yields results in the
// shape CaptionSession.push() expects. Real recognisers (sherpa-onnx,
// whisper.cpp, Vosk, IndicConformer) plug in here. Until one is integrated,
// ScriptedEngine replays fixed results, so the pipeline can be tested without
// audio or a model.

export class ScriptedEngine {
  #results;

  constructor(results) {
    if (!Array.isArray(results)) throw new TypeError('results must be an array');
    this.#results = results.map((r) => ({ ...r }));
  }

  async *stream() {
    for (const result of this.#results) {
      yield result;
    }
  }
}

// Feeds every result from the engine into the session. Returns the transcript.
// onView, if given, is called with session.view() after each result.
export async function runEngine(engine, session, onView) {
  for await (const result of engine.stream()) {
    session.push(result);
    if (onView) onView(session.view());
  }
  return session.transcript;
}
