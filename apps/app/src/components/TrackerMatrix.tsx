import { cellKey, type ChannelStrip, type SceneRow, type SongDocument } from "@strack/schema";
import { AlertTriangle, Maximize2, Play, Plus, Square, Trash2 } from "lucide-react";
import { useState } from "react";
import { ChannelHeader } from "@/components/ChannelHeader";
import { CodeCellEditor } from "@/components/CodeCellEditor";
import { ChannelMixerStrip, MasterMixerStrip } from "@/components/mixer/MixerStrips";
import type { EngineSnapshot } from "@/engine/strackEngine";
import { cn } from "@/lib/cn";

interface TrackerMatrixProps {
  song: SongDocument;
  engineState: EngineSnapshot;
  dirtyCells: Record<string, boolean>;
  onUpdateChannel: (channelId: string, patch: Partial<ChannelStrip>) => void;
  onToggleMute: (channelId: string) => void;
  onToggleSolo: (channelId: string) => void;
  onDeleteChannel: (channelId: string) => void;
  onUpdateScene: (sceneId: string, patch: Partial<SceneRow>) => void;
  onAddScene: () => void;
  canAddScene: boolean;
  onDeleteScene: (sceneId: string) => void;
  onLaunchScene: (sceneId: string) => void;
  onSelectCell: (channelId: string, sceneId: string | null) => void;
  onCellCodeChange: (channelId: string, sceneId: string, code: string) => void;
  onEvaluateCell: (channelId: string, sceneId: string) => void;
  onExpandCell: (channelId: string, sceneId: string) => void;
  onTogglePlay: () => void;
  mixerOpen: boolean;
  onMasterGainChange: (gain: number) => void;
}

