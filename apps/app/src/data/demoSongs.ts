import { cellKey, type ChannelStrip, type SongDocument } from "@strack/schema";
import { CHANNEL_PALETTE, createStarterSong } from "@/data/defaultSong";

function strip(
  id: string,
  name: string,
  color: string,
  orbit: number,
  gain: number,
  activeSceneId: string | null,
): ChannelStrip {
  return {
    id,
    name,
    color,
    orbit,
    muted: false,
    solo: false,
    gain,
    lpf: 20000,
    pan: 0.5,
    activeSceneId,
  };
}

/** Happy Euro trance in D major: I – V – vi – IV, rolling offbeat bass, gated supersaws. */
export function createEuphoriaSong(): SongDocument {
  const drums = "ch-drums";
  const bass = "ch-bass";
  const pads = "ch-pads";
  const lead = "ch-lead";

  const intro = "sc-intro";
  const breakdown = "sc-breakdown";
  const drop = "sc-drop";

  return {
    version: 1,
    id: "demo-euphoria",
    title: "EUPHORIA 138",
    bpm: 138,
    quantize: 1,
    masterGain: 1,
    mixerCode: `// MIXER: edit here or with the faders, both stay in sync. ⌘↵ applies.
// gain in dB · pan -1 (L) … 1 (R) · lpf in Hz (20000 = open)
// Any value can be a pattern, e.g. gain: sine.range(-12, -3).slow(8) or lpf: "<800 4000>"
mixer({
  master: { gain: 0 },
  drums: { gain: -5.2 },
  bass: { gain: -2.5 },
  // Classic trance filter sweep: opens and closes over 16 bars
  supersaw: { gain: -3.1, lpf: sine.range(900, 6000).slow(16) },
  hook: { gain: -2.5 },
})
`,
    globalCode: `// Shared harmony: D major, I – V – vi – IV (one chord per bar)
const roots = "<d2 a1 b1 g1>"
const chords = "<[d3,f#3,a3,d4] [c#3,e3,a3,c#4] [d3,f#3,b3,d4] [d3,g3,b3,d4]>"
// The hook, as D major scale degrees (7 = D5)
const hook = "<[9 7 9 11 9 7 4 7] [8 6 8 11 8 6 4 6] [9 7 9 12 9 7 5 7] [10 9 7 9 ~ 7 9 ~]>"`,
    channels: [
      strip(drums, "DRUMS", CHANNEL_PALETTE[0], 0, 0.55, drop),
      strip(bass, "BASS", CHANNEL_PALETTE[1], 1, 0.75, drop),
      strip(pads, "SUPERSAW", CHANNEL_PALETTE[4], 2, 0.7, drop),
      strip(lead, "HOOK", CHANNEL_PALETTE[5], 3, 0.75, drop),
    ],
    scenes: [
      { id: intro, name: "01 INTRO" },
      { id: breakdown, name: "02 BREAKDOWN" },
      { id: drop, name: "03 DROP" },
    ],
    cells: {
      [cellKey(drums, intro)]: `stack(
  s("bd*4"),
  s("[~ oh]*4").gain(.3),
  s("hh*16").gain(".12 .2")
).bank("RolandTR909")`,
      [cellKey(bass, intro)]: `note(roots)
  .struct("[~ x x x]*4")
  .s("sawtooth")
  .lpf(sine.range(300, 900).slow(8))
  .decay(.1).sustain(0)
  .gain(.6)`,
      [cellKey(pads, intro)]: `note(chords)
  .s("supersaw")
  .lpf(sine.range(500, 1600).slow(8))
  .attack(.3).release(.8)
  .room(.5)
  .gain(.25)`,
      [cellKey(lead, intro)]: ``,

      [cellKey(drums, breakdown)]: `// Snare roll building into the drop
s("sd*<4 8 16 32>")
  .bank("RolandTR909")
  .gain(saw.range(.1, .5).slow(4))
  .room(.4)`,
      [cellKey(bass, breakdown)]: `note(roots)
  .s("sine")
  .attack(.2).release(.8)
  .gain(.4)`,
      [cellKey(pads, breakdown)]: `note(chords)
  .s("supersaw")
  .attack(.6).release(1.5)
  .lpf(2400)
  .room(.8)
  .gain(.25)`,
      [cellKey(lead, breakdown)]: `n(hook)
  .scale("D4:major")
  .s("triangle")
  .decay(.3).sustain(.3)
  .delay(".3:.375:.4")
  .room(.7)
  .gain(.55)`,

      [cellKey(drums, drop)]: `stack(
  s("bd*4"),
  s("~ cp ~ cp").gain(.6),
  s("[~ oh]*4").gain(.4),
  s("hh*16").gain(".15 .25")
).bank("RolandTR909")
  .room(.1)`,
      [cellKey(bass, drop)]: `note(roots)
  .struct("[~ x x x]*4")
  .s("sawtooth")
  .lpf(1100).lpq(5)
  .decay(.12).sustain(0)
  .gain(.8)`,
      [cellKey(pads, drop)]: `// Trance gate: chopped 16ths
note(chords)
  .s("supersaw")
  .struct("[x x ~ x]*4")
  .decay(.14).sustain(.15)
  .lpf(3200)
  .delay(.2).room(.4)
  .gain(.25)`,
      [cellKey(lead, drop)]: `n(hook)
  .scale("D4:major")
  .s("supersaw")
  .lpf(5000)
  .decay(.2).sustain(.4)
  .delay(".25:.375:.35")
  .room(.4)
  .gain(.5)`,
    },
  };
}

