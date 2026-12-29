<img src="extension/img/mark.svg" width="72" alt="">

# Talkbraid

Live meeting notes in Chrome. Talkbraid listens to your Google Meet, Zoom or Teams tab, writes down who said what and when, turns it into minutes, and puts the page in your Notion.

Speech becomes text on your own computer. The sound is never stored and never sent anywhere.

<img src="docs/how.svg" alt="Three voices flow in as ribbons, become a transcript with names and times, then minutes in Notion">

> **Version 0.1.0, early.** Look over a transcript before you rely on it. See [what is tested](#what-is-tested).

## What it does

- **Live transcript** in the side panel, with a time on every turn, in 75 languages and scripts.
- **Speakers.** Your microphone is you. The voices in the meeting are told apart by how they sound: "Speaker 1", "Speaker 2". Type a name once and it changes everywhere. In Google Meet it also tries to pick up names from the page.
- **Minutes:** summary, to-dos with owner and date, decisions, open questions. Each point links to the line in the transcript it comes from, and a point without one is left out.
- **Notion:** one press makes a page with the minutes and the full transcript.
- **Your choice of AI** for the minutes: the one inside Chrome (free, on your computer), Ollama (free, on your computer), or OpenAI, Gemini, Groq and similar services with your own key.

## Install

1. On this page press **Code**, then **Download ZIP**, and unpack it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Press **Load unpacked** and choose the `extension` folder inside. Keep the folder: Chrome runs Talkbraid from there.
4. Pin Talkbraid to the toolbar.

## Use

1. Join the meeting **in Chrome** and click the Talkbraid icon on that tab.
2. Allow the microphone, once.
3. Choose the spoken language. The first time, its model is downloaded (30 to 40 MB).
4. **Tell everyone that the meeting is being written down.** The panel has a message you can paste into the chat. In many places this is the law, not only good manners.
5. Press **Start**. A red REC mark stays on the icon while it listens. **Stop** opens the finished notes.

Wear headphones if you can. Without them your microphone also hears the others; Talkbraid drops most of those repeats, not all.

## Limits

- It hears one tab of Chrome. For the Zoom or Teams desktop app, use their web version, or "Only my microphone" with the sound on speakers.
- One spoken language for each meeting. A mix such as Hindi and English comes out in the script of the language you chose.
- Two people talking at once, very short answers ("yes") and very similar voices can get the wrong speaker.
- Names from Google Meet depend on how its page is built, which Google can change at any time.
- Muting yourself in the meeting does not mute Talkbraid. Use **Pause my mic**.

## What leaves your computer

| What | Where | When |
| --- | --- | --- |
| Sound | nowhere | never |
| Transcript | the AI you chose, unless it runs on your computer | when you press **Write the minutes** |
| Minutes and transcript | your Notion | when you press **Save to Notion** |
| A request for a language model | GitHub | the first time you use a language |

There is no account, no server of ours and no tracking.

## What is tested

- The speech, speaker and transcript parts ran on four real recordings of 16 to 57 seconds with two, two, two and four people, and on all four in a row. The number of voices was right each time.
- On every push the whole extension runs in a real Chrome on Linux and macOS: a tab plays a made-up meeting of two voices, a made-up microphone answers, and names, times and words are checked (`tests/chrome.test.mjs`).
- The rest of the core has automatic tests (`npm test`).
- Minutes and Notion were tested against stand-ins, not the real services.
- Not yet tested: long real meetings, Hindi with real voices, Google Meet names on a real call.

## How it is built

No build step. `extension/core/` is plain JavaScript that knows nothing about Chrome, so a desktop or mobile app can use it too.

| Folder | What is in it |
| --- | --- |
| `extension/core` | speech engine, voices, transcript, minutes, Notion and Markdown |
| `extension/app` | side panel, notes, settings, and the hidden page that listens |
| `extension/vendor` | engines and models by others |

## License

GPL-3.0-or-later, because the speech engine is. Talkbraid stands on:

- [tinyasr](https://github.com/dkaraush/tinyasr): speech to text (GPL-3.0-or-later)
- [Silero VAD](https://github.com/snakers4/silero-vad): finding speech (MIT)
- [pyannote segmentation 3.0](https://huggingface.co/pyannote/segmentation-3.0): who speaks when (MIT)
- [CAM++ from 3D-Speaker](https://github.com/modelscope/3D-Speaker): what a voice sounds like (Apache-2.0)
- [ONNX Runtime](https://github.com/microsoft/onnxruntime) (MIT), and ONNX versions of the two voice models from [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx)
- [Anek](https://github.com/EkType/Anek) typeface (SIL Open Font License)