export function TrackerMatrix({
  song,
  engineState,
  dirtyCells,
  onUpdateChannel,
  onToggleMute,
  onToggleSolo,
  onDeleteChannel,
  onUpdateScene,
  onAddScene,
  canAddScene,
  onDeleteScene,
  onLaunchScene,
  onSelectCell,
  onCellCodeChange,
  onEvaluateCell,
  onExpandCell,
  onTogglePlay,
  mixerOpen,
  onMasterGainChange,
}: TrackerMatrixProps) {
  const [focusedCellKey, setFocusedCellKey] = useState<string | null>(null);
  const anySolo = song.channels.some((ch) => ch.solo);

  const gridTemplateColumns = `168px repeat(${song.channels.length}, minmax(248px, 1fr))`;
  // header · scene rows · add-row bar · flexible spacer · mixer console (sticky bottom)
  const gridTemplateRows = `auto repeat(${song.scenes.length}, auto) auto 1fr${mixerOpen ? " auto" : ""}`;
  const addRowGridRow = song.scenes.length + 2;
  const spacerGridRow = song.scenes.length + 3;
  const mixerGridRow = song.scenes.length + 4;

  return (
    <div className="isolate min-h-0 flex-1 overflow-auto bg-chassis">
      <div
        className="inline-grid min-h-full min-w-full"
        style={{ gridTemplateColumns, gridTemplateRows }}
      >
        {/* Top-left Corner Cell (Sticky both axes) */}
        <div
          className="bevel-panel sticky top-0 left-0 z-30 flex flex-col justify-between border-r-2 border-b-2 border-r-track-seam border-b-track-seam bg-panel p-2.5 font-mono"
          style={{ gridColumn: 1, gridRow: 1 }}
        >
          <div className="flex items-center justify-between text-[10px] font-bold tracking-widest text-bone/80 uppercase">
            <span>PATTERN</span>
            <span className="rounded-xs bg-chassis px-1 py-0.5 text-[9px] text-led-amber tabular-nums">
              {song.channels.length}TRK × {song.scenes.length}R
            </span>
          </div>
          <div className="space-y-1 text-[10px] text-muted">
            <p className="leading-snug">
              Click row <span className="text-bone">▶</span> to launch scene.
            </p>
            <p className="leading-snug">
              <span className="text-led-amber">⌘↵</span> evaluates cell live.
            </p>
          </div>
        </div>

        {/* Sticky Channel Strip Headers */}
        {song.channels.map((channel, idx) => (
          <div
            key={channel.id}
            className="sticky top-0 z-20"
            style={{ gridColumn: idx + 2, gridRow: 1 }}
          >
            <ChannelHeader
              channel={channel}
              index={idx}
              playing={engineState.playing}
              anySolo={anySolo}
              canDelete={song.channels.length > 1}
              onUpdate={(patch) => onUpdateChannel(channel.id, patch)}
              onDelete={() => onDeleteChannel(channel.id)}
              onToggleMute={() => onToggleMute(channel.id)}
              onToggleSolo={() => onToggleSolo(channel.id)}
              showMuteSolo={!mixerOpen}
              isLast={idx === song.channels.length - 1}
            />
          </div>
        ))}

        {/* Scene Rows & Pattern Cells */}
        {song.scenes.map((scene, rowIdx) => {
          const activeChannelCount = song.channels.filter(
            (ch) => ch.activeSceneId === scene.id,
          ).length;
          const isRowActive =
            activeChannelCount > 0 &&
            song.channels.every((ch) => ch.activeSceneId === scene.id || ch.activeSceneId === null);
          const isRowQueued = song.channels.some(
            (ch) => engineState.pendingSwitches[ch.id]?.sceneId === scene.id,
          );
          const gridRow = rowIdx + 2;

          return (
            <div key={scene.id} className="contents">
              {/* Sticky Left Scene Row Control */}
              <div
                className={cn(
                  "bevel-panel sticky left-0 flex flex-col justify-between gap-2 border-r-2 border-b border-r-track-seam border-b-hairline bg-panel p-2.5 transition-colors",
                  isRowActive ? "z-[15]" : "z-10",
                  isRowActive && (engineState.playing ? "bg-row-active-playing" : "bg-row-active"),
                  isRowQueued && !isRowActive && "bg-row-queued",
                )}
                style={{ gridColumn: 1, gridRow }}
              >
                {isRowActive && (
                  <div
                    aria-hidden="true"
                    className={cn(
                      "active-row-frame active-row-frame-left pointer-events-none absolute top-0 -right-[2px] -bottom-px left-0 z-20 transition-all duration-200",
                      engineState.playing && "active-row-frame-playing",
                    )}
                  />
                )}
                <div className="flex items-start gap-1.5">
                  <button
                    type="button"
                    onClick={() => onLaunchScene(scene.id)}
                    className={cn(
                      "mt-0.5 flex size-6 shrink-0 cursor-pointer items-center justify-center rounded border transition-all",
                      isRowQueued
                        ? "animate-pulse border-led-amber bg-led-amber/25 text-led-amber shadow-[0_0_10px_color-mix(in_srgb,var(--color-led-amber)_35%,transparent)]"
                        : isRowActive
                          ? cn(
                              "border-led-green/70 bg-led-green/15 text-led-green",
                              engineState.playing &&
                                "shadow-[0_0_10px_color-mix(in_srgb,var(--color-led-green)_35%,transparent)]",
                            )
                          : "border-hairline bg-panel-raised text-muted hover:border-led-amber/60 hover:text-led-amber",
                    )}
                    title={`Launch scene "${scene.name}" across all channels`}
                    aria-label={`Launch scene ${scene.name}`}
                  >
                    <Play className="size-3 fill-current" />
                  </button>

                  <div className="min-w-0 flex-1">
                    <input
                      type="text"
                      value={scene.name}
                      onChange={(e) => onUpdateScene(scene.id, { name: e.target.value })}
                      maxLength={32}
                      aria-label={`Scene ${rowIdx + 1} name`}
                      className="w-full rounded border border-transparent bg-transparent px-1 py-0.5 font-mono text-[11px] font-semibold tracking-wide text-bone uppercase hover:border-hairline focus:border-led-cyan/50 focus:bg-chassis focus:outline-none"
                    />
                    <div className="mt-1 flex items-center gap-1.5 px-1 font-mono text-[9px] uppercase">
                      {isRowQueued ? (
                        <span className="animate-pulse font-semibold text-led-amber">QUEUED</span>
                      ) : activeChannelCount > 0 ? (
                        <span className="text-led-green">
                          {activeChannelCount}/{song.channels.length} ACTIVE
                        </span>
                      ) : (
                        <span className="text-muted/70">IDLE</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between px-1 font-mono text-[9px] text-muted/70">
                  <span>ROW {String(rowIdx + 1).padStart(2, "0")}</span>
                  {song.scenes.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteScene(scene.id)}
                      className="cursor-pointer rounded p-0.5 text-muted/60 transition-colors hover:bg-led-red/15 hover:text-led-red"
                      title={`Remove scene ${scene.name}`}
                      aria-label={`Remove scene ${scene.name}`}
                    >
                      <Trash2 className="size-3" />
                    </button>
                  )}
                </div>
              </div>

              {/* Channel Cells for this Scene Row */}
              {song.channels.map((channel, chIdx) => {
                const key = cellKey(channel.id, scene.id);
                const code = song.cells[key] ?? "";
                const isActive = channel.activeSceneId === scene.id;
                const pending = engineState.pendingSwitches[channel.id];
                const isQueued = pending?.sceneId === scene.id;
                const isDirty = Boolean(dirtyCells[key]);
                const error = engineState.cellErrors[key];
                const isFocused = focusedCellKey === key;
                const isAudible = anySolo ? channel.solo : !channel.muted;
                const isEmpty = code.trim().length === 0;
                const isLastChannel = chIdx === song.channels.length - 1;

                return (
                  <div
                    key={key}
                    className={cn(
                      "group relative flex min-h-36 flex-col border-b border-b-hairline/80 transition-colors",
                      !isLastChannel && "track-seam-r track-seam-r-cell",
                      isQueued
                        ? "bg-led-amber/[0.07] ring-1 ring-inset ring-led-amber/75"
                        : isActive
                          ? "bg-cell-active"
                          : chIdx % 2 === 0
                            ? "bg-cell-even hover:bg-cell-hover"
                            : "bg-cell-odd hover:bg-cell-hover",
                      isFocused && "ring-1 ring-inset ring-led-cyan/60",
                      !isAudible && "opacity-60",
                    )}
                    style={{
                      gridColumn: chIdx + 2,
                      gridRow,
                      ...(isActive && !isQueued && !isRowActive
                        ? { boxShadow: `inset 0 2px 0 ${channel.color}88` }
                        : undefined),
                    }}
                  >
                    {/* Cell Status & Trigger Header */}
                    <div className="flex h-7 items-center justify-between gap-1 border-b border-hairline/60 bg-panel/50 px-2 font-mono text-[10px]">
                      <button
                        type="button"
                        onClick={() => onSelectCell(channel.id, isActive ? null : scene.id)}
                        className="flex min-w-0 cursor-pointer items-center gap-1.5 text-left"
                        title={
                          isActive
                            ? "Click to stop/silence this channel slot"
                            : "Click to switch/queue this pattern slot"
                        }
                      >
                        <span
                          className={cn(
                            "size-2 shrink-0 rounded-full transition-all",
                            isQueued && "animate-ping bg-led-amber",
                            !isQueued && !isActive && "border border-muted/50 bg-transparent",
                          )}
                          style={
                            isActive && !isQueued
                              ? {
                                  backgroundColor: channel.color,
                                  boxShadow: engineState.playing
                                    ? `0 0 8px ${channel.color}`
                                    : undefined,
                                }
                              : undefined
                          }
                        />
                        <span
                          className={cn(
                            "truncate text-[10px] font-semibold tracking-wider uppercase",
                            isQueued
                              ? "animate-pulse text-led-amber"
                              : isActive
                                ? "text-bone"
                                : "text-muted/70 group-hover:text-muted",
                          )}
                        >
                          {isQueued
                            ? "QUEUED"
                            : isActive
                              ? engineState.playing
                                ? "PLAYING"
                                : "ARMED"
                              : isEmpty
                                ? "EMPTY"
                                : "READY"}
                        </span>
                      </button>

                      <div className="flex items-center gap-1">
                        {isDirty && (
                          <span
                            className="rounded bg-led-amber/20 px-1 py-0.5 text-[9px] text-led-amber"
                            title="Edited — press Cmd/Ctrl+Enter to evaluate"
                          >
                            MOD
                          </span>
                        )}

                        {error && (
                          <span
                            className="inline-flex items-center gap-0.5 rounded bg-led-red/20 px-1 py-0.5 text-[9px] text-led-red"
                            title={error}
                          >
                            <AlertTriangle className="size-2.5" />
                            ERR
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => onEvaluateCell(channel.id, scene.id)}
                          className={cn(
                            "cursor-pointer rounded border px-1.5 py-0.5 text-[9px] font-semibold transition-opacity",
                            isDirty
                              ? "border-led-amber/60 bg-led-amber/15 text-led-amber opacity-100"
                              : "border-hairline bg-panel-raised text-muted opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:text-bone",
                          )}
                          title="Evaluate cell (Cmd/Ctrl+Enter)"
                        >
                          RUN
                        </button>

                        {isActive && (
                          <button
                            type="button"
                            onClick={() => onSelectCell(channel.id, null)}
                            className="cursor-pointer rounded p-0.5 text-muted opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 hover:text-led-red"
                            title="Stop this channel slot"
                            aria-label="Stop channel slot"
                          >
                            <Square className="size-2.5 fill-current" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onExpandCell(channel.id, scene.id)}
                          className="cursor-pointer rounded p-0.5 text-muted opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 hover:text-bone"
                          title="Expand cell editor"
                          aria-label="Expand cell editor"
                        >
                          <Maximize2 className="size-3" />
                        </button>
                      </div>
                    </div>

                    {/* Inline CodeMirror 6 Pattern Cell */}
                    <div className="min-h-0 flex-1">
                      <CodeCellEditor
                        value={code}
                        onChange={(nextCode) => onCellCodeChange(channel.id, scene.id, nextCode)}
                        onEvaluate={() => onEvaluateCell(channel.id, scene.id)}
                        onTogglePlay={onTogglePlay}
                        onFocusChange={(focused) =>
                          setFocusedCellKey((prev) => (focused ? key : prev === key ? null : prev))
                        }
                        placeholder={isActive ? '// s("bd sd")' : "// empty slot"}
                        compact
                        lazy
                      />
                    </div>

                    {/* Fault-Isolated Inline Error Banner */}
                    {error && (
                      <div
                        className="flex items-center gap-1.5 border-t border-led-red/40 bg-led-red/10 px-2 py-1 font-mono text-[10px] text-led-red"
                        title={error}
                      >
                        <AlertTriangle className="size-3 shrink-0" />
                        <span className="truncate">{error}</span>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Full-Row Active Segment Highlight & Glow across all channel columns */}
              {isRowActive && (
                <div
                  aria-hidden="true"
                  className={cn(
                    "active-row-frame active-row-frame-channels pointer-events-none relative z-[5] transition-all duration-200",
                    engineState.playing && "active-row-frame-playing",
                  )}
                  style={{ gridColumn: "2 / -1", gridRow }}
                />
              )}
            </div>
          );
        })}

        {/* Quick Add-Row Button below the last scene row */}
        <div
          className="bevel-panel sticky left-0 z-10 flex items-center border-r-2 border-b border-r-track-seam border-b-hairline bg-panel p-2.5"
          style={{ gridColumn: 1, gridRow: addRowGridRow }}
        >
          <button
            type="button"
            onClick={onAddScene}
            disabled={!canAddScene}
            className="inline-flex h-8 w-full cursor-pointer items-center justify-center gap-1 rounded border border-hairline bg-panel-raised px-2 font-mono text-[11px] text-muted transition-colors hover:border-muted/60 hover:text-bone disabled:cursor-not-allowed disabled:opacity-40"
            title="Add Scene row (max 32)"
          >
            <Plus className="size-3" />
            <span>ROW</span>
          </button>
        </div>

        {/* Flexible spacer: keeps the mixer docked to the bottom when there are few rows */}
        <div aria-hidden="true" style={{ gridColumn: "1 / -1", gridRow: spacerGridRow }} />

        {/* Mixer Console Row (sticky bottom, column-aligned with channels) */}
        {mixerOpen && (
          <>
            <div
              className="sticky bottom-0 left-0 z-30"
              style={{ gridColumn: 1, gridRow: mixerGridRow }}
            >
              <MasterMixerStrip
                gain={song.masterGain}
                onGainChange={onMasterGainChange}
                playing={engineState.playing}
              />
            </div>
            {song.channels.map((channel, idx) => (
              <div
                key={`mix-${channel.id}`}
                className="sticky bottom-0 z-20"
                style={{ gridColumn: idx + 2, gridRow: mixerGridRow }}
              >
                <ChannelMixerStrip
                  channel={channel}
                  index={idx}
                  playing={engineState.playing}
                  anySolo={anySolo}
                  automation={engineState.automation[channel.id]}
                  onUpdate={(patch) => onUpdateChannel(channel.id, patch)}
                  onToggleMute={() => onToggleMute(channel.id)}
                  onToggleSolo={() => onToggleSolo(channel.id)}
                  isLast={idx === song.channels.length - 1}
                />
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
