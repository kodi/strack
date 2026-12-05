# Resolved Plan: Strack (v1)

**Goal:** Build **Strack**, a tracker-inspired, hybrid code/GUI live-coding interface powered by Strudel (`@strudel/*`), running local-first in the browser with optional GitHub OAuth cloud saves and shareable links on Cloudflare.

## Scope

### In (v1)
- **Tracker-style matrix UI:** Vertical columns = Channels, horizontal rows = Pattern / Scene slots (works smoothly from 1 row up to multi-scene live sets).
- **Collapsible Global/Setup drawer:** Shared Strudel init code (`samples(...)`, shared variables/chords/helper functions) combined with active cells into a single synchronized `stack(...)`.
- **Inline CodeMirror 6 cells:** Direct inline editing in grid cells (+ Expand/Focus mode for longer code), evaluated explicitly on `Cmd/Ctrl+Enter` with **per-channel fault isolation** (syntax error shows inline badge; last valid pattern keeps playing).
- **Per-channel live mixer strip:** Channel name/color/index, live trigger/activity indicator, **Mute**, **Solo**, **Gain** (`.postgain`), **LPF** filter, **Pan**, and automatic per-channel `.orbit()`.
- **Live performance timing:** Instant Mute/Solo + cycle-quantized Pattern/Scene switching with queued blink indicator and transport toggle (`Off / 1 / 2 / 4 cycles`).
- **Keyboard-first performance controls:** `Cmd/Ctrl+Enter` evaluate cell, `Cmd/Ctrl+.` (or `Space` outside editor) play/stop, `Alt+1..8` channel mute, `Shift+Alt+1..8` channel solo, `Alt+Up/Down` queue scene.
- **Standard Strudel sound defaults:** Built-in `superdough` synths + lazy-loaded upstream Strudel sample maps for instant compatibility with `strudel.cc` snippets.
- **Local-first persistence & interop:** `localStorage` auto-save + multi-song local library, 2–3 built-in starter demos, `.strack.json` import/export, URL-hash sharing, and **Export to standard Strudel code**.
- **Optional accounts & cloud sharing:** GitHub OAuth via Better Auth on Cloudflare D1 — Cloud Save, `Private / Unlisted / Public` visibility, clean `/p/:id` share links, and one-click Fork.
- **AGPL-3.0 compliance & attribution:** Public repo under AGPL-3.0-or-later with clear "Powered by Strudel" attribution and source link in UI.

### Out (v1)
- Public community discovery feed, user profile pages (`/:handle`), likes, or comments (v2+).
- Inline Strudel mini-notation active-token highlighting inside CodeMirror cells (v2 candidate; keep v1 decoupled from `@strudel/codemirror` internals).
- Per-channel third code layer / shared channel code footer (avoid splitting code across 3 layers; use channel strip controls + Global drawer).
- Self-hosting third-party audio sample packs.
- MIDI controller mapping / WebMIDI output (v2 candidate).

## Resolved Decisions

- **Name, Domain & Repo:** `Strack` at **`strack.fm`** (`github.com/kodi/strack`, public, `AGPL-3.0-or-later`) — mirrors Strudel + Tracker + `stack()`.
- **Release Workflow:** Build in public — push directly to `main` and deploy directly to the production Cloudflare Worker (no separate dev/beta branches or staging workers for now).
- **Workspace Layout:** Columns = Channels, Rows = Pattern/Scene slots — supports both single-row vertical code lanes and multi-scene live sets.
- **Code Scoping:** Collapsible Global/Setup drawer + per-cell pattern expressions compiled into one `stack(...)` — clear mental model, easy Strudel export.
- **Live Timing:** Instant Mute/Solo + cycle-quantized Pattern/Scene switching (`Off / 1 / 2 / 4 cycles` toggle) — punchy mixer feel without trainwrecking drops.
- **Channel Strip Controls:** Mute, Solo, Gain (`.postgain`), LPF, Pan + auto-`.orbit()` + live activity LED — expressive live manipulation while fitting narrow vertical columns.
- **Cell Editing:** Inline CodeMirror 6 cells (lazy-mounted where helpful) + Expand shortcut + per-channel fault isolation — immediate editing without risking live audio.
- **Persistence & Accounts:** 100% client-side by default + optional GitHub OAuth (Better Auth) storing versioned song JSON + metadata in Cloudflare D1 with `/p/:id` share links and one-click Fork.
- **Cloudflare Architecture:** Single Cloudflare Worker serving Vite SPA (`[assets]`) and Hono `/api/*` in a lean `pnpm` workspace (`apps/app`, `packages/schema`, `packages/db`) — same-origin auth cookies, zero CORS friction, single deploy.
- **Tooling & Conventions:** Mirrors `clankerlog` stack — `pnpm`, Vite, React, Tailwind CSS v4, TanStack Router, TanStack Query, Hono, Better Auth, Drizzle ORM, Cloudflare D1, Zod, `oxlint`, `oxfmt`, `tsgo`.
- **Sound & Samples:** Standard Strudel defaults (`superdough` synths + lazy-loaded upstream sample maps) — copied Strudel patterns work out of the box.
- **Visual Aesthetic:** Modern Dark Hardware Tracker (Renoise / Elektron vibe) — deep charcoal surfaces, crisp monospace typography, color-coded channel accents, glowing LED pads.

