# 3. The solution

## Features

| Feature | Seen in | Rank |
|---|---|---|
| Live microphone captions | all but WhatsApp | **MVP** |
| Works with no internet | Live Transcribe (some phones), Ava, open-source apps | **MVP** |
| Speaker labels | Ava, Otter | **MVP**, guessed on the device |
| Own words | Live Transcribe, Ava (organisations) | **MVP** |
| Save and export | Live Transcribe, Otter | **MVP**, text and SRT |
| Audio files | Otter, android_transcribe_app | **MVP** |
| Large text, dark and bright | Live Transcribe | **MVP** |
| **English words in English letters inside Hindi captions** | none state it | **MVP** |
| **Switch between mixed, Roman and Devanagari at any time, also for saved captions** | none state it | **MVP** |
| **Unsure words underlined** | none state it | **MVP** |
| **Fix a word once and it is remembered from then on** | none state it | **MVP** |
| **Move a line to the right person, and the guess learns from it** | none state it | **MVP** |
| **Word lists by subject for Indian classes, banks, offices and clinics** | none state it | **MVP**, draft lists |
| **Warnings when no sound arrives or captions run late** | none state it | **MVP** |
| Open a voice note from another app's share menu | | Next, needs the Android app |
| Android app with a background service | Live Transcribe, LiveCaptionN | Next |
| Trained speaker model | Otter | Next |
| Tamil, Bengali and Marathi mixes | | Next, needs open models |
| Reply by typing large text | Live Transcribe | Later |
| Captions for calls and other apps | LiveCaptionN | Later, outside v1 scope |
| Optional cloud mode | | Later, only if users ask |

## Why a browser app

The README names an Android app as the goal. The MVP is plain HTML, CSS and JavaScript with no framework because it runs today on a phone or computer, installs nothing, and lets people try the ideas. The caption logic in `src/` does not depend on the page. The limits are real: the browser stops listening when the screen locks, and it cannot receive shared files from WhatsApp here.

## Choices worth knowing

- **Private by construction.** The page's security policy stops it from contacting any other site.
- **Speaker labels are a guess, and say so.** They compare voice pitch and tone per line. If two people speak without a pause, the line gets one label.
- **Ambiguous words stay in Hindi.** मेल can be "mail" or "match", so it is not changed.
- **Saved after every line,** so a dead battery does not lose the conversation.
- **Colour is never the only signal.** Each person also has a name.

## Look

From the Ron Design Lab references I opened four: Veri, Luna, Keyo and EHR. The app takes from Veri and Keyo the near-black ground, a single lime accent, heavy plain type and pill-shaped controls. No image, logo or font was copied. The typeface is Anek Devanagari, because its Hindi and English letters are drawn as one family, which matters when they share every line. A white theme was added for sunlight.
