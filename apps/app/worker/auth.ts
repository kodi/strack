import { account, authSchema, createDb, songs } from "@strack/db";
import type { AuthProviderId } from "@strack/schema";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { eq } from "drizzle-orm";
import type { Env } from "./env";

/** Sign-in providers whose credentials are present in this Worker's env. */
export function enabledProviders(env: Env): AuthProviderId[] {
  const providers: AuthProviderId[] = [];
  if (env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET) providers.push("github");
  if (env.X_CLIENT_ID && env.X_CLIENT_SECRET) providers.push("twitter");
  return providers;
}

/** Accounts work only with a database, a signing secret, a public URL and one provider. */
export function isAuthConfigured(env: Env): boolean {
  return Boolean(
    env.DB && env.BETTER_AUTH_SECRET && env.BETTER_AUTH_URL && enabledProviders(env).length > 0,
  );
}

function buildAuth(env: Env & { DB: D1Database; BETTER_AUTH_SECRET: string }) {
  const db = createDb(env.DB);
  return betterAuth({
    appName: "Strack",
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    user: {
      // Self-service erasure (Privacy Policy §8–9). Better Auth only allows it on a session
      // younger than `freshAge` (24 h); older sessions get SESSION_EXPIRED and must sign in again.
      deleteUser: {
        enabled: true,
        // Cloud songs (and so their share links) and provider accounts go first, explicitly:
        // the FK cascades would do it too, but erasure shouldn't hinge on D1's FK enforcement
        beforeDelete: async (doomed) => {
          await db.batch([
            db.delete(songs).where(eq(songs.ownerId, doomed.id)),
            db.delete(account).where(eq(account.userId, doomed.id)),
          ]);
        },
      },
    },
    database: drizzleAdapter(db, {
      provider: "sqlite",
      schema: authSchema,
      // D1 has no interactive transactions
      transaction: false,
    }),
    socialProviders: {
      github:
        env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET
          ? { clientId: env.GITHUB_CLIENT_ID, clientSecret: env.GITHUB_CLIENT_SECRET }
          : undefined,
      // X: profile only. Without `users.email` X needs no ToS/Privacy URLs on the app, and
      // Better Auth stores a placeholder email. No `offline.access`: we never call X later.
      twitter:
        env.X_CLIENT_ID && env.X_CLIENT_SECRET
          ? {
              clientId: env.X_CLIENT_ID,
              clientSecret: env.X_CLIENT_SECRET,
              disableDefaultScope: true,
              scope: ["users.read", "tweet.read"],
            }
          : undefined,
    },
    account: {
      // We don't call provider APIs after sign-in, but tokens are still stored: keep them sealed
      encryptOAuthTokens: true,
    },
    session: {
      // Signed session snapshot in a cookie: most `get-session` calls skip D1
      cookieCache: { enabled: true, maxAge: 5 * 60 },
    },
    advanced: {
      // Set by Cloudflare's edge and not spoofable by the client
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
    },
  });
}

export type Auth = ReturnType<typeof buildAuth>;

// `env` is stable for the life of an isolate: build Better Auth once per isolate, not per request
let cached: { env: Env; auth: Auth } | null = null;

export function getAuth(env: Env): Auth | null {
  if (!isAuthConfigured(env) || !env.DB || !env.BETTER_AUTH_SECRET) return null;
  if (cached?.env !== env) {
    cached = {
      env,
      auth: buildAuth({ ...env, DB: env.DB, BETTER_AUTH_SECRET: env.BETTER_AUTH_SECRET }),
    };
  }
  return cached.auth;
}
