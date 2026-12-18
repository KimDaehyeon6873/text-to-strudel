# Listening tests and Web Audio measurements

## December 18, 2026 · algorithmic engine

We recorded the seven [listening prompts](../musicality-checklist.md) at take zero using the engine from `68dcdc0` (A) and the current engine (D). The intermediate versions were the first arrangement revision (B) and the revised melody and harmony engine (C). The Classical reference retains the pitches, rhythm, harmony and tempo of B. Chromium ran each score through the pinned Strudel 1.3.0 audio graph with worklets enabled. The recorder warmed the instruments and captured stereo floating-point PCM before destination clipping for one full form plus two seconds. The numbers below use the original signals, before matching playback loudness.

| Genre | First sound A → D (s) | Total quiet A → D (s) | D break → return (RMS dBFS) | D peak (dBFS) |
|---|---:|---:|---:|---:|
| EDM | 0.4 → 0.2 | 4.4 → 0.2 | −34.3 → −21.8 | −5.50 |
| Jazz | 6.2 → 0.2 | 8.3 → 0.2 | −34.6 → −25.3 | −7.16 |
| Classical | 0.1 → 0.2 | 0.1 → 0.2 | −37.3 → −23.9 | −8.07 |
| Blues | 0.2 → 0.2 | 0.2 → 0.2 | −35.3 → −26.6 | −8.80 |
| Ambient | 0.2 → 0.1 | 0.2 → 0.1 | −36.0 → −27.0 | −12.04 |
| Lo-fi | 3.3 → 0.1 | 21.1 → 0.1 | −33.7 → −24.6 | −9.50 |
| World | 0.1 → 0.2 | 0.1 → 0.2 | −34.7 → −25.1 | −11.02 |

[Raw levels, missing instruments, and per-bar measurements](levels.json)

- **Quiet time** counts complete 100 ms windows with stereo RMS below −65 dBFS, including the short scheduling lead-in. First sound is the start of the first window above that threshold. Loading samples on a cold start can add time.
- **Break and return** compare average power in bars 9–10 and 13–15, or bars 13–14 and 17–23 for Blues. Bar boundaries are estimated from the start of capture and each score’s tempo. The readings include release tails and reverb.
- **Missing parts** explained the long gaps in Jazz and Lo-fi. The runtime emitted note events for unknown piano names but produced no sound for them. A Blues piano and an EDM open hat were also missing. D used registered sounds in all seven recordings. No sample exceeded full scale in either set.
- **Listening** prompted a rewrite of the melodic line and harmonic form. The composer now chooses a sequence of actual pitches across bars. Listen for the opening figure over the returning chords, a different harmonic direction in bars 9–12, and a clear landing in bar 16. Blues answers on IV in the second chorus. Compare the opening phrase with its return at matched integrated loudness. Use one gain adjustment per recording to preserve the dynamics between sections.

### Piano listening pass

We recorded C and D with the same seven prompts, then isolated the piano parts in the first eight bars of Classical. The comparison exports use one gain adjustment per track and measure approximately −23.3 LUFS integrated after MP3 encoding. The figures above describe the unadjusted Web Audio output.

For D, the acoustic keyboard uses Strudel’s stereo `piano` recordings. The new attack lets the hammer through, the filter follows the strength of the strike, and a longer release carries the note through rests. Classical and Jazz use very little delay. In the isolated Classical excerpt, listen for the end of each note and the change to the answering arpeggio at bar 6. Then listen to the melody over the strings when the theme returns at bar 13.

In a separate 12-second extract of each isolated opening, both versions measured −23.0 LUFS. The share of energy between 2 and 5 kHz fell from 5.7% to 0.7%. Left/right correlation fell from 0.94 to 0.20. These describe the softer upper harmonics and wider stereo image in this passage. We measured the decoded clips using SciPy’s Welch estimator with 4,096-sample windows and summed power across both channels. Instrument choice, envelope, EQ and effects all contribute to the difference.

The player loads the samples for the generated pitches before starting the clock, with a 1.8-second limit on the extra wait. A separate cold-start browser test checks the first bar of Classical for decoded, two-channel samples. The recording script prepares samples independently of that test.

The measurements cover these specific takes. During the earlier C pass we also recorded the prompt `새벽 기차를 타고 떠난 너에게` in Ambient, Lo-fi and EDM to check how the arrangements handle a different text.

The test suite preserves the [Classical reference](../../test/fixtures/classical-composition.strudel) and [Jazz score](../../test/fixtures/jazz-composition.strudel). Browser tests compare the actual Strudel notes with the pitches the composer selected, including indices in adjacent octaves. They also check instrument registration, drum hits and the timing of the answering voice.

## Reproduce the comparison

Install the project’s dev dependencies and Playwright Chromium. The analysis script uses Python with NumPy, SciPy and Matplotlib. Start a local server in a separate terminal with `python3 -m http.server 4173 --bind 127.0.0.1`.