## Open Questions Deferred Until Implementation

- ~~Exact Strudel package composition~~ — **Resolved in Slice 1:** Composed `@strudel/core`, `@strudel/mini`, `@strudel/tonal`, `@strudel/transpiler`, `@strudel/webaudio`, and `@strudel/soundfonts` directly for per-channel compile + query-time fault isolation, sample-accurate quantized switching inside a custom root `Pattern`, and direct WebAudio `AnalyserNode` taps on Superdough's master and per-orbit buses.
- Custom domain & Cloudflare account/D1 binding names + GitHub OAuth app credentials — custom domain `strack.fm` is live on Cloudflare Workers; D1 binding and GitHub OAuth secrets remain deferred until Slice 3.

## Implementation Progress

### Slice 0 — Repository, Workspace & Worker Bootstrap (`Done`)
- **Commits:** `0d38a91`, `6ebdbe8`, `c8f5463`
- Set up public AGPL-3.0-or-later repo (`github.com/kodi/strack`), `pnpm` monorepo (`apps/app`, `packages/schema`, `packages/db`), Vite 7 + React 19 + Tailwind CSS v4 + TanStack Router/Query, Hono single-Worker API (`/api/health`) + `[assets]` SPA hosting, Drizzle D1 schema, Zod song schemas, `oxlint`, `oxfmt`, and `tsgo`.

### Slice 1 — Strudel Multi-Channel Audio Engine, Tracker Matrix & Live Deploy (`Done`)
- **Commits:** `b33cb78`, `34485a0`
- **Audio Engine (`apps/app/src/engine/strackEngine.ts`):**
  - Direct `@strudel/*` composition + upstream sample maps (`Dirt-Samples`, `uzu-drumkit`, `tidal-drum-machines`, `piano`, `vcsl`, `mridangam`) awaited with a 5s offline fallback before beat 1.
  - Per-channel compile-time and runtime query-time fault isolation (retains last valid playing pattern while surfacing inline errors).
  - Live mixer controls applied dynamically on query: Gain via `.postgain()`, logarithmic LPF via `cutoff` (capping against user `.lpf()`), Pan offset, and automatic per-channel `.orbit()`.
  - Timing separation: instant Mute/Solo and mixer controls vs. sample-accurate cycle-quantized (`Off / 1 / 2 / 4 cycles`) cell and scene row switching inside the root `Pattern`.
  - Direct WebAudio `AnalyserNode` taps on Superdough's master output and per-orbit buses, plus `AudioContext.currentTime`-synced channel trigger LED pulses.
- **UI & Performance Controls (`apps/app/src/components/*`, `apps/app/src/routes/index.tsx`):**
  - Modern Dark Hardware / FT2-inspired tracker workspace with strong vertical track seams, subtle alternating column depth, recessed CRT bezels, and subtle top accent on active cells.
  - Inline CodeMirror 6 pattern cells (`Cmd/Ctrl+Enter` eval), expandable Focus Editor modal, collapsible Global/Setup preamble drawer, add/remove channels (up to 16) and scenes (up to 32), and starter 4-track / 3-scene demo (`NIGHT DRIVE 124`).
  - Per-channel FT2 phosphor oscilloscopes + click-to-toggle Master Scope / logarithmic FFT Spectrum Bars with peak-hold caps + full-width expandable Master Analyzer rack.
  - Global performance shortcuts: `Cmd/Ctrl+Enter`, `Cmd/Ctrl+.`, `Space` (outside editor), `Alt+1..8` Mute (`e.code` safe on macOS), `Shift+Alt+1..8` Solo, `Alt+Up/Down` queue adjacent scene.
