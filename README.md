# Baithak

Live: https://justbaithak.vercel.app

**Your grind writes the plot.** A voice study session where real attempts unlock your next choice in a Hinglish audio story.

Built for the Sarvam Year-End Hackathon 2026, Track 05: Stop Procrastinating.

## What it does

- **It asks first.** Say the one thing you keep putting off. The story is then about that: it is what is in the box at the hero's door.
- **Side A, the work.** Say what you are sitting down to do. You get one small first step. Hold the button and say each attempt aloud. Wrong attempts count the same as right ones.
- **One question.** When you reach the target, it asks about what you did. A wrong answer is fine; an empty one ("haan ho gaya sab") means one more attempt.
- **Side B, the story.** A five-episode audio story. Every episode ends on a fork, and the fork stays locked until Side A is done. Then you say your choice in your own words and the story continues from it.
- **Progress.** Attempts, sittings, days, and what each story choice cost. **Hinglish or English**, on screen and in the voice.
- **No reminders.** It never calls, nags or lectures. The only pull is wanting to know what happens next.

There is a 2-minute demo sitting with a built-in puzzle, so you can try the whole loop without study material.

## How Sarvam is used

| Step | Sarvam product | Job |
|-|-|-|
| Hear the task, each attempt and the story choice | Saaras (`saaras:v4`, `translit`) | speech to text, Hinglish in Roman letters |
| Decide what each clip was | Prism (`sarvam-prism`) | attempt, quit thought, done or other, with probabilities |
| Match the spoken choice to a branch | Prism (`sarvam-prism`) | side A or side B, or "unsure" |
| Tell a real answer to the check from an empty one | Prism (`sarvam-prism`) | yes or no, with probability |
| Name the work, write the small step, the check question and the story's line about your work | Sarvam 105B (`sarvam-105b-conversations`) | strict JSON output |
| Speak the step, the question and the whole story, in one narrator's voice | Bulbul (`bulbul:v4-flash`) | live lines and pre-rendered episodes |

All calls are in `src/lib/server/sarvam.ts`. No other AI provider is used.

## Run it

Needs Node 22.18 or newer. ffmpeg is needed only to render the story audio.

```bash
npm install
cp .env.example .env.local   # then add your SARVAM_API_KEY
npm run dev                  # http://localhost:3000
```

Without a key you can still type everything and read the story; it cannot hear you or speak.

Render the story audio once (both languages, about 15,000 characters):

```bash
node scripts/make-audio.mjs --dry-run                       # character count and cost, no API call
node --env-file=.env.local scripts/make-audio.mjs           # writes public/audio/s2/<language>/*.mp3
```

Check speech and labelling on your own clips:

```bash
node --env-file=.env.local scripts/try-clips.mjs path/to/voice-notes
```

## How it is built

- Next.js 16 (App Router), TypeScript, Tailwind. No database and no accounts: progress lives in the browser.
- `src/app/api/turn` takes one clip, transcribes it and labels it. `src/app/api/step` writes the small step. `src/app/api/write` names the work and writes the check question and the story's line about it. `src/app/api/speak` returns speech for a short line.
- Audio clips are sent to the server and to Sarvam and are not stored.
- The story is plain JSON in `content/story/`. Both versions of an episode lead to the same next fork.

## Design choices

- **Unsure means yes.** If the model is not confident a clip was an attempt, it counts. Only an empty clip does not.
- **The story never punishes.** A weak sitting does not make the plot go badly.
- **The check never throws a sitting away.** If it is unsure, or the call fails, the story opens.
- **Typed fallback everywhere.** If the mic is blocked, everything can be typed.

## Writing the story

The episodes live in `content/story/ep*.json`. The style follows the short "in this town" videos: one strange rule, and one person it does not fit.

- **Rule first.** Episode 1 states the rule in its first two lines, as if it were normal. The listener is the exception.
- **Cold open.** Every later episode starts with one line about what the last choice caused, then the action.
- **Three parts.** Mark the first line of each part with `"part": "name"`. The player shows them and skips between them.
- **End on an image, then the question.** The last line before the fork is something you can see or hear, not a feeling.
- **The fork is "keep the rule or break it".** Both answers must be things a person would say aloud.
- **Exact numbers and names.** Ten minutes, six rows, eight steps. Plant a detail early and use it again later.
- **Branches rejoin.** A choice changes what the next episode opens with, not the whole plot.
- **Each line has three texts:** `speech` for the voice (Hindi in Devanagari, English words in Latin letters), `hinglish` for the screen (Roman letters) and `english`.
- **One line per episode is about the listener.** It has a second version, `own`, with `{work}`, `{n}` and `{detail}` left open. The app fills them and speaks that line live inside the recording.
- **About 150 words an episode.** The last episode's final line turns the opening rule around.

After editing: `node --env-file=.env.local scripts/make-audio.mjs` renders only the episodes that changed; `--only hinglish/ep1` renders one. `npm test` checks the caption rules.

## The room

Every screen is one camera shot of the same 3D room, rendered by our own small path tracer, `design/room3d/room.html` (WebGL, no libraries). The lamp is on for the work and off for the story.

| Screen | Shot | What moves |
|-|-|-|
| Home, ending | the whole desk | the lamp |
| Side B, playing | the record player | the label, the tonearm and its shadow, the switch |
| Side B, the choice | the parcel | |
| Side A | the notebook under the lamp | your attempts are written on the page |

The cameras are in `src/components/room/shots.ts`. The renderer and the page both read them, so a label or a line of handwriting lands exactly on its object. After changing a camera or the room, render again:

```
cd design/room3d
node all.mjs <folder>                      # everything, about 25 minutes with rests so the laptop stays cool; add names to render only some
python3 cut.py <folder> ../../public/room  # makes the webp files the page uses
```

It needs a Mac with Google Chrome, and Python with Pillow.

## Team

Zaid, Akshat, Tavishi, Mrityunjay.
