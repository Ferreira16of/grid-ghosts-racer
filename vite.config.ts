// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

// Inject the external Supabase URL + anon key into the client bundle.
// Both values are PUBLIC (anon key is designed to ship to browsers, gated by RLS).
// Service-role key stays server-only via process.env in server functions.
const SB_URL = process.env.EXT_SB_URL?.startsWith("http")
  ? process.env.EXT_SB_URL
  : "https://dnrspalsqemdycqfenvs.supabase.co";
const SB_ANON = process.env.EXT_SB_ANON_KEY ?? "";

export default defineConfig({
  // Pin the Nitro build target to Netlify. Without this, Nitro's zero-config
  // build defaults to the `cloudflare-module` preset (see the note atop this
  // file), which doesn't emit `.output/public` and breaks the Netlify deploy
  // (publish dir configured in netlify.toml).
  // Nitro build target. Defaults to Netlify. Set NITRO_PRESET=vercel (or another)
  // to deploy elsewhere. Vercel: `NITRO_PRESET=vercel bun run build`.
  nitro: {
    preset: process.env.NITRO_PRESET ?? "netlify",
  },
  tanstackStart: {
    server: { entry: "server" },
  },
  vite: {
    define: {
      __EXT_SB_URL__: JSON.stringify(SB_URL),
      __EXT_SB_ANON_KEY__: JSON.stringify(SB_ANON),
    },
  },
});
