import { cellKey, type ChannelStrip, type QuantizeCycles, type SongDocument } from "@strack/schema";
import * as strudelCore from "@strudel/core";
import {
  Cyclist,
  evalScope,
  isPattern,
  logger as strudelLogger,
  Pattern,
  silence,
  TimeSpan,
  type HapLike,
  type QueryStateLike,
} from "@strudel/core";
import * as strudelMini from "@strudel/mini";
import * as strudelSoundfonts from "@strudel/soundfonts";
import * as strudelTonal from "@strudel/tonal";
import { transpiler } from "@strudel/transpiler";
import * as strudelWebaudio from "@strudel/webaudio";
import {
  getAudioContext,
  getSuperdoughAudioController,
  initAudio,
  registerSynthSounds,
  registerZZFXSounds,
  samples,
  setLogger,
  webaudioOutput,
} from "@strudel/webaudio";

import {
  automationToStateValue,
  channelLabels,
  codeToStateValue,
  MASTER_LABEL,
  MIXER_PARAMS,
  type MixerParam,
} from "@/lib/mixerCode";

const DEFAULT_SAMPLE_MAPS = [
  "https://raw.githubusercontent.com/tidalcycles/Dirt-Samples/master/strudel.json",
  "https://raw.githubusercontent.com/tidalcycles/uzu-drumkit/main/strudel.json",
  "https://raw.githubusercontent.com/felixroos/dough-samples/main/tidal-drum-machines.json",
  "https://raw.githubusercontent.com/felixroos/dough-samples/main/piano.json",
  "https://raw.githubusercontent.com/felixroos/dough-samples/main/vcsl.json",
  "https://raw.githubusercontent.com/felixroos/dough-samples/main/mridangam.json",
] as const;

export interface PendingSwitch {
  sceneId: string | null;
  targetCycle: number;
}

export interface EngineSnapshot {
  initialized: boolean;
  loadingSamples: boolean;
  samplesReady: boolean;
  playing: boolean;
  globalError: string | null;
  /** Latest error message keyed by `${channelId}:${sceneId}` */
  cellErrors: Record<string, string>;
  /** Pending quantized cell switches keyed by channelId */
  pendingSwitches: Record<string, PendingSwitch>;
  /** Active compiled cell key per channel */
  compiledCells: Record<string, string | null>;
  /** Error from the last MIXER code evaluation (last valid mix keeps playing). */
  mixerError: string | null;
  /** Channel params currently driven by a pattern from the MIXER code, keyed by channelId. */
  automation: Record<string, Partial<Record<MixerParam, true>>>;
}

/** Plain values from the MIXER code, already converted to strip units (linear gain, 0..1 pan, Hz). */
export interface MixerStatics {
  masterGain?: number;
  channels: Record<string, Partial<Record<MixerParam, number>>>;
}

export type MixerEvalResult = { ok: true; statics: MixerStatics } | { ok: false; error: string };

type ChannelAutomation = Partial<Record<MixerParam, Pattern>>;

type SnapshotListener = (snapshot: EngineSnapshot) => void;
type TriggerListener = (channelId: string) => void;
type SceneCommitListener = (commits: Array<{ channelId: string; sceneId: string | null }>) => void;

const STRACK_CHANNEL_CONTEXT_KEY = "__strackChannelId";
const SUPERDOUGH_ONENDED_DEPRECATION =
  "[superdough] Deprecation warning: it seems your code path is setting 'node.onended = callback' instead of using the onceEnded helper";

function stripCommentsAndWhitespace(code: string): string {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "")
    .trim();
}

function formatError(err: unknown): string {
  if (err instanceof Error) {
    return err.message || err.name;
  }
  return String(err);
}

async function runTranspiledCode(code: string): Promise<unknown> {
  const { output } = transpiler(code, {
    addReturn: true,
    emitMiniLocations: false,
    emitWidgets: false,
  });
  const body = `"use strict"; return (async () => { ${output} })();`;
  // Intentional: Strudel live code is evaluated in the page
  const fn = new Function(body) as () => Promise<unknown>;
  return await fn();
}

function hapTime(hap: HapLike): number {
  return Number((hap.whole ?? hap.part).begin.valueOf());
}

/** Samples a (signal or discrete) pattern at cycle `t`; null when it has no numeric value there. */
function samplePattern(pattern: Pattern, t: number): number | null {
  try {
    for (const hap of pattern.queryArc(t, t + 1e-4)) {
      const value = Number(hap.value);
      if (Number.isFinite(value) || value === Number.NEGATIVE_INFINITY) return value;
    }
  } catch {
    // A failing automation pattern simply falls back to the strip value
  }
  return null;
}

