import type { ChannelStrip, SongDocument } from "@strack/schema";
import { parse } from "acorn";
import { dbToGain, gainToDb, MAX_GAIN } from "@/lib/mixerTaper";

/**
 * "Mixer as code": a `mixer({ ... })` block that mirrors the GUI channel strips.
 *
 *   mixer({
 *     master: { gain: 0 },
 *     drums: { gain: -5.2, pan: -0.2, lpf: 3200, lpq: 6 },
 *     pads: { lpf: sine.range(800, 5000).slow(16) },   // automation
 *   })
 *
 * Units in code are musician units: gain in dB, pan -1 (L) … 1 (R), lpf in Hz, lpq (resonance) 0..50.
 * The GUI stores linear gain, pan 0..1, lpf Hz and lpq as-is; the helpers below convert both ways.
 *
 * GUI → code edits only ever touch one numeric literal (or insert one property), so hand-written
 * code, comments and pattern-valued entries survive. Non-literal values are never rewritten.
 */

export type MixerParam = "gain" | "pan" | "lpf" | "lpq";
export const MIXER_PARAMS: ReadonlyArray<MixerParam> = ["gain", "pan", "lpf", "lpq"];
export const MAX_LPQ = 50;
export const MASTER_LABEL = "master";

const RESERVED = new Set([
  "break",
  "case",
  "catch",
  "class",
  "const",
  "continue",
  "default",
  "delete",
  "do",
  "else",
  "export",
  "for",
  "function",
  "if",
  "import",
  "in",
  "let",
  "new",
  "return",
  "switch",
  "this",
  "throw",
  "try",
  "var",
  "void",
  "while",
  "with",
  "yield",
]);

/**
 * Stable, unique JS identifier per channel, derived from its name (`DRUMS` → `drums`).
 * Shared by the mixer block and the Strudel exporter. `master` is reserved for the master bus.
 */
export function channelLabels(channels: ReadonlyArray<ChannelStrip>): Map<string, string> {
  const taken = new Set<string>([MASTER_LABEL]);
  const labels = new Map<string, string>();
  channels.forEach((channel, index) => {
    let base = channel.name
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, "_")
      .replace(/^_+|_+$/g, "");
    if (!base) base = `ch${index + 1}`;
    if (/^\d/.test(base)) base = `ch_${base}`;
    if (RESERVED.has(base)) base = `${base}_ch`;
    let label = base;
    for (let n = 2; taken.has(label); n++) label = `${base}_${n}`;
    taken.add(label);
    labels.set(channel.id, label);
  });
  return labels;
}

// --- Unit conversion ------------------------------------------------------------------------

function trimNumber(n: number, digits: number): string {
  const s = n.toFixed(digits);
  return s.includes(".") ? s.replace(/\.?0+$/, "") : s;
}

/** State value → literal text in code units. */
export function formatMixerValue(param: MixerParam, stateValue: number): string {
  if (param === "gain") {
    const db = gainToDb(stateValue);
    if (!Number.isFinite(db)) return "-Infinity";
    const text = trimNumber(Math.round(db * 10) / 10, 1);
    return text === "-0" ? "0" : text;
  }
  if (param === "pan") {
    const text = trimNumber(Math.round((stateValue - 0.5) * 200) / 100, 2);
    return text === "-0" ? "0" : text;
  }
  if (param === "lpq") return trimNumber(Math.round(stateValue * 10) / 10, 1);
  return String(Math.round(stateValue));
}

/** Code value → state value, or an error message when out of range. */
export function codeToStateValue(
  param: MixerParam,
  value: number,
): { ok: true; value: number } | { ok: false; error: string } {
  if (Number.isNaN(value)) return { ok: false, error: `${param} is not a number` };
  if (param === "gain") {
    if (value > 6.03) return { ok: false, error: `gain ${value} dB is above the +6 dB maximum` };
    return { ok: true, value: Math.min(MAX_GAIN, dbToGain(value)) };
  }
  if (param === "pan") {
    if (value < -1 || value > 1)
      return { ok: false, error: `pan ${value} must be between -1 and 1` };
    return { ok: true, value: (value + 1) / 2 };
  }
  if (param === "lpq") {
    if (value < 0 || value > MAX_LPQ) {
      return { ok: false, error: `lpq ${value} must be between 0 and ${MAX_LPQ}` };
    }
    return { ok: true, value };
  }
  if (value < 20 || value > 20000) {
    return { ok: false, error: `lpf ${value} Hz must be between 20 and 20000` };
  }
  return { ok: true, value };
}

/** Automation sample (code units) → state value, clamped instead of rejected. */
export function automationToStateValue(param: MixerParam, value: number): number {
  if (param === "gain") return Math.min(MAX_GAIN, dbToGain(Math.min(6, value)));
  if (param === "pan") return (Math.max(-1, Math.min(1, value)) + 1) / 2;
  if (param === "lpq") return Math.max(0, Math.min(MAX_LPQ, value));
  return Math.max(20, Math.min(20000, value));
}

