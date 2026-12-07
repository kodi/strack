/**
 * Theme engine for Strack:
 * - Preserves `Strack Dark` as the exact hand-tuned default theme.
 * - Bundles popular MIT/Apache-2.0 Ghostty color schemes (imported verbatim via Vite `?raw`).
 * - Parses user-pasted Ghostty theme files with the same parser.
 * - Derives cohesive dark & light hardware-tracker tokens with WCAG contrast checks.
 * - Supports single-theme mode, Follow System (light + dark pair), and instant hover preview.
 */

export type ThemeAppearance = "dark" | "light";
export type ThemeSource = "builtin" | "ghostty" | "custom";

export interface ThemeTokens {
  // Primary Tailwind v4 @theme surfaces
  chassis: string;
  panel: string;
  panelRaised: string;
  well: string;
  hairline: string;
  trackSeam: string;
  seamHi: string;
  seamMid: string;
  seamLo: string;
  bone: string;
  muted: string;

  // Semantic LED / status accents
  ledGreen: string;
  ledAmber: string;
  ledRed: string;
  ledCyan: string;

  // Matrix cell & scene row surfaces
  cellEven: string;
  cellOdd: string;
  cellHover: string;
  cellActive: string;
  rowActive: string;
  rowActivePlaying: string;
  rowQueued: string;

  // CodeMirror + Lezer syntax highlighting
  syntaxComment: string;
  syntaxString: string;
  syntaxNumber: string;
  syntaxKeyword: string;
  syntaxFn: string;
  syntaxProp: string;
  syntaxVar: string;
  syntaxBool: string;
  syntaxPunct: string;
  syntaxOp: string;
  cmCaret: string;
  cmSelection: string;
  cmGutterBg: string;
  cmGutterFg: string;
  cmGutterBorder: string;
  cmActiveGutterBg: string;
  cmActiveGutterFg: string;
  cmPlaceholder: string;

  // Hardware controls (knobs, faders, sliders, scrollbars, bevels)
  knobTrack: string;
  knobRim: string;
  knobHi: string;
  knobMid: string;
  knobLo: string;
  faderSlot: string;
  faderCapHi: string;
  faderCapMid: string;
  faderCapLo: string;
  sliderTrack: string;
  scrollbarTrack: string;
  scrollbarThumb: string;
  scrollbarThumbHover: string;
  bevelHi: string;
  bevelLo: string;
  backdrop: string;

  // Derived glow / selection rgba helpers
  rowBorder: string;
  rowBorderPlaying: string;
  rowGlowOuter: string;
  rowGlowInner: string;
  rowGlowOuterPlaying: string;
  rowGlowInnerPlaying: string;
  selectionBg: string;
  selectionFg: string;
}

export interface StrackTheme {
  id: string;
  name: string;
  appearance: ThemeAppearance;
  source: ThemeSource;
  /** Compact swatches for theme cards: [bg, panel, fg, red, green, amber, cyan, accent] */
  swatches: readonly [string, string, string, string, string, string, string, string];
  tokens: ThemeTokens;
  /** Raw Ghostty text for custom themes (useful for inspection / export). */
  raw?: string;
}

export interface CustomGhosttyTheme {
  id: string;
  name: string;
  raw: string;
}

export interface ThemePreference {
  mode: "single" | "system";
  singleId: string;
  darkId: string;
  lightId: string;
  customThemes: CustomGhosttyTheme[];
}

export interface ParsedGhosttyPalette {
  background: string;
  foreground: string;
  cursorColor?: string;
  selectionBackground?: string;
  selectionForeground?: string;
  palette: Record<number, string>;
}

export type GhosttyParseResult =
  | { ok: true; data: ParsedGhosttyPalette; theme: StrackTheme }
  | { ok: false; error: string };

export const DEFAULT_THEME_ID = "strack-dark";
export const DEFAULT_LIGHT_THEME_ID = "catppuccin-latte";
const STORAGE_KEY = "strack:theme:v1";

// ---------------------------------------------------------------------------
// Color math & WCAG contrast helpers
// ---------------------------------------------------------------------------

interface Rgb {
  r: number;
  g: number;
  b: number;
}

function normalizeHex(raw: string): string | null {
  const cleaned = raw.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) return null;
  return `#${cleaned.toLowerCase()}`;
}

