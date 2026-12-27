# Hindi Gameplay Demo Video Production Package

This folder contains the **real rendered MP4 demo video** plus all production assets for **Secret Agent – Find the Imposter**:

- `secret-agent-hindi-demo.mp4` — Rendered `1920×1080`, 16:9, 30 fps H.264/AAC Hindi demo video using **real Chromium screenshots** of the latest live UI, real Hindi voice-over (`Lekha hi_IN`), burned-in Hindi lower-third caption cards, smooth crossfades, and an original synthesized spy soundtrack mixed underneath narration.
- `subtitles-hi.srt` — Time-synced standalone SRT subtitle file (uploadable to YouTube / Instagram / WhatsApp / players).
- `hindi-voiceover-script.md` — Full natural Hindi / Hinglish voice-over script (Scenes 1–8).
- `storyboard.md` — Scene-by-scene visual, callout, and audio plan.
- Reproducible generator script: `scripts/generate-hindi-demo.mjs` (captures real screens against an isolated local server, never touches production).

## Manual Voice-Over Upgrade / Re-Editing Notes
- To replace `Lekha` with a human Hindi voice-over or studio TTS:
  1. Record each scene from `hindi-voiceover-script.md` as WAV/MP3.
  2. Replace the voice tracks in your editor (CapCut / DaVinci Resolve / Premiere) and import `subtitles-hi.srt`.
  3. Keep background spy music around `-18 dB` to `-22 dB` underneath speech.
- Recommended YouTube title: *Secret Agent – Find the Imposter | Kaise Khele (Full Hindi Guide & Multiplayer Demo)*
- Privacy guarantee: Scene 4 explicitly labels Agent vs. Imposter private screens so viewers never mistake the Imposter view for seeing the secret word.
