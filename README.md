# Strack (`strack.fm`)

A tracker-inspired, hybrid code/GUI live-coding interface powered by [Strudel](https://strudel.cc/) — 100% free and open source, built in public at **[strack.fm](https://strack.fm)**.

Vertical channels meet switchable pattern slots and tactile live-performance controls — built for fast mute/solo workflows, cycle-quantized scene switching, and fault-isolated live coding in the browser.

## Vision

- **Vertical Channels + Scene Rows:** Columns are instruments/voices, rows are switchable pattern variations and full-row scenes.
- **Hybrid Code + Live Mixer:** Inline CodeMirror 6 Strudel editors paired with per-channel Mute, Solo, Gain (`.postgain`), LPF, Pan, auto-orbit isolation, and live trigger meters.
- **Live-Performance Safety:** Instant channel Mute/Solo, cycle-quantized pattern/scene switching (`Off / 1 / 2 / 4 cycles`), and per-channel fault isolation so a syntax error never stops the rest of the set.
- **Local-First, Optional Cloud:** Works 100% client-side with `localStorage`, starter demos, `.strack.json` import/export, URL-hash sharing, and Export to standard Strudel code — plus optional GitHub OAuth sign-in on Cloudflare D1 for cloud saves, `/p/:id` share links, and one-click forking.

See [docs/plans/strack-v1-design.md](docs/plans/strack-v1-design.md) for the resolved v1 architecture and design plan.

## Attribution & License

Strack is an independent open-source interface built on top of the [Strudel](https://codeberg.org/uzu/strudel) live-coding engine (inspired by [TidalCycles](https://tidalcycles.org/)). Strack is not officially affiliated with `strudel.cc`.

Licensed under the **GNU Affero General Public License v3.0 or later (AGPL-3.0-or-later)** — see [LICENSE](LICENSE).
