import { defineConfig } from "drizzle-kit";

// Generates SQL only. Migrations are applied by Wrangler (`wrangler d1 migrations apply`),
// which reads the `.sql` files from the app's `migrations_dir`.
export default defineConfig({
  dialect: "sqlite",
  schema: "./src/schema.ts",
  out: "../../apps/app/migrations",
});
