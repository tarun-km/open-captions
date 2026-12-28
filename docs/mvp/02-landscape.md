# 2. What exists today

Checked on 28 December 2026 from each product's own pages. "Not stated" means the page does not say, not that the feature is missing.

| Product | Does well | Falls short for this user |
|---|---|---|
| [Google Live Transcribe](https://support.google.com/accessibility/android/answer/9158064?hl=en) | Made for Deaf users. Offline language downloads, custom words, history for 3 days, export | Offline in several languages only on Pixel and selected Android 12+ phones; Android 8 to 11 get English only. Speaker labels, audio files and mixed Hindi-English offline: not stated |
| [Ava](https://ava.me/pricing) | Speaker names in a shared room, works offline on mobile, human captioners available | Free sessions stop at 40 minutes. Custom dictionary listed for organisations. Hindi not named on the page |
| [Otter.ai](https://techcrunch.com/2026/11/09/otter-ai-can-now-follow-conversations-across-30-languages/) | Speaker labels and searchable meeting notes | Hindi was reported as "coming soon" in November 2026. Cloud service with [limited free minutes](https://sonix.ai/resources/otter-ai-review-pricing/) |
| [LiveCaptionN](https://chartmann1590.github.io/LiveTranscribe-Android/) (MIT) | Offline after setup, names Hindi, captions microphone or phone audio, translation | Free version shows adverts. Speaker labels, own words, file import and code-mixing: not stated |
| [Voskle Live Transcribe](https://github.com/Almost-Senseless-Tech/Voskle-Live-Transcribe) (Apache-2.0) | Simple, accessible, offline | The page states no Hindi, speaker labels, own words or export |
| [android_transcribe_app](https://github.com/notune/android_transcribe_app) (Apache-2.0) | Fully on the phone with no internet permission, long files, live subtitles | Built-in model covers 25 European languages; Hindi needs another model |
| [WhatsApp voice transcripts](https://blog.whatsapp.com/introducing-voice-message-transcripts) | Made on the device, right inside the chat | Only WhatsApp voice messages. The announcement does not name Hindi |

## Speech engines considered

| Engine | Finding | Decision |
|---|---|---|
| [Vosk small Hindi](https://alphacephei.com/vosk/models) | 42 MB, Apache-2.0, streams words live, gives a confidence for each word. Its vocabulary of about 179,000 words includes many English words in Devanagari. Published error rate 21 to 25% | **Used** |
| [lipi-hn](https://huggingface.co/hitl-systems/lipi-hn) | 14 MB, made for Hinglish, reports 30% on its own test | Not used: its licence bans commercial use, which conflicts with MIT, and it needs its own runtime |
| [Srota](https://huggingface.co/Surajgameramp/srota) | Open Hinglish model, English in Latin letters | Not used: 0.6 billion parameters is too heavy for a cheap phone |
| Whisper tiny and base | Widely available | Not used: not made for live streaming |

No Vosk model is listed for Tamil, Bengali or Marathi. The Telugu one reports 88% errors.

## The gap

No product here states that it offers all of these together: offline, mixed Hindi and English, speaker labels, own words, audio files, free and open.
