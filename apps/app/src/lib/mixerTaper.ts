/**
 * Console-style fader / meter taper shared by every fader, dB scale and peak meter,
 * so a fader cap at "-12" lines up exactly with the meter's -12 dB segment.
 *
 * Position 0 = -∞ (silence), position 1 = +6 dB. Unity gain (0 dB) sits at 80% travel,
 * giving fine resolution around the mix sweet spot like a real mixing desk.
 */
const TAPER: ReadonlyArray<readonly [pos: number, db: number]> = [
  [0, -72],
  [0.1, -48],
  [0.22, -36],
  [0.36, -24],
  [0.53, -12],
  [0.66, -6],
  [0.8, 0],
  [1, 6],
];

export const MIN_DB = -72;
export const MAX_DB = 6;
export const MAX_GAIN = 2;

/** dB marks printed on the scale between fader and meter. */
export const SCALE_MARKS = [6, 0, -6, -12, -24, -36, -48] as const;

/** Positions at or below this are treated as fully closed (-∞). */
const CLOSED_POS = 0.004;

export function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function dbToPos(db: number): number {
  if (!Number.isFinite(db) || db <= MIN_DB) return 0;
  if (db >= MAX_DB) return 1;
  for (let i = 1; i < TAPER.length; i++) {
    const [p1, d1] = TAPER[i]!;
    if (db <= d1) {
      const [p0, d0] = TAPER[i - 1]!;
      return p0 + ((db - d0) / (d1 - d0)) * (p1 - p0);
    }
  }
  return 1;
}

export function posToDb(pos: number): number {
  if (pos <= CLOSED_POS) return Number.NEGATIVE_INFINITY;
  if (pos >= 1) return MAX_DB;
  for (let i = 1; i < TAPER.length; i++) {
    const [p1, d1] = TAPER[i]!;
    if (pos <= p1) {
      const [p0, d0] = TAPER[i - 1]!;
      return d0 + ((pos - p0) / (p1 - p0)) * (d1 - d0);
    }
  }
  return MAX_DB;
}

export function gainToDb(gain: number): number {
  return gain <= 1e-5 ? Number.NEGATIVE_INFINITY : 20 * Math.log10(gain);
}

export function dbToGain(db: number): number {
  return Number.isFinite(db) ? Math.pow(10, db / 20) : 0;
}

export function gainToPos(gain: number): number {
  return dbToPos(gainToDb(gain));
}

export function posToGain(pos: number): number {
  return Math.min(MAX_GAIN, dbToGain(posToDb(clamp01(pos))));
}

/** "+1.5", "0.0", "-12.3", "-∞" */
export function formatDb(db: number): string {
  if (!Number.isFinite(db) || db <= MIN_DB) return "-∞";
  const rounded = Math.round(db * 10) / 10;
  if (rounded === 0) return "0.0";
  return rounded > 0 ? `+${rounded.toFixed(1)}` : rounded.toFixed(1);
}