function isDefault(param: MixerParam, stateValue: number): boolean {
  if (param === "pan") return Math.abs(stateValue - 0.5) < 0.005;
  if (param === "lpf") return stateValue >= 19900;
  if (param === "lpq") return !Number.isFinite(stateValue) || Math.abs(stateValue - 1) < 0.05;
  return Math.abs(stateValue - 1) < 1e-4;
}

// --- Generation -----------------------------------------------------------------------------

export const MIXER_CODE_HEADER = `// MIXER: edit here or with the faders, both stay in sync. ⌘↵ applies.
// gain in dB · pan -1 (L) … 1 (R) · lpf in Hz (20000 = open) · lpq = lpf resonance 0 … 50
// Any value can be a pattern, e.g. gain: sine.range(-12, -3).slow(8) or lpf: "<800 4000>"`;

/** Builds the block from the current strips (used while the song has no hand-written block). */
export function generateMixerCode(song: SongDocument): string {
  const labels = channelLabels(song.channels);
  const lines = [`  ${MASTER_LABEL}: { gain: ${formatMixerValue("gain", song.masterGain)} },`];
  for (const channel of song.channels) {
    const props = [`gain: ${formatMixerValue("gain", channel.gain)}`];
    if (!isDefault("pan", channel.pan)) props.push(`pan: ${formatMixerValue("pan", channel.pan)}`);
    if (!isDefault("lpf", channel.lpf)) props.push(`lpf: ${formatMixerValue("lpf", channel.lpf)}`);
    if (!isDefault("lpq", channel.lpq)) props.push(`lpq: ${formatMixerValue("lpq", channel.lpq)}`);
    lines.push(`  ${labels.get(channel.id)}: { ${props.join(", ")} },`);
  }
  return `${MIXER_CODE_HEADER}\nmixer({\n${lines.join("\n")}\n})\n`;
}

/** The code shown in the MIXER editor: the stored block, or one generated from the strips. */
export function effectiveMixerCode(song: SongDocument): string {
  return song.mixerCode.trim() ? song.mixerCode : generateMixerCode(song);
}

// --- AST helpers ----------------------------------------------------------------------------

interface Node {
  type: string;
  start: number;
  end: number;
  [key: string]: unknown;
}

interface PropertyNode extends Node {
  key: Node & { name?: string; value?: unknown };
  value: Node;
  computed: boolean;
}

interface ObjectNode extends Node {
  properties: PropertyNode[];
}

function propertyName(prop: PropertyNode): string | null {
  if (prop.type !== "Property" || prop.computed) return null;
  if (prop.key.type === "Identifier") return String(prop.key.name);
  if (prop.key.type === "Literal") return String(prop.key.value);
  return null;
}

function findProperty(obj: ObjectNode, name: string): PropertyNode | undefined {
  return obj.properties.find((p) => propertyName(p) === name);
}

/** Locates the top-level `mixer({ ... })` object literal. Null when absent or unparsable. */
function findMixerObject(code: string): ObjectNode | null {
  let program: Node;
  try {
    program = parse(code, { ecmaVersion: "latest", sourceType: "script" }) as unknown as Node;
  } catch {
    return null;
  }
  for (const stmt of program.body as Node[]) {
    if (stmt.type !== "ExpressionStatement") continue;
    const expr = stmt.expression as Node;
    if (expr.type !== "CallExpression") continue;
    const callee = expr.callee as Node & { name?: string };
    const [arg] = expr.arguments as Node[];
    if (
      callee.type === "Identifier" &&
      callee.name === "mixer" &&
      arg?.type === "ObjectExpression"
    ) {
      return arg as ObjectNode;
    }
  }
  return null;
}

/** True for plain numeric literals the GUI may overwrite (`-5.2`, `3200`, `-Infinity`). */
function isNumericLiteral(node: Node): boolean {
  if (node.type === "Literal") return typeof node.value === "number";
  if (node.type === "Identifier") return node.name === "Infinity";
  if (node.type === "UnaryExpression" && (node.operator === "-" || node.operator === "+")) {
    return isNumericLiteral(node.argument as Node);
  }
  return false;
}

function splice(code: string, start: number, end: number, insert: string): string {
  return code.slice(0, start) + insert + code.slice(end);
}

function indentOf(code: string, pos: number): string {
  const lineStart = code.lastIndexOf("\n", pos - 1) + 1;
  const match = /^[ \t]*/.exec(code.slice(lineStart, pos));
  return match?.[0] ?? "  ";
}

function isIdentifier(label: string): boolean {
  return /^[A-Za-z_$][\w$]*$/.test(label);
}