export function hexToRgb(hex: string): Rgb {
  const h = hex.replace(/^#/, "");
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

function rgbToHex({ r, g, b }: Rgb): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/** Blend `pct` (0..100) of `over` onto `base`. */
export function mixHex(base: string, over: string, pct: number): string {
  const t = Math.max(0, Math.min(1, pct / 100));
  const a = hexToRgb(base);
  const b = hexToRgb(over);
  return rgbToHex({
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  });
}

export function hexToRgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${Number(a.toFixed(3))})`;
}

function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Nudges `color` toward `target` only as far as needed to satisfy `minRatio`
 * against every surface in `surfaces`, keeping the original hue untouched when
 * contrast is already sufficient.
 */
function ensureContrast(
  color: string,
  surfaces: readonly string[],
  minRatio: number,
  target: string,
): string {
  const passes = (candidate: string) =>
    surfaces.every((bg) => contrastRatio(candidate, bg) >= minRatio);
  if (passes(color)) return color;
  if (!passes(target)) return mixHex(color, target, 85);

  let lo = 0;
  let hi = 100;
  for (let i = 0; i < 8; i++) {
    const mid = (lo + hi) / 2;
    if (passes(mixHex(color, target, mid))) {
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return mixHex(color, target, hi);
}

export function slugifyThemeId(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// ---------------------------------------------------------------------------
// Strack Dark — exact original hand-tuned palette
// ---------------------------------------------------------------------------

export const STRACK_DARK_THEME: StrackTheme = {
  id: DEFAULT_THEME_ID,
  name: "Strack Dark",
  appearance: "dark",
  source: "builtin",
  swatches: [
    "#0a0b0e",
    "#13161c",
    "#e8eaef",
    "#f25f5c",
    "#38e29d",
    "#f6b73c",
    "#38c6f4",
    "#b48eff",
  ],
  tokens: {
    chassis: "#0a0b0e",
    panel: "#13161c",
    panelRaised: "#1b1f28",
    well: "#06080b",
    hairline: "#272c37",
    trackSeam: "#384052",
    seamHi: "#58647e",
    seamMid: "#313849",
    seamLo: "#050608",
    bone: "#e8eaef",
    muted: "#8a92a2",

    ledGreen: "#38e29d",
    ledAmber: "#f6b73c",
    ledRed: "#f25f5c",
    ledCyan: "#38c6f4",

    cellEven: "#0c0e13",
    cellOdd: "#090b0f",
    cellHover: "#11141c",
    cellActive: "#12161f",
    rowActive: "#13181a",
    rowActivePlaying: "#131b1c",
    rowQueued: "#221d14",

    syntaxComment: "#5e6778",
    syntaxString: "#38e29d",
    syntaxNumber: "#f6b73c",
    syntaxKeyword: "#b48eff",
    syntaxFn: "#38c6f4",
    syntaxProp: "#7dd3fc",
    syntaxVar: "#e8eaef",
    syntaxBool: "#f25f5c",
    syntaxPunct: "#7b8496",
    syntaxOp: "#c084fc",
    cmCaret: "#f6b73c",
    cmSelection: "rgba(56, 198, 244, 0.22)",
    cmGutterBg: "#101217",
    cmGutterFg: "#4f5666",
    cmGutterBorder: "#252932",
    cmActiveGutterBg: "#1a1d24",
    cmActiveGutterFg: "#8a92a2",
    cmPlaceholder: "#495060",

    knobTrack: "#232834",
    knobRim: "#06070a",
    knobHi: "#4a5162",
    knobMid: "#262b36",
    knobLo: "#171a21",
    faderSlot: "#050608",
    faderCapHi: "#4a5162",
    faderCapMid: "#2e3340",
    faderCapLo: "#1c2029",
    sliderTrack: "#252932",
    scrollbarTrack: "#0c0d10",
    scrollbarThumb: "#252932",
    scrollbarThumbHover: "#363c49",
    bevelHi: "rgba(255, 255, 255, 0.045)",
    bevelLo: "rgba(0, 0, 0, 0.45)",
    backdrop: "rgba(0, 0, 0, 0.75)",

    rowBorder: "rgba(56, 226, 157, 0.65)",
    rowBorderPlaying: "rgba(56, 226, 157, 0.88)",
    rowGlowOuter: "rgba(56, 226, 157, 0.05)",
    rowGlowInner: "rgba(56, 226, 157, 0.05)",
    rowGlowOuterPlaying: "rgba(56, 226, 157, 0.09)",
    rowGlowInnerPlaying: "rgba(56, 226, 157, 0.08)",
    selectionBg: "rgba(246, 183, 60, 0.25)",
    selectionFg: "#fde68a",
  },
};

// ---------------------------------------------------------------------------
// Ghostty theme parser + token derivation
// ---------------------------------------------------------------------------

/** Suggests a display name from a Ghostty file's leading `# Name` comment if present. */
export function inferGhosttyName(raw: string): string | null {
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (!trimmed.startsWith("#")) return null;
    const comment = trimmed.replace(/^#+\s*/, "").trim();
    if (!comment) continue;
    const beforeDash = comment.split(/\s[—–-]\s/)[0]?.trim() ?? comment;
    if (beforeDash.length >= 2 && beforeDash.length <= 40) return beforeDash;
    return null;
  }
  return null;
}

export function deriveThemeFromGhostty(
  id: string,
  name: string,
  parsed: ParsedGhosttyPalette,
  source: ThemeSource,
  raw?: string,
): StrackTheme {
  const bg = parsed.background;
  const fg = parsed.foreground;
  const isLight = relativeLuminance(bg) >= 0.35;
  const appearance: ThemeAppearance = isLight ? "light" : "dark";
  const inkTarget = isLight ? "#090a0d" : "#ffffff";

  // ANSI fallbacks if a pasted theme omits some palette slots
  const p = (idx: number, fallback: string) => parsed.palette[idx] ?? fallback;
  const ansiRed = p(1, isLight ? "#c62828" : "#f25f5c");
  const ansiGreen = p(2, isLight ? "#2e7d32" : "#38e29d");
  const ansiYellow = p(3, isLight ? "#b26a00" : "#f6b73c");
  const ansiBlue = p(4, isLight ? "#1565c0" : "#61afef");
  const ansiMagenta = p(5, isLight ? "#7b1fa2" : "#c678dd");
  const ansiCyan = p(6, isLight ? "#00796b" : "#38c6f4");
  const ansiBrightBlack = p(8, mixHex(bg, fg, 45));
  const ansiBrightMagenta = p(13, ansiMagenta);

  // Surfaces
  const cellEven = bg;
  const cellOdd = isLight ? mixHex(bg, fg, 2.5) : mixHex(bg, "#000000", 12);
  const chassis = isLight ? mixHex(bg, fg, 4.5) : mixHex(bg, "#000000", 16);
  const panel = isLight ? mixHex(bg, fg, 6.5) : mixHex(bg, fg, 5.5);
  const panelRaised = isLight ? mixHex(bg, "#ffffff", 70) : mixHex(bg, fg, 11.5);
  const well = isLight ? mixHex(bg, fg, 9.5) : mixHex(bg, "#000000", 36);

  const cellHover = isLight ? mixHex(bg, fg, 4) : mixHex(bg, fg, 4);
  const cellActive = isLight ? mixHex(bg, "#ffffff", 60) : mixHex(bg, fg, 7);

  const hairline = isLight ? mixHex(bg, fg, 16) : mixHex(bg, fg, 16);
  const trackSeam = isLight ? mixHex(bg, fg, 26) : mixHex(bg, fg, 24);
  const seamHi = isLight ? mixHex(bg, "#ffffff", 65) : mixHex(bg, fg, 35);
  const seamMid = isLight ? mixHex(bg, fg, 19) : mixHex(bg, fg, 18);
  const seamLo = isLight ? mixHex(bg, fg, 34) : mixHex(bg, "#000000", 58);

  const bone = ensureContrast(fg, [bg, panel, panelRaised], 4.8, inkTarget);
  const muted = ensureContrast(mixHex(bg, fg, 56), [bg, panel, panelRaised], 3.3, inkTarget);

  // Status LEDs (contrast-checked against chrome & recessed displays)
  const chromeSurfaces = [bg, panel, panelRaised, well] as const;
  const ledGreen = ensureContrast(ansiGreen, chromeSurfaces, 3.3, inkTarget);
  const ledAmber = ensureContrast(ansiYellow, chromeSurfaces, 3.3, inkTarget);
  const ledRed = ensureContrast(ansiRed, chromeSurfaces, 3.3, inkTarget);
  const ledCyan = ensureContrast(ansiCyan, chromeSurfaces, 3.3, inkTarget);

  const rowActive = mixHex(panel, ledGreen, isLight ? 7 : 6);
  const rowActivePlaying = mixHex(panel, ledGreen, isLight ? 13 : 11);
  const rowQueued = mixHex(panel, ledAmber, isLight ? 13 : 11);

  // CodeMirror / Lezer syntax colors
  const codeSurfaces = [cellEven, cellActive] as const;
  const syntaxComment = ensureContrast(ansiBrightBlack, codeSurfaces, 2.8, inkTarget);
  const syntaxString = ensureContrast(ansiGreen, codeSurfaces, 3.6, inkTarget);
  const syntaxNumber = ensureContrast(ansiYellow, codeSurfaces, 3.6, inkTarget);
  const syntaxKeyword = ensureContrast(ansiMagenta, codeSurfaces, 3.6, inkTarget);
  const syntaxFn = ensureContrast(ansiBlue, codeSurfaces, 3.6, inkTarget);
  const syntaxProp = ensureContrast(ansiCyan, codeSurfaces, 3.6, inkTarget);
  const syntaxVar = bone;
  const syntaxBool = ensureContrast(ansiRed, codeSurfaces, 3.6, inkTarget);
  const syntaxPunct = muted;
  const syntaxOp = ensureContrast(ansiBrightMagenta, codeSurfaces, 3.6, inkTarget);

  const cmCaret = ensureContrast(parsed.cursorColor ?? ledAmber, codeSurfaces, 3.5, inkTarget);
  const cmSelection = parsed.selectionBackground
    ? hexToRgba(parsed.selectionBackground, isLight ? 0.55 : 0.45)
    : hexToRgba(ledCyan, isLight ? 0.22 : 0.24);
  const cmGutterBg = isLight ? mixHex(bg, fg, 3.5) : mixHex(bg, "#000000", 8);
  const cmGutterFg = ensureContrast(mixHex(bg, fg, 42), [cmGutterBg], 2.6, inkTarget);
  const cmGutterBorder = hairline;
  const cmActiveGutterBg = panel;
  const cmActiveGutterFg = muted;
  const cmPlaceholder = ensureContrast(mixHex(bg, fg, 38), codeSurfaces, 2.3, inkTarget);

  // Hardware controls (knobs, faders, scrollbars)
  const knobTrack = isLight ? mixHex(panel, fg, 16) : mixHex(panel, fg, 12);
  const knobRim = isLight ? mixHex(panel, fg, 34) : mixHex(bg, "#000000", 65);
  const knobHi = isLight ? mixHex(panel, "#ffffff", 78) : mixHex(panel, fg, 28);
  const knobMid = isLight ? mixHex(panel, fg, 10) : mixHex(panel, fg, 12);
  const knobLo = isLight ? mixHex(panel, fg, 22) : mixHex(bg, "#000000", 25);

  const faderSlot = isLight ? mixHex(panel, fg, 24) : mixHex(bg, "#000000", 68);
  const faderCapHi = isLight ? mixHex(panel, "#ffffff", 82) : mixHex(panel, fg, 30);
  const faderCapMid = isLight ? mixHex(panel, fg, 8) : mixHex(panel, fg, 16);
  const faderCapLo = isLight ? mixHex(panel, fg, 18) : mixHex(panel, fg, 6);

  const sliderTrack = hairline;
  const scrollbarTrack = chassis;
  const scrollbarThumb = hairline;
  const scrollbarThumbHover = trackSeam;
  const bevelHi = isLight ? "rgba(255, 255, 255, 0.7)" : "rgba(255, 255, 255, 0.045)";
  const bevelLo = isLight ? "rgba(0, 0, 0, 0.09)" : "rgba(0, 0, 0, 0.45)";
  const backdrop = isLight ? "rgba(15, 18, 24, 0.42)" : "rgba(0, 0, 0, 0.75)";

  const tokens: ThemeTokens = {
    chassis,
    panel,
    panelRaised,
    well,
    hairline,
    trackSeam,
    seamHi,
    seamMid,
    seamLo,
    bone,
    muted,

    ledGreen,
    ledAmber,
    ledRed,
    ledCyan,

    cellEven,
    cellOdd,
    cellHover,
    cellActive,
    rowActive,
    rowActivePlaying,
    rowQueued,

    syntaxComment,
    syntaxString,
    syntaxNumber,
    syntaxKeyword,
    syntaxFn,
    syntaxProp,
    syntaxVar,
    syntaxBool,
    syntaxPunct,
    syntaxOp,
    cmCaret,
    cmSelection,
    cmGutterBg,
    cmGutterFg,
    cmGutterBorder,
    cmActiveGutterBg,
    cmActiveGutterFg,
    cmPlaceholder,

    knobTrack,
    knobRim,
    knobHi,
    knobMid,
    knobLo,
    faderSlot,
    faderCapHi,
    faderCapMid,
    faderCapLo,
    sliderTrack,
    scrollbarTrack,
    scrollbarThumb,
    scrollbarThumbHover,
    bevelHi,
    bevelLo,
    backdrop,

    rowBorder: hexToRgba(ledGreen, isLight ? 0.72 : 0.65),
    rowBorderPlaying: hexToRgba(ledGreen, isLight ? 0.92 : 0.88),
    rowGlowOuter: hexToRgba(ledGreen, isLight ? 0.09 : 0.05),
    rowGlowInner: hexToRgba(ledGreen, isLight ? 0.07 : 0.05),
    rowGlowOuterPlaying: hexToRgba(ledGreen, isLight ? 0.14 : 0.09),
    rowGlowInnerPlaying: hexToRgba(ledGreen, isLight ? 0.1 : 0.08),
    selectionBg: parsed.selectionBackground
      ? hexToRgba(parsed.selectionBackground, isLight ? 0.6 : 0.45)
      : hexToRgba(ledAmber, 0.25),
    selectionFg: parsed.selectionForeground ?? bone,
  };

  return {
    id,
    name,
    appearance,
    source,
    swatches: [bg, panel, bone, ledRed, ledGreen, ledAmber, ledCyan, syntaxKeyword],
    tokens,
    raw,
  };
}

/**
 * Parses a Ghostty theme file (`background = #...`, `foreground = #...`,
 * `palette = 0=#...`, `cursor-color = #...`, `selection-background = #...`).
 * Supports hex values with or without a leading `#` and ignores comments or
 * unrelated Ghostty settings.
 */
export function parseGhosttyTheme(
  raw: string,
  options: { id?: string; name?: string; source?: ThemeSource } = {},
): GhosttyParseResult {
  const palette: Record<number, string> = {};
  let background: string | null = null;
  let foreground: string | null = null;
  let cursorColor: string | undefined;
  let selectionBackground: string | undefined;
  let selectionForeground: string | undefined;

  const lines = raw.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]?.trim() ?? "";
    if (!line || line.startsWith("#")) continue;

    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;

    const key = line.slice(0, eqIdx).trim().toLowerCase();
    const value = line.slice(eqIdx + 1).trim();
    if (!value) continue;

    const parseColor = (v: string): string | null => {
      // Strip optional inline comment if preceded by whitespace
      const token = v.split(/\s+#/)[0]?.trim() ?? v;
      return normalizeHex(token);
    };

    switch (key) {
      case "background": {
        const hex = parseColor(value);
        if (!hex) return { ok: false, error: `Line ${i + 1}: invalid background color "${value}"` };
        background = hex;
        break;
      }
      case "foreground": {
        const hex = parseColor(value);
        if (!hex) return { ok: false, error: `Line ${i + 1}: invalid foreground color "${value}"` };
        foreground = hex;
        break;
      }
      case "cursor-color": {
        const hex = parseColor(value);
        if (hex) cursorColor = hex;
        break;
      }
      case "selection-background": {
        const hex = parseColor(value);
        if (hex) selectionBackground = hex;
        break;
      }
      case "selection-foreground": {
        const hex = parseColor(value);
        if (hex) selectionForeground = hex;
        break;
      }
      case "palette": {
        const palEq = value.indexOf("=");
        if (palEq === -1) {
          return { ok: false, error: `Line ${i + 1}: expected "palette = N=#rrggbb"` };
        }
        const idxStr = value.slice(0, palEq).trim();
        const colorStr = value.slice(palEq + 1).trim();
        const idx = Number(idxStr);
        if (!Number.isInteger(idx) || idx < 0 || idx > 255) {
          return { ok: false, error: `Line ${i + 1}: invalid palette index "${idxStr}"` };
        }
        const hex = parseColor(colorStr);
        if (!hex) {
          return { ok: false, error: `Line ${i + 1}: invalid palette color "${colorStr}"` };
        }
        palette[idx] = hex;
        break;
      }
      default:
        break;
    }
  }

  if (!background || !foreground) {
    return {
      ok: false,
      error: "Ghostty theme must include both `background = #rrggbb` and `foreground = #rrggbb`.",
    };
  }

  const name = options.name?.trim() || inferGhosttyName(raw) || "Custom Ghostty";
  const id = options.id ?? (slugifyThemeId(name) || `custom-${Date.now().toString(36)}`);
  const source = options.source ?? "custom";
  const data: ParsedGhosttyPalette = {
    background,
    foreground,
    cursorColor,
    selectionBackground,
    selectionForeground,
    palette,
  };
  const theme = deriveThemeFromGhostty(
    id,
    name,
    data,
    source,
    source === "custom" ? raw : undefined,
  );
  return { ok: true, data, theme };
}

