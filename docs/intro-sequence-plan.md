# THE INVITATION: Intro Sequence Plan (v1, built)

**Run it:** serve the project root and open `intro/index.html`. For example, run `python3 -m http.server 8765` and go to `http://localhost:8765/intro/`.
- `?t=17.9` starts at a given second.
- `?pause` freezes the frame.
- `?debug` adds a scrubber. Space plays and pauses; the arrow keys step one frame, or one second with Shift.
- `?code=ABC123` shows "Invitation no. ABC123" on the title.

When the player accepts, the page fires `window` event `vanta:intro-accepted`.

## Core decision: motion graphics in code, AI only for still images

| Layer | Made with | Why |
|---|---|---|
| All motion: cuts, slabs, letter-card slams, impact frames, speed lines, shake, wipes, the stamp hit, the card vortex, the title ring, embers | **Code** ([intro/intro.js](../intro/intro.js)), running live inside VANTA | P5-style editing is graphic design on a timeline, with hand-timed frames. Code holds exact frames, renders sharply at any size and can be personalised. The title must idle forever, so it can't be a baked video. |
| Illustrated plates and cut-outs | **Higgsfield stills** (Nano Banana 3), plus background removal | Cheap at about 0.75 credits each. Each still is animated in code. |
| AI video | **Dropped.** | The Kling seal test was slow and broke physics (the stamp slid instead of striking). Seedance Flash needs the Plus plan. |
| Sound | **None in v1.** The lab venue has no speakers. | The edit lands on picture alone. An ElevenLabs Dracula voice is planned for v2. |

**Motion grammar** (taken frame by frame from the P5 reference):
- Drawn layers hold each drawing for 2 frames ("on twos", 12 fps).
- Slams pop one letter per frame at 24 fps.
- Impacts are a 2-frame inverted frame, then speed lines and shake.
- The cut-paper shards "boil", redrawn 8 times a second.
- Dracula's monologue text alone moves smoothly. He never hurries.

## Visual direction: "The aristocrat who refuses to shout"

P5's graphic grammar (hard diagonal cuts, skewed panels, halftone, cut-paper shapes, typographic slams) plus Dracula's restraint (calm serif type, long still holds). The rhythm is **stillness → slash → stillness**. The loudness is in the editing, never in the voice.

**Palette, with colour as a story signal**
- Warm black `#0B0809`: the void, never pure #000
- Ivory `#EDE3D0`: all body text
- Vermilion `#D7261E`: graphic slashes and emphasis words (the "P5" energy)
- Oxblood `#5E0A10`: atmosphere, vignettes, silk
- Tarnished gold `#B8975A`: **only appears when Dracula is present** (his words, seal, title ornament). Later in the ARG, gold showing up anywhere in VANTA means he is watching.

**Type**
- Monologue: Cormorant Garamond Italic (ivory)
- Title lockup: wide-tracked serif caps (as in the contact sheet), "THE" small above "INVITATION", diamond ornament under it
- Emphasis words ("How fascinating.", "my undivided attention.", "an invitation") break into **serif letter-cards**: each letter on its own skewed ivory/red/black card, snapping on one per frame. This nods to P5's calling-card collage but uses our own serif system.

**IP guardrail:** describe the style, don't copy it. Don't use P5's fonts, logo, calling-card art, UI assets or music, and leave "Persona 5" out of AI prompts. Spelling out the graphic grammar also gives better prompt results.

**For the VANTA browser itself:** the same system, turned down. Warm-black chrome, ivory text, vermilion used only as small accents (the active tab is a skewed red underline, focus rings are a slash). The cinematic is the theatrical version of the browser's quiet one.

## Order (merges storyboard 1 + contact sheet 2)

Cold open (the hijack) → Dracula's 4 lines → seal/envelope → **"μLearn presents"** → **THE INVITATION** → idle until key press.
(The storyboard puts "μLearn presents" last, but the sequence has to land on the title, so the credit moves to just before it, as in a film.)

## Shot list (42.4 s to the prompt, then idle)

| # | Time (s) | Visual | Assets | Text |
|---|---|---|---|---|
| 00 | 0–2.8 | VANTA onboarding stalls and glitches. A subliminal 2-frame flash reads "I have been expecting you." A red hairline cuts the screen and the halves slide apart. | code | — |
| 01 | 2.8–7.6 | Gothic cloister, cut in on a widening diagonal band, slow push. Exits on a red cut-paper wipe. | 01-arcade | "For centuries, I have watched humanity" |
| 02 | 7.6–13.6 | Roman-numeral clock with a 3D vortex of playing cards, numerals and clock hands flying past the camera. Ends on an impact frame. | 02-clock + code | "search for answers to questions it was never prepared to ask." |
| 03 | 13.6–20.4 | Dracula cut-out slides in over red with boiling black and oxblood shards. | 03-dracula-watch-cutout | "Yet you defied what should have been inevitable." → **"How fascinating."** slam |
| 04 | 20.4–27.8 | Eyelid mask opens on a single glaring eye, slow push. On the slam: crash zoom, speed lines from the iris. The lid closes. | 04-dracula-glare-c2 | "I confess, your defiance has earned what few mortals ever have:" → **"my undivided attention."** |
| 05 | 27.8–36.4 | The stamp approaches, rises in anticipation, then drops in 3 frames. Impact: plate swaps to the stamped seal, flash, shake, wax splatter, speed lines. The stamp snaps away and a gold glint crosses the crest. | 05-seal-before/after, 05-stamp-cutout | "Consider this" **"an invitation,"** (gold slam) "though I cannot promise you will remain unchanged by its acceptance." |
| 06 | 36.4–39.8 | Black. "μLearn presents" typed with a block cursor, diamond rule. | code | μLearn presents |
| 07 | 39.8 → ∞ | Title over the ornate ring, a code-drawn clock bezel turning, embers. "THE" settles in gold, "INVITATION" letters fly in on twos, red slash flare, gold ornament draws. "Press any key to accept" breathes. Input → fade to black and fire the event. | 07-title-bg + code | THE INVITATION |

## Credit use

- **Balance:** 140.5 left on 2026-12-20, out of 170 at the start.
- **Floor:** keep at least 120 credits in reserve.
- **Spent so far:** about 19.5 on stills, edits and cut-outs, plus 10 on the rejected Kling video test.
- **Rejected stills** are kept in `assets/frames/rejected/` for reference:
  - the chess shot, which read as "too AI";
  - the eyes that looked too young;
  - an eye that was accurate but soft.

## Lessons for image prompts
- Ask for flat screen-print or ink. No glow, light bursts, gradients or 3D rendering, because those read as "AI".
- For the character, use a crop of the user's own design as the reference image, not a written description. Age cues to keep:
  - a small iris with white showing around it;
  - a low, heavy brow hooding the eye;
  - a deep shadow at the inner corner;
  - fine lines under the eye.

## Decisions
- **The sequel is not named** anywhere in this sequence. The title is THE INVITATION only.
- **Silent v1.** Every beat is readable and lands without audio. Reading time per line: at least 0.3 s per word, plus a 1 s hold.
- **Voice v2 (later):** Dracula VO through ElevenLabs, layered on the same timeline for venues with speakers.
- **Before shipping inside offline VANTA:** vendor the Cormorant Garamond and Bodoni Moda font files. They load from Google Fonts for now.

## Open questions
- What stack is VANTA built on? (This decides how the sequence is embedded.)
