import type { AuthProviderId } from "@strack/schema";
import { Link } from "@tanstack/react-router";
import { LogOut, Trash2, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { authClient, PROVIDER_LABELS, signInWith, useAppConfig } from "@/lib/auth";
import { cn } from "@/lib/cn";

function GitHubMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={className} fill="currentColor">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

function XMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

const PROVIDER_ICONS: Record<AuthProviderId, (props: { className?: string }) => React.ReactNode> = {
  github: GitHubMark,
  twitter: XMark,
};

/** Reads and strips Better Auth's `?error=` from the URL after a failed provider round trip. */
function takeAuthErrorFromUrl(): string | null {
  const url = new URL(window.location.href);
  const code = url.searchParams.get("error");
  if (!code) return null;
  url.searchParams.delete("error");
  url.searchParams.delete("error_description");
  window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  return code === "access_denied" ? "Sign-in was cancelled." : `Sign-in failed (${code}).`;
}

/**
 * SIGN IN / account button for the transport bar. Renders nothing when the server has no
 * accounts configured or can't be reached, so local-only use is untouched.
 */
export function AccountMenu() {
  const { data: config } = useAppConfig();
  if (!config?.auth.enabled || config.auth.providers.length === 0) return null;
  return <AccountMenuInner providers={config.auth.providers} />;
}

function AccountMenuInner({ providers }: { providers: AuthProviderId[] }) {
  const { data: session, isPending } = authClient.useSession();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<AuthProviderId | "signout" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  /** Better Auth only deletes from a session under 24 h old: offer a fresh sign-in instead. */
  const [needsFreshSignIn, setNeedsFreshSignIn] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const urlError = takeAuthErrorFromUrl();
    if (urlError) {
      setError(urlError);
      setOpen(true);
    }
  }, []);

  useEffect(() => {
    if (open) return;
    setConfirmDelete(false);
    setNotice(null);
    setNeedsFreshSignIn(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const handleSignIn = async (provider: AuthProviderId) => {
    setBusy(provider);
    setError(null);
    // On success the browser leaves for the provider (autosave flushes on pagehide)
    const result = await signInWith(provider);
    if (result.error) {
      setError(result.error);
      setBusy(null);
    }
  };

  const handleSignOut = async () => {
    setBusy("signout");
    await authClient.signOut();
    setBusy(null);
    setOpen(false);
  };

  const handleDeleteAccount = async () => {
    setBusy("delete");
    setError(null);
    const { error: deleteError } = await authClient.deleteUser();
    setBusy(null);
    if (!deleteError) {
      setConfirmDelete(false);
      setNotice(
        "Account deleted, with its cloud songs and share links. Songs in this browser are still here.",
      );
      return;
    }
    if (deleteError.code === "SESSION_EXPIRED") {
      setNeedsFreshSignIn(true);
      return;
    }
    setError(deleteError.message ?? "Couldn't delete the account. Try again later.");
  };

  const user = session?.user;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        disabled={isPending}
        className={cn(
          "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded border px-2 font-mono text-[11px] font-medium transition-colors disabled:cursor-wait disabled:opacity-50",
          open
            ? "border-led-cyan/50 bg-led-cyan/10 text-led-cyan"
            : "border-hairline bg-panel-raised text-muted hover:border-led-cyan/50 hover:text-led-cyan",
        )}
        title={user ? `Signed in as ${user.name}` : "Sign in (optional)"}
        aria-label={user ? `Account: ${user.name}` : "Sign in"}
        aria-expanded={open}
      >
        {user?.image ? (
          <img
            src={user.image}
            alt=""
            referrerPolicy="no-referrer"
            className="size-4 rounded-xs ring-1 ring-hairline"
          />
        ) : (
          <UserRound className="size-3.5" />
        )}
        <span className="hidden max-w-24 truncate sm:inline">
          {user ? user.name.toUpperCase() : "SIGN IN"}
        </span>
      </button>

      {open && (
        <div className="absolute right-0 z-40 mt-2 w-64 rounded-lg border border-hairline bg-panel-raised p-3 font-mono text-[11px] shadow-2xl">
          {user ? (
            <>
              <div className="mb-2 border-b border-hairline pb-2">
                <div className="text-[10px] tracking-wider text-muted uppercase">Signed in as</div>
                <div className="truncate text-bone">{user.name}</div>
              </div>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={busy !== null}
                className="inline-flex w-full cursor-pointer items-center gap-2 rounded border border-hairline bg-chassis px-2 py-1.5 text-muted transition-colors hover:border-led-red/50 hover:text-led-red disabled:cursor-wait disabled:opacity-50"
              >
                <LogOut className="size-3.5" />
                {busy === "signout" ? "SIGNING OUT…" : "SIGN OUT"}
              </button>
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setConfirmDelete(true);
                  }}
                  disabled={busy !== null}
                  className="mt-2 inline-flex cursor-pointer items-center gap-1 text-[10px] text-muted transition-colors hover:text-led-red disabled:cursor-wait disabled:opacity-50"
                >
                  <Trash2 className="size-3" />
                  Delete account…
                </button>
              ) : needsFreshSignIn ? (
                <div className="mt-2 rounded border border-led-amber/40 bg-led-amber/5 p-2">
                  <p className="mb-2 text-[10px] leading-relaxed text-bone/90">
                    For your safety, sign in again to confirm it's you, then choose Delete account
                    once more.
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
                </div>
              ) : (
                <div className="mt-2 rounded border border-led-red/40 bg-led-red/5 p-2">
                  <p className="mb-2 text-[10px] leading-relaxed text-bone/90">
                    This permanently deletes your account, every song you saved to the cloud and all
                    their share links. Songs in this browser stay. It can't be undone.
                  </p>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      disabled={busy !== null}
                      className="flex-1 cursor-pointer rounded border border-hairline bg-chassis px-2 py-1.5 text-muted transition-colors hover:text-bone disabled:cursor-wait disabled:opacity-50"
                    >
                      CANCEL
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteAccount()}
                      disabled={busy !== null}
                      className="flex-1 cursor-pointer rounded border border-led-red/50 bg-led-red/10 px-2 py-1.5 font-semibold text-led-red transition-colors hover:bg-led-red/20 disabled:cursor-wait disabled:opacity-50"
                    >
                      {busy === "delete" ? "DELETING…" : "DELETE"}
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="mb-2 border-b border-hairline pb-2 text-[10px] leading-relaxed text-muted">
                Optional. Strack works fully without an account; signing in adds cloud saves and
                share links. Your local songs stay in this browser.
              </div>
              {notice && (
                <div role="status" className="mb-2 text-[10px] leading-relaxed text-led-green">
                  {notice}
                </div>
              )}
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
              <p className="mt-2 text-[10px] leading-relaxed text-muted">
                By signing in you agree to the{" "}
                <Link
                  to="/terms"
                  className="text-bone underline decoration-hairline underline-offset-2 hover:text-led-cyan"
                >
                  Terms
                </Link>{" "}
                and{" "}
                <Link
                  to="/privacy-policy"
                  className="text-bone underline decoration-hairline underline-offset-2 hover:text-led-cyan"
                >
                  Privacy Policy
                </Link>
                .
              </p>
            </>
          )}
          {error && (
            <div role="alert" className="mt-2 text-[10px] text-led-red">
              {error}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ProviderButton({
  provider,
  busy,
  onClick,
}: {
  provider: AuthProviderId;
  busy: AuthProviderId | "signout" | "delete" | null;
  onClick: () => void;
}) {
  const Icon = PROVIDER_ICONS[provider];
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy !== null}
      className="inline-flex w-full cursor-pointer items-center gap-2 rounded border border-hairline bg-chassis px-2 py-1.5 text-bone transition-colors hover:border-led-cyan/50 hover:text-led-cyan disabled:cursor-wait disabled:opacity-50"
    >
      <Icon className="size-3.5" />
      {busy === provider
        ? "REDIRECTING…"
        : `CONTINUE WITH ${PROVIDER_LABELS[provider].toUpperCase()}`}
    </button>
  );
}