// ---------------------------------------------------------------------------
// Bundled Ghostty themes (loaded verbatim via Vite `?raw`)
// ---------------------------------------------------------------------------

const BUNDLED_RAW_FILES = import.meta.glob<string>("../assets/themes/*", {
  query: "?raw",
  import: "default",
  eager: true,
});

function loadBundledThemes(): StrackTheme[] {
  const parsed: StrackTheme[] = [];
  for (const [filePath, raw] of Object.entries(BUNDLED_RAW_FILES)) {
    const fileName = filePath.split("/").pop();
    if (!fileName || fileName.endsWith(".md")) continue;
    const id = slugifyThemeId(fileName);
    const result = parseGhosttyTheme(raw, { id, name: fileName, source: "ghostty" });
    if (result.ok) {
      parsed.push(result.theme);
    }
  }
  parsed.sort((a, b) => a.name.localeCompare(b.name));
  return [STRACK_DARK_THEME, ...parsed];
}

export const BUILTIN_THEMES: readonly StrackTheme[] = loadBundledThemes();

// ---------------------------------------------------------------------------
// Persistence, system preference listener, preview, and DOM application
// ---------------------------------------------------------------------------

function defaultPreference(): ThemePreference {
  return {
    mode: "single",
    singleId: DEFAULT_THEME_ID,
    darkId: DEFAULT_THEME_ID,
    lightId: DEFAULT_LIGHT_THEME_ID,
    customThemes: [],
  };
}

