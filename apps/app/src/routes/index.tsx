import {
  cellKey,
  type ChannelStrip,
  type QuantizeCycles,
  type SceneRow,
  type SongDocument,
} from "@strack/schema";
import { createFileRoute } from "@tanstack/react-router";
import { Minimize2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { CellFocusModal } from "@/components/CellFocusModal";
import { GlobalDrawer } from "@/components/GlobalDrawer";
import { Oscilloscope, type OscilloscopeMode } from "@/components/Oscilloscope";
import { TrackerMatrix } from "@/components/TrackerMatrix";
import { TransportBar } from "@/components/TransportBar";
import { CHANNEL_PALETTE, createStarterSong } from "@/data/defaultSong";
import { strackEngine, type EngineSnapshot } from "@/engine/strackEngine";
import { cn } from "@/lib/cn";

export const Route = createFileRoute("/")({
  component: TrackerWorkspacePage,
});

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT" ||
    target.isContentEditable
  ) {
    return true;
  }
  return Boolean(target.closest(".cm-editor"));
}

function nextId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function TrackerWorkspacePage() {
  const [song, setSong] = useState<SongDocument>(() => createStarterSong());
  const songRef = useRef<SongDocument>(song);
  songRef.current = song;

  const [engineState, setEngineState] = useState<EngineSnapshot>(() => strackEngine.getSnapshot());
  const [globalOpen, setGlobalOpen] = useState(false);
  const [globalDirty, setGlobalDirty] = useState(false);
  const [masterScopeMode, setMasterScopeMode] = useState<OscilloscopeMode>("scope");
  const [masterScopeExpanded, setMasterScopeExpanded] = useState(false);
  const [mixerOpen, setMixerOpen] = useState(true);
  const getMasterAnalyser = useCallback(() => strackEngine.getMasterAnalyser(), []);
  const [dirtyCells, setDirtyCells] = useState<Record<string, boolean>>({});
  const [expandedCell, setExpandedCell] = useState<{
    channelId: string;
    sceneId: string;
  } | null>(null);

  // Sync song state (BPM, mixer controls, mute/solo) immediately into engine
  useEffect(() => {
    strackEngine.syncSongState(song);
  }, [song]);

  // Subscribe to engine state & cycle-quantized scene commits
  useEffect(() => {
    const unsubSnap = strackEngine.subscribe(setEngineState);
    const unsubCommit = strackEngine.onSceneCommit((commits) => {
      setSong((prev) => ({
        ...prev,
        channels: prev.channels.map((ch) => {
          const match = commits.find((c) => c.channelId === ch.id);
          return match ? { ...ch, activeSceneId: match.sceneId } : ch;
        }),
      }));
    });

    return () => {
      unsubSnap();
      unsubCommit();
      strackEngine.stop();
    };
  }, []);

  const handleTogglePlay = useCallback(() => {
    void strackEngine.togglePlay(songRef.current);
  }, []);

  const handleTitleChange = useCallback((title: string) => {
    setSong((prev) => ({ ...prev, title }));
  }, []);

  const handleBpmChange = useCallback((bpm: number) => {
    setSong((prev) => ({ ...prev, bpm }));
  }, []);

  const handleMasterGainChange = useCallback((masterGain: number) => {
    setSong((prev) => ({ ...prev, masterGain }));
  }, []);

  const handleQuantizeChange = useCallback((quantize: QuantizeCycles) => {
    setSong((prev) => ({ ...prev, quantize }));
  }, []);

  const handleGlobalCodeChange = useCallback((globalCode: string) => {
    setSong((prev) => ({ ...prev, globalCode }));
    setGlobalDirty(true);
  }, []);

  const handleEvaluateGlobal = useCallback(async () => {
    const ok = await strackEngine.evaluateGlobal(songRef.current);
    if (ok) {
      setGlobalDirty(false);
    }
  }, []);

  const handleUpdateChannel = useCallback((channelId: string, patch: Partial<ChannelStrip>) => {
    setSong((prev) => ({
      ...prev,
      channels: prev.channels.map((ch) => (ch.id === channelId ? { ...ch, ...patch } : ch)),
    }));
  }, []);

  const handleToggleMute = useCallback((channelId: string) => {
    setSong((prev) => ({
      ...prev,
      channels: prev.channels.map((ch) => (ch.id === channelId ? { ...ch, muted: !ch.muted } : ch)),
    }));
  }, []);

  const handleToggleSolo = useCallback((channelId: string) => {
    setSong((prev) => ({
      ...prev,
      channels: prev.channels.map((ch) => (ch.id === channelId ? { ...ch, solo: !ch.solo } : ch)),
    }));
  }, []);

  const handleAddChannel = useCallback(() => {
    setSong((prev) => {
      if (prev.channels.length >= 16) return prev;
      const usedOrbits = new Set(prev.channels.map((ch) => ch.orbit));
      let orbit = 0;
      while (usedOrbits.has(orbit) && orbit < 31) orbit++;

      const index = prev.channels.length;
      const color = CHANNEL_PALETTE[index % CHANNEL_PALETTE.length] ?? CHANNEL_PALETTE[0];
      const defaultSceneId = prev.channels[0]?.activeSceneId ?? prev.scenes[0]?.id ?? null;
      const id = nextId("ch");

      const newChannel: ChannelStrip = {
        id,
        name: `CH ${String(index + 1).padStart(2, "0")}`,
        color,
        orbit,
        muted: false,
        solo: false,
        gain: 1,
        lpf: 20000,
        pan: 0.5,
        activeSceneId: defaultSceneId,
      };

      return {
        ...prev,
        channels: [...prev.channels, newChannel],
      };
    });
  }, []);

  const handleDeleteChannel = useCallback((channelId: string) => {
    setSong((prev) => {
      if (prev.channels.length <= 1) return prev;
      const nextCells = { ...prev.cells };
      for (const key of Object.keys(nextCells)) {
        if (key.startsWith(`${channelId}:`)) {
          delete nextCells[key];
        }
      }
      return {
        ...prev,
        channels: prev.channels.filter((ch) => ch.id !== channelId),
        cells: nextCells,
      };
    });
    setExpandedCell((prev) => (prev?.channelId === channelId ? null : prev));
  }, []);

  const handleUpdateScene = useCallback((sceneId: string, patch: Partial<SceneRow>) => {
    setSong((prev) => ({
      ...prev,
      scenes: prev.scenes.map((sc) => (sc.id === sceneId ? { ...sc, ...patch } : sc)),
    }));
  }, []);

  const handleAddScene = useCallback(() => {
    setSong((prev) => {
      if (prev.scenes.length >= 32) return prev;
      const num = prev.scenes.length + 1;
      const newScene: SceneRow = {
        id: nextId("sc"),
        name: `${String(num).padStart(2, "0")} SCENE ${num}`,
      };
      return {
        ...prev,
        scenes: [...prev.scenes, newScene],
      };
    });
  }, []);

  const handleDeleteScene = useCallback((sceneId: string) => {
    setSong((prev) => {
      if (prev.scenes.length <= 1) return prev;
      const remainingScenes = prev.scenes.filter((sc) => sc.id !== sceneId);
      const fallbackSceneId = remainingScenes[0]?.id ?? null;
      const nextCells = { ...prev.cells };
      for (const key of Object.keys(nextCells)) {
        if (key.endsWith(`:${sceneId}`)) {
          delete nextCells[key];
        }
      }
      return {
        ...prev,
        scenes: remainingScenes,
        channels: prev.channels.map((ch) =>
          ch.activeSceneId === sceneId ? { ...ch, activeSceneId: fallbackSceneId } : ch,
        ),
        cells: nextCells,
      };
    });
    setExpandedCell((prev) => (prev?.sceneId === sceneId ? null : prev));
  }, []);

  const handleSelectCell = useCallback(async (channelId: string, sceneId: string | null) => {
    const latest = songRef.current;
    const { immediate } = await strackEngine.switchChannelScene(latest, channelId, sceneId);
    if (immediate) {
      setSong((prev) => ({
        ...prev,
        channels: prev.channels.map((ch) =>
          ch.id === channelId ? { ...ch, activeSceneId: sceneId } : ch,
        ),
      }));
    }
  }, []);

  const handleLaunchScene = useCallback(async (sceneId: string) => {
    const latest = songRef.current;
    const { immediate } = await strackEngine.launchSceneRow(latest, sceneId);
    if (immediate) {
      setSong((prev) => ({
        ...prev,
        channels: prev.channels.map((ch) => ({ ...ch, activeSceneId: sceneId })),
      }));
    }
  }, []);

  const handleCellCodeChange = useCallback((channelId: string, sceneId: string, code: string) => {
    const key = cellKey(channelId, sceneId);
    setSong((prev) => ({
      ...prev,
      cells: {
        ...prev.cells,
        [key]: code,
      },
    }));
    setDirtyCells((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  }, []);

  const handleEvaluateCell = useCallback(
    async (channelId: string, sceneId: string) => {
      const latest = songRef.current;
      const channel = latest.channels.find((ch) => ch.id === channelId);
      if (!channel) return;

      const isAlreadyActive = channel.activeSceneId === sceneId;
      const result = await strackEngine.compileCell(latest, channelId, sceneId, isAlreadyActive);
      if (result.ok) {
        const key = cellKey(channelId, sceneId);
        setDirtyCells((prev) => {
          if (!prev[key]) return prev;
          const next = { ...prev };
          delete next[key];
          return next;
        });

        if (!isAlreadyActive) {
          await handleSelectCell(channelId, sceneId);
        }
      }
    },
    [handleSelectCell],
  );

  // Global performance keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isMod = e.metaKey || e.ctrlKey;

      // Cmd/Ctrl + . -> Play / Stop everywhere
      if (isMod && e.key === ".") {
        e.preventDefault();
        handleTogglePlay();
        return;
      }

      // Space outside inputs/editors -> Play / Stop
      if (e.code === "Space" && !e.altKey && !isMod && !isEditableElement(e.target)) {
        e.preventDefault();
        handleTogglePlay();
        return;
      }

      // Alt + 1..8 -> Instant Mute; Shift + Alt + 1..8 -> Instant Solo
      // Use e.code so macOS Option-key special chars (¡™£¢) never break shortcuts
      if (e.altKey && !isMod && /^Digit[1-8]$/.test(e.code)) {
        const channelIndex = Number(e.code.slice(5)) - 1;
        const targetChannel = songRef.current.channels[channelIndex];
        if (targetChannel) {
          e.preventDefault();
          if (e.shiftKey) {
            handleToggleSolo(targetChannel.id);
          } else {
            handleToggleMute(targetChannel.id);
          }
        }
        return;
      }

      // Alt + Up/Down -> Queue adjacent scene row
      if (e.altKey && !isMod && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        const currentSong = songRef.current;
        if (currentSong.scenes.length < 2) return;
        e.preventDefault();

        const snap = strackEngine.getSnapshot();
        const firstCh = currentSong.channels[0];
        const firstScene = currentSong.scenes[0];
        if (!firstScene) return;
        const currentSceneId =
          (firstCh && snap.pendingSwitches[firstCh.id]?.sceneId) ??
          firstCh?.activeSceneId ??
          firstScene.id;
        const currentIndex = Math.max(
          0,
          currentSong.scenes.findIndex((s) => s.id === currentSceneId),
        );
        const delta = e.key === "ArrowDown" ? 1 : -1;
        const nextIndex =
          (currentIndex + delta + currentSong.scenes.length) % currentSong.scenes.length;
        const nextScene = currentSong.scenes[nextIndex];
        if (nextScene) {
          void handleLaunchScene(nextScene.id);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleLaunchScene, handleToggleMute, handleTogglePlay, handleToggleSolo]);

  const expandedChannel = expandedCell
    ? song.channels.find((c) => c.id === expandedCell.channelId)
    : undefined;
  const expandedScene = expandedCell
    ? song.scenes.find((s) => s.id === expandedCell.sceneId)
    : undefined;
  const expandedKey =
    expandedChannel && expandedScene ? cellKey(expandedChannel.id, expandedScene.id) : null;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-chassis text-bone">
      <TransportBar
        title={song.title}
        onTitleChange={handleTitleChange}
        bpm={song.bpm}
        onBpmChange={handleBpmChange}
        quantize={song.quantize}
        onQuantizeChange={handleQuantizeChange}
        playing={engineState.playing}
        loadingSamples={engineState.loadingSamples}
        samplesReady={engineState.samplesReady}
        onTogglePlay={handleTogglePlay}
        globalOpen={globalOpen}
        onToggleGlobal={() => setGlobalOpen((prev) => !prev)}
        hasGlobalError={engineState.globalError !== null}
        globalDirty={globalDirty}
        onAddChannel={handleAddChannel}
        onAddScene={handleAddScene}
        canAddChannel={song.channels.length < 16}
        canAddScene={song.scenes.length < 32}
        masterScopeMode={masterScopeMode}
        onToggleMasterScopeMode={() =>
          setMasterScopeMode((m) => (m === "scope" ? "bars" : "scope"))
        }
        masterScopeExpanded={masterScopeExpanded}
        onToggleMasterScopeExpanded={() => setMasterScopeExpanded((v) => !v)}
        mixerOpen={mixerOpen}
        onToggleMixer={() => setMixerOpen((v) => !v)}
      />

      <GlobalDrawer
        open={globalOpen}
        code={song.globalCode}
        dirty={globalDirty}
        error={engineState.globalError}
        onChange={handleGlobalCodeChange}
        onEvaluate={() => void handleEvaluateGlobal()}
        onTogglePlay={handleTogglePlay}
      />

      {masterScopeExpanded && (
        <section className="bevel-panel border-b-2 border-track-seam bg-panel px-3 py-2 sm:px-4">
          <div className="mb-1.5 flex items-center justify-between font-mono text-[10px]">
            <div className="flex items-center gap-2">
              <span className="font-bold tracking-widest text-led-green uppercase">
                MASTER ANALYZER
              </span>
              <div className="flex items-center rounded-xs border border-hairline bg-chassis p-0.5 text-[9px]">
                <button
                  type="button"
                  onClick={() => setMasterScopeMode("scope")}
                  className={cn(
                    "cursor-pointer rounded-xs px-1.5 py-0.5 font-semibold transition-colors",
                    masterScopeMode === "scope"
                      ? "bg-led-green/20 text-led-green"
                      : "text-muted hover:text-bone",
                  )}
                >
                  SCOPE
                </button>
                <button
                  type="button"
                  onClick={() => setMasterScopeMode("bars")}
                  className={cn(
                    "cursor-pointer rounded-xs px-1.5 py-0.5 font-semibold transition-colors",
                    masterScopeMode === "bars"
                      ? "bg-led-green/20 text-led-green"
                      : "text-muted hover:text-bone",
                  )}
                >
                  BARS
                </button>
              </div>
              <span className="hidden text-muted sm:inline">Click display to switch mode</span>
            </div>

            <button
              type="button"
              onClick={() => setMasterScopeExpanded(false)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-xs border border-hairline bg-panel-raised px-2 py-0.5 text-[10px] text-muted transition-colors hover:border-muted/60 hover:text-bone"
              title="Collapse Master Analyzer"
            >
              <Minimize2 className="size-3" />
              <span>COLLAPSE</span>
            </button>
          </div>

          <Oscilloscope
            getAnalyser={getMasterAnalyser}
            active={engineState.playing}
            mode={masterScopeMode}
            color="#38e29d"
            label={masterScopeMode === "scope" ? "MASTER · SCOPE" : "MASTER · FFT BARS"}
            onClick={() => setMasterScopeMode((m) => (m === "scope" ? "bars" : "scope"))}
            title="Click to toggle Oscilloscope / Spectrum Bars"
            className="h-24 w-full sm:h-28"
          />
        </section>
      )}

      <TrackerMatrix
        song={song}
        engineState={engineState}
        dirtyCells={dirtyCells}
        onUpdateChannel={handleUpdateChannel}
        onToggleMute={handleToggleMute}
        onToggleSolo={handleToggleSolo}
        onDeleteChannel={handleDeleteChannel}
        onUpdateScene={handleUpdateScene}
        onDeleteScene={handleDeleteScene}
        onLaunchScene={(sceneId) => void handleLaunchScene(sceneId)}
        onSelectCell={(channelId, sceneId) => void handleSelectCell(channelId, sceneId)}
        onCellCodeChange={handleCellCodeChange}
        onEvaluateCell={(channelId, sceneId) => void handleEvaluateCell(channelId, sceneId)}
        onExpandCell={(channelId, sceneId) => setExpandedCell({ channelId, sceneId })}
        onTogglePlay={handleTogglePlay}
        mixerOpen={mixerOpen}
        onMasterGainChange={handleMasterGainChange}
      />

      {/* Footer: Strudel AGPL Attribution + Shortcut Strip */}
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline bg-panel px-3 py-1.5 font-mono text-[10px] text-muted sm:px-4">
        <div className="flex flex-wrap items-center gap-3">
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
            (AGPL-3.0)
          </span>
          <span className="text-hairline">|</span>
          <a
            href="https://github.com/kodi/strack"
            target="_blank"
            rel="noreferrer"
            className="text-bone underline decoration-hairline underline-offset-2 hover:text-led-amber"
          >
            github.com/kodi/strack
          </a>
        </div>

        <div className="hidden items-center gap-3 text-muted/90 md:flex">
          <span>
            <kbd className="text-bone">⌘↵</kbd> Eval
          </span>
          <span>
            <kbd className="text-bone">⌘.</kbd> Play/Stop
          </span>
          <span>
            <kbd className="text-bone">⌥1-8</kbd> Mute
          </span>
          <span>
            <kbd className="text-bone">⇧⌥1-8</kbd> Solo
          </span>
          <span>
            <kbd className="text-bone">⌥↑↓</kbd> Queue Scene
          </span>
        </div>
      </footer>

      {expandedChannel && expandedScene && expandedKey && (
        <CellFocusModal
          channel={expandedChannel}
          scene={expandedScene}
          code={song.cells[expandedKey] ?? ""}
          dirty={Boolean(dirtyCells[expandedKey])}
          error={engineState.cellErrors[expandedKey]}
          onChange={(nextCode) =>
            handleCellCodeChange(expandedChannel.id, expandedScene.id, nextCode)
          }
          onEvaluate={() => void handleEvaluateCell(expandedChannel.id, expandedScene.id)}
          onTogglePlay={handleTogglePlay}
          onClose={() => setExpandedCell(null)}
        />
      )}
    </div>
  );
}