```bash
git show 68dcdc0:app.js > /tmp/tts-before.js
npm run qa:record -- --corpus --baseline /tmp/tts-before.js --out /tmp/tts-audio
python3 scripts/spectrogram.py /tmp/tts-audio --levels-only --out /tmp/tts-levels.json

# Smaller comparison with a plot
npm run qa:record -- --corpus --genres edm --baseline /tmp/tts-before.js --out /tmp/tts-edm
python3 scripts/spectrogram.py /tmp/tts-edm --out /tmp/tts-edm.png

npm run qa:music -- --baseline /tmp/tts-before.js --out /tmp/tts-diversity.json
npm test
npm run typecheck
npm run e2e
```

Omit `--baseline` to record the current engine alone. Use `--input` for a custom prompt, `--take 2` for the third take, `--genres jazz,lofi,fusion:jazz+edm` for a selection, or `--url` to change the local app URL. Each recording includes a WAV file, the generated score and metadata. The recorder reports missing instruments and browser errors and exits unsuccessfully if either occurs on the candidate. Recording instrumentation lives only in the QA script.

## Earlier comparison from September 14, 2026

The following results and spectrogram use the earlier decoder experiment and its own baseline. Both versions predate the instrument checks and revised arrangements above.

### Variation coverage

Each dimension was varied 64 times independently for three inputs: `q7X-2049 / 🪐 / 바람... 314159`, `0123456789`, and `loop loop loop / 東京의 비`. Values are the **minimum distinct outputs across those inputs**, not a musical preference score. Melody compares note/rest patterns; groove compares drum patterns; arrangement compares role masks and sound choices; harmony compares chord symbols. Comments and labels are excluded.

| Genre | Melody, before → after | Groove, before → after | Arrangement, before → after | Harmony, before → after |
|---|---:|---:|---:|---:|
| EDM | 5 → 64 | 4 → 64 | 6 → 63 | 28 → 54 |
| Jazz | 5 → 64 | 3 → 64 | 8 → 63 | 21 → 59 |
| Classical | 5 → 64 | — | 4 → 64 | 21 → 36 |
| Blues | 5 → 64 | 3 → 64 | 6 → 64 | 12 → 64 |
| Ambient | 5 → 59 | — | 4 → 64 | 18 → 51 |
| Lo-fi | 5 → 64 | 3 → 64 | 6 → 64 | 18 → 62 |
| World | 5 → 64 | 3 → 64 | 2 → 55 | 12 → 31 |
| Random | 5 → 64 | 3 → 64 | 6 → 63 | 26 → 61 |
| Jazz + EDM | 5 → 64 | 3 → 64 | 2 → 58 | 21 → 63 |

Classical and Ambient intentionally have no drum layer. [Raw diversity measurements](diversity.json).

“Before” is the local engine snapshot **after** the initial melody-onset, drum-stacking, voicing, and shared-swing fixes but **before** the structural decoder and procedural variation changes. It is not the previous production `main`. Snapshot SHA-256: `023ae144c405db5ce78f14c27d5a1c9315b390d39b84c87d6da0ceea19cc1b85`. The snapshot itself is not bundled; the four captured scores below preserve the audio comparison, and the scripts reproduce current candidate measurements.

### Real audio and spectrograms

The browser played one complete form plus two seconds for the first corpus input at take zero, in EDM and Ambient. A development-only Web Audio tap captured float stereo PCM **before destination clipping**, after warming the sample cache. The app contains no recording instrumentation. All four captures were finite and non-silent, with no runtime console errors.

| Capture | Duration | Peak dBFS | RMS dBFS | Samples above full scale |
|---|---:|---:|---:|---:|
| Baseline Ambient | 61.11 s | −8.98 | −22.01 | 0 |
| Candidate Ambient | 60.19 s | −16.50 | −30.09 | 0 |
| Baseline EDM | 30.65 s | +1.16 | −19.01 | 12 |
| Candidate EDM | 31.11 s | −2.45 | −25.40 | 0 |

The candidate reserves more headroom and keeps a quiet harmonic thread through section breaks. The spectrogram shows continued pitched energy through those breaks and distinct drum transients. These captures are **not loudness matched**: lower peak/RMS levels alone do not establish a musical preference, and two takes do not guarantee every possible mix is free of clipping. Use the [listening checklist](../musicality-checklist.md) for subjective, volume-matched assessment; no human listening scores are claimed here.

![Shared-scale spectrograms and peak envelopes](spectrogram.png)

[Level measurements](spectrogram.json) · Scores: [baseline EDM](baseline-edm.strudel), [candidate EDM](candidate-edm.strudel), [baseline Ambient](baseline-ambient.strudel), [candidate Ambient](candidate-ambient.strudel).
