import type { AuthProviderId } from "@strack/schema";
import { Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  Check,
  ClipboardPaste,
  Eye,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Search,
  Settings,
  Sun,
  Trash2,
  Upload,
  UserRound,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ProviderButton } from "@/components/AccountMenu";
import { useTheme } from "@/hooks/useTheme";
import { authClient, signInWith, useAppConfig } from "@/lib/auth";
import { cn } from "@/lib/cn";
import {
  DEFAULT_THEME_ID,
  inferGhosttyName,
  parseGhosttyTheme,
  themeStore,
  type StrackTheme,
  type ThemeAppearance,
} from "@/lib/theme";

const DELETE_CONFIRM_WORD = "DELETE";

const GHOSTTY_PLACEHOLDER = `background = #1a1b26
foreground = #c0caf5
cursor-color = #c0caf5
selection-background = #33467c
palette = 0=#15161e
palette = 1=#f7768e
palette = 2=#9ece6a
palette = 3=#e0af68
palette = 4=#7aa2f7
palette = 5=#bb9af7
palette = 6=#7dcfff
palette = 7=#a9b1d6`;

export type SettingsTab = "theme" | "account";
type AppearanceFilter = "all" | "dark" | "light";

interface SettingsModalProps {
  initialTab?: SettingsTab;
  onClose: () => void;
  onAccountDeleted: () => void;
}

