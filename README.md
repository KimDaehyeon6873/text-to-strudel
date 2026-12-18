# text-to-strudel

<img width="1362" height="212" alt="text-to-strudel" src="https://github.com/user-attachments/assets/26cbbed6-cc50-4469-a4fa-3882d370b053" />

**Turn text into live-coded music in the browser.**

[한국어](README-ko.md) · [Strudel](https://strudel.cc) · [Security architecture](docs/security-architecture.md) · [AGPL-3.0](LICENSE)

text-to-strudel turns a phrase into a coherent musical interpretation and editable Strudel code. Algorithmic mode is local and deterministic. An optional API key enables richer LLM-based interpretation and natural-language editing.

## Features

- EDM, Jazz, Classical, Blues, Ambient, Lo-fi, World, Random, and multi-genre Fusion modes
- A shared `CompositionPlan` for key, harmony, phrase, bass, groove, form, sounds, and arrangement
- A shared progression with separate voicings for bass, accompaniment, and lead
- Genre-specific harmony, including jazz ii–V–I turnarounds, classical cadences, and true 12-bar blues
- Returning motifs with phrase-ending rests, answering phrases, genre-specific comping, and ensemble swing
- Independently balanced drum voices with one shared mixer gain
- Structural decoding of arbitrary text, numbers, Hangul, emoji, and opaque IDs into melodic contours and rhythm
- Bass, drums, fills, and melody that develop across the full 16 or 24 bars
- 4–7 layers with complementary instruments, section dynamics, and individual accents
- Focused **New melody**, **New groove**, and **New arrangement** variations, plus a full **New take**
- Unicode- and Hangul-aware deterministic text analysis
- Sandboxed Strudel execution separated from the parent application and API keys
- Two interfaces that share the same engine: Matrix and Amber

## Quick Start

Serve the project over local HTTP:

```bash
python3 -m http.server 8080
```

Open `http://localhost:8080`, enter text, choose a genre, and select **Generate & Play**. The iframe and CSP architecture expects an HTTP(S) origin; opening `index.html` directly with a `file:` URL is not a supported launch path.

The browser app has no build step. It loads the pinned `@strudel/repl@1.3.0` runtime from unpkg, so the first load requires network access.

## Music Engine

### 1. Deterministic cue and structural analysis

Algorithmic mode normalizes input with Unicode NFKC and processes Unicode code points. `decodeText()` turns the input into a bounded, 16-cell musical score:

- Number order supplies ascending/descending contour; Latin letter position and Hangul vowels supply pitch shape.
- Consonant articulation and Hangul final consonants influence attacks; other scripts and symbols receive stable per-symbol values.
- Spaces and punctuation supply breathing points and phrase boundaries. Repeated symbols/words encourage repeated pitches and sparser rhythms.
- Character diversity and transitions govern rhythmic detail. Every input symbol contributes, while rendered code remains bounded for long inputs.

The score is combined with:

- a finite set of English and Korean affect cues for bright/dark, intense/calm, and heavy/airy qualities;
- structural measurements such as word count, punctuation, casing, character density, average word length, and character diversity; and
- a case-sensitive fingerprint of the full normalized text and independent random streams for harmony, melody, groove, and arrangement.

This is structural sonification plus limited mood cues, not general semantic understanding or reversible decoding. The score directly affects notes and rhythm even when the random stream is held constant. Generated comments expose the decoded motif and repetition/boundary summary. English mood cues match words rather than substrings in unrelated IDs.

| Metric | Current role in algorithmic output |
|:---|:---|
| Energy | Tempo, phrase and bass activity, drum dynamics/fills, optional percussion, and bass filtering |
| Brightness | Harmony-profile matching and filter ranges |
| Weight | Filter range and texture level |
| Space | Room, spacing-oriented techniques, filtering movement, and optional texture |
| Tension | Harmony-profile matching |
| Complexity | Note density, syncopation, answering ornaments, and drum fills; motif returns and phrase endings remain intentional |
| Valence | Bright/dark harmonic-profile preference, alongside brightness and tension |

AI creative mode sends the prompt directly from the browser to the selected provider for a richer semantic interpretation.

### 2. Shared harmony and voice leading

`createCompositionPlan()` sets the key, harmony, tempo, phrases, instruments, and form. For each chord quality, `renderCompositionPlan()` defines close inversions for the accompaniment (`shapes`) and a set of chord and passing tones for the melody (`solo`). Both follow one progression.

```js
const harmony = chord("<Dm7 G7 C^7 A7>").dict(shapes)
```

The bass works from the chord root. Accompaniment voicings end at or below E4. The lead uses E5 as the top of its base inversion and can reach into adjacent octaves. The lead uses `n(...).set(harmony).dict(solo).anchor("e5").voicing()` so each note gets its own attack even when the chord holds. The generated dictionaries inherit Strudel’s `ireal` entries for other chord symbols added by hand.

Algorithmic output is deterministic for the same normalized text, genre, and variation state.

Each take can use any of the twelve chromatic roots. EDM, Jazz, Ambient, Lo-fi and World develop eight chords into a 16-bar progression. The middle four bars contrast with the opening, and the original pair of chords returns under the hook. Blues plays a second 12-bar chorus with an answer over IV. Classical keeps its piano and strings reference and shorter cadential progressions.

The composer derives a six-point contour from the text. Outside Classical, it weighs pitch choices across an entire phrase, favoring small intervals across chord changes and chord tones on held notes and cadences. Two-bar rhythmic figures shape the call and answer. Classical uses its own note-by-note rhythm and voicing rules.

Acoustic piano parts use Strudel’s stereo `piano` samples from [Salamander Grand Piano by Alexander Holm](https://github.com/felixroos/dough-samples#piano) ([CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)). Stronger melody notes start brighter. Release and ambience vary by genre. The player allows up to 1.8 seconds for the samples used by a generated score to load before playback.

### 3. Purposeful layers and form

Each take renders 4–7 roles chosen for the music: drums, bass, harmony, lead, an answering accent or arpeggio, percussion, and texture. Every role has an arrangement mask and a routing purpose:

| Orbit | Roles |
|:---|:---|
| 1 | Drums and percussion |
| 2 | Bass |
| 3 | Harmony |
| 4 | Lead |
| 5 | Countermelody or arpeggiated accent |
| 6 | Texture and air |

Most takes introduce the hook in bars 1–2 and establish the groove by bar 8. The rhythm section drops out in bars 9–10, leaving harmony and a fragment of the melody. Bars 11–12 build to a return of the hook at bar 13. The last bar leaves space for the loop. Blues uses two 12-bar choruses, with the break at bar 13 and the return at bar 17.

Melodies use eight eighth-note slots per bar, including explicit rests and sustains. The opening motif returns, later phrases develop it, and each four-bar ending leaves a beat of space. The answering voice occupies lead rests. Jazz, Blues, and Lo-fi share swing across the rhythmic parts, with shorter melodic gates to preserve those gaps; reverb and release tails can still overlap. Random and Fusion inherit the feel of their drum source.

Classical and Ambient sustain chords. Jazz and Lo-fi use syncopated accompaniment. Jazz pairs a walking bass with ride patterns, while EDM uses offbeat bass and opening synth filters. Each genre provides coordinated instrument combinations. Drum density and fills vary by section. Drum voices have separate velocities and a shared mixer gain.

## Variations

Focused variation buttons are available in algorithmic mode:

| Action | Changes | Preserves |
|:---|:---|:---|
| **New melody** | Lead, answering phrase, and motif-derived arpeggio | Harmony, groove, sounds, form |
| **New groove** | Drum choice, drum dynamics, groove-seeded percussion | Harmony and melody |
| **New arrangement** | Form, sounds, optional roles, techniques, and arrangement FX | Harmony symbols, bass pattern, lead phrase |
| **New take** | Harmony, melody, groove, and arrangement together | Input text and selected genre |

Focused variations patch only the relevant layers in the current editor code, preserving unrelated tone, tempo, sound-polish, and manual edits. **New take** intentionally creates a new musical identity instead.

**New groove** is disabled when the composition has no drums, such as Classical or Ambient.

## Sound Polish

The sound-polish panel can adjust tempo, gain, cutoff, resonance, high-pass filtering, octave, reverb, delay, feedback, rhythmic density, swing, distortion, bit depth, and harmonic tone. Availability is evaluated against the current code: controls at a limit or without a matching musical target are disabled.

Swing and Straighten affect the generated ensemble, including drumless pieces. Focused variations preserve that timing choice and the drum mixer's current gain. Density controls apply to compatible Euclidean comping patterns.

Tone buttons reharmonize the shared progression while preserving its form; a blues take remains 12 bars after a tone change.

Mood buttons are distinct macros:

- **dark:** slower, darker, lower, minor
- **euphoric:** faster, brighter, louder, Lydian, more reverb
- **dreamy:** slower, darker, more reverb/delay, pentatonic
- **aggressive:** faster, louder, denser, more resonant/distorted, Phrygian

With an API key, mood buttons request an AI reinterpretation. Other sound-polish adjustments remain immediate local edits.

## Genre Guide

| Genre | Harmonic/form character |
|:---|:---|
| EDM | Minor, Dorian, major-release, or Phrygian tension profiles |
| Jazz | Major ii–V–I, minor turnaround, or modal bridge with extended chords |
| Classical | Authentic, minor-lament, or deceptive cadences |
| Blues | I7–IV7–V7 12-bar shuffle/slow-burn progression and 24-cycle form |
| Ambient | Suspended Lydian, Dorian orbit, or spacious pentatonic movement |
| Lo-fi | Extended chords, syncopated keys, and a returning two-bar phrase |
| World | Modal drone, open fifths, or harmonic-minor cadence with regional sounds |
| Random | Independently combines harmonic, timbral, and groove sources |
| Fusion | Uses the first selected genre for harmony and combines sounds/groove across selections |

World mode includes Flamenco, Japanese, Indian, Eastern European, and Arabic sound palettes.

## AI Creative Mode and API Keys

Open **API**, select Gemini, Claude, or OpenAI, and save a provider key. AI mode can generate a new interpretation and apply natural-language edits to the current Strudel code.

API key storage is per provider:

- **Session only (default):** the key stays in JavaScript memory for the current page and is cleared on reload or when the tab closes.
- **Persist on this device:** after an explicit disclosure and confirmation, the key is stored as plaintext in browser `localStorage`. Use this only in a trusted browser profile.
- Keys saved by older releases remain in `localStorage` and are marked as persisted rather than silently relabeled as session-only.

This remains a browser-only application. Provider requests and API keys go directly from the browser to the selected provider; no project server secures, proxies, or hides them. Browser extensions, DevTools, malicious code in the trusted parent page, or another user of the same browser profile may access a persisted key.

The focused algorithmic variation buttons are hidden in AI mode; use **New take** or the **Edit** field for creative changes.

## Runtime Isolation

The parent page owns UI state, API keys, provider requests, and orchestration. Strudel and evaluated patterns run in `strudel-host.html`, an iframe with `sandbox="allow-scripts"` and therefore an opaque origin. The parent transfers one `MessagePort` during initialization; subsequent editor commands use that port rather than a persistent global `message` listener.

The parent CSP excludes `unsafe-eval`. Only the sandboxed host permits the evaluation required by Strudel, under a separate restrictive CSP. Because CSP `'self'` does not consistently match an opaque sandbox origin, the child CSP and local external bridge script use a matching nonce. The child retries a bootstrap ping until the parent accepts the one-time `MessagePort` initialization. The Strudel dependency is pinned to `@strudel/repl@1.3.0` and protected by SHA-384 Subresource Integrity. See [Security Architecture](docs/security-architecture.md) for the trust boundaries, invariants, and non-goals.

Audio has two sandbox-specific requirements. A click on the parent page never activates the cross-origin iframe, so the iframe carries `allow="autoplay"` (a permissions-policy delegation, not a sandbox flag) and the host bridge runs Strudel's audio initialization when the parent requests playback; without both, Chrome keeps the editor's `AudioContext` suspended while the status still reads "Playing". The child `script-src` also allows `data:` because the pinned bundle loads its `coarse`/`crush`/`shape` AudioWorklet effects from an embedded `data:` URL. The pinned superdough also never calls `resume()` in its own initialization (an operator-precedence bug), so the bridge resumes the context itself. After each evaluation the host reports the audio state, allowing a grace period for slow output devices; if the browser still blocks it, the host shows an **Enable sound** button inside the editor, whose click is the one user gesture the sandbox can see, and the parent status points to it.

## Project Structure and Tests

```text
index.html                     Matrix interface and parent CSP
index.amber.html               Amber interface and parent CSP
app.js                         Composition engine, provider calls, key storage, and iframe RPC client
strudel-host.html              Sandboxed Strudel host, child CSP, and pinned SRI dependency
strudel-host.js                Validated MessagePort RPC server
package.json                   Node, TypeScript, and Playwright scripts
test/                          Unit and static security regression tests
e2e/                           Playwright browser tests
docs/musicality-checklist.md   A/B listening checklist
docs/security-architecture.md  Browser trust boundaries and threat model
README.md / README-ko.md       English and Korean documentation
```

Install the development tools, then run the checks:

```bash
npm install
npm test
npm run typecheck
npx playwright install
npm run e2e
```

`npm run e2e` starts a local HTTP server automatically and runs desktop Chromium, Firefox, WebKit, and the configured mobile browser projects. On Linux CI or a new machine, Playwright may also require system dependencies; use `npx playwright install --with-deps` when appropriate.

See the [music quality report](docs/music-qa/README.md) for variation coverage, real Web Audio spectrograms, and reproducible `qa:music` / `qa:record` commands.

## Keyboard Shortcuts

| Shortcut | Action |
|:---|:---|
| `Enter` | Generate from the text field, save an API key, or apply an edit |
| `Shift+Enter` | Insert a line break in the text field |
| `Ctrl+Enter` | Re-evaluate the editor |
| `Ctrl+.` | Stop playback |
| `Ctrl+Z` | Undo in the editor |

## License and Credits

Licensed under [AGPL-3.0](LICENSE). The app uses [Strudel](https://strudel.cc) by Alex McLean and contributors, loaded as the pinned `@strudel/repl@1.3.0` browser dependency.
