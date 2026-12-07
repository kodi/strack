declare module "@strudel/core" {
  export interface TimeSpanLike {
    begin: number | { valueOf(): number };
    end: number | { valueOf(): number };
  }

  export class TimeSpan {
    begin: number | { valueOf(): number };
    end: number | { valueOf(): number };
    constructor(begin: number | { valueOf(): number }, end: number | { valueOf(): number });
  }

  export interface HapLike {
    whole?: TimeSpanLike;
    part: TimeSpanLike;
    value: Record<string, unknown> | unknown;
    context: Record<string, unknown>;
    duration: number;
    hasOnset(): boolean;
    ensureObjectValue(): void;
    withValue(fn: (v: Record<string, unknown>) => Record<string, unknown>): HapLike;
  }

  export interface QueryStateLike {
    span: TimeSpanLike;
    controls: Record<string, unknown>;
    setSpan(span: TimeSpan): QueryStateLike;
  }

  export class Pattern {
    constructor(query: (state: QueryStateLike) => HapLike[]);
    query(state: QueryStateLike): HapLike[];
    queryArc(begin: number, end: number, controls?: Record<string, unknown>): HapLike[];
    withValue(fn: (v: Record<string, unknown>) => Record<string, unknown>): Pattern;
  }

  export const silence: Pattern;
  export function isPattern(value: unknown): value is Pattern;
  export function stack(...patterns: Pattern[]): Pattern;
  export function evalScope(...modules: unknown[]): Promise<unknown[]>;
  export function logger(message: unknown, type?: string, data?: Record<string, unknown>): void;

  export interface CyclistOptions {
    interval?: number;
    latency?: number;
    getTime: () => number;
    onTrigger?: (
      hap: HapLike,
      deadline: number,
      duration: number,
      cps: number,
      targetTime: number,
    ) => void | Promise<void>;
    onToggle?: (started: boolean) => void;
    onError?: (err: unknown) => void;
    beforeStart?: () => void | Promise<void>;
  }

  export class Cyclist {
    started: boolean;
    cps: number;
    lastBegin: number;
    lastEnd: number;
    constructor(options: CyclistOptions);
    now(): number;
    start(): Promise<void>;
    pause(): void;
    stop(): void;
    setPattern(pattern: Pattern, autostart?: boolean): Promise<void>;
    setCps(cps: number): void;
  }
}

declare module "@strudel/mini" {
  export const mini: unknown;
}

declare module "@strudel/tonal" {
  export const scale: unknown;
}

declare module "@strudel/transpiler" {
  export interface TranspilerOptions {
    wrapAsync?: boolean;
    addReturn?: boolean;
    emitMiniLocations?: boolean;
    emitWidgets?: boolean;
    id?: string;
  }
  export interface TranspilerResult {
    output: string;
    miniLocations?: unknown[];
    widgets?: unknown[];
  }
  export function transpiler(input: string, options?: TranspilerOptions): TranspilerResult;
}

declare module "@strudel/webaudio" {
  import type { HapLike } from "@strudel/core";

  export function initAudio(options?: {
    maxPolyphony?: number;
    multiChannelOrbits?: boolean;
  }): Promise<void>;
  export function getAudioContext(): AudioContext;
  export function setAudioContext(ac: AudioContext | null): void;
  export function registerSynthSounds(): void;
  export function registerZZFXSounds(): void;
  export function setLogger(
    fn: (message: unknown, type?: string, data?: Record<string, unknown>) => void,
  ): void;
  export function samples(
    sampleMap: string | Record<string, unknown>,
    baseUrl?: string,
    options?: Record<string, unknown>,
  ): Promise<void>;
  export function aliasBank(...args: unknown[]): Promise<void>;
  export interface OrbitBusLike {
    output: GainNode;
  }

  export interface SuperdoughAudioControllerLike {
    output: {
      destinationGain: GainNode | null;
    };
    getOrbit(orbitNum: number, channels?: number[]): OrbitBusLike;
  }

  export function getSuperdoughAudioController(): SuperdoughAudioControllerLike | undefined;
  export function webaudioOutput(
    hap: HapLike,
    deadline: number,
    hapDuration: number,
    cps: number,
    t: number,
  ): Promise<void> | void;
}

declare module "@strudel/soundfonts" {
  export function registerSoundfonts(): void;
}
