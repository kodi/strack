/**
 * Worker bindings. Secrets come from Doppler (`strack` project) and are declared in
 * `wrangler.jsonc` under `secrets.required`; they are optional here so a fresh checkout
 * without secrets still serves the app (accounts are then reported as unavailable).
 */
export interface Env {
  ASSETS: Fetcher;
  DB?: D1Database;
  /** Public origin the app is served from, e.g. `https://strack.fm` (a plain var, not a secret). */
  BETTER_AUTH_URL?: string;
  BETTER_AUTH_SECRET?: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  X_CLIENT_ID?: string;
  X_CLIENT_SECRET?: string;
}

export interface AppEnv {
  Bindings: Env;
}
