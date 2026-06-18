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
