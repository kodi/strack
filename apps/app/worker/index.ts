import type { AppConfigResponse, HealthResponse } from "@strack/schema";
import { Hono } from "hono";
import { enabledProviders, getAuth, isAuthConfigured } from "./auth";
import type { AppEnv } from "./env";
import { sharedSongRoutes, songRoutes } from "./songs";

const app = new Hono<AppEnv>();

app.onError((err, c) => {
  console.error("Unhandled API error", err);
  return c.json({ error: "Internal server error" }, 500);
});

app.get("/api/health", (c) => {
  const payload: HealthResponse = {
    ok: true,
    service: "strack",
    domain: "strack.fm",
  };
  return c.json(payload);
});

/** What the client may offer: accounts are optional and the app works fully without them. */
app.get("/api/config", (c) => {
  const configured = isAuthConfigured(c.env);
  const payload: AppConfigResponse = {
    auth: {
      enabled: configured,
      providers: configured ? enabledProviders(c.env) : [],
    },
  };
  c.header("Cache-Control", "no-store");
  return c.json(payload);
});

app.on(["GET", "POST"], "/api/auth/*", (c) => {
  const auth = getAuth(c.env);
  if (!auth) {
    return c.json({ error: "Accounts are not available on this server" }, 503);
  }
  return auth.handler(c.req.raw);
});

app.route("/api/songs", songRoutes);
app.route("/api/p", sharedSongRoutes);

app.all("/api/*", (c) => {
  return c.json({ error: "Not found" }, 404);
});

app.all("*", (c) => {
  return c.env.ASSETS.fetch(c.req.raw);
});

export default app;
