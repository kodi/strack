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

- Exact Strudel package composition (`@strudel/web` vs composing `@strudel/core` + `@strudel/mini` + `@strudel/transpiler` + `@strudel/webaudio` + `@strudel/tonal` directly for tighter fault-isolation and cycle-boundary hooks) — verify during audio engine prototype.
- Custom domain & Cloudflare account/D1 binding names + GitHub OAuth app credentials — configure when wiring the Worker & auth slice.

## Next Step

Scaffold the `pnpm` workspace (`apps/app`, `packages/schema`, `packages/db`) and verify the core Strudel multi-channel audio engine prototype first before building out persistence and auth.
