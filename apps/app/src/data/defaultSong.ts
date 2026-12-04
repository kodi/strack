import { cellKey, type SongDocument } from "@strack/schema";

export const CHANNEL_PALETTE = [
  "#f6b73c", // amber
  "#38c6f4", // cyan
  "#38e29d", // emerald
  "#f25f5c", // coral
  "#b48eff", // violet
  "#f472b6", // pink
  "#fb923c", // orange
  "#a3e635", // lime
] as const;

export function createStarterSong(): SongDocument {
  const chDrums = "ch-drums";
  const chBass = "ch-bass";
  const chChords = "ch-chords";
  const chLead = "ch-lead";

  const scIntro = "sc-intro";
  const scGroove = "sc-groove";
  const scPeak = "sc-peak";

  return {
    version: 1,
    id: "starter-night-drive",
    title: "NIGHT DRIVE 124",
    bpm: 124,
    quantize: 1,
    masterGain: 0.8,
    mixerCode: "",
    globalCode: `// Global setup shared across all cells
// Use samples(...), shared scales, chords, or helper functions here
const rootScale = "C:minor"
const prog = "<0 5 3 4>"`,
    channels: [
      {
        id: chDrums,
        name: "DRUMS",
        color: CHANNEL_PALETTE[0],
        orbit: 0,
        muted: false,
        solo: false,
        gain: 0.45,
        lpf: 20000,
        lpq: 1,
        pan: 0.5,
        activeSceneId: scGroove,
      },
      {
        id: chBass,
        name: "BASS",
        color: CHANNEL_PALETTE[1],
        orbit: 1,
        muted: false,
        solo: false,
        gain: 0.95,
        lpf: 20000,
        lpq: 1,
        pan: 0.5,
        activeSceneId: scGroove,
      },
      {
        id: chChords,
        name: "CHORDS",
        color: CHANNEL_PALETTE[2],
        orbit: 2,
        muted: false,
        solo: false,
        gain: 0.7,
        lpf: 20000,
        lpq: 1,
        pan: 0.5,
        activeSceneId: scGroove,
      },
      {
        id: chLead,
        name: "ARP",
        color: CHANNEL_PALETTE[3],
        orbit: 3,
        muted: false,
        solo: false,
        gain: 0.8,
        lpf: 20000,
        lpq: 1,
        pan: 0.5,
        activeSceneId: scGroove,
      },
    ],
    scenes: [
      { id: scIntro, name: "01 INTRO" },
      { id: scGroove, name: "02 GROOVE" },
      { id: scPeak, name: "03 BREAK / PEAK" },
    ],
    cells: {
      [cellKey(chDrums, scIntro)]: `s("bd*4, [- hh]*4")
  .gain(".9 .45")
  .room(.15)`,
      [cellKey(chBass, scIntro)]: `note("<c2 c2 ab1 g1>")
  .s("sawtooth")
  .lpf(420)
  .decay(.35).sustain(.2)
  .gain(.75)`,
      [cellKey(chChords, scIntro)]: `note("<[c3,eb3,g3] [ab2,c3,eb3] [f2,ab2,c3] [g2,b2,d3]>")
  .s("triangle")
  .lpf(1200)
  .attack(.08).release(.6)
  .room(.45)
  .gain(.55)`,
      [cellKey(chLead, scIntro)]: ``,

      [cellKey(chDrums, scGroove)]: `stack(
  s("bd*4"),
  s("~ cp ~ cp").gain(.85),
  s("hh*8").gain(".3 .55 .35 .65")
).room(.15)`,
      [cellKey(chBass, scGroove)]: `note("c2 [c2 eb2] [~ c2] g1")
  .s("sawtooth")
  .lpf(sine.range(380, 1100).slow(4))
  .lpq(4)
  .decay(.22).sustain(.15)
  .gain(.8)`,
      [cellKey(chChords, scGroove)]: `n(prog.add("<[0,2,4,6]>"))
  .scale(rootScale)
  .s("sawtooth")
  .lpf(1600)
  .attack(.02).decay(.25).sustain(.1)
  .struct("~ x ~ [x ~]")
  .delay(.25).room(.35)
  .gain(.5)`,
      [cellKey(chLead, scGroove)]: `n("0 2 4 7 4 2 5 3")
  .scale("C4:minor")
  .s("square")
  .lpf(2200)
  .decay(.14).sustain(0)
  .delay(".35:.25:.4")
  .pan(sine.range(.3, .7).slow(3))
  .gain(.42)`,

      [cellKey(chDrums, scPeak)]: `stack(
  s("bd(5,8)"),
  s("~ [sd,cp] ~ [sd,cp]"),
  s("[hh oh]*4").gain(".4 .5")
).room(.2)`,
      [cellKey(chBass, scPeak)]: `note("c2*2 [eb2 f2] [g2 f2] [eb2 g1]")
  .s("sawtooth")
  .lpf(1400).lpq(6)
  .decay(.18).sustain(.1)
  .gain(.85)`,
      [cellKey(chChords, scPeak)]: `n(prog.add("<[0,2,4,7]>"))
  .scale("C4:minor")
  .s("supersaw")
  .lpf(2400)
  .struct("x ~ x ~ ~ x ~ x")
  .decay(.22).sustain(.05)
  .room(.45).delay(.3)
  .gain(.48)`,
      [cellKey(chLead, scPeak)]: `n("7 9 7 4 5 7 4 2".fast(2))
  .scale("C4:minor")
  .s("triangle")
  .lpf(3600)
  .decay(.12).sustain(0)
  .delay(".4:.1875:.45")
  .room(.35)
  .gain(.5)`,
    },
  };
}
