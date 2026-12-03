# MOTIF — style research and the rules the generator follows

Network note: in the build environment only web *search* worked; the pages themselves could not be opened.
The facts below come from the search results (quoted summaries of the pages) plus general genre knowledge;
each rule says where it comes from. Everything is meant to be checked by ear and corrected.

## Facts found

| Fact | Source |
|---|---|
| Rolling techno bass: leave the first 16th of every beat empty so the bass does not clash with the kick | [Attack Magazine — Rolling Techno (Beat Dissected)](https://www.attackmagazine.com/technique/beat-dissected/rolling-techno/), [Attack — Warehouse rolling techno bass](https://www.attackmagazine.com/technique/tutorials/warehouse-rolling-techno-bass/) |
| Low-velocity (ghost) notes around the main notes make programmed bass feel less mechanical | Attack Magazine (same) |
| One rolling pattern: three 16ths after every kick, an octave flick on the last one of each bar | [Veena — Techno bassline: rolling, polymetric, acid](https://www.veena.studio/make/techno-bassline) |
| Offbeat 8th bass is the workhorse; occasional 16th ghosts and skipped notes for variation; a quieter note on the 16th before the next kick (velocity ~60–70) | [Myloops — melodic techno bassline](https://www.myloops.net/how-to-make-a-melodic-techno-bassline) |
| Ghost notes ~20–30 % of the main velocity, short | [The Producer School — rolling bassline](https://theproducerschool.com/blogs/featured-blogs/building-a-rolling-bassline-like-chris-stussy-the-3-note-pattern-that-defines-modern-tech-house) |
| Example bass steps against a kick on 1/5/9/13: 2, 4, 7, 9, 11, 15 | [Elektronauts — techno bassline for a newbie](https://www.elektronauts.com/t/techno-bassline-for-a-newbie/194529) |
| Minimal techno: few elements, repetition, change through small adjustments ("aesthetic of subtraction"); ~125–130 BPM | [Wikipedia — Minimal techno](https://en.wikipedia.org/wiki/Minimal_techno), [soundwitches — minimal techno](https://note.com/soundwitches/n/nfb073f6bed7b?hl=en) |
| Organic house: ~115–122 BPM, relaxed, warm rounded bass, arpeggios / plucks above | [Wikipedia — Organic house](https://en.wikipedia.org/wiki/Organic_house), [subculturalmusic](https://subculturalmusic.com/organic-house-explained/), [vibesdj BPM chart](https://vibesdj.io/dj-tools/house-bpm-chart) |
| Typical organic house lead is in Phrygian dominant; arpeggio from a single chord through Chord + Arpeggiator, harp-like pluck | [Production Music Live — organic house in Ableton](https://www.productionmusiclive.com/blogs/news/making-organic-house-with-ableton-live-stock-and-pml-deep-premium-vol-6) |
| Phrygian: the ♭2 gives dark tension; e.g. 1–♭2–1–♭7 16th patterns, ♭II as a stab without resolving | [Unison — Phrygian scale](https://unison.audio/phrygian-scale/), [Dubspot — modes](https://blog.dubspot.com/music-theory-modes) |
| Dub / minimal chord stab: a short minor or 7th chord on an offbeat, rhythm extended by delay; polymeter stabs (e.g. 5 steps over 4/4) | [Polarity — classic dub chord](https://polarity.me/bitwig-classic-sounddesign/012-dub-chord/), [Elektronauts — techno stab](https://www.elektronauts.com/t/sound-design-techno-stab/176517?page=4), [Tunary — dub techno](https://tunaryinstruments.com/guides/how-to-make-dub-techno/) |
| Techno bass serves the groove, not the melody; hypnotic, self-sustaining | [EDMProd — what is techno](https://www.edmprod.com/what-is-techno/) |

No reliable definition of "organic techno" was found: MOTIF treats it as the techno groove rules (no bass on the
kick, rolling 16ths) with the organic palette (Phrygian colours, hypnotic ostinato, looser timing) — to be tuned by ear.

## Rules in the generator (src/core.js)

- **BASS, MINIMAL / ORG TECHNO**: never on a kick step (0, 4, 8, 12) — tested over all seeds and densities.
  Archetypes: offbeat, skeletal syncopation, bounce, rolling (MINIMAL); rolling 3/16, offbeat + pickup, gallop (ORG TECHNO).
  Ghost notes from DENSITY 65 %, much softer. Octave flick on the last note of the bar. Short notes (MINIMAL × 0.85).
- **BASS, ORG HOUSE**: offbeat-long, syncopated (may touch the downbeat), call–answer, anticipation; longer notes (× 1.2);
  pitch candidates 5th, octave, ♭7, ♭3 first; SLIDE for glides.
- **LEAD, MINIMAL**: a motif in a cycle of 3, 5, 6 or 7 sixteenths over 4/4 (polymeter), never repeating faster than its cycle.
- **LEAD, ORG HOUSE**: an arpeggio (up / down / up-down / fixed order) over the bar's chord; VARIATION adds chord tones
  (root, 5th, octave, 3rd, 7th, 9th, 11th), from 40 % moves the chord (i–VI–VII …); every second bar answers the first.
- **LEAD, ORG TECHNO**: 16th ostinato in groups (3+3+2, 3+3+3+3+4 …), each group start accented.
- **STAB**: MINIMAL = dub minor-7th chord, 1–2 offbeat hits or a 3/5/6-step cycle; ORG HOUSE = 7th / 9th chords on offbeats,
  push, charleston; ORG TECHNO = 5th + octave percussive hits. Voicing stays in one register.
- **VARIATION 0** = one note (one chord) — only rhythm. **DENSITY** only adds hits (a denser pattern contains the sparser one).
- Phrase ends (every 4th bar and the last bar) may change in the last beat (a note added / dropped, a turnaround).
- SWING 0 = exactly on the grid in every style; up to 100 % it delays the off-16ths by up to 1/8 beat (75 % MPC swing).
  No random timing (an earlier "organic looseness" made every pattern limp and was removed).

## Harmony (v0.10)

| Fact | Source |
|---|---|
| i–VI–III–VII is the melodic-techno staple (Am–F–C–G); i–v–VI–iv another reliable one; i–VII as a two-chord backbone; harmonic-minor lift i–V–VI–V | [WeMakeDanceMusic — melodic techno progressions](https://www.wemakedancemusic.com/en/news/melodic-techno-chord-progressions-guide), [Presetground](https://presetground.com/blogs/news/melodic-techno-chord-progressions), [Chordoo](https://www.chordoo.com/blog/melodic-techno-chord-progressions-for-dark-atmosphere) |
| Deep house: a two-chord minor-9th loop i → iv is among the most common shapes; minor 7ths soften a minor chord; Dorian (IV major) adds brightness | [ChordCreate — house progressions](https://chordcreate.com/blog/house-chord-progressions), [LANDR — EDM, house & techno progressions](https://blog.landr.com/edm-chord-progression/), [finalmartin — melodic house](https://finalmartin.com/best-chord-progressions-for-melodic-house/) |
| Detroit / deep / dub techno: one minor chord (e.g. i9) as a short stab for the whole track; lush voicings with open fifths and suspended seconds; parallel stab shapes | [Attack — theory of parallel chord stabs](https://www.attackmagazine.com/technique/tutorials/the-theory-of-techno-parallel-chord-stabs/), [Attack — Basic Channel-style dub techno](https://www.attackmagazine.com/technique/beat-dissected/basic-channel-style-dub-techno/), [Transmission Samples — dub chords](https://www.transmissionsamples.com/tutorials/sound-design/dub-chords-sound-design) |

Rules in `src/core.js` (HARMONY): VARIATION < 35 % = one chord; 35–65 % = the style's core progressions (MINIMAL: i–iv,
i–VII, i–i–iv–i; ORG HOUSE: i–iv, i–VI–III–VII, i–VII–VI–VII; ORG TECHNO: i–VII, i–VI–III–VII, i–iv); from 65 % the
whole library (i–v–VI–iv, i–VI–VII, i–bII in Phrygian …) and FREE walks by each style's moves (start on i, no chord
twice in a row, end on a chord that leads home, no diminished chords, bII only in the Phrygian scales). Chords are built
from the chosen scale (DORIAN gives IV major, HARM MINOR gives V major). A chord lasts the pattern / the number of chords,
at least half a bar. Bass, lead arpeggio and stab follow it; the first bass note after a change is the chord's root.
Stab shapes widen from 50 %: m9, 7+9 without the 3rd, sus2 (MINIMAL); add9, sus2, 11 (ORG HOUSE); sus4+octave, triad
(ORG TECHNO). Parallel (out-of-key) stabs are not used: bass and lead stay in the scale, they would clash.
