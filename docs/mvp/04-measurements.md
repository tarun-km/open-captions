# 4. Measurements

Run on 28 December 2026 with `npm run evaluate`, in Chrome on a Windows computer.

| Set | Clips | Word error rate |
|---|---|---|
| Read Hindi (FLEURS) | 30 | 20.2% of 678 words |
| Hinglish spoken tutorials (MUCS) | 90 | 43.3% of 1,156 words |

Both sets come from [addyo07/noisy-hinglish-asr](https://huggingface.co/datasets/addyo07/noisy-hinglish-asr). "send" and "सेंड" count as the same word. With exact spelling the figures are 21.5% and 47.8%.

**The Hinglish figure reads high.** Looking through the results, a number of transcripts do not match their audio: they start or end at a different word, or belong to another sentence. How much this adds is not known. Vosk publishes 24.7% for a MUCS test.

- **Unsure words:** 74% of the 172 underlined words were wrong, against 19% of the others. Most mistakes are therefore *not* underlined.
- **Speaker guess:** right for 88% of 896 lines, taking every pair among 15 people. These are clean, single-speaker clips, the same clips were used to choose the threshold, and different recording set-ups may make voices easier to tell apart. Expect worse in a real room.
- **Speed:** 1 second of speech took 0.3 seconds with four tabs working at once.
- **Memory:** a nine-minute recording settled at about 650 MB in the tab. That is heavy for a phone with 3 GB.

## Not measured

- Any phone: speed, heat, battery, or the 30-minute target
- A real room, distance, noise, or people talking over each other
- Live Transcribe on the same recordings, which the success measure needs
- Anything with Deaf or hard-of-hearing users
