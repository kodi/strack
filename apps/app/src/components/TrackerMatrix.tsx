import { cellKey, type ChannelStrip, type SceneRow, type SongDocument } from "@strack/schema";
import { AlertTriangle, Maximize2, Play, Plus, Square, Trash2 } from "lucide-react";
import { useState } from "react";
import { ChannelHeader } from "@/components/ChannelHeader";
import { CodeCellEditor } from "@/components/CodeCellEditor";
import { Kbd } from "@/components/Kbd";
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

  const gridTemplateColumns = `154px repeat(${song.channels.length}, minmax(244px, 1fr))`;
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
          className="bevel-panel sticky top-0 left-0 z-30 flex flex-col justify-between border-r border-b border-r-track-seam border-b-track-seam bg-panel px-2.5 py-2 select-none"
          style={{ gridColumn: 1, gridRow: 1 }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold tracking-[0.12em] text-muted uppercase">
              Scenes
            </span>
            <span className="font-mono text-[10px] font-medium text-muted/75 tabular-nums">
              {song.channels.length}×{song.scenes.length}
            </span>
          </div>
          <div className="space-y-1 text-[10.5px] text-muted/85">
            <div className="flex items-center justify-between gap-2">
              <span>Launch row</span>
              <Kbd keys={["▶"]} />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>Eval cell</span>
              <Kbd keys={["⌘", "↵"]} tone="amber" />
            </div>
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
                  "group/scene bevel-panel sticky left-0 flex flex-col justify-between gap-2 border-r border-b border-r-track-seam border-b-hairline bg-panel px-2.5 py-2 transition-colors",
                  isRowActive ? "z-[15]" : "z-10",
                  isRowActive && (engineState.playing ? "bg-row-active-playing" : "bg-row-active"),
                  isRowQueued && !isRowActive && "bg-row-queued",
                )}
                style={{ gridColumn: 1, gridRow }}
              >
                {/* Left luminous launch rail when scene is active or queued */}
                {(isRowActive || isRowQueued) && (
                  <div
                    aria-hidden="true"
                    className={cn(
                      "pointer-events-none absolute inset-y-0 left-0 z-20 w-[3px] transition-all",
                      isRowQueued
                        ? "animate-pulse bg-led-amber shadow-[0_0_8px_var(--color-led-amber)]"
                        : cn(
                            "bg-led-green",
                            engineState.playing && "shadow-[0_0_10px_var(--color-led-green)]",
                          ),
                    )}
                  />
                )}
                {isRowActive && (
                  <div
                    aria-hidden="true"
                    className={cn(
                      "active-row-frame active-row-frame-left pointer-events-none absolute top-0 -right-px bottom-0 left-0 z-20 transition-all duration-200",
                      engineState.playing && "active-row-frame-playing",
                    )}
                  />
                )}
                <div className="flex items-start gap-1.5">
                  <button
                    type="button"
                    onClick={() => onLaunchScene(scene.id)}
                    className={cn(
                      "mt-0.5 flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-[2px] border transition-all",
                      isRowQueued
                        ? "animate-pulse border-led-amber bg-led-amber/20 text-led-amber shadow-[0_0_8px_color-mix(in_srgb,var(--color-led-amber)_35%,transparent)]"
                        : isRowActive
                          ? cn(
                              "border-led-green/60 bg-led-green/15 text-led-green",
                              engineState.playing &&
                                "shadow-[0_0_8px_color-mix(in_srgb,var(--color-led-green)_35%,transparent)]",
                            )
                          : "border-hairline bg-panel-raised/80 text-muted/80 hover:border-led-amber/60 hover:text-led-amber",
                    )}
                    title={`Launch scene "${scene.name}" across all channels`}
                    aria-label={`Launch scene ${scene.name}`}
                  >
                    <Play className="size-2.5 fill-current" />
                  </button>

                  <div className="min-w-0 flex-1">
                    <input
                      type="text"
                      value={scene.name}
                      onChange={(e) => onUpdateScene(scene.id, { name: e.target.value })}
                      maxLength={32}
                      aria-label={`Scene ${rowIdx + 1} name`}
                      className={cn(
                        "w-full rounded-[2px] border border-transparent bg-transparent px-1 py-0.5 text-[11px] font-semibold tracking-[0.04em] uppercase transition-colors hover:border-hairline focus:border-led-cyan/50 focus:bg-well focus:outline-none",
                        isRowActive ? "text-bone" : "text-bone/85",
                      )}
                    />
                    <div className="mt-0.5 flex items-center gap-1.5 px-1 font-mono text-[9px] tracking-wider uppercase">
                      {isRowQueued ? (
                        <span className="animate-pulse font-semibold text-led-amber">Queued</span>
                      ) : activeChannelCount > 0 ? (
                        <span className="text-led-green">
                          {activeChannelCount}/{song.channels.length}{" "}
                          {engineState.playing ? "Live" : "Armed"}
                        </span>
                      ) : (
                        <span className="text-muted/45">Standby</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between px-1 font-mono text-[9px] text-muted/45 select-none">
                  <span className="tabular-nums">{String(rowIdx + 1).padStart(2, "0")}</span>
                  {song.scenes.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteScene(scene.id)}
                      className="cursor-pointer rounded-[2px] p-0.5 text-muted/60 opacity-0 transition-all group-hover/scene:opacity-100 hover:bg-led-red/15 hover:text-led-red focus-visible:opacity-100"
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
                      "group relative flex min-h-32 flex-col border-b border-b-hairline/75 transition-colors",
                      !isLastChannel && "track-seam-r track-seam-r-cell",
                      isQueued
                        ? "bg-led-amber/[0.06] ring-1 ring-inset ring-led-amber/70"
                        : isActive
                          ? "bg-cell-active"
                          : chIdx % 2 === 0
                            ? "bg-cell-even hover:bg-cell-hover"
                            : "bg-cell-odd hover:bg-cell-hover",
                      isFocused && "ring-1 ring-inset ring-led-cyan/55",
                      !isAudible && "opacity-55",
                    )}
                    style={{
                      gridColumn: chIdx + 2,
                      gridRow,
                      ...(isActive && !isQueued && !isRowActive
                        ? { boxShadow: `inset 0 2px 0 ${channel.color}99` }
                        : undefined),
                    }}
                  >
                    {/* Minimal Precision Cell Micro-Bar */}
                    <div
                      className={cn(
                        "flex h-[22px] items-center justify-between gap-1 border-b px-2 font-mono text-[9.5px] transition-colors",
                        isActive
                          ? "border-hairline/55 bg-panel/45"
                          : "border-hairline/35 bg-transparent",
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectCell(channel.id, isActive ? null : scene.id)}
                        className="flex min-w-0 cursor-pointer items-center gap-1.5 text-left"
                        title={
                          isActive
                            ? "Click to stop/silence this channel slot"
                            : "Click to arm/queue this pattern slot"
                        }
                      >
                        <span
                          className={cn(
                            "size-1.5 shrink-0 rounded-full transition-all",
                            isQueued && "animate-ping bg-led-amber",
                            !isQueued &&
                              !isActive &&
                              (isEmpty
                                ? "bg-hairline/60 group-hover:bg-muted/60"
                                : "border border-muted/45 bg-transparent group-hover:border-bone/70"),
                          )}
                          style={
                            isActive && !isQueued
                              ? {
                                  backgroundColor: channel.color,
                                  boxShadow: engineState.playing
                                    ? `0 0 7px ${channel.color}`
                                    : undefined,
                                }
                              : undefined
                          }
                        />
                        <span
                          className={cn(
                            "truncate text-[9px] font-semibold tracking-[0.1em] uppercase transition-opacity",
                            isQueued
                              ? "animate-pulse text-led-amber"
                              : isActive
                                ? engineState.playing
                                  ? "text-bone"
                                  : "text-bone/85"
                                : "text-muted/60 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100",
                          )}
                        >
                          {isQueued
                            ? "QUEUED"
                            : isActive
                              ? engineState.playing
                                ? "LIVE"
                                : "ARMED"
                              : isEmpty
                                ? "EMPTY"
                                : "ARM"}
                        </span>
                      </button>

                      <div className="flex items-center gap-1">
                        {isDirty && (
                          <span
                            className="rounded-[1px] bg-led-amber/18 px-1 py-px text-[8.5px] font-semibold text-led-amber"
                            title="Edited — press Cmd/Ctrl+Enter to evaluate"
                          >
                            MOD
                          </span>
                        )}

                        {error && (
                          <span
                            className="inline-flex items-center gap-0.5 rounded-[1px] bg-led-red/18 px-1 py-px text-[8.5px] font-semibold text-led-red"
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
                            "cursor-pointer rounded-[1px] border px-1.5 py-px text-[8.5px] font-semibold tracking-wider transition-opacity",
                            isDirty
                              ? "border-led-amber/55 bg-led-amber/15 text-led-amber opacity-100"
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
                            className="cursor-pointer rounded-[1px] p-0.5 text-muted opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 hover:text-led-red"
                            title="Stop this channel slot"
                            aria-label="Stop channel slot"
                          >
                            <Square className="size-2.5 fill-current" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onExpandCell(channel.id, scene.id)}
                          className="cursor-pointer rounded-[1px] p-0.5 text-muted opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 hover:text-bone"
                          title="Expand cell editor"
                          aria-label="Expand cell editor"
                        >
                          <Maximize2 className="size-2.5" />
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

              {/* Full-Row Active Segment Highlight across all channel columns */}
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

        {/* Sleek Continuous Add-Scene Strip */}
        <div
          className="sticky left-0 z-10 flex items-center border-r border-b border-r-track-seam border-b-hairline/75 bg-panel/70 px-2.5 py-1.5"
          style={{ gridColumn: 1, gridRow: addRowGridRow }}
        >
          <button
            type="button"
            onClick={onAddScene}
            disabled={!canAddScene}
            className="inline-flex h-6 w-full cursor-pointer items-center justify-center gap-1 rounded-[2px] border border-dashed border-hairline bg-transparent px-2 text-[10.5px] font-medium text-muted transition-colors hover:border-muted/50 hover:bg-panel-raised/60 hover:text-bone disabled:cursor-not-allowed disabled:opacity-35"
            title="Add Scene row (max 32)"
          >
            <Plus className="size-3" />
            <span>Add Scene</span>
          </button>
        </div>
        {song.channels.map((channel, chIdx) => (
          <div
            key={`add-spacer-${channel.id}`}
            aria-hidden="true"
            className={cn(
              "border-b border-b-hairline/40",
              chIdx < song.channels.length - 1 && "track-seam-r",
              chIdx % 2 === 0 ? "bg-cell-even/60" : "bg-cell-odd/60",
            )}
            style={{ gridColumn: chIdx + 2, gridRow: addRowGridRow }}
          />
        ))}

        {/* Continuous Vertical Channel Spacer: keeps channel columns visually unbroken into the mixer */}
        <div
          aria-hidden="true"
          className="sticky left-0 z-[5] border-r border-r-track-seam bg-panel/35"
          style={{ gridColumn: 1, gridRow: spacerGridRow }}
        />
        {song.channels.map((channel, chIdx) => (
          <div
            key={`col-spacer-${channel.id}`}
            aria-hidden="true"
            className={cn(
              chIdx < song.channels.length - 1 && "track-seam-r",
              chIdx % 2 === 0 ? "bg-cell-even/40" : "bg-cell-odd/40",
            )}
            style={{ gridColumn: chIdx + 2, gridRow: spacerGridRow }}
          />
        ))}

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
