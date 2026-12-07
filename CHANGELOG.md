# Changelog

All notable changes to Strack are listed here, newest first. The app's **WHAT'S NEW** dialog
(the version badge next to the STRACK logo) renders this same file.

Versions follow [Semantic Versioning](https://semver.org): while Strack is pre-1.0, each
meaningful deploy bumps the minor version and fixes bump the patch version.

## [0.15.1] - 2026-12-07

### Added

- **README screenshots**: added dark theme, live playback (Global Code drawer and expanded Master Analyzer), and light theme screenshots to `README.md`.

## [0.15.0] - 2026-12-07

### Changed

- **Refined hardware UI**: tightened surfaces, hairline seams, bevels, and color tokens across the transport bar, library sidebar, tracker matrix, mixer strips, and bottom status rail for a cleaner, higher-contrast workspace.
- **Tactile shortcut keycaps**: keyboard shortcuts in the scene header and footer now render as crisp hardware keycaps (`⌘↵`, `⌘.`, `⌘B`, `⌥1–8`).
- **Streamlined pattern grid & active row frame**: added a luminous left launch rail for active and queued scenes, slimmed down cell micro-bars and hover controls, and closed all four sides of the active scene row highlight.

## [0.14.0] - 2026-12-07

### Added

- **Master scrolling spectrogram**: expand the Master Analyzer in the top bar and switch to **SPECTRO** (or click the display to cycle `SCOPE` / `BARS` / `SPECTRO`) for a live scrolling log-frequency spectrogram (`100 Hz`, `1 kHz`, `8 kHz` guides) colored with your active theme.

### Changed

- **Sharper master spectrum detail**: doubled the master analyzer FFT resolution for cleaner bass and low-mid separation in **BARS** and **SPECTRO** while keeping the oscilloscope zoom unchanged.

## [0.13.0] - 2026-12-07

### Added

- **Themes & live hover preview**: open the new palette button in the top bar (works offline and without signing in) to pick from **Strack Dark** (default) plus 33 popular dark and light color schemes — Catppuccin, TokyoNight, Gruvbox, Nord, Dracula, Rose Pine, Kanagawa, Monokai, Atom One, GitHub, and more. Hover any theme card to preview the whole tracker, code cells, meters, and oscilloscopes live.
- **Follow System light/dark pairing**: switch to **FOLLOW SYSTEM** in **Settings → Theme** to pair a light theme and a dark theme that automatically follow your OS appearance.
- **Paste or import Ghostty themes**: click **PASTE GHOSTTY** to paste any Ghostty theme config (or load a local theme file) with live validation, live preview, and local browser persistence.

### Changed

- Added theme attribution for [iTerm2-Color-Schemes](https://github.com/mbadolato/iTerm2-Color-Schemes) (MIT) and [sheprd](https://github.com/sheprd-labs/sheprd) (Apache-2.0) on the `/credits` page.

## [0.12.1] - 2026-12-07

### Changed

- **Safer account menu**: moved **Delete account** out of the header dropdown into a dedicated **Settings** dialog (`Account menu → SETTINGS`) with a separate Danger zone and typed `DELETE` confirmation, so it's no longer right next to **Sign out**.

## [0.12.0] - 2026-12-07

### Added

- **Active scene row highlight**: the currently playing scene row is framed across all channels with a live glow so you can read the active section at a glance.
- **Quick `+ ROW` button** at the bottom of the scene column to add a new scene row right where you're working.

### Changed

- **Snappier large grids**: pattern cells render as lightweight syntax-highlighted previews until you click to edit, keeping songs with many channels and scenes responsive.

### Fixed

- Silenced spurious `[superdough]` deprecation warnings flooding the browser console during playback.

## [0.11.0] - 2026-12-05

### Added

- **Privacy, Terms, Copyright and Credits pages** at `strack.fm/privacy-policy`, `/terms`, `/copyright` and `/credits`, linked from the footer. Short summaries up top, plain language throughout: no ads, no tracking cookies, and your songs stay yours.
- **Delete account**: in the account menu, removes your account along with every cloud song and share link. Songs in this browser stay put. If you signed in more than a day ago, you'll be asked to sign in again first.

### Changed

- The sign-in menu now links to the Terms and Privacy Policy.

## [0.10.0] - 2026-12-04

### Added

- **Cloud saves, one song at a time**: when signed in, open a song's menu in the library and pick **Save to cloud**. From then on its changes sync a couple of seconds after you edit, and the song shows a cloud icon. Songs you don't save to the cloud never leave this browser.
- **Your cloud songs on every device**: sign in on another computer and they appear under **IN THE CLOUD** in the library; click one to bring it in. Newer versions load by themselves when you open Strack.
- **Short share links**: **SHARE → CREATE SHORT LINK** gives you a `strack.fm/p/…` link. Whoever opens it can play the song, switch scenes and **SAVE A COPY & EDIT**, no account needed. The link follows your later edits; **MAKE PRIVATE** turns it off.
- **Edited in two places?** If a song changed both here and on another device, its menu lets you keep this version or load the cloud one. Your version is saved as a copy first, so nothing gets lost.

### Changed

- The **LOCAL** badge in the library header now shows cloud sync status when you're signed in: **SYNCED**, **SYNCING**, **OFFLINE** or **CHECK**. Playing, editing and saving still work offline and without an account.

## [0.9.0] - 2026-12-04

### Added

- **Optional sign-in with GitHub or X**: a **SIGN IN** button at the right of the transport bar. Accounts are the groundwork for cloud saves and share links, coming next. Everything else keeps working without an account, offline included, and your songs stay in this browser.

## [0.8.0] - 2026-12-04

### Added

- **Permanent library sidebar**: docked on the left of the workspace and collapsible to a narrow rail (toggle with the rail button or `⌘B` / `Ctrl+B`), remembering its open/collapsed state.
- **Folders in local library**: create nested folders, rename inline, drag-and-drop or move songs and folders, create or import songs directly inside a folder, and safely delete folders (contents move up instead of being lost).
- **Filter & sort**: filter songs, folders and demos by name or BPM, and switch between recently edited and A–Z sorting.
- **Hover inspector bay**: compact file-style rows keep the list scannable while the bottom inspector bay shows full song specs (BPM, channels, scenes, folder path, timestamps) and demo descriptions as you hover.

### Changed

- Removed the overlay SONGS drawer button from the transport bar in favor of the permanent collapsible sidebar.

## [0.7.1] - 2026-12-04

### Added

- `[S]` favicon and home-screen icon.

## [0.7.0] - 2026-12-04

### Added

- Version badge next to the STRACK logo opens a **WHAT'S NEW** dialog with this changelog; a dot marks a version you haven't opened yet.
- `CHANGELOG.md` in the repo, with the history back-filled from 0.1.0.

## [0.6.0] - 2026-12-04

### Added

- **RES** knob next to **LPF** on every channel strip: low-pass resonance, synced with an `lpq` entry in the MIXER code (0–50, patterns allowed).
- Strudel export carries the channel `.lpq()` along with its `.lpf()`.

### Changed

- The strip only sets resonance while its LPF is the one filtering, so a cell's own darker `.lpf().lpq()` keeps its character.

## [0.5.0] - 2026-12-04

### Added

- **ABYSS 134** demo: deep Berlin techno with a tuned kick sidechaining rumble, atmos and dub chords via `duckorbit`.
- **UNDERCURRENT 174** demo: DnB with re-sliced breaks, a two-step kick, reese + sub bass and a Rhodes / vibraphone top line.
- Click a channel's scope to toggle its mute, FT2-style.
- Privacy-friendly Cloudflare Web Analytics (no cookies).

## [0.4.0] - 2026-12-03

### Added

- **DARK EUPHORIA 138** demo song.

### Changed

- Embossed 6px dividers between tracks; the CRT effects are gone.

## [0.3.0] - 2026-12-03

### Added

- **Mixer as code**: a MIXER tab in the Global drawer with `mixer({ master, <channel>: { gain, pan, lpf } })`, in dB / -1…1 / Hz, keyed by the same channel labels as the Strudel export.
- Two-way sync: code applies to the faders on ⌘↵ / APPLY and on PLAY; moving a fader rewrites only that number in the code, and follows channel renames and deletes.
- Pattern values become live automation; faders and knobs follow it with an **AUTO** marker, and grabbing a control takes over until the code is re-applied.
- Strudel export emits automated mixer values as patterns.
- **EUPHORIA 138** ships a mixer block with a supersaw filter sweep.

### Fixed

- Broken mixer code shows an inline error and keeps the last valid mix playing.
- "Maximum update depth" error under load: the transport cycle readout only re-renders when the shown beat changes.

## [0.2.0] - 2026-12-03

### Added

- **Song library** in the browser: autosave, a save-status LED, and a SONGS drawer to open, create, duplicate, delete and download songs, kept in sync across tabs.
- Demos **EUPHORIA 138** (euro trance) and **SUNDAY TAPE 84** (swung lo-fi).
- `.strack.json` import and export.
- **Share links**: the whole song is packed into the link after `#song=`, nothing is uploaded, and opening one imports a copy.
- **Export to Strudel code**: one labeled block per channel, all scenes kept behind a scene index, plus an OPEN IN STRUDEL.CC link.

### Changed

- All demos rebalanced to peak below 0 dBFS.

## [0.1.0] - 2026-12-03

Initial release on [strack.fm](https://strack.fm).

### Added

- Tracker grid of channels × scenes where every cell is a Strudel pattern in a CodeMirror editor, with per-channel fault isolation: a broken cell shows an error and the last valid pattern keeps playing.
- Transport with play/stop, BPM, and quantized cell and scene launches (off / 1 / 2 / 4 cycles).
- Per-channel FT2-style oscilloscopes, click-to-toggle spectrum bars, and a full-width master analyzer.
- Mixer console: per-channel faders with dB scale and peak meters, LPF and pan knobs, mute/solo, and a master strip with a stereo meter.
- Global code drawer and focus mode for editing a single cell.
- Open source under AGPL-3.0, powered by [Strudel](https://strudel.cc).