function loadPreference(): ThemePreference {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultPreference();
    const parsed = JSON.parse(raw) as Partial<ThemePreference>;
    const customThemes: CustomGhosttyTheme[] = Array.isArray(parsed.customThemes)
      ? parsed.customThemes.filter(
          (t): t is CustomGhosttyTheme =>
            Boolean(t) &&
            typeof t.id === "string" &&
            typeof t.name === "string" &&
            typeof t.raw === "string",
        )
      : [];
    return {
      mode: parsed.mode === "system" ? "system" : "single",
      singleId: typeof parsed.singleId === "string" ? parsed.singleId : DEFAULT_THEME_ID,
      darkId: typeof parsed.darkId === "string" ? parsed.darkId : DEFAULT_THEME_ID,
      lightId: typeof parsed.lightId === "string" ? parsed.lightId : DEFAULT_LIGHT_THEME_ID,
      customThemes,
    };
  } catch {
    return defaultPreference();
  }
}

function savePreference(pref: ThemePreference): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(pref));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

function detectSystemAppearance(): ThemeAppearance {
  if (typeof window === "undefined" || !window.matchMedia) return "dark";
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function buildThemeList(customs: readonly CustomGhosttyTheme[]): StrackTheme[] {
  const customParsed: StrackTheme[] = [];
  for (const item of customs) {
    const res = parseGhosttyTheme(item.raw, {
      id: item.id,
      name: item.name,
      source: "custom",
    });
    if (res.ok) customParsed.push(res.theme);
  }
  return [STRACK_DARK_THEME, ...customParsed, ...BUILTIN_THEMES.slice(1)];
}

export interface ThemeStoreSnapshot {
  preference: ThemePreference;
  themes: readonly StrackTheme[];
  systemAppearance: ThemeAppearance;
  /** The saved theme (ignoring hover preview). */
  resolvedTheme: StrackTheme;
  /** The theme currently painted onto the DOM (includes active hover preview). */
  activeTheme: StrackTheme;
  previewThemeId: string | null;
}

const CSS_VAR_ENTRIES: ReadonlyArray<readonly [string, keyof ThemeTokens]> = [
  ["--color-chassis", "chassis"],
  ["--color-panel", "panel"],
  ["--color-panel-raised", "panelRaised"],
  ["--color-well", "well"],
  ["--color-hairline", "hairline"],
  ["--color-track-seam", "trackSeam"],
  ["--color-seam-hi", "seamHi"],
  ["--color-seam-mid", "seamMid"],
  ["--color-seam-lo", "seamLo"],
  ["--color-bone", "bone"],
  ["--color-muted", "muted"],

  ["--color-led-green", "ledGreen"],
  ["--color-led-amber", "ledAmber"],
  ["--color-led-red", "ledRed"],
  ["--color-led-cyan", "ledCyan"],

  ["--color-cell-even", "cellEven"],
  ["--color-cell-odd", "cellOdd"],
  ["--color-cell-hover", "cellHover"],
  ["--color-cell-active", "cellActive"],
  ["--color-row-active", "rowActive"],
  ["--color-row-active-playing", "rowActivePlaying"],
  ["--color-row-queued", "rowQueued"],

  ["--syntax-comment", "syntaxComment"],
  ["--syntax-string", "syntaxString"],
  ["--syntax-number", "syntaxNumber"],
  ["--syntax-keyword", "syntaxKeyword"],
  ["--syntax-fn", "syntaxFn"],
  ["--syntax-prop", "syntaxProp"],
  ["--syntax-var", "syntaxVar"],
  ["--syntax-bool", "syntaxBool"],
  ["--syntax-punct", "syntaxPunct"],
  ["--syntax-op", "syntaxOp"],
  ["--cm-caret", "cmCaret"],
  ["--cm-selection", "cmSelection"],
  ["--cm-gutter-bg", "cmGutterBg"],
  ["--cm-gutter-fg", "cmGutterFg"],
  ["--cm-gutter-border", "cmGutterBorder"],
  ["--cm-active-gutter-bg", "cmActiveGutterBg"],
  ["--cm-active-gutter-fg", "cmActiveGutterFg"],
  ["--cm-placeholder", "cmPlaceholder"],

  ["--color-knob-track", "knobTrack"],
  ["--color-knob-rim", "knobRim"],
  ["--color-knob-hi", "knobHi"],
  ["--color-knob-mid", "knobMid"],
  ["--color-knob-lo", "knobLo"],
  ["--color-fader-slot", "faderSlot"],
  ["--color-fader-cap-hi", "faderCapHi"],
  ["--color-fader-cap-mid", "faderCapMid"],
  ["--color-fader-cap-lo", "faderCapLo"],
  ["--color-slider-track", "sliderTrack"],
  ["--color-scrollbar-track", "scrollbarTrack"],
  ["--color-scrollbar-thumb", "scrollbarThumb"],
  ["--color-scrollbar-thumb-hover", "scrollbarThumbHover"],
  ["--color-bevel-hi", "bevelHi"],
  ["--color-bevel-lo", "bevelLo"],
  ["--color-backdrop", "backdrop"],

  ["--row-border-idle", "rowBorder"],
  ["--row-border-playing", "rowBorderPlaying"],
  ["--row-glow-outer-idle", "rowGlowOuter"],
  ["--row-glow-inner-idle", "rowGlowInner"],
  ["--row-glow-outer-playing", "rowGlowOuterPlaying"],
  ["--row-glow-inner-playing", "rowGlowInnerPlaying"],
  ["--color-selection-bg", "selectionBg"],
  ["--color-selection-fg", "selectionFg"],
];

function applyThemeToDom(theme: StrackTheme): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  for (const [cssVar, key] of CSS_VAR_ENTRIES) {
    root.style.setProperty(cssVar, theme.tokens[key]);
  }
  root.dataset.theme = theme.id;
  root.dataset.appearance = theme.appearance;
  root.style.colorScheme = theme.appearance;
  root.classList.toggle("dark", theme.appearance === "dark");

  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = theme.tokens.chassis;
}

