# Strack — Agent Instructions

## Project Overview

**Strack** is an open-source, tracker-inspired hybrid code/GUI live-coding interface powered by Strudel (`@strudel/*`) and deployed on Cloudflare Workers + D1.

- **License:** AGPL-3.0-or-later (required by Strudel's AGPL-3.0 packages). Preserve attribution to Strudel and keep source links visible in the UI.
- **Design Plan:** Treat `docs/plans/strack-v1-design.md` as the primary v1 design source of truth.

## Architecture & Stack Conventions

- **Workspace:** `pnpm` monorepo with `apps/app`, `packages/schema`, and `packages/db`.
- **Single Cloudflare Worker:** Vite SPA (`[assets]`) + Hono `/api/*` on the same origin (clean cookies for Better Auth, no CORS sprawl).
- **Frontend:** React, TypeScript, Tailwind CSS v4, TanStack Router, TanStack Query, CodeMirror 6, `@strudel/*`.
- **Backend:** Hono, Better Auth (GitHub OAuth), Drizzle ORM, Cloudflare D1, Zod.
- **Tooling:** `oxlint` for linting, `oxfmt` for formatting (no Prettier), `tsgo` (`@typescript/native-preview`) for typechecking.
- **Contracts:** Keep shared song/API Zod schemas in `@strack/schema` so DB, API, and frontend stay strictly aligned.
- **Styling:** Modern Dark Hardware Tracker aesthetic; use Tailwind v4 utilities and a `cn` helper for conditional classes.

## Core Audio & Live-Performance Invariants

- **Per-channel fault isolation:** Editing or syntax errors in one cell must never stop or crash audio on other channels; keep the last valid compiled pattern playing while surfacing an inline error badge.
- **Channel strip non-interference:** Apply channel Gain via `.postgain()` so it composes cleanly on top of any `.gain()` inside user cell code; assign distinct `.orbit()` per channel by default.
- **Timing separation:** Channel Mute/Solo takes effect immediately; pattern cell and scene row switches follow the transport quantize setting (`Off / 1 / 2 / 4 cycles`).
- **Local-first guarantee:** Everything related to playing, editing, muting, exporting, and local persistence must work with zero network/auth dependency.