/** Swung lo-fi groove: ii – V – I – VI in C, Rhodes comping, vibraphone melody. */
export function createSundayTapeSong(): SongDocument {
  const drums = "ch-drums";
  const keys = "ch-keys";
  const bass = "ch-bass";
  const vibes = "ch-vibes";

  const loop = "sc-loop";
  const solo = "sc-solo";

  return {
    version: 1,
    id: "demo-sunday-tape",
    title: "SUNDAY TAPE 84",
    bpm: 84,
    quantize: 1,
    masterGain: 0.85,
    mixerCode: "",
    globalCode: `// Shared changes: ii – V – I – VI in C (one chord per bar)
const changes = "<Dm9 G13 C^9 A7b13>"
// Lazy 8th-note swing used by every channel
const lazy = (pat) => pat.swingBy(1/3, 4)`,
    channels: [
      strip(drums, "DRUMS", CHANNEL_PALETTE[0], 0, 0.5, loop),
      strip(keys, "RHODES", CHANNEL_PALETTE[2], 1, 0.65, loop),
      strip(bass, "BASS", CHANNEL_PALETTE[1], 2, 0.85, loop),
      strip(vibes, "VIBES", CHANNEL_PALETTE[4], 3, 0.8, loop),
    ],
    scenes: [
      { id: loop, name: "01 TAPE LOOP" },
      { id: solo, name: "02 VIBES SOLO" },
    ],
    cells: {
      [cellKey(drums, loop)]: `lazy(stack(
  s("bd ~ [~ bd] ~").gain(.8),
  s("~ sd").gain(.55).room(.25),
  s("hh*8").gain(".2 .32")
)).lpf(4500)`,
      [cellKey(keys, loop)]: `lazy(chord(changes)
  .voicing()
  .struct("[x ~ ~ x] [~ x ~ ~]"))
  .s("gm_epiano1")
  .room(.4)
  .gain(.55)`,
      [cellKey(bass, loop)]: `lazy(note("<[d2 ~ ~ a1] [g1 ~ ~ d2] [c2 ~ ~ g1] [a1 ~ e2 c#2]>"))
  .s("triangle")
  .lpf(500)
  .decay(.4).sustain(.4)
  .gain(.75)`,
      [cellKey(vibes, loop)]: `// Sparse answer phrases every other bar
lazy(note("<[~ ~ ~ ~ ~ ~ e5 d5] ~ [~ ~ ~ ~ ~ ~ g5 e5] ~>"))
  .s("gm_vibraphone")
  .room(.5)
  .gain(.45)`,

      [cellKey(drums, solo)]: `lazy(stack(
  s("bd ~ [~ bd] [~ bd]").gain(.8),
  s("~ sd").gain(.6).room(.25),
  s("hh*8").gain(".2 .32"),
  s("~ ~ ~ ~ ~ ~ oh ~").gain(.2)
)).lpf(5000)`,
      [cellKey(keys, solo)]: `chord(changes)
  .voicing()
  .s("gm_epiano1")
  .room(.5)
  .gain(.45)`,
      [cellKey(bass, solo)]: `lazy(note("<[d2 ~ f2 a1] [g1 ~ b1 d2] [c2 ~ e2 g1] [a1 ~ e2 c#2]>"))
  .s("triangle")
  .lpf(550)
  .decay(.4).sustain(.4)
  .gain(.75)`,
      [cellKey(vibes, solo)]:
        `lazy(note("<[a4 ~ c5 e5 ~ d5 ~ ~] [b4 ~ d5 f5 e5 ~ d5 ~] [e5 ~ ~ g5 ~ ~ e5 d5] [c#5 ~ e5 ~ f5 ~ e5 ~]>"))
  .s("gm_vibraphone")
  .delay(".3:.25:.3")
  .room(.5)
  .gain(.5)`,
    },
  };
}

/** A fresh, nearly empty song: four channels, two scenes, one example cell. */
export function createBlankSong(): SongDocument {
  const channels = ["CH 01", "CH 02", "CH 03", "CH 04"].map((name, i) =>
    strip(`ch-${i + 1}`, name, CHANNEL_PALETTE[i] ?? CHANNEL_PALETTE[0], i, 0.8, "sc-1"),
  );
  return {
    version: 1,
    id: "blank",
    title: "UNTITLED",
    bpm: 120,
    quantize: 1,
    masterGain: 1,
    mixerCode: "",
    globalCode: `// Global setup shared across all cells
// Use samples(...), shared scales, chords, or helper functions here`,
    channels,
    scenes: [
      { id: "sc-1", name: "01 SCENE 1" },
      { id: "sc-2", name: "02 SCENE 2" },
    ],
    cells: {
      [cellKey("ch-1", "sc-1")]: `// Type a Strudel pattern, then press ⌘↵ (Ctrl+Enter)
s("bd*4, [~ hh]*4")`,
    },
  };
}

export interface DemoSongEntry {
  key: string;
  title: string;
  bpm: number;
  style: string;
  blurb: string;
  create: () => SongDocument;
}

export const DEMO_SONGS: ReadonlyArray<DemoSongEntry> = [
  {
    key: "euphoria",
    title: "EUPHORIA 138",
    bpm: 138,
    style: "EURO TRANCE",
    blurb: "Happy D-major hook, rolling offbeat bass, gated supersaws. Intro → breakdown → drop.",
    create: createEuphoriaSong,
  },
  {
    key: "night-drive",
    title: "NIGHT DRIVE 124",
    bpm: 124,
    style: "SYNTHWAVE",
    blurb: "Dark C-minor groove with filtered saw bass, chord stabs and a delayed arp.",
    create: createStarterSong,
  },
  {
    key: "sunday-tape",
    title: "SUNDAY TAPE 84",
    bpm: 84,
    style: "LO-FI",
    blurb: "Swung ii–V–I with Rhodes comping, a walking bass and a vibraphone solo.",
    create: createSundayTapeSong,
  },
];