class ThemeStore {
  private preference: ThemePreference = defaultPreference();
  private themes: StrackTheme[] = [...BUILTIN_THEMES];
  private systemAppearance: ThemeAppearance = "dark";
  private previewThemeId: string | null = null;
  private previewCustomTheme: StrackTheme | null = null;
  private snapshot: ThemeStoreSnapshot;
  private listeners = new Set<() => void>();
  private initialized = false;

  constructor() {
    this.snapshot = this.computeSnapshot();
  }

  init(): void {
    if (this.initialized) return;
    this.initialized = true;
    this.preference = loadPreference();
    this.themes = buildThemeList(this.preference.customThemes);
    this.systemAppearance = detectSystemAppearance();
    this.commit(false);

    if (typeof window !== "undefined" && window.matchMedia) {
      const mql = window.matchMedia("(prefers-color-scheme: light)");
      const onChange = (e: MediaQueryListEvent) => {
        this.systemAppearance = e.matches ? "light" : "dark";
        this.commit(false);
      };
      mql.addEventListener("change", onChange);
    }
  }

  getSnapshot = (): ThemeStoreSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  setMode(mode: "single" | "system"): void {
    if (this.preference.mode === mode) return;
    this.preference = { ...this.preference, mode };
    this.commit(true);
  }

