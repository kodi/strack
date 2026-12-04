import { cellKey, type ChannelStrip, type SongDocument } from "@strack/schema";
import { channelLabels, mixerExpressions, type MixerParam } from "@/lib/mixerCode";

/**
 * Generates standalone code for the Strudel REPL (strudel.cc) from a Strack song.
 *
 * - Every channel becomes a labeled block (`drums: ...`); Strudel stacks labeled blocks and
 *   mutes any label that starts with `_`, which mirrors Strack's Mute / Solo state.
 * - Every scene of a channel is kept in an array, indexed by a `SCENE` constant, so the
 *   whole arrangement survives the export and scenes can be switched by editing one number.
 * - The channel strip is appended as `.postgain() / .lpf() / .lpq() / .pan() / .orbit()`. Values automated
 *   by patterns in the MIXER code are exported as those patterns, converted to Strudel units.
 */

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

function stripChain(
  channel: ChannelStrip,
  masterGain: number,
  automated: Partial<Record<MixerParam, string>>,
): string {
  const parts: string[] = [];
  const gain = channel.gain * masterGain;
  if (automated.gain) {
    // MIXER gain is in dB; postgain is linear (master folded in)
    const master = Math.abs(masterGain - 1) > 0.001 ? ` * ${round(masterGain)}` : "";
    parts.push(`.postgain(reify(${automated.gain}).fmap((db) => 10 ** (db / 20)${master}))`);
  } else if (Math.abs(gain - 1) > 0.001) {
    parts.push(`.postgain(${round(gain)})`);
  }
  if (automated.lpf) parts.push(`.lpf(${automated.lpf})`);
  else if (channel.lpf < 19900) parts.push(`.lpf(${Math.round(channel.lpf)})`);
  if (automated.lpq) parts.push(`.lpq(${automated.lpq})`);
  else if ((automated.lpf || channel.lpf < 19900) && Math.abs(channel.lpq - 1) > 0.001) {
    parts.push(`.lpq(${round(channel.lpq, 1)})`);
  }
  if (automated.pan) parts.push(`.pan(reify(${automated.pan}).fmap((p) => (p + 1) / 2))`);
  else if (Math.abs(channel.pan - 0.5) > 0.005) parts.push(`.pan(${round(channel.pan)})`);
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

  const labels = channelLabels(song.channels);
  const automation = mixerExpressions(song.mixerCode);
  song.channels.forEach((channel, chIndex) => {
    const label = labels.get(channel.id) ?? `ch${chIndex + 1}`;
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
    out.push(`][${index}]${stripChain(channel, song.masterGain, automation.get(label) ?? {})}`);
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
