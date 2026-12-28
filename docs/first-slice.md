# First slice: caption core

> Superseded by the [MVP](../README.md#run-the-mvp), which adds a real offline recogniser, the microphone and an app on top of this core. Kept because it documents the command-line runner and the result shape. The "Not in this slice" and "Next steps" lists below are history.

## What it does

- **Caption session** (`src/caption-session.js`): takes recogniser results. Partial results replace each other on screen; final results are committed to the transcript. The screen view shows the last few lines plus the line still in progress.
- **Glossary** (`Glossary`): fixes known misrecognitions (for example `mitocondria` to `mitochondria`), whole words only, so `ka` does not change `kaam`. Works with Devanagari matras.
- **Speaker labels**: speaker ids are named `Speaker 1`, `Speaker 2` and so on, in order of first appearance, each with a colour from a 4-colour palette (v1 target is 2-4 speakers).
- **Export** (`src/export.js`): plain text with speaker names, or SRT subtitles with timings.
- **Engine interface** (`src/engine.js`): any recogniser that yields results in the same shape can plug in. `ScriptedEngine` replays fixed results, so the pipeline runs with no audio and no model.
- **CLI** (`src/cli.js`): runs a results file through the pipeline.

## Result shape

A JSON array of objects. Times are in seconds. Only `text` and `final` are required.

```json
{ "text": "Aaj hum photo synthesis padhenge", "speaker": "A", "start": 0.0, "end": 2.6, "lang": "hi-en", "final": true }
```

## Run it

```powershell
npm test
npm run demo
node src/cli.js examples/sample-results.json --glossary examples/glossary.json --srt
```

Needs Node 18 or newer. No dependencies.

## Not in this slice

- Microphone capture and any speech model (sherpa-onnx, whisper.cpp, IndicConformer). These plug into `engine.js`.
- Speaker diarization. The engine must supply speaker ids for now.
- The Android app (Kotlin), large-text and high-contrast UI, Hindi/regional UI strings, and share-to-transcribe.
- Latency and RAM measurement on a 4 GB phone, and word-error-rate testing against Live Transcribe. These need real recordings and real users (see the README success criteria).

## Next steps

1. Choose and integrate one on-device recogniser behind `engine.js`, then measure latency and RAM on a low-end Android phone.
2. Build the Android shell (Kotlin) that drives the session and renders `view()`.
3. Collect code-mixed test recordings with consent from Deaf and hard-of-hearing testers.
