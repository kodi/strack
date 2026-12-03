import { cellKey, type ChannelStrip, type SongDocument } from "@strack/schema";

/**
 * Generates standalone code for the Strudel REPL (strudel.cc) from a Strack song.
 *
 * - Every channel becomes a labeled block (`drums: ...`); Strudel stacks labeled blocks and
 *   mutes any label that starts with `_`, which mirrors Strack's Mute / Solo state.
 * - Every scene of a channel is kept in an array, indexed by a `SCENE` constant, so the
 *   whole arrangement survives the export and scenes can be switched by editing one number.
 * - The channel strip is appended as `.postgain() / .lpf() / .pan() / .orbit()`.
 */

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

function labelFor(channel: ChannelStrip, index: number, taken: Set<string>): string {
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
  return label;
}

function isBlank(code: string): boolean {
  return !code
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "")
    .trim();
}

function indent(code: string, pad: string): string {
  return code
    .split("\n")
    .map((line) => (line.trim() ? pad + line : ""))
    .join("\n");
}

function round(n: number, digits = 3): string {
  return String(Number(n.toFixed(digits)));
}

function stripChain(channel: ChannelStrip, masterGain: number): string {
  const parts: string[] = [];
  const gain = channel.gain * masterGain;
  if (Math.abs(gain - 1) > 0.001) parts.push(`.postgain(${round(gain)})`);
  if (channel.lpf < 19900) parts.push(`.lpf(${Math.round(channel.lpf)})`);
  if (Math.abs(channel.pan - 0.5) > 0.005) parts.push(`.pan(${round(channel.pan)})`);
  parts.push(`.orbit(${channel.orbit})`);
  return parts.join("");
}

export function songToStrudelCode(song: SongDocument): string {
  const anySolo = song.channels.some((ch) => ch.solo);
  const sceneIndex = new Map(song.scenes.map((sc, i) => [sc.id, i]));
  const activeIndexes = song.channels.map((ch) =>
    ch.activeSceneId ? (sceneIndex.get(ch.activeSceneId) ?? 0) : 0,
  );
  const sharedScene = activeIndexes.every((i) => i === activeIndexes[0]);
  const defaultScene = activeIndexes[0] ?? 0;

  const out: string[] = [];
  out.push(`// ${song.title}`);
  out.push(`// Exported from Strack (https://strack.fm), a tracker for Strudel.`);
  out.push(`// Paste into https://strudel.cc and press Ctrl+Enter.`);
  out.push(`//`);
  out.push(`// Scenes: ${song.scenes.map((sc, i) => `${i} = ${sc.name}`).join(" · ")}`);
  out.push(
    sharedScene
      ? `// Change SCENE to switch every channel. A leading _ on a label mutes that channel.`
      : `// Each channel picks its own scene by index. A leading _ on a label mutes that channel.`,
  );
  out.push("");
  out.push(`setcpm(${round(song.bpm, 2)} / 4)`);

  if (!isBlank(song.globalCode)) {
    out.push("");
    out.push(song.globalCode.trimEnd());
  }

  if (sharedScene) {
    out.push("");
    out.push(`const SCENE = ${defaultScene}`);
  }

  const taken = new Set<string>();
  song.channels.forEach((channel, chIndex) => {
    const label = labelFor(channel, chIndex, taken);
    const audible = (anySolo ? channel.solo : !channel.muted) && channel.activeSceneId !== null;
    const index = sharedScene ? "SCENE" : String(activeIndexes[chIndex] ?? 0);

    const options = song.scenes.map((scene) => {
      const code = (song.cells[cellKey(channel.id, scene.id)] ?? "").trim().replace(/;+\s*$/, "");
      const body = isBlank(code) ? "  silence" : `  (\n${indent(code, "    ")}\n  )`;
      return `  // ${scene.name}\n${body}`;
    });

    out.push("");
    out.push(`// T${String(chIndex + 1).padStart(2, "0")} ${channel.name}`);
    out.push(`${audible ? "" : "_"}${label}: [`);
    out.push(options.join(",\n"));
    out.push(`][${index}]${stripChain(channel, song.masterGain)}`);
  });

  return `${out.join("\n")}\n`;
}

/** strudel.cc reads code from the URL hash as base64(UTF-8), URI-encoded. */
export function strudelReplUrl(code: string): string {
  const bytes = new TextEncoder().encode(code);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return `https://strudel.cc/#${encodeURIComponent(btoa(binary))}`;
}
