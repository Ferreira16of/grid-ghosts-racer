// Browser-safe Supabase client pointing to the external Supabase project.
// URL + anon key are injected at build time via Vite `define`.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

declare const __EXT_SB_URL__: string;
declare const __EXT_SB_ANON_KEY__: string;

export const SB_URL = __EXT_SB_URL__;
export const SB_ANON_KEY = __EXT_SB_ANON_KEY__;

let _client: SupabaseClient | null = null;

export function getSb(): SupabaseClient {
  if (_client) return _client;
  _client = createClient(SB_URL, SB_ANON_KEY, {
    auth: {
      persistSession: typeof window !== "undefined",
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: "f1dl-auth",
    },
  });
  return _client;
}

// Convenience export — only safe to use in browser-reachable code paths.
export const sb = getSb();
