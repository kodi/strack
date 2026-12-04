import {
  appConfigResponseSchema,
  type AppConfigResponse,
  type AuthProviderId,
} from "@strack/schema";
import { useQuery } from "@tanstack/react-query";
import { createAuthClient } from "better-auth/react";

/**
 * Optional accounts. Everything else in Strack works without them: when the API is
 * unreachable (offline, local-only dev) or has no auth secrets, the account UI just hides.
 */

// Same origin as the SPA; Better Auth's default base path is /api/auth
export const authClient = createAuthClient();

const LOCAL_ONLY: AppConfigResponse = { auth: { enabled: false, providers: [] } };

async function fetchAppConfig(): Promise<AppConfigResponse> {
  try {
    const res = await fetch("/api/config", { headers: { Accept: "application/json" } });
    if (!res.ok) return LOCAL_ONLY;
    const parsed = appConfigResponseSchema.safeParse(await res.json());
    return parsed.success ? parsed.data : LOCAL_ONLY;
  } catch {
    return LOCAL_ONLY;
  }
}

export function useAppConfig() {
  return useQuery({
    queryKey: ["app-config"],
    queryFn: fetchAppConfig,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
}

export const PROVIDER_LABELS: Record<AuthProviderId, string> = {
  github: "GitHub",
  twitter: "X",
};

/** Full-page redirect to the provider; comes back to the current page. */
export async function signInWith(provider: AuthProviderId): Promise<{ error: string | null }> {
  const { error } = await authClient.signIn.social({
    provider,
    callbackURL: window.location.pathname,
    errorCallbackURL: window.location.pathname,
  });
  return { error: error ? (error.message ?? "Sign-in failed") : null };
}