/** Strip with automated params replaced by their value at time `t`. */
function automatedStrip(channel: ChannelStrip, automation: ChannelAutomation, t: number) {
  const next = { ...channel };
  for (const param of MIXER_PARAMS) {
    const pattern = automation[param];
    if (!pattern) continue;
    const value = samplePattern(pattern, t);
    if (value !== null) next[param] = automationToStateValue(param, value);
  }
  return next;
}

function applyChannelStripToHap(hap: HapLike, channel: ChannelStrip): HapLike {
  const withMixer = hap.withValue((rawVal) => {
    const baseVal: Record<string, unknown> =
      rawVal && typeof rawVal === "object"
        ? { ...(rawVal as Record<string, unknown>) }
        : { value: rawVal };

    const existingPostgain =
      typeof baseVal.postgain === "number" && Number.isFinite(baseVal.postgain)
        ? baseVal.postgain
        : 1;
    baseVal.postgain = existingPostgain * channel.gain;

    if (baseVal.orbit === undefined) {
      baseVal.orbit = channel.orbit;
    }

    if (channel.lpf < 19900) {
      const existingCutoff =
        typeof baseVal.cutoff === "number" && Number.isFinite(baseVal.cutoff)
          ? baseVal.cutoff
          : undefined;
      // The strip filter only sets the resonance when it is the one doing the filtering, so a
      // cell's own darker .lpf().lpq() keeps its character.
      if (existingCutoff === undefined || channel.lpf <= existingCutoff) {
        baseVal.cutoff = channel.lpf;
        if (Math.abs(channel.lpq - 1) > 0.001) baseVal.resonance = channel.lpq;
      }
    }

    if (Math.abs(channel.pan - 0.5) > 0.005) {
      const existingPan =
        typeof baseVal.pan === "number" && Number.isFinite(baseVal.pan) ? baseVal.pan : 0.5;
      baseVal.pan = Math.max(0, Math.min(1, existingPan + (channel.pan - 0.5)));
    }

    return baseVal;
  });

  withMixer.context = {
    ...withMixer.context,
    [STRACK_CHANNEL_CONTEXT_KEY]: channel.id,
  };
  return withMixer;
}

export interface StereoMeterTap {
  left: AnalyserNode;
  right: AnalyserNode;
}

export class StrackEngine {
  private initPromise: Promise<void> | null = null;
  private sampleLoadPromise: Promise<void> | null = null;
  private scheduler: Cyclist | null = null;
  private rootPattern: Pattern;

  private song: SongDocument | null = null;
  /** Compiled pattern cache keyed by `${channelId}:${sceneId}` */
  private compiledPatterns = new Map<string, Pattern>();
  /** Last valid pattern currently playing for a channel (fault isolation) */
  private activeChannelPatterns = new Map<string, Pattern>();
  /** Active cell key per channel */
  private activeCellKeys = new Map<string, string | null>();
  /** Queued cycle-quantized switches per channel */
  private pendingSwitches = new Map<string, PendingSwitch>();

  private snapshot: EngineSnapshot = {
    initialized: false,
    loadingSamples: false,
    samplesReady: false,
    playing: false,
    globalError: null,
    cellErrors: {},
    pendingSwitches: {},
    compiledCells: {},
    mixerError: null,
    automation: {},
  };

  private snapshotListeners = new Set<SnapshotListener>();
  private triggerListeners = new Set<TriggerListener>();
  private sceneCommitListeners = new Set<SceneCommitListener>();
  private scheduledLedTimers = new Set<number>();
  private masterAnalyser: AnalyserNode | null = null;
  private orbitAnalysers = new Map<number, { analyser: AnalyserNode; source: GainNode }>();
  private masterMeter: { tap: StereoMeterTap; source: GainNode } | null = null;
  private orbitMeters = new Map<number, { tap: StereoMeterTap; source: GainNode }>();
  private appliedMasterGain: { node: GainNode; value: number } | null = null;
  /** Pattern-driven strip params from the MIXER code, keyed by channelId */
  private mixerAutomation = new Map<string, ChannelAutomation>();
  /** Argument of the last `mixer({...})` call made by evaluated code */
  private mixerCapture: unknown = undefined;