  setSingleTheme(themeId: string): void {
    this.preference = { ...this.preference, mode: "single", singleId: themeId };
    this.previewThemeId = null;
    this.previewCustomTheme = null;
    this.commit(true);
  }

  setSystemTheme(slot: ThemeAppearance, themeId: string): void {
    this.preference =
      slot === "light"
        ? { ...this.preference, mode: "system", lightId: themeId }
        : { ...this.preference, mode: "system", darkId: themeId };
    this.previewThemeId = null;
    this.previewCustomTheme = null;
    this.commit(true);
  }

  /** Instant hover preview (does not persist). Pass `null` to restore saved theme. */
  setPreview(themeId: string | null): void {
    if (this.previewThemeId === themeId && this.previewCustomTheme === null) return;
    this.previewThemeId = themeId;
    this.previewCustomTheme = null;
    this.commit(false);
  }

  /** Live preview of an unsaved pasted Ghostty theme. */
  setPreviewDraft(theme: StrackTheme | null): void {
    this.previewCustomTheme = theme;
    this.previewThemeId = theme ? theme.id : null;
    this.commit(false);
  }

  addCustomTheme(
    name: string,
    raw: string,
    applyTarget?: { mode: "single" } | { mode: "system"; slot: ThemeAppearance },
  ): GhosttyParseResult {
    const cleanName =
      name.trim() || inferGhosttyName(raw) || `Custom ${this.preference.customThemes.length + 1}`;
    const baseSlug = slugifyThemeId(cleanName) || "custom";
    const id = `custom-${baseSlug}-${Date.now().toString(36).slice(-4)}`;
    const parsed = parseGhosttyTheme(raw, { id, name: cleanName, source: "custom" });
    if (!parsed.ok) return parsed;

    const nextCustoms: CustomGhosttyTheme[] = [
      { id, name: cleanName, raw },
      ...this.preference.customThemes,
    ];
    let nextPref: ThemePreference = { ...this.preference, customThemes: nextCustoms };
    if (applyTarget?.mode === "single") {
      nextPref = { ...nextPref, mode: "single", singleId: id };
    } else if (applyTarget?.mode === "system") {
      nextPref =
        applyTarget.slot === "light"
          ? { ...nextPref, mode: "system", lightId: id }
          : { ...nextPref, mode: "system", darkId: id };
    }
    this.preference = nextPref;
    this.themes = buildThemeList(nextCustoms);
    this.previewThemeId = null;
    this.previewCustomTheme = null;
    this.commit(true);
    return parsed;
  }