- **Verification & Deploy:**
  - `pnpm build` and `pnpm check` (`oxlint`, `oxfmt`, `tsgo`) pass with 0 warnings / 0 errors.
  - Deployed to production Cloudflare Worker `strack` at **`https://strack.fm`** (Version `88bc9e40-00bf-44c4-8d84-80451901f055`); verified `HTTP/2 200` on `/` and `/api/health`.

### Slice 2 — Local-First Persistence, Starter Demos & Interop (`Done`)
- 2–3 musical starter demo songs (multi-channel, multi-scene).
- `localStorage` auto-save + multi-song local library drawer (create, load, duplicate, delete).
- `.strack.json` file import/export validated against `songDocumentSchema`.
- URL-hash sharing (compressed `SongDocument` in `#...`) and **Export to standard Strudel code** (`stack(...)` generator).

### Slice 2.1 — Mixer as Code (`Done`)
- MIXER tab in the Global drawer: `mixer({ master: { gain }, <channel>: { gain, pan, lpf } })` in dB / -1..1 / Hz, keyed by channel labels derived from names (same labels as the Strudel export; `master` reserved).
- Two-way sync: ⌘↵ / APPLY moves the strips (and runs on PLAY, like cells compile); GUI moves rewrite only the affected numeric literal via an `acorn` AST (comments and hand-written code survive); renames/deletes update keys. Songs without a stored block show code generated from the strips (`song.mixerCode` empty = derived).
- Automation: any channel value can be a pattern/signal (`sine.range(...)`, `"<-6 0>"`), sampled per hap at its onset; faders/knobs follow live with an AUTO marker; grabbing a control releases that automation until the code is applied again. Master gain stays static (it drives `destinationGain`, not haps).
- Fault isolation: a broken MIXER block shows an inline error and keeps the last valid mix and automation running.
- Strudel export emits automated values as patterns (`.postgain(reify(expr).fmap(db => 10 ** (db / 20)))`, `.pan(...)`, `.lpf(expr)`).
- **Verified (Chrome, isolated profile):** generated/derived block, GUI→code literal rewrite, code→GUI apply incl. pan, live `lpf` sweep + `"<-6 0>"` gain automation, automation release on grab, unknown-channel error with playback continuing, rename + delete key sync, `pnpm check` + `pnpm build`.
- Also fixed: transport cycle LCD re-rendered every animation frame (React "maximum update depth" under load); it now updates only when the displayed beat changes.

### Slice 3 — Optional GitHub OAuth (Better Auth) & Cloudflare D1 Cloud Library (`Planned`)
- Provision Cloudflare D1 database, bind in `apps/app/wrangler.jsonc`, and add Drizzle migrations (Better Auth + `songs` tables).
- Wire Better Auth (GitHub OAuth) into Hono `/api/auth/*` and CRUD endpoints `/api/songs/*` using `@strack/schema`.
- Add `/p/:id` TanStack Router route for viewing/playing `unlisted`/`public` shared tracks with one-click Fork into local or cloud workspace.

