import { createFileRoute } from "@tanstack/react-router";
import { Play, Radio, Sliders } from "lucide-react";
import { cn } from "@/lib/cn";

export const Route = createFileRoute("/")({
  component: TrackerShellPage,
});

const PREVIEW_CHANNELS = [
  { id: "ch1", index: 1, name: "DRUMS", accent: "bg-led-amber", active: true },
  { id: "ch2", index: 2, name: "BASS", accent: "bg-led-cyan", active: true },
  { id: "ch3", index: 3, name: "CHORDS", accent: "bg-led-green", active: true },
  { id: "ch4", index: 4, name: "LEAD", accent: "bg-led-red", active: false },
] as const;

function TrackerShellPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex h-13 items-center justify-between border-b border-hairline bg-panel px-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="inline-block size-2.5 rounded-full bg-led-green shadow-[0_0_8px_var(--color-led-green)]" />
            <span className="font-mono text-sm font-semibold tracking-wider text-bone">STRACK</span>
            <span className="rounded border border-hairline bg-panel-raised px-1.5 py-0.5 font-mono text-[10px] text-muted">
              strack.fm
            </span>
          </div>
          <div className="hidden h-5 w-px bg-hairline sm:block" />
          <div className="hidden items-center gap-2 font-mono text-xs text-muted sm:flex">
            <Radio className="size-3.5 text-led-amber" />
            <span>120 BPM</span>
            <span className="text-hairline">|</span>
            <span>Q: 1 CYC</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled
            className="inline-flex items-center gap-1.5 rounded border border-hairline bg-panel-raised px-3 py-1.5 font-mono text-xs text-muted opacity-70"
          >
            <Play className="size-3.5" />
            ENGINE BOOTSTRAPPING
          </button>
        </div>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-4 py-12">
        <div className="w-full max-w-4xl space-y-6">
          <div className="space-y-2 text-center">
            <p className="font-mono text-xs tracking-widest text-led-amber uppercase">
              Build in public · AGPL-3.0
            </p>
            <h1 className="font-mono text-3xl font-bold tracking-tight text-bone sm:text-4xl">
              Tracker-style live coding for Strudel.
            </h1>
            <p className="mx-auto max-w-xl text-sm text-muted">
              Vertical code channels, instant mute/solo performance controls, and cycle-quantized
              scene switching — 100% free, local-first, powered by Strudel.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {PREVIEW_CHANNELS.map((channel) => (
              <div
                key={channel.id}
                className="flex flex-col gap-3 rounded-lg border border-hairline bg-panel p-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className={cn("size-2 rounded-full", channel.accent)} />
                    <span className="font-mono text-xs font-semibold text-bone">
                      0{channel.index} {channel.name}
                    </span>
                  </div>
                  <Sliders className="size-3.5 text-muted" />
                </div>

                <div className="flex gap-1.5 font-mono text-[10px]">
                  <span
                    className={cn(
                      "rounded border px-2 py-0.5",
                      channel.active
                        ? "border-led-green/40 bg-led-green/10 text-led-green"
                        : "border-hairline bg-panel-raised text-muted",
                    )}
                  >
                    M
                  </span>
                  <span className="rounded border border-hairline bg-panel-raised px-2 py-0.5 text-muted">
                    S
                  </span>
                  <span className="ml-auto text-muted">ORB {channel.index - 1}</span>
                </div>

                <div className="h-24 rounded border border-hairline/70 bg-chassis p-2 font-mono text-[11px] text-muted">
                  {channel.active ? "// pattern slot ready" : "// muted"}
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline bg-panel px-4 py-2.5 font-mono text-[11px] text-muted">
        <span>
          Powered by{" "}
          <a
            href="https://strudel.cc/"
            target="_blank"
            rel="noreferrer"
            className="text-bone underline decoration-hairline underline-offset-2 hover:text-led-amber"
          >
            Strudel
          </a>{" "}
          (AGPL-3.0) · Independent open-source interface
        </span>
        <a
          href="https://github.com/kodi/strack"
          target="_blank"
          rel="noreferrer"
          className="text-bone underline decoration-hairline underline-offset-2 hover:text-led-amber"
        >
          github.com/kodi/strack
        </a>
      </footer>
    </div>
  );
}