  deleteCustomTheme(id: string): void {
    const nextCustoms = this.preference.customThemes.filter((t) => t.id !== id);
    if (nextCustoms.length === this.preference.customThemes.length) return;
    this.preference = {
      ...this.preference,
      customThemes: nextCustoms,
      singleId: this.preference.singleId === id ? DEFAULT_THEME_ID : this.preference.singleId,
      darkId: this.preference.darkId === id ? DEFAULT_THEME_ID : this.preference.darkId,
      lightId: this.preference.lightId === id ? DEFAULT_LIGHT_THEME_ID : this.preference.lightId,
    };
    this.themes = buildThemeList(nextCustoms);
    if (this.previewThemeId === id) {
      this.previewThemeId = null;
    }
    this.commit(true);
  }

  private findById(id: string): StrackTheme {
    return this.themes.find((t) => t.id === id) ?? STRACK_DARK_THEME;
  }

  private computeSnapshot(): ThemeStoreSnapshot {
    const targetId =
      this.preference.mode === "system"
        ? this.systemAppearance === "light"
          ? this.preference.lightId
          : this.preference.darkId
        : this.preference.singleId;

    const resolvedTheme = this.findById(targetId);
    const activeTheme =
      this.previewCustomTheme ??
      (this.previewThemeId ? this.findById(this.previewThemeId) : resolvedTheme);

    return {
      preference: this.preference,
      themes: this.themes,
      systemAppearance: this.systemAppearance,
      resolvedTheme,
      activeTheme,
      previewThemeId: this.previewThemeId,
    };
  }

  private commit(persist: boolean): void {
    if (persist) savePreference(this.preference);
    this.snapshot = this.computeSnapshot();
    applyThemeToDom(this.snapshot.activeTheme);
    for (const listener of this.listeners) listener();
  }
}

export const themeStore = new ThemeStore();

export function initTheme(): void {
  themeStore.init();
}