/**
 * Writes one GUI value into the block: replaces the numeric literal, or inserts the property /
 * channel entry when missing. Returns the code unchanged when the value is a pattern expression
 * (automation stays authoritative in code) or when there is no parsable `mixer({...})` call.
 */
export function setMixerValue(
  code: string,
  label: string,
  param: MixerParam,
  valueText: string,
): string {
  const root = findMixerObject(code);
  if (!root) return code;

  const entry = findProperty(root, label);
  if (!entry) {
    const last = root.properties.at(-1);
    const key = isIdentifier(label) ? label : JSON.stringify(label);
    if (!last) {
      return splice(
        code,
        root.start + 1,
        root.start + 1,
        `\n  ${key}: { ${param}: ${valueText} },\n`,
      );
    }
    const indent = indentOf(code, root.properties[0]?.start ?? last.start);
    return splice(code, last.end, last.end, `,\n${indent}${key}: { ${param}: ${valueText} }`);
  }

  if (entry.value.type !== "ObjectExpression") return code;
  const obj = entry.value as ObjectNode;
  const prop = findProperty(obj, param);
  if (prop) {
    if (!isNumericLiteral(prop.value)) return code;
    if (code.slice(prop.value.start, prop.value.end) === valueText) return code;
    return splice(code, prop.value.start, prop.value.end, valueText);
  }
  const last = obj.properties.at(-1);
  if (!last) return splice(code, obj.start + 1, obj.end - 1, ` ${param}: ${valueText} `);
  return splice(code, last.end, last.end, `, ${param}: ${valueText}`);
}

/** Renames a channel entry's key (channel renamed in the GUI). */
export function renameMixerLabel(code: string, from: string, to: string): string {
  const root = findMixerObject(code);
  const entry = root && findProperty(root, from);
  if (!root || !entry || findProperty(root, to)) return code;
  return splice(code, entry.key.start, entry.key.end, isIdentifier(to) ? to : JSON.stringify(to));
}

/** Removes a channel entry (channel deleted in the GUI). */
export function removeMixerLabel(code: string, label: string): string {
  const root = findMixerObject(code);
  if (!root) return code;
  const index = root.properties.findIndex((p) => propertyName(p) === label);
  const prop = root.properties[index];
  if (!prop) return code;
  const next = root.properties[index + 1];
  if (next) return splice(code, prop.start, next.start, "");
  // Last entry: drop it with its trailing comma (and its line when it stands alone), keeping
  // whatever precedes it, such as the previous entry's comment, intact.
  let start = prop.start;
  let end = prop.end;
  if (code[end] === ",") end++;
  const lineStart = code.lastIndexOf("\n", start - 1) + 1;
  const lineEndIdx = code.indexOf("\n", end);
  const lineEnd = lineEndIdx === -1 ? code.length : lineEndIdx;
  if (!code.slice(lineStart, start).trim() && !code.slice(end, lineEnd).trim()) {
    start = lineStart;
    end = lineEndIdx === -1 ? lineEnd : lineEnd + 1;
  }
  return splice(code, start, end, "");
}

/**
 * Keeps channel keys in the block aligned after channels are renamed, added or deleted.
 * Deleted channels are removed first so a label freed by a deletion can be reused by a rename.
 */
export function syncMixerLabels(
  code: string,
  before: ReadonlyArray<ChannelStrip>,
  after: ReadonlyArray<ChannelStrip>,
): string {
  if (!code.trim()) return code;
  const oldLabels = channelLabels(before);
  const newLabels = channelLabels(after);
  let next = code;
  for (const [id, label] of oldLabels) {
    if (!newLabels.has(id)) next = removeMixerLabel(next, label);
  }
  for (const [id, label] of newLabels) {
    const old = oldLabels.get(id);
    if (old && old !== label) next = renameMixerLabel(next, old, label);
  }
  return next;
}

/**
 * Source text of every pattern-valued (automated) entry, for the Strudel exporter.
 * Map: label → param → expression source.
 */
export function mixerExpressions(code: string): Map<string, Partial<Record<MixerParam, string>>> {
  const out = new Map<string, Partial<Record<MixerParam, string>>>();
  const root = code.trim() ? findMixerObject(code) : null;
  if (!root) return out;
  for (const entry of root.properties) {
    const label = propertyName(entry);
    if (!label || entry.value.type !== "ObjectExpression") continue;
    const exprs: Partial<Record<MixerParam, string>> = {};
    for (const param of MIXER_PARAMS) {
      const prop = findProperty(entry.value as ObjectNode, param);
      if (prop && !isNumericLiteral(prop.value)) {
        exprs[param] = code.slice(prop.value.start, prop.value.end);
      }
    }
    if (Object.keys(exprs).length) out.set(label, exprs);
  }
  return out;
}
