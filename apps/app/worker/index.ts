import type { HealthResponse } from "@strack/schema";
import { Hono } from "hono";

interface WorkerBindings {
  ASSETS: Fetcher;
  DB?: D1Database;
}

const app = new Hono<{ Bindings: WorkerBindings }>();

app.get("/api/health", (c) => {
  const payload: HealthResponse = {
    ok: true,
    service: "strack",
    domain: "strack.fm",
  };
  return c.json(payload);
});

app.all("/api/*", (c) => {
  return c.json({ error: "Not found" }, 404);
});

app.all("*", (c) => {
  return c.env.ASSETS.fetch(c.req.raw);
});

export default app;
