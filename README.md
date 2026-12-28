# Bolo-Caption (working name)

> Offline, private live captions for code-mixed Indian speech (Hinglish, Tanglish etc.) with speaker labels, running on budget Android phones.

Part of the **[Open-Source Arena](https://github.com/tarun-km/opensource-arena)**: free, open-source tools that help disabled people live independently. Read [why this exists](ABOUT.md).

Status: **MVP** on the `mvp-v1` branch. It captions Hindi and Hinglish speech offline in a browser. It has **not been tested with Deaf or hard-of-hearing people**, or on a low-end phone.

| Live captions | Fix a mistake | Saved captions | Bright, Hindi app text (draft) |
|---|---|---|---|
| ![Captions for two people, with English words in English letters](docs/screenshots/02-captions.png) | ![Choosing who spoke and correcting a word](docs/screenshots/03-fix.png) | ![A saved meeting with names, copy and download](docs/screenshots/05-transcript.png) | ![Large captions on white in Roman letters](docs/screenshots/08-bright-hindi.png) |

More screens: [home](docs/screenshots/01-home.png), [saved list](docs/screenshots/04-saved.png), [your words](docs/screenshots/06-words.png), [settings](docs/screenshots/07-settings.png), [computer](docs/screenshots/09-computer.png).

## Run the MVP

You need [Node.js](https://nodejs.org) 20 or newer and Chrome or Edge.

```powershell
npm run setup
```

```powershell
npm start
```

Then open <http://localhost:8080>. `setup` downloads the speech engine and the Hindi model once (about 47 MB, checked against fixed SHA-256 hashes). After that, nothing needs the internet. "Watch a demo" works even without `setup`.

To try it on an Android phone, connect it by USB with debugging on, run `adb reverse tcp:8080 tcp:8080`, and open the same address in Chrome on the phone. Browsers only allow the microphone on `localhost` or `https`.

Checks:

```powershell
npm test
```

```powershell
npm install; npm run check
```

`npm test` covers the core logic. `npm run check` drives the app in Chrome: main journeys, accessibility rules (axe), and use with the server switched off. `npm run evaluate` measures accuracy on public recordings.

### What works

- Live captions from the microphone, fully offline, for Hindi and Hindi mixed with English
- English words shown in English letters, or everything in Roman or Devanagari
- A guess at who is speaking, for up to 4 people, which you can correct and name
- A dotted line under words the engine is unsure of
- Fixing a word once and having it remembered; word lists for science, bank, office and health
- Captions for audio files (up to 100 MB)
- Saving on the device, copying, sharing, and text or SRT download
- Six text sizes, dark and bright colours, a sound-level bar, and warnings when no sound arrives or captions run late
- English and Hindi app text, all in [app/strings.js](app/strings.js)

### What is mock or draft

- "Watch a demo", the two sample transcripts and the two sample words are made up
- The Hindi app text, the English-word table and the subject word lists are **DRAFT**, not checked by a reviewer

### What is not built yet

- English on its own: the model expects Hindi, with or without English words
- Tamil, Bengali and Marathi: the engine has no model for them
- An Android app, opening a voice note from WhatsApp's share menu, and captions while the screen is off
- A trained speaker model, and the optional cloud mode

### How accurate it is

Measured in Chrome on a computer, on [public recordings](docs/mvp/04-measurements.md):

| | Result |
|---|---|
| Words wrong, clearly read Hindi | 20% |
| Words wrong, Hinglish tutorials | 43%, partly because many transcripts in that set do not match their audio |
| Underlined words that really were wrong | 74% |
| Speaker guessed right, two people | 88% of lines, clean audio |

Expect more mistakes in a noisy room or far from the speaker. Do not rely on it for medical, legal or emergency matters. It has not been compared with Live Transcribe.

Design notes: [problem](docs/mvp/01-problem.md), [landscape](docs/mvp/02-landscape.md), [solution](docs/mvp/03-solution.md), [measurements](docs/mvp/04-measurements.md).

## At a glance

| Metric | Value |
|---|---|
| Problems solved | 4 |
| Highest priority | 60/125 |
| Average severity / reach / feasibility | 3.5 / 4.5 / 3.5 (out of 5) |
| How well existing tools cover it | 2.8/5 on average (lower = bigger gap) |
| People it serves | Deaf, Hard of hearing |
| India-specific problems | 1 of 4 |
| Estimated effort for v1 | L (3+ months) |
| Problems backed by published sources | 2 of 4 (5 citations) |

## Who it is for

A hard-of-hearing college student or office worker in a tier-2 Indian city with a 9,000-rupee Android phone, following classes and meetings that mix Hindi or a regional language with English.

## The one job it must do flawlessly

Show readable captions of nearby speech in real time, handling Hindi-English and regional-English code-mixing correctly, with no internet.

## Version 1

- Offline mic captions for Hindi+English, Tamil+English, Bengali+English, Marathi+English
- Speaker colour labels using on-device diarization (2-4 speakers)
- Share-to-transcribe: import WhatsApp/Telegram voice notes and audio files, get text
- Personal and course glossary (custom words, per-subject packs)
- Large-text, high-contrast display, save/export transcript
- Optional opt-in cloud mode for better accuracy

**Deliberately not in v1:**

- System-wide captions for all apps
- Sign language
- Video-call integration
- Languages beyond 4-5 pairs

## Usability bar (non-negotiable)

- Works fully offline
- Runs on 3-4 GB RAM phones
- Latency under 2 seconds
- No account; no audio leaves the phone by default
- Large targets, readable in sunlight
- Hindi/regional UI

## How we will know it works

Success is measured with real users, not demos:

- Word error rate on a held-out code-mixed test set at least 20% lower than Live Transcribe on the same recordings
- 8 of 10 first-time DHH users start captioning unaided in under 2 minutes
- Runs 30 minutes continuously on a 4 GB phone without crash or overheating

## Why people will use it

Live Transcribe is good but offline coverage is limited to select devices and code-mixing is weak; this is offline, private and tuned to how Indians actually talk.

## What exists today, and the gap

| Problem | Best existing solution | Covers it | What is still missing |
|---|---|---:|---|
| DHH-003 In-person live captioning with privacy | Google Live Transcribe (free, Android; offline only on select devices); Live Caption on supported phones | 3/5 | Offline, private captions for Indian languages on low-end phones |
| DHH-005 Live captions for Indian languages and code-mixing | Live Transcribe (free; primary+secondary language); Google Translate transcribe; Ava/Otter weak on Indian languages | 3/5 | Code-mixed Hinglish/Tanglish accuracy; offline Indic on cheap phones |
| DHH-008 Speaker identification in group captions | Live Transcribe shows sound labels but no documented speaker labels; Otter/Ava diarization is paid and English-first | 2/5 | Speaker labels for Indian languages offline |
| DHH-032 Podcasts and audio-only content lack transcripts | Pixel Recorder; Spotify/Apple podcast transcripts; WhatsApp voice transcripts; weak Indian-language coverage | 3/5 | Transcribing podcasts and audio files in Indian languages |

We only build where a real gap remains. If you know a free, working solution we missed, please open an issue: we would rather point people to it than duplicate it.

## Problems this project solves

Each row is also an open issue you can pick up.

| ID | Problem | Group | Severity | Reach | Feasibility | Priority | Existing solution covers it | Verdict |
|---|---|---|---:|---:|---:|---:|---:|---|
| [DHH-003](docs/problems/DHH-003.md) | In-person live captioning with privacy | Deaf | 4/5 | 5/5 | 3/5 | **60**/125 | 3/5 | Build |
| [DHH-005](docs/problems/DHH-005.md) | Live captions for Indian languages and code-mixing | Deaf | 4/5 | 5/5 | 3/5 | **60**/125 | 3/5 | Build |
| [DHH-008](docs/problems/DHH-008.md) | Speaker identification in group captions | Hard of hearing | 4/5 | 4/5 | 3/5 | **48**/125 | 2/5 | Build |
| [DHH-032](docs/problems/DHH-032.md) | Podcasts and audio-only content lack transcripts | Deaf | 2/5 | 4/5 | 5/5 | **40**/125 | 3/5 | Build |

Scores are 1 to 5 and are researcher judgements, not measurements. Priority = severity x reach x feasibility (max 125).

## How it reaches people

Play Store and F-Droid, via deaf associations (NAD, state associations), ISLRTC, college disability cells and audiology clinics.

## Technical direction

Android Kotlin app; sherpa-onnx / whisper.cpp / Vosk runtime; AI4Bharat IndicConformer or fine-tuned small Whisper, int8-quantised; sherpa diarization; code-mix fine-tuning on open corpora plus self-collected data.

**Builds on or contributes to:**

- AI4Bharat IndicConformer / IndicVoices
- sherpa-onnx
- whisper.cpp
- Vosk
- Bhashini open models

## Risks

Code-mixed accuracy of small on-device models may not beat Google; needs real recordings and DHH evaluators; battery and thermal limits on cheap phones.

## Validate with

Deaf and hard-of-hearing students and staff at a state deaf association, a college disability cell and a mixed-language workplace.

## Citations

1. <https://dash.uga.edu/accessibility-techniques/live-captions/>
2. <https://support.google.com/accessibility/android/answer/9158064?hl=en>
3. <https://9to5google.com/2022/03/10/google-live-transcribe-feature-now-works-when-offline/>
4. <https://ears.ucsf.edu/en/living-well/virtual-meetings-hearing-loss>
5. <https://blog.whatsapp.com/introducing-voice-message-transcripts>

Market context for assistive technology (prices, market sizes, WHO access figures) is in the hub: [market-context.md](https://github.com/tarun-km/opensource-arena/blob/main/research/market-context.md).

## Contributing

Everyone is welcome: fork this repo, create your own branch, and send a pull request. I am open to changes to anything here, including the scope and the design, as long as it serves the people this is for. If you live with the disability this project serves, your feedback matters most. See [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md).

## Disclaimer

This project is an early MVP that has not been tested with disabled users. The problem statements were researched with AI-assisted web research; unsourced entries and verdicts about existing tools are researcher judgement and may be wrong. It is not a medical device or an emergency service, and nothing here should be relied on for health or safety until it has been tested with real users and qualified professionals. Product names mentioned belong to their owners. Full disclaimer: [ABOUT.md](ABOUT.md#disclaimer-these-projects-belong-to-everyone).

## Licence

[MIT](LICENSE). Free for everyone, forever.

Bundled: the Anek Devanagari font, [SIL Open Font License](app/fonts/LICENSE). Downloaded by `npm run setup`: [vosk-browser](https://github.com/ccoreilly/vosk-browser) and the [vosk-model-small-hi-0.22](https://alphacephei.com/vosk/models) model, both Apache-2.0.
