import type { AuthProviderId } from "@strack/schema";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, LogOut, Settings, Trash2, UserRound, X } from "lucide-react";
import { useEffect, useState } from "react";
import { ProviderButton } from "@/components/AccountMenu";
import { authClient, signInWith, useAppConfig } from "@/lib/auth";

const DELETE_CONFIRM_WORD = "DELETE";

interface SettingsModalProps {
  onClose: () => void;
  onAccountDeleted: () => void;
}

export function SettingsModal({ onClose, onAccountDeleted }: SettingsModalProps) {
  const { data: config } = useAppConfig();
  const { data: session } = authClient.useSession();
  const providers = config?.auth.providers ?? [];

  const [busy, setBusy] = useState<AuthProviderId | "signout" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmInput, setConfirmInput] = useState("");
  /** Better Auth only deletes from a session under 24 h old: offer a fresh sign-in instead. */
  const [needsFreshSignIn, setNeedsFreshSignIn] = useState(false);

  const canClose = busy === null;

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && canClose) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-lg border border-hairline bg-chassis shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-hairline border-t-2 border-t-led-cyan bg-panel px-4 py-2.5 font-mono">
          <div className="flex min-w-0 items-center gap-2 text-xs">
            <Settings className="size-3.5 shrink-0 text-led-cyan" />
            <span className="font-bold tracking-widest text-bone">SETTINGS</span>
            <span className="text-muted">/</span>
            <span className="text-muted">ACCOUNT</span>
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
                      For your safety, sign in again to confirm it's you, then return here to delete
                      your account.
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
                      Type <span className="font-semibold text-bone">{DELETE_CONFIRM_WORD}</span> to
                      confirm:
                      <input
                        type="text"
                        value={confirmInput}
                        onChange={(e) => setConfirmInput(e.target.value)}
                        autoFocus
                        autoComplete="off"
                        spellCheck={false}
                        placeholder={DELETE_CONFIRM_WORD}
                        disabled={busy !== null}
                        className="mt-1.5 block w-full rounded border border-hairline bg-[#06080b] px-2.5 py-1.5 text-xs text-bone placeholder:text-muted/40 focus:border-led-red/60 focus:outline-none disabled:opacity-50"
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
              You are not signed in. Strack works fully in this browser without an account; sign in
              from the top bar to manage cloud saves and short share links.
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