export function SettingsModal({
  initialTab = "theme",
  onClose,
  onAccountDeleted,
}: SettingsModalProps) {
  const { data: config } = useAppConfig();
  const { data: session } = authClient.useSession();
  const providers = config?.auth.providers ?? [];

  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [busy, setBusy] = useState<AuthProviderId | "signout" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmInput, setConfirmInput] = useState("");
  /** Better Auth only deletes from a session under 24 h old: offer a fresh sign-in instead. */
  const [needsFreshSignIn, setNeedsFreshSignIn] = useState(false);

  const canClose = busy === null;

  // Always clear hover/draft preview if the dialog unmounts.
  useEffect(() => {
    return () => {
      themeStore.setPreview(null);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && canClose) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canClose, onClose]);

  const user = session?.user;
  const confirmReady = confirmInput.trim().toUpperCase() === DELETE_CONFIRM_WORD;

  const handleSignIn = async (provider: AuthProviderId) => {
    setBusy(provider);
    setError(null);
    const result = await signInWith(provider);
    if (result.error) {
      setError(result.error);
      setBusy(null);
    }
  };

  const handleSignOut = async () => {
    setBusy("signout");
    setError(null);
    await authClient.signOut();
    setBusy(null);
    onClose();
  };

  const handleDeleteAccount = async () => {
    if (!confirmReady || busy !== null) return;
    setBusy("delete");
    setError(null);
    const { error: deleteError } = await authClient.deleteUser();
    setBusy(null);
    if (!deleteError) {
      onClose();
      onAccountDeleted();
      return;
    }
    if (deleteError.code === "SESSION_EXPIRED") {
      setNeedsFreshSignIn(true);
      return;
    }
    setError(deleteError.message ?? "Couldn't delete the account. Try again later.");
  };

  const resetDeleteFlow = () => {
    setConfirmDelete(false);
    setConfirmInput("");
    setNeedsFreshSignIn(false);
    setError(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-backdrop p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget && canClose) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-[3px] border border-track-seam bg-chassis shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-hairline border-t-2 border-t-led-cyan bg-panel px-4 py-2.5 font-mono">
          <div className="flex min-w-0 items-center gap-2 text-xs">
            <Settings className="size-3.5 shrink-0 text-led-cyan" />
            <span className="font-bold tracking-widest text-bone">SETTINGS</span>
            <span className="text-muted">/</span>
            <span className="text-muted">{tab === "theme" ? "THEME" : "ACCOUNT"}</span>
          </div>
          <button
            type="button"
            onClick={() => canClose && onClose()}
            disabled={!canClose}
            className="inline-flex cursor-pointer items-center gap-1 rounded border border-hairline bg-panel-raised px-2 py-1 text-[11px] text-muted hover:text-bone disabled:cursor-not-allowed disabled:opacity-50"
            aria-label="Close settings dialog"
          >
            <X className="size-3.5" />
            ESC
          </button>
        </div>

        {/* Section tabs */}
        <div className="flex items-center gap-1 border-b border-hairline bg-panel/60 px-4 py-1.5 font-mono text-[11px]">
          <button
            type="button"
            onClick={() => setTab("theme")}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded border px-2.5 py-1 font-semibold transition-colors",
              tab === "theme"
                ? "border-led-cyan/50 bg-led-cyan/12 text-led-cyan"
                : "border-transparent text-muted hover:text-bone",
            )}
          >
            <Palette className="size-3.5" />
            THEME
          </button>
          <button
            type="button"
            onClick={() => {
              themeStore.setPreview(null);
              setTab("account");
            }}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded border px-2.5 py-1 font-semibold transition-colors",
              tab === "account"
                ? "border-led-cyan/50 bg-led-cyan/12 text-led-cyan"
                : "border-transparent text-muted hover:text-bone",
            )}
          >
            <UserRound className="size-3.5" />
            ACCOUNT
          </button>
        </div>

        {/* Tab body */}
        {tab === "theme" ? (
          <ThemeSettingsPane onClose={onClose} />
        ) : (
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 font-mono">
            {user ? (
              <>
                {/* Profile & session */}
                <section>
                  <h2 className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-muted uppercase">
                    <UserRound className="size-3 text-led-cyan" />
                    Account
                  </h2>
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-hairline bg-panel p-3">
                    <div className="flex min-w-0 items-center gap-3">
                      {user.image ? (
                        <img
                          src={user.image}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="size-9 shrink-0 rounded ring-1 ring-hairline"
                        />
                      ) : (
                        <div className="flex size-9 shrink-0 items-center justify-center rounded border border-hairline bg-panel-raised text-muted">
                          <UserRound className="size-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-bone">{user.name}</div>
                        <div className="text-[10px] text-muted">
                          Cloud saves & short share links active
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      disabled={busy !== null}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-hairline bg-panel-raised px-2.5 py-1.5 text-[11px] text-muted transition-colors hover:border-muted/60 hover:text-bone disabled:cursor-wait disabled:opacity-50"
                    >
                      <LogOut className="size-3.5" />
                      {busy === "signout" ? "SIGNING OUT…" : "SIGN OUT"}
                    </button>
                  </div>
                  <p className="mt-2 text-[10px] leading-relaxed text-muted">
                    Local songs stay in this browser. Read our{" "}
                    <Link
                      to="/privacy-policy"
                      onClick={onClose}
                      className="text-bone underline decoration-hairline underline-offset-2 hover:text-led-cyan"
                    >
                      Privacy Policy
                    </Link>{" "}
                    and{" "}
                    <Link
                      to="/terms"
                      onClick={onClose}
                      className="text-bone underline decoration-hairline underline-offset-2 hover:text-led-cyan"
                    >
                      Terms
                    </Link>
                    .
                  </p>
                </section>

                {/* Danger Zone */}
                <section className="rounded border border-led-red/30 bg-led-red/[0.04] p-3">
                  <h2 className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-led-red uppercase">
                    <AlertTriangle className="size-3" />
                    Danger zone
                  </h2>
                  <p className="text-[11px] leading-relaxed text-bone/85">
                    Permanently delete your account, every song saved to the cloud, and all their
                    share links. Songs stored in this browser stay. This can't be undone.
                  </p>

                  {!confirmDelete ? (
                    <div className="mt-3">
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setConfirmDelete(true);
                        }}
                        disabled={busy !== null}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-led-red/40 bg-chassis px-3 py-1.5 text-[11px] font-medium text-led-red transition-colors hover:border-led-red hover:bg-led-red/10 disabled:cursor-wait disabled:opacity-50"
                      >
                        <Trash2 className="size-3.5" />
                        DELETE ACCOUNT…
                      </button>
                    </div>
                  ) : needsFreshSignIn ? (
                    <div className="mt-3 rounded border border-led-amber/40 bg-led-amber/5 p-3">
                      <p className="mb-2.5 text-[10.5px] leading-relaxed text-bone/90">
                        For your safety, sign in again to confirm it's you, then return here to
                        delete your account.
                      </p>
                      <div className="space-y-1.5">
                        {providers.map((provider) => (
                          <ProviderButton
                            key={provider}
                            provider={provider}
                            busy={busy}
                            onClick={() => void handleSignIn(provider)}
                          />
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={resetDeleteFlow}
                        disabled={busy !== null}
                        className="mt-2 inline-flex cursor-pointer items-center rounded border border-hairline bg-chassis px-2.5 py-1 text-[10px] text-muted transition-colors hover:text-bone disabled:cursor-wait disabled:opacity-50"
                      >
                        CANCEL
                      </button>
                    </div>
                  ) : (
                    <form
                      className="mt-3 space-y-2.5 border-t border-led-red/20 pt-3"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleDeleteAccount();
                      }}
                    >
                      <label className="block text-[10.5px] text-muted">
                        Type <span className="font-semibold text-bone">{DELETE_CONFIRM_WORD}</span>{" "}
                        to confirm:
                        <input
                          type="text"
                          value={confirmInput}
                          onChange={(e) => setConfirmInput(e.target.value)}
                          autoFocus
                          autoComplete="off"
                          spellCheck={false}
                          placeholder={DELETE_CONFIRM_WORD}
                          disabled={busy !== null}
                          className="mt-1.5 block w-full rounded border border-hairline bg-well px-2.5 py-1.5 text-xs text-bone placeholder:text-muted/40 focus:border-led-red/60 focus:outline-none disabled:opacity-50"
                        />
                      </label>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={resetDeleteFlow}
                          disabled={busy !== null}
                          className="cursor-pointer rounded border border-hairline bg-chassis px-3 py-1.5 text-[11px] text-muted transition-colors hover:text-bone disabled:cursor-wait disabled:opacity-50"
                        >
                          CANCEL
                        </button>
                        <button
                          type="submit"
                          disabled={!confirmReady || busy !== null}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-led-red/60 bg-led-red/15 px-3 py-1.5 text-[11px] font-semibold text-led-red transition-colors hover:bg-led-red/25 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Trash2 className="size-3.5" />
                          {busy === "delete" ? "DELETING…" : "DELETE ACCOUNT"}
                        </button>
                      </div>
                    </form>
                  )}

                  {error && (
                    <div role="alert" className="mt-2.5 text-[10.5px] text-led-red">
                      {error}
                    </div>
                  )}
                </section>
              </>
            ) : (
              <section className="rounded border border-hairline bg-panel p-3 text-[11px] leading-relaxed text-muted">
                You are not signed in. Strack works fully in this browser without an account; sign
                in from the top bar to manage cloud saves and short share links.
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function ThemeSettingsPane({ onClose }: { onClose: () => void }) {
  const { preference, themes, systemAppearance, activeTheme, previewThemeId } = useTheme();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<AppearanceFilter>("all");
  const [editingSlot, setEditingSlot] = useState<ThemeAppearance>(systemAppearance);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteName, setPasteName] = useState("");
  const [pasteRaw, setPasteRaw] = useState("");
  const [liveDraftPreview, setLiveDraftPreview] = useState(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isSystem = preference.mode === "system";

  const darkTheme = useMemo(
    () => themes.find((t) => t.id === preference.darkId) ?? themes[0]!,
    [themes, preference.darkId],
  );
  const lightTheme = useMemo(
    () => themes.find((t) => t.id === preference.lightId) ?? themes[0]!,
    [themes, preference.lightId],
  );

  const draftParse = useMemo(() => {
    if (!pasteRaw.trim()) return null;
    return parseGhosttyTheme(pasteRaw, {
      id: "draft-preview",
      name: pasteName.trim() || inferGhosttyName(pasteRaw) || "Custom Ghostty",
      source: "custom",
    });
  }, [pasteRaw, pasteName]);

  // Live preview valid pasted Ghostty theme while the paste drawer is open
  useEffect(() => {
    if (pasteOpen && liveDraftPreview && draftParse?.ok) {
      themeStore.setPreviewDraft(draftParse.theme);
    } else if (pasteOpen) {
      themeStore.setPreviewDraft(null);
    }
  }, [pasteOpen, liveDraftPreview, draftParse]);

  const filteredThemes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return themes.filter((theme) => {
      if (filter !== "all" && theme.appearance !== filter) return false;
      if (!q) return true;
      return (
        theme.name.toLowerCase().includes(q) ||
        theme.appearance.includes(q) ||
        (theme.source === "custom" && "custom".includes(q))
      );
    });
  }, [themes, query, filter]);

  const selectTheme = (themeId: string) => {
    if (isSystem) {
      themeStore.setSystemTheme(editingSlot, themeId);
    } else {
      themeStore.setSingleTheme(themeId);
    }
  };

  const handleSaveCustom = () => {
    if (!draftParse?.ok) return;
    const res = themeStore.addCustomTheme(
      pasteName,
      pasteRaw,
      isSystem ? { mode: "system", slot: editingSlot } : { mode: "single" },
    );
    if (res.ok) {
      setPasteName("");
      setPasteRaw("");
      setPasteOpen(false);
    }
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    setPasteRaw(text);
    if (!pasteName.trim()) {
      const stripped = file.name.replace(/\.[^.]+$/, "");
      setPasteName(inferGhosttyName(text) ?? stripped);
    }
  };

  const handleClosePaste = () => {
    themeStore.setPreviewDraft(null);
    setPasteOpen(false);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col font-mono">
      {/* Top controls: mode toggle, system light/dark pair, search, filter, paste */}
      <div className="space-y-3 border-b border-hairline bg-panel/40 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Single vs Follow System */}
          <div className="inline-flex items-center rounded border border-hairline bg-chassis p-0.5 text-[10px]">
            <button
              type="button"
              onClick={() => themeStore.setMode("single")}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-xs px-2.5 py-1 font-semibold transition-colors",
                !isSystem
                  ? "bg-led-cyan/18 text-led-cyan ring-1 ring-led-cyan/40"
                  : "text-muted hover:text-bone",
              )}
            >
              <Palette className="size-3" />
              SINGLE THEME
            </button>
            <button
              type="button"
              onClick={() => {
                themeStore.setMode("system");
                setEditingSlot(systemAppearance);
              }}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-xs px-2.5 py-1 font-semibold transition-colors",
                isSystem
                  ? "bg-led-cyan/18 text-led-cyan ring-1 ring-led-cyan/40"
                  : "text-muted hover:text-bone",
              )}
            >
              <Monitor className="size-3" />
              FOLLOW SYSTEM
            </button>
          </div>

          <button
            type="button"
            onClick={() => (pasteOpen ? handleClosePaste() : setPasteOpen(true))}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded border px-2.5 py-1 text-[10px] font-semibold transition-colors",
              pasteOpen
                ? "border-led-amber/60 bg-led-amber/15 text-led-amber"
                : "border-hairline bg-panel-raised text-bone hover:border-led-cyan/50 hover:text-led-cyan",
            )}
          >
            <ClipboardPaste className="size-3" />
            {pasteOpen ? "CLOSE PASTE" : "PASTE GHOSTTY"}
          </button>
        </div>

        {/* System pair slot selector */}
        {isSystem && (
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { slot: "light" as const, label: "LIGHT MODE", theme: lightTheme, Icon: Sun },
                { slot: "dark" as const, label: "DARK MODE", theme: darkTheme, Icon: Moon },
              ] as const
            ).map(({ slot, label, theme, Icon }) => {
              const isEditing = editingSlot === slot;
              const isOsCurrent = systemAppearance === slot;
              return (
                <button
                  key={slot}
                  type="button"
                  onClick={() => {
                    setEditingSlot(slot);
                    setFilter(slot);
                  }}
                  className={cn(
                    "flex cursor-pointer items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-left transition-colors",
                    isEditing
                      ? "border-led-cyan/70 bg-led-cyan/10"
                      : "border-hairline bg-panel hover:border-muted/50",
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 text-[9px] font-semibold tracking-wider text-muted">
                      <Icon className="size-2.5" />
                      <span>{label}</span>
                      {isOsCurrent && (
                        <span className="rounded bg-led-green/15 px-1 text-[8px] text-led-green">
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <div className="truncate text-[11px] font-semibold text-bone">{theme.name}</div>
                  </div>
                  <span
                    className="size-4 shrink-0 rounded-xs border border-hairline"
                    style={{ backgroundColor: theme.tokens.cellEven }}
                  />
                </button>
              );
            })}
          </div>
        )}

        {/* Paste Ghostty Theme Drawer */}
        {pasteOpen && (
          <div className="space-y-2.5 rounded border border-led-amber/40 bg-panel p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[10px] font-semibold tracking-wider text-led-amber uppercase">
                Paste Ghostty Theme Config
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    void handleImportFile(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-hairline bg-panel-raised px-2 py-1 text-[10px] text-muted hover:border-muted/60 hover:text-bone"
                >
                  <Upload className="size-3" />
                  LOAD FILE
                </button>
                <button
                  type="button"
                  onClick={() => setLiveDraftPreview((prev) => !prev)}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-1 text-[10px] transition-colors",
                    liveDraftPreview
                      ? "border-led-cyan/50 bg-led-cyan/12 text-led-cyan"
                      : "border-hairline bg-panel-raised text-muted hover:text-bone",
                  )}
                  title="Preview pasted colors on the live workspace as you type"
                >
                  <Eye className="size-3" />
                  PREVIEW
                </button>
              </div>
            </div>

            <input
              type="text"
              value={pasteName}
              onChange={(e) => setPasteName(e.target.value)}
              placeholder="Theme name (optional — auto-detected from # comment)"
              maxLength={48}
              className="w-full rounded border border-hairline bg-well px-2.5 py-1.5 text-[11px] text-bone placeholder:text-muted/50 focus:border-led-cyan/60 focus:outline-none"
            />

            <textarea
              value={pasteRaw}
              onChange={(e) => setPasteRaw(e.target.value)}
              placeholder={GHOSTTY_PLACEHOLDER}
              rows={6}
              spellCheck={false}
              className="w-full resize-y rounded border border-hairline bg-well p-2.5 text-[11px] leading-relaxed text-bone placeholder:text-muted/40 focus:border-led-cyan/60 focus:outline-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-1 text-[10px]">
                {!draftParse ? (
                  <span className="text-muted">
                    Supports standard Ghostty{" "}
                    <code className="text-bone">background / foreground / palette = N=#hex</code>
                  </span>
                ) : draftParse.ok ? (
                  <div className="flex items-center gap-2">
                    <span className="text-led-green">VALID</span>
                    <span className="rounded border border-hairline bg-chassis px-1.5 py-0.5 text-[9px] text-muted uppercase">
                      {draftParse.theme.appearance}
                    </span>
                    <div className="flex items-center gap-1">
                      {draftParse.theme.swatches.map((hex, i) => (
                        <span
                          key={i}
                          className="size-3 rounded-[2px] border border-hairline"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                ) : (
                  <span className="text-led-red">{draftParse.error}</span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleClosePaste}
                  className="cursor-pointer rounded border border-hairline bg-chassis px-2.5 py-1 text-[10px] text-muted hover:text-bone"
                >
                  CANCEL
                </button>
                <button
                  type="button"
                  disabled={!draftParse?.ok}
                  onClick={handleSaveCustom}
                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-led-green/60 bg-led-green/15 px-3 py-1 text-[10px] font-semibold text-led-green transition-colors hover:bg-led-green/25 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Check className="size-3" />
                  SAVE & APPLY
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Search + Appearance Filter */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-44 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${themes.length} themes…`}
              aria-label="Search themes"
              className="w-full rounded border border-hairline bg-well py-1.5 pr-2.5 pl-8 text-[11px] text-bone placeholder:text-muted/50 focus:border-led-cyan/60 focus:outline-none"
            />
          </div>

          <div className="inline-flex items-center rounded border border-hairline bg-chassis p-0.5 text-[10px]">
            {(["all", "dark", "light"] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setFilter(opt)}
                className={cn(
                  "cursor-pointer rounded-xs px-2 py-1 font-semibold uppercase transition-colors",
                  filter === opt
                    ? "bg-panel-raised text-bone ring-1 ring-hairline"
                    : "text-muted hover:text-bone",
                )}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Theme Grid */}
      <div
        className="min-h-0 flex-1 overflow-y-auto p-4"
        onMouseLeave={() => {
          if (!pasteOpen) themeStore.setPreview(null);
        }}
      >
        {filteredThemes.length === 0 ? (
          <div className="rounded border border-hairline bg-panel p-6 text-center text-xs text-muted">
            No themes match “{query}”.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {filteredThemes.map((theme) => {
              const isSelectedSingle = !isSystem && preference.singleId === theme.id;
              const isLightSlot = isSystem && preference.lightId === theme.id;
              const isDarkSlot = isSystem && preference.darkId === theme.id;
              const isEditingTarget =
                isSelectedSingle ||
                (isSystem &&
                  ((editingSlot === "light" && isLightSlot) ||
                    (editingSlot === "dark" && isDarkSlot)));

              return (
                <ThemeCard
                  key={theme.id}
                  theme={theme}
                  selected={isEditingTarget}
                  isLightSlot={isLightSlot}
                  isDarkSlot={isDarkSlot}
                  isPreviewing={previewThemeId === theme.id}
                  onSelect={() => selectTheme(theme.id)}
                  onPreview={() => {
                    if (!pasteOpen) themeStore.setPreview(theme.id);
                  }}
                  onDelete={
                    theme.source === "custom"
                      ? () => themeStore.deleteCustomTheme(theme.id)
                      : undefined
                  }
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Footer status & attribution */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline bg-panel/60 px-4 py-2 text-[10px] text-muted">
        <span>
          {previewThemeId ? (
            <>
              Previewing <span className="font-semibold text-led-amber">{activeTheme.name}</span> —
              click to apply
            </>
          ) : (
            <>
              Active: <span className="font-semibold text-bone">{activeTheme.name}</span> · Hover
              any card to preview live
            </>
          )}
        </span>
        <Link
          to="/credits"
          onClick={onClose}
          className="text-muted underline decoration-hairline underline-offset-2 hover:text-led-cyan"
        >
          Theme credits (MIT / Apache-2.0)
        </Link>
      </div>
    </div>
  );
}

interface ThemeCardProps {
  theme: StrackTheme;
  selected: boolean;
  isLightSlot: boolean;
  isDarkSlot: boolean;
  isPreviewing: boolean;
  onSelect: () => void;
  onPreview: () => void;
  onDelete?: () => void;
}

function ThemeCard({
  theme,
  selected,
  isLightSlot,
  isDarkSlot,
  isPreviewing,
  onSelect,
  onPreview,
  onDelete,
}: ThemeCardProps) {
  const { tokens } = theme;
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onMouseEnter={onPreview}
      onFocus={onPreview}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      aria-pressed={selected}
      className={cn(
        "group relative flex cursor-pointer flex-col overflow-hidden rounded border text-left transition-all focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-led-cyan",
        selected
          ? "border-led-cyan ring-1 ring-led-cyan/50"
          : isPreviewing
            ? "border-led-amber/70"
            : "border-hairline hover:border-muted/60",
      )}
      style={{ backgroundColor: tokens.panel }}
    >
      {/* Card header in the theme's own panel colors */}
      <div
        className="flex items-center justify-between gap-2 border-b px-2.5 py-1.5"
        style={{ borderColor: tokens.hairline }}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            className="size-2 shrink-0 rounded-full"
            style={{ backgroundColor: tokens.ledGreen }}
          />
          <span className="truncate text-[11px] font-semibold" style={{ color: tokens.bone }}>
            {theme.name}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {theme.id === DEFAULT_THEME_ID && (
            <span
              className="rounded px-1 py-0.5 text-[8px] font-semibold uppercase"
              style={{ backgroundColor: tokens.panelRaised, color: tokens.muted }}
            >
              DEFAULT
            </span>
          )}
          {theme.source === "custom" && (
            <span
              className="rounded px-1 py-0.5 text-[8px] font-semibold uppercase"
              style={{ backgroundColor: tokens.panelRaised, color: tokens.ledAmber }}
            >
              CUSTOM
            </span>
          )}
          {isLightSlot && (
            <span
              className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[8px] font-bold"
              style={{ backgroundColor: tokens.panelRaised, color: tokens.ledAmber }}
              title="Assigned to System Light mode"
            >
              <Sun className="size-2.5" />L
            </span>
          )}
          {isDarkSlot && (
            <span
              className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[8px] font-bold"
              style={{ backgroundColor: tokens.panelRaised, color: tokens.ledCyan }}
              title="Assigned to System Dark mode"
            >
              <Moon className="size-2.5" />D
            </span>
          )}
          {selected && !isLightSlot && !isDarkSlot && (
            <Check className="size-3.5" style={{ color: tokens.ledGreen }} />
          )}
          {onDelete && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              className="cursor-pointer rounded p-0.5 opacity-60 transition-opacity hover:opacity-100"
              style={{ color: tokens.ledRed }}
              title={`Delete custom theme ${theme.name}`}
              aria-label={`Delete custom theme ${theme.name}`}
            >
              <Trash2 className="size-3" />
            </button>
          )}
        </div>
      </div>

      {/* Mini tracker cell code & swatch preview rendered in the theme's exact palette */}
      <div
        className="flex items-center justify-between gap-2 px-2.5 py-2"
        style={{ backgroundColor: tokens.cellEven }}
      >
        <div className="truncate text-[10px]">
          <span style={{ color: tokens.syntaxFn }}>s</span>
          <span style={{ color: tokens.syntaxPunct }}>(</span>
          <span style={{ color: tokens.syntaxString }}>"bd sd"</span>
          <span style={{ color: tokens.syntaxPunct }}>).</span>
          <span style={{ color: tokens.syntaxProp }}>gain</span>
          <span style={{ color: tokens.syntaxPunct }}>(</span>
          <span style={{ color: tokens.syntaxNumber }}>.8</span>
          <span style={{ color: tokens.syntaxPunct }}>)</span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {[
            tokens.ledRed,
            tokens.ledGreen,
            tokens.ledAmber,
            tokens.ledCyan,
            tokens.syntaxKeyword,
          ].map((hex, i) => (
            <span key={i} className="size-2.5 rounded-[2px]" style={{ backgroundColor: hex }} />
          ))}
        </div>
      </div>
    </div>
  );
}