  constructor() {
    this.rootPattern = new Pattern((state) => this.queryRoot(state));
  }

  subscribe(listener: SnapshotListener): () => void {
    this.snapshotListeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.snapshotListeners.delete(listener);
    };
  }

  onTrigger(listener: TriggerListener): () => void {
    this.triggerListeners.add(listener);
    return () => {
      this.triggerListeners.delete(listener);
    };
  }

  onSceneCommit(listener: SceneCommitListener): () => void {
    this.sceneCommitListeners.add(listener);
    return () => {
      this.sceneCommitListeners.delete(listener);
    };
  }

  getSnapshot(): EngineSnapshot {
    return this.snapshot;
  }

  getCycle(): number {
    if (!this.scheduler || !this.scheduler.started) {
      return 0;
    }
    return Math.max(0, this.scheduler.now());
  }

  /**
   * Returns a live WebAudio AnalyserNode tapped from Superdough's master output bus.
   */
  getMasterAnalyser(): AnalyserNode | null {
    if (!this.snapshot.initialized) {
      return null;
    }
    const controller = getSuperdoughAudioController();
    const destGain = controller?.output?.destinationGain;
    if (!destGain) {
      return null;
    }
    const ac = getAudioContext();
    if (!this.masterAnalyser || this.masterAnalyser.context !== ac) {
      const analyser = ac.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.25;
      destGain.connect(analyser);
      this.masterAnalyser = analyser;
    }
    return this.masterAnalyser;
  }

  /**
   * Returns a live WebAudio AnalyserNode tapped from a specific channel's orbit bus.
   */
  getOrbitAnalyser(orbit: number): AnalyserNode | null {
    if (!this.snapshot.initialized) {
      return null;
    }
    const controller = getSuperdoughAudioController();
    if (!controller) {
      return null;
    }
    const ac = getAudioContext();
    const orbitBus = controller.getOrbit(orbit);
    const existing = this.orbitAnalysers.get(orbit);
    if (existing && existing.analyser.context === ac && existing.source === orbitBus.output) {
      return existing.analyser;
    }

    const analyser = ac.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.2;
    orbitBus.output.connect(analyser);
    this.orbitAnalysers.set(orbit, { analyser, source: orbitBus.output });
    return analyser;
  }

  /**
   * Splits a stereo bus into independent L/R analysers for console-style peak meters.
   * Taps are passive (analysers have no downstream connection), so they never alter audio.
   */
  private createStereoTap(source: AudioNode): StereoMeterTap {
    const ac = getAudioContext();
    const splitter = ac.createChannelSplitter(2);
    const left = ac.createAnalyser();
    const right = ac.createAnalyser();
    for (const analyser of [left, right]) {
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0;
    }
    source.connect(splitter);
    splitter.connect(left, 0);
    splitter.connect(right, 1);
    return { left, right };
  }

  /**
   * Post-master-fader stereo meter tap on Superdough's final output stage.
   */
  getMasterMeter(): StereoMeterTap | null {
    if (!this.snapshot.initialized) {
      return null;
    }
    const destGain = getSuperdoughAudioController()?.output?.destinationGain;
    if (!destGain) {
      return null;
    }
    if (this.masterMeter?.source !== destGain) {
      this.masterMeter = { tap: this.createStereoTap(destGain), source: destGain };
    }
    return this.masterMeter.tap;
  }

  /**
   * Post-channel-fader stereo meter tap on a channel's orbit bus.
   */
  getOrbitMeter(orbit: number): StereoMeterTap | null {
    if (!this.snapshot.initialized) {
      return null;
    }
    const controller = getSuperdoughAudioController();
    if (!controller) {
      return null;
    }
    const orbitBus = controller.getOrbit(orbit);
    const existing = this.orbitMeters.get(orbit);
    if (existing?.source === orbitBus.output) {
      return existing.tap;
    }
    const tap = this.createStereoTap(orbitBus.output);
    this.orbitMeters.set(orbit, { tap, source: orbitBus.output });
    return tap;
  }

  /**
   * Applies the song's master fader to Superdough's final destination gain stage.
   * Uses a short smoothing ramp so fader moves never zipper or click.
   */
  private applyMasterGain(): void {
    if (!this.snapshot.initialized || !this.song) {
      return;
    }
    const destGain = getSuperdoughAudioController()?.output?.destinationGain;
    if (!destGain) {
      return;
    }
    const target = Math.max(0, Math.min(2, this.song.masterGain));
    if (this.appliedMasterGain?.node === destGain && this.appliedMasterGain.value === target) {
      return;
    }
    this.appliedMasterGain = { node: destGain, value: target };
    const now = destGain.context.currentTime;
    destGain.gain.cancelScheduledValues(now);
    destGain.gain.setTargetAtTime(target, now, 0.012);
  }

  private emitSnapshot() {
    const pendingObj: Record<string, PendingSwitch> = {};
    for (const [chId, sw] of this.pendingSwitches.entries()) {
      pendingObj[chId] = sw;
    }
    const compiledObj: Record<string, string | null> = {};
    for (const [chId, key] of this.activeCellKeys.entries()) {
      compiledObj[chId] = key;
    }
    this.snapshot = {
      ...this.snapshot,
      pendingSwitches: pendingObj,
      compiledCells: compiledObj,
    };
    for (const listener of this.snapshotListeners) {
      listener(this.snapshot);
    }
  }

  async ensureInitialized(): Promise<void> {
    if (this.initPromise) {
      await this.initPromise;
      return;
    }

    this.initPromise = (async () => {
      // Upstream superdough's published dist minifies `function cleanup()` inside
      // `onceEnded` into an anonymous function, so `releaseAudioNode`'s dev-only
      // `node.onended.name !== 'cleanup'` check emits a false-positive warning on
      // every stopped node. Filter just that message while keeping other logs intact.
      setLogger((message, type, data) => {
        if (message === SUPERDOUGH_ONENDED_DEPRECATION) {
          return;
        }
        strudelLogger(message, type, data);
      });

      await evalScope(strudelCore, strudelMini, strudelTonal, strudelWebaudio, strudelSoundfonts);
      // `mixer({...})` in the MIXER code hands its spec to the engine
      (globalThis as Record<string, unknown>).mixer = (spec: unknown) => {
        this.mixerCapture = spec;
        return silence;
      };

      registerSynthSounds();
      registerZZFXSounds();
      strudelSoundfonts.registerSoundfonts();

      const ac = getAudioContext();
      if (ac.state === "suspended") {
        await ac.resume();
      }
      await initAudio({ maxPolyphony: 128 });

      const cyclist = new Cyclist({
        getTime: () => getAudioContext().currentTime,
        onTrigger: async (hap, deadline, duration, cps, targetTime) => {
          const chId = hap.context?.[STRACK_CHANNEL_CONTEXT_KEY];
          if (typeof chId === "string") {
            this.scheduleLedPulse(chId, targetTime);
          }
          try {
            await webaudioOutput(hap, deadline, duration, cps, targetTime);
          } catch (err) {
            console.warn("[strack-engine] trigger error:", formatError(err));
          }
        },
        onToggle: (started) => {
          this.snapshot = { ...this.snapshot, playing: started };
          this.emitSnapshot();
        },
        onError: (err) => {
          console.error("[strack-engine] scheduler error:", err);
        },
      });

      this.scheduler = cyclist;
      await cyclist.setPattern(this.rootPattern, false);

      if (this.song) {
        cyclist.setCps(this.bpmToCps(this.song.bpm));
      }

      // Wait briefly (up to 5s) for default Strudel sample JSON maps to register
      // so bd/sd/hh/cp are ready on beat 1, without blocking offline synth-only sessions.
      await Promise.race([
        this.loadDefaultSamples(),
        new Promise<void>((resolve) => window.setTimeout(resolve, 5000)),
      ]);

      this.snapshot = { ...this.snapshot, initialized: true };
      this.applyMasterGain();
      this.emitSnapshot();
    })();

    try {
      await this.initPromise;
    } catch (err) {
      this.initPromise = null;
      throw err;
    }
  }

  private loadDefaultSamples(): Promise<void> {
    if (this.sampleLoadPromise) {
      return this.sampleLoadPromise;
    }
    this.snapshot = { ...this.snapshot, loadingSamples: true };
    this.emitSnapshot();

    this.sampleLoadPromise = Promise.allSettled(
      DEFAULT_SAMPLE_MAPS.map((url) =>
        samples(url).catch((err) => {
          console.warn(`[strack-engine] failed to load sample map ${url}:`, formatError(err));
        }),
      ),
    ).then(() => {
      this.snapshot = {
        ...this.snapshot,
        loadingSamples: false,
        samplesReady: true,
      };
      this.emitSnapshot();
    });

    return this.sampleLoadPromise;
  }

  private scheduleLedPulse(channelId: string, targetTime: number) {
    const ac = getAudioContext();
    const delayMs = Math.max(0, (targetTime - ac.currentTime) * 1000);
    const timer = window.setTimeout(() => {
      this.scheduledLedTimers.delete(timer);
      if (!this.snapshot.playing) return;
      for (const listener of this.triggerListeners) {
        listener(channelId);
      }
    }, delayMs);
    this.scheduledLedTimers.add(timer);
  }

  private clearLedTimers() {
    for (const timer of this.scheduledLedTimers) {
      window.clearTimeout(timer);
    }
    this.scheduledLedTimers.clear();
  }

  private bpmToCps(bpm: number): number {
    return Math.max(20, Math.min(300, bpm)) / 60 / 4;
  }

  /**
   * Synchronizes the song metadata (BPM, channel mixer settings, channel list, cells)
   * without recompiling cells. Instant for Mute, Solo, Gain, LPF, Pan, BPM.
   */
  syncSongState(song: SongDocument): void {
    this.song = song;
    if (this.scheduler) {
      this.scheduler.setCps(this.bpmToCps(song.bpm));
    }
    this.applyMasterGain();
  }

  /**
   * Compiles global code and all active channel cells with strict per-channel fault isolation.
   */
  async compileAllActive(song: SongDocument): Promise<void> {
    this.song = song;
    await this.ensureInitialized();

    const globalValid = await this.validateGlobalCode(song.globalCode);
    if (!globalValid) {
      // Fault isolation: keep all existing valid channel patterns playing!
      return;
    }

    await Promise.all(
      song.channels.map(async (channel) => {
        if (!channel.activeSceneId) {
          this.activeChannelPatterns.set(channel.id, silence);
          this.activeCellKeys.set(channel.id, null);
          return;
        }
        await this.compileCell(song, channel.id, channel.activeSceneId, true);
      }),
    );
    this.emitSnapshot();
  }

  async evaluateGlobal(song: SongDocument): Promise<boolean> {
    this.song = song;
    await this.ensureInitialized();
    const ok = await this.validateGlobalCode(song.globalCode);
    if (!ok) {
      return false;
    }
    // Re-compile active cells so updated global variables/helpers take effect everywhere.
    await Promise.all(
      song.channels.map(async (channel) => {
        if (channel.activeSceneId) {
          await this.compileCell(song, channel.id, channel.activeSceneId, true);
        }
      }),
    );
    this.emitSnapshot();
    return true;
  }

  private async validateGlobalCode(globalCode: string): Promise<boolean> {
    if (!stripCommentsAndWhitespace(globalCode)) {
      if (this.snapshot.globalError !== null) {
        this.snapshot = { ...this.snapshot, globalError: null };
        this.emitSnapshot();
      }
      return true;
    }

    try {
      await runTranspiledCode(`${globalCode}\n;\nsilence`);
      if (this.snapshot.globalError !== null) {
        this.snapshot = { ...this.snapshot, globalError: null };
        this.emitSnapshot();
      }
      return true;
    } catch (err) {
      this.snapshot = { ...this.snapshot, globalError: formatError(err) };
      this.emitSnapshot();
      return false;
    }
  }

  /**
   * Compiles a single cell in complete isolation.
   * On syntax/runtime error: records inline cell error and preserves last valid playing pattern.
   */
  async compileCell(
    song: SongDocument,
    channelId: string,
    sceneId: string,
    activateImmediately = true,
  ): Promise<{ ok: boolean; error?: string }> {
    this.song = song;
    await this.ensureInitialized();

    const key = cellKey(channelId, sceneId);
    const cellSource = song.cells[key] ?? "";

    if (!stripCommentsAndWhitespace(cellSource)) {
      this.compiledPatterns.set(key, silence);
      if (activateImmediately) {
        this.activeChannelPatterns.set(channelId, silence);
        this.activeCellKeys.set(channelId, key);
      }
      this.clearCellError(key);
      this.emitSnapshot();
      return { ok: true };
    }

    const globalPreamble = stripCommentsAndWhitespace(song.globalCode)
      ? `${song.globalCode}\n;\n`
      : "";

    try {
      const result = await runTranspiledCode(`${globalPreamble}${cellSource}`);
      const pattern = isPattern(result) ? result : silence;
      this.compiledPatterns.set(key, pattern);
      if (activateImmediately) {
        this.activeChannelPatterns.set(channelId, pattern);
        this.activeCellKeys.set(channelId, key);
      }
      this.clearCellError(key);
      this.emitSnapshot();
      return { ok: true };
    } catch (err) {
      const message = formatError(err);
      this.snapshot = {
        ...this.snapshot,
        cellErrors: {
          ...this.snapshot.cellErrors,
          [key]: message,
        },
      };
      this.emitSnapshot();
      // Fault isolation invariant: DO NOT overwrite this.activeChannelPatterns for channelId!
      return { ok: false, error: message };
    }
  }

  private clearCellError(key: string) {
    if (key in this.snapshot.cellErrors) {
      const next = { ...this.snapshot.cellErrors };
      delete next[key];
      this.snapshot = { ...this.snapshot, cellErrors: next };
    }
  }

  /**
   * Switches a single channel's active scene, either immediately (stopped or quantize === 0)
   * or queued to the next cycle boundary (`1 / 2 / 4 cycles`).
   */
  async switchChannelScene(
    song: SongDocument,
    channelId: string,
    sceneId: string | null,
  ): Promise<{ immediate: boolean }> {
    this.song = song;

    // Pre-compile the target cell before the cycle boundary so switching is sample-accurate.
    if (sceneId !== null && this.snapshot.initialized) {
      const key = cellKey(channelId, sceneId);
      await this.compileCell(song, channelId, sceneId, false);
      if (!this.compiledPatterns.has(key)) {
        // Target cell had a compile error and no previous compiled version; don't switch into broken state
        return { immediate: false };
      }
    }

    const quantize: QuantizeCycles = song.quantize;
    if (!this.snapshot.playing || quantize === 0 || !this.scheduler) {
      this.pendingSwitches.delete(channelId);
      this.applyActiveScene(channelId, sceneId);
      this.emitSnapshot();
      return { immediate: true };
    }

    const targetCycle = this.computeNextQuantizeCycle(quantize);
    this.pendingSwitches.set(channelId, { sceneId, targetCycle });
    this.emitSnapshot();
    return { immediate: false };
  }

  /**
   * Launches an entire scene row across all channels, synchronized to the same target cycle.
   */
  async launchSceneRow(song: SongDocument, sceneId: string): Promise<{ immediate: boolean }> {
    this.song = song;

    if (this.snapshot.initialized) {
      await Promise.all(
        song.channels.map(async (ch) => {
          await this.compileCell(song, ch.id, sceneId, false);
        }),
      );
    }

    const quantize: QuantizeCycles = song.quantize;
    if (!this.snapshot.playing || quantize === 0 || !this.scheduler) {
      for (const ch of song.channels) {
        this.pendingSwitches.delete(ch.id);
        this.applyActiveScene(ch.id, sceneId);
      }
      this.emitSnapshot();
      return { immediate: true };
    }

    const targetCycle = this.computeNextQuantizeCycle(quantize);
    for (const ch of song.channels) {
      this.pendingSwitches.set(ch.id, { sceneId, targetCycle });
    }
    this.emitSnapshot();
    return { immediate: false };
  }

  private computeNextQuantizeCycle(quantize: QuantizeCycles): number {
    if (quantize === 0 || !this.scheduler) {
      return 0;
    }
    // Use max(now, lastEnd) so the target cycle is guaranteed to be ahead of already-scheduled audio
    const cursor = Math.max(this.scheduler.now(), this.scheduler.lastEnd);
    const next = Math.ceil((cursor + 0.001) / quantize) * quantize;
    return Math.max(quantize, next);
  }

  private applyActiveScene(channelId: string, sceneId: string | null) {
    if (sceneId === null) {
      this.activeChannelPatterns.set(channelId, silence);
      this.activeCellKeys.set(channelId, null);
      return;
    }
    const key = cellKey(channelId, sceneId);
    const compiled = this.compiledPatterns.get(key);
    if (compiled) {
      this.activeChannelPatterns.set(channelId, compiled);
      this.activeCellKeys.set(channelId, key);
    }
  }

  async play(song: SongDocument): Promise<void> {
    this.song = song;
    await this.ensureInitialized();
    const ac = getAudioContext();
    if (ac.state === "suspended") {
      await ac.resume();
    }
    await this.compileAllActive(song);
    if (this.scheduler) {
      this.scheduler.setCps(this.bpmToCps(song.bpm));
      if (!this.scheduler.started) {
        await this.scheduler.start();
      }
    }
  }

  stop(): void {
    this.clearLedTimers();
    this.pendingSwitches.clear();
    if (this.scheduler && this.scheduler.started) {
      this.scheduler.stop();
    }
    this.snapshot = { ...this.snapshot, playing: false };
    this.emitSnapshot();
  }

  /**
   * Evaluates the MIXER code (with the Global preamble in scope). Plain numbers are returned
   * for the UI to write into the strips; pattern values become live automation here.
   * On any error the previous automation keeps running (fault isolation).
   */
  async evaluateMixer(song: SongDocument): Promise<MixerEvalResult> {
    this.song = song;
    if (!stripCommentsAndWhitespace(song.mixerCode)) {
      this.setMixerState(new Map(), null);
      return { ok: true, statics: { channels: {} } };
    }
    await this.ensureInitialized();

    const fail = (error: string): MixerEvalResult => {
      this.snapshot = { ...this.snapshot, mixerError: error };
      this.emitSnapshot();
      return { ok: false, error };
    };

    const globalPreamble = stripCommentsAndWhitespace(song.globalCode)
      ? `${song.globalCode}\n;\n`
      : "";
    this.mixerCapture = undefined;
    try {
      await runTranspiledCode(`${globalPreamble}${song.mixerCode}`);
    } catch (err) {
      return fail(formatError(err));
    }
    const spec = this.mixerCapture;
    this.mixerCapture = undefined;
    if (!spec || typeof spec !== "object") {
      return fail("Call mixer({ ... }) with one entry per channel");
    }

    const idByLabel = new Map<string, string>();
    for (const [id, label] of channelLabels(song.channels)) idByLabel.set(label, id);

    const statics: MixerStatics = { channels: {} };
    const automation = new Map<string, ChannelAutomation>();

    for (const [label, entry] of Object.entries(spec as Record<string, unknown>)) {
      const isMaster = label === MASTER_LABEL;
      const channelId = idByLabel.get(label);
      if (!isMaster && !channelId) {
        const known = [MASTER_LABEL, ...idByLabel.keys()].join(", ");
        return fail(`Unknown channel "${label}". Use one of: ${known}`);
      }
      if (!entry || typeof entry !== "object") {
        return fail(`${label}: expected { gain, pan, lpf, lpq }`);
      }
      for (const [param, value] of Object.entries(entry as Record<string, unknown>)) {
        if (!MIXER_PARAMS.includes(param as MixerParam) || (isMaster && param !== "gain")) {
          return fail(
            `${label}.${param}: unknown setting (use ${isMaster ? "gain" : "gain, pan, lpf, lpq"})`,
          );
        }
        const key = param as MixerParam;
        if (typeof value === "number") {
          const converted = codeToStateValue(key, value);
          if (!converted.ok) return fail(`${label}: ${converted.error}`);
          if (isMaster) statics.masterGain = converted.value;
          else if (channelId) {
            statics.channels[channelId] = {
              ...statics.channels[channelId],
              [key]: converted.value,
            };
          }
        } else if (isPattern(value)) {
          if (isMaster) return fail("master.gain must be a number (automation is per channel)");
          if (channelId) automation.set(channelId, { ...automation.get(channelId), [key]: value });
        } else {
          return fail(
            `${label}.${param}: use a number or a pattern (double quotes for mini-notation)`,
          );
        }
      }
    }

    this.setMixerState(automation, null);
    return { ok: true, statics };
  }

  private setMixerState(automation: Map<string, ChannelAutomation>, error: string | null) {
    this.mixerAutomation = automation;
    const flags: EngineSnapshot["automation"] = {};
    for (const [channelId, params] of automation) {
      const f: Partial<Record<MixerParam, true>> = {};
      for (const param of MIXER_PARAMS) if (params[param]) f[param] = true;
      flags[channelId] = f;
    }
    this.snapshot = { ...this.snapshot, mixerError: error, automation: flags };
    this.emitSnapshot();
  }

  /** The user grabbed an automated control: the GUI takes over until the MIXER code is re-run. */
  releaseAutomation(channelId: string, param: MixerParam): void {
    const params = this.mixerAutomation.get(channelId);
    if (!params?.[param]) return;
    const next = new Map(this.mixerAutomation);
    const rest = { ...params };
    delete rest[param];
    if (Object.keys(rest).length) next.set(channelId, rest);
    else next.delete(channelId);
    this.setMixerState(next, this.snapshot.mixerError);
  }

  /** Current automated value in strip units, for moving faders / knobs; null if not automated. */
  sampleAutomation(channelId: string, param: MixerParam): number | null {
    const pattern = this.mixerAutomation.get(channelId)?.[param];
    if (!pattern) return null;
    const value = samplePattern(pattern, this.getCycle());
    return value === null ? null : automationToStateValue(param, value);
  }

  /**
   * Swaps in a completely different song (library open, import, shared link):
   * stops the transport and drops every compiled pattern, error and queued switch
   * from the previous song so nothing from it can leak into the new one.
   */
  loadSong(song: SongDocument): void {
    this.stop();
    this.compiledPatterns.clear();
    this.activeChannelPatterns.clear();
    this.activeCellKeys.clear();
    this.pendingSwitches.clear();
    this.mixerAutomation.clear();
    this.snapshot = {
      ...this.snapshot,
      globalError: null,
      cellErrors: {},
      mixerError: null,
      automation: {},
    };
    this.syncSongState(song);
    this.emitSnapshot();
  }

  async togglePlay(song: SongDocument): Promise<void> {
    if (this.snapshot.playing) {
      this.stop();
    } else {
      await this.play(song);
    }
  }

  /**
   * Sample-accurate root query executed by Strudel's Cyclist on every scheduler tick.
   * Splits queries cleanly at quantized switch boundaries and isolates per-channel runtime errors.
   */
  private queryRoot(state: QueryStateLike): HapLike[] {
    if (!this.song) {
      return [];
    }

    const begin = Number(state.span.begin.valueOf());
    const end = Number(state.span.end.valueOf());

    // Find earliest pending switch boundary inside (or before) [begin, end]
    let earliestBoundary: number | null = null;
    for (const sw of this.pendingSwitches.values()) {
      if (sw.targetCycle <= end) {
        if (earliestBoundary === null || sw.targetCycle < earliestBoundary) {
          earliestBoundary = sw.targetCycle;
        }
      }
    }

    if (earliestBoundary === null) {
      return this.queryActiveChannels(state);
    }

    const haps: HapLike[] = [];
    if (earliestBoundary > begin) {
      const preSpan = new TimeSpan(begin, earliestBoundary);
      haps.push(...this.queryActiveChannels(state.setSpan(preSpan)));
    }

    this.commitPendingUpTo(earliestBoundary);

    if (end > earliestBoundary) {
      const postSpan = new TimeSpan(earliestBoundary, end);
      haps.push(...this.queryActiveChannels(state.setSpan(postSpan)));
    }

    return haps;
  }

  private commitPendingUpTo(cycleBoundary: number) {
    const commits: Array<{ channelId: string; sceneId: string | null }> = [];
    for (const [channelId, sw] of this.pendingSwitches.entries()) {
      if (sw.targetCycle <= cycleBoundary) {
        this.pendingSwitches.delete(channelId);
        this.applyActiveScene(channelId, sw.sceneId);
        commits.push({ channelId, sceneId: sw.sceneId });
      }
    }

    if (commits.length > 0) {
      this.emitSnapshot();
      for (const listener of this.sceneCommitListeners) {
        listener(commits);
      }
    }
  }

  private queryActiveChannels(state: QueryStateLike): HapLike[] {
    if (!this.song) {
      return [];
    }

    const channels = this.song.channels;
    const anySolo = channels.some((ch) => ch.solo);
    const out: HapLike[] = [];

    for (const channel of channels) {
      const audible = anySolo ? channel.solo : !channel.muted;
      if (!audible) {
        continue;
      }

      const pat = this.activeChannelPatterns.get(channel.id);
      if (!pat || pat === silence) {
        continue;
      }

      try {
        const chHaps = pat.query(state);
        const automation = this.mixerAutomation.get(channel.id);
        for (const hap of chHaps) {
          const strip = automation ? automatedStrip(channel, automation, hapTime(hap)) : channel;
          out.push(applyChannelStripToHap(hap, strip));
        }
      } catch (err) {
        // Runtime query fault isolation: never crash other channels
        const activeKey = this.activeCellKeys.get(channel.id);
        if (activeKey && this.snapshot.cellErrors[activeKey] !== formatError(err)) {
          this.snapshot = {
            ...this.snapshot,
            cellErrors: {
              ...this.snapshot.cellErrors,
              [activeKey]: formatError(err),
            },
          };
          this.emitSnapshot();
        }
      }
    }

    return out;
  }
}

export const strackEngine = new StrackEngine();