### Slice 3a — Accounts: Better Auth with GitHub + X (`Done`, v0.9.0, 2026-12-04)
- **Done:** Better Auth 1.7 on Hono `/api/auth/*` (`worker/auth.ts`), GitHub + X (`twitter`, scopes `users.read tweet.read` only: no email, no refresh token) with encrypted OAuth tokens, cookie session cache, `cf-connecting-ip`. `/api/config` reports which providers are live; the `AccountMenu` in the transport bar renders only then, so offline / local-only use is untouched.
- **DB:** auth tables in `@strack/db`, SQL generated by drizzle-kit (`pnpm db:generate`) into `apps/app/migrations`, applied by Wrangler. The placeholder `songs` table was removed from the schema: it is designed in Slice 3b.
- **Secrets:** Doppler project `strack` (`dev` for local, `prd` for the Worker). Declared in `wrangler.jsonc` `secrets.required`, so `doppler run -- wrangler dev` (`pnpm dev:worker`) reads them from process env with no file on disk, and `wrangler deploy` refuses to ship without them. `pnpm secrets:push` pipes Doppler `prd` → `wrangler secret bulk`.
- **Verified locally (fake credentials):** worker without secrets → `auth.enabled: false`, `/api/auth/*` 503; with them → GitHub/X authorize URLs carry the right callback + PKCE, untrusted origin with cookies and foreign `callbackURL` → 403, state rows land in local D1, SIGN IN menu + cancelled-sign-in message in Chrome.
- **D1:** `strack-prod` (`bd246d64-…`), addressed as binding `DB` in scripts. `0000_auth.sql` pending remotely.
- **Verified locally (real credentials, 2026-12-04):** GitHub sign-in round trip with the `Strack Local` OAuth app (callback `http://127.0.0.1:5173/...`). Doppler `dev` and `prd` are complete; GitHub uses one OAuth app per environment (one callback URL each), X uses one app with both callbacks.
- **Gotcha:** `incorrect_client_credentials` on the callback means the client secret belongs to a different app than the client id (the authorize step only checks id + callback).
- **Shipped:** v0.9.0 deployed (prod D1 `0000_auth.sql` applied, secrets pushed from Doppler `prd`); `/api/config` on strack.fm lists `github` + `twitter`. GitHub and X sign-in verified by hand on strack.fm (2026-12-04).
- **Open issue:** Chrome shows a "Dangerous site" interstitial on the first `/api/auth/callback/github` redirect for some users; Google's public Safe Browsing status for strack.fm and that URL is clean, so it looks like Chrome's real-time check on a new domain. Follow-up: false-positive report + Search Console domain property (DNS TXT in Cloudflare) to watch Security issues.
### Slice 3b — Cloud library + short links (`Done`, v0.10.0, 2026-12-04)
- **Decisions:** per-song cloud toggle (`localStorage` stays the source of truth; unmarked songs never leave the browser); cloud saves + `private` / `unlisted` + `/p/:id`; no public gallery yet.
- **Server (`worker/songs.ts`, migration `0001_songs.sql`):** `songs` table (10-char base62 id = share id, owner FK cascade, title, bpm, visibility, `revision`, JSON doc, 1 MiB cap, 500 songs/account). `/api/songs` CRUD for the signed-in owner only; `PUT` is a compare-and-swap on `baseRevision` (409 + current meta); `PATCH` sets visibility without a revision bump; writes with a foreign `Origin` → 403. `GET /api/p/:id` serves unlisted/public to anyone and private only to its owner (else 404). Contracts in `@strack/schema` `cloud.ts`.
- **Client:** `LibraryEntry.cloud` (`id`, `ownerId`, `revision`, `visibility`, `dirty`) in the local index; `hooks/useCloudSync.ts` pushes dirty songs 2 s after a local save, reconciles against `GET /api/songs` on sign-in / focus / `online` (pull when the server is newer and nothing is dirty, conflict when both changed, unlink when the server copy is gone, confirmed by a 404), and only swaps the open song when it is not playing and has no unsaved edits (else "behind"). Conflict: keep local (PUT on the server's revision) or take cloud (local version saved as a `(COPY)` first). Sidebar: per-song cloud icon, menu actions, `IN THE CLOUD` section, header badge. Share dialog: SHORT LINK. `/p/$shareId` route: play + scene buttons + SAVE A COPY & EDIT (owner: OPEN IN EDITOR, linked).
- **Deviation:** the library/autosave extraction out of `routes/index.tsx` was not done; cloud logic lives in its own hook and the page only wires it.
- **Verified locally (Chrome, isolated profiles, seeded test sessions):** API matrix (owner isolation, 409, private 404, origin 403, 400/413); save to cloud, edit → synced revision bump, simulated second device → conflict → both resolutions, newer cloud version loaded on startup (bug found and fixed: the pending first autosave blocked it), cloud-only song download, short link → anonymous `/p/:id` play + copy, make private → 404, stop sync, delete removes the cloud copy.
- **Next:** public gallery (`public` visibility), folder sync.

### Slice 3c — Legal pages + account deletion (`Done`, v0.11.0, 2026-12-05)
- **Pages:** `/privacy-policy`, `/terms`, `/copyright`, `/credits` (static routes, `components/legal/LegalPage.tsx`), linked from the app footer, the `/p/:id` page and the sign-in menu ("By signing in you agree…"). Operator, contact (`legal@strack.fm`, X `@kodisha`), governing law (Serbia) and the last-updated date live in `lib/legal.ts`. The policy text describes actual data flows; **change it whenever data handling changes** (new provider, analytics, logging, retention).
- **Account deletion:** Better Auth `user.deleteUser` with a `beforeDelete` that batch-deletes the user's `songs` and `account` rows (not relying on FK cascades); sessions and the user row are removed by Better Auth. Sessions older than `freshAge` (24 h) get `SESSION_EXPIRED` and the menu offers a fresh sign-in.
- **Verified locally:** seeded users in local D1: fresh session → 200 and user/session/account/song rows gone; 2-day-old session → 400 `SESSION_EXPIRED`; foreign origin → 403.
- **Open:** shared songs run as JS on the `strack.fm` origin when played (`new Function` in the engine), so a malicious shared song can call `/api/*` with the visitor's cookies. The Terms warn about it; the real fix is sandboxing evaluation (e.g. a cross-origin iframe/worklet) or a confirm-before-play for others' songs.

### Slice 2 Progress (2026-12-03)
- **Vertical mixer console (pre-Slice 2 UI pass, `3eb2813`):** sticky bottom mixer aligned to channel columns — vertical dB-taper faders (`lib/mixerTaper.ts`), PAN/LPF knobs, stereo L/R LED peak meters with peak hold + clip-latching max-peak readout, master fader on Superdough `destinationGain` (`song.masterGain`).
- **Demos (`data/demoSongs.ts`):** `EUPHORIA 138` (happy D-major euro trance; intro / breakdown / drop), `SUNDAY TAPE 84` (swung lo-fi ii–V–I; loop / vibes solo), plus `NIGHT DRIVE 124`. All mixed to peak below 0 dBFS on the master (measured: −2.1 / −4.4 / −3.3 dBFS).
- **Local library (`lib/songLibrary.ts`):** `strack:library` index + `strack:song:<id>` docs + `strack:current`; schema-validated reads, 500 ms debounced autosave flushed on song switch / `pagehide` / hidden tab, save-status LED, cross-tab list refresh via `storage` events. SONGS drawer: open, new, duplicate, delete (two-step), per-song download, demos (always added as a fresh copy).
- **Interop (`lib/songTransfer.ts`, `lib/strudelExport.ts`, `components/ShareModal.tsx`):** `.strack.json` download/import (2 MB cap, readable validation errors); `#song=z.<base64url(deflate-raw)>` share links decoded client-side, imported as a fresh copy, hash cleared after import; Strudel export as one labeled block per channel (`_label:` = muted/not soloed), all scenes kept in an array indexed by `SCENE`, strip appended as `.postgain/.lpf/.pan/.orbit`, plus OPEN IN STRUDEL.CC link (`#base64(utf8)`).
- **Engine:** `strackEngine.loadSong()` stops transport and clears compiled patterns, errors and queued switches on song switch; `TrackerMatrix` is keyed by song id so meters/editors start fresh.
- **Verified:** `pnpm check` + `pnpm build` pass; in Chrome (isolated profiles): first visit, demo loading, playback of every demo scene without errors, share-link round trip into an empty library (no stray placeholder save), broken-link fallback, invalid/garbage/valid file import, duplicate, delete of the open song, reload persistence. Exported code transpiles with `@strudel/transpiler` and loads in strudel.cc via the link; playback there was not confirmed (REPL stayed in loading state under automation).

### Notes & Findings (2026-12-03)
- `felixroos/dough-samples/main/Dirt-Samples.json` omits core drum hits (`bd`, `sd`, `hh`, `cp`); use `tidalcycles/Dirt-Samples/master/strudel.json` + `tidalcycles/uzu-drumkit/main/strudel.json` instead.
- Strudel's `.lpf()` writes to `hap.value.cutoff` (not `lpf`) for Superdough's filter chain.
- Strudel labels (`name: pattern`) are transpiled to `.p('name')`; labels starting or ending with `_` are muted — used by the Strudel exporter for Mute/Solo.
- Strudel's default `ireal` voicing dictionary accepts `m` / `M` aliases (`Dm9`, `C^9`, `A7b13` all valid).
- Numeric pattern arithmetic must happen before wrapping in `n(...)` (e.g. `n(prog.add("<[0,2,4,6]>"))`) to avoid `Can't do arithmetic on control pattern` warnings.
