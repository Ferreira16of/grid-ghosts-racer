// SERVER ONLY — never import from client/route files at module scope.
// Use `await import("@/lib/sb.server")` inside a createServerFn handler.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function url() {
  const u = process.env.EXT_SB_URL ?? "";
  return u.startsWith("http") ? u : "https://dnrspalsqemdycqfenvs.supabase.co";
}

/** Admin client — bypasses RLS. Use ONLY for privileged ops (sync, admin actions). */
export function sbAdmin(): SupabaseClient {
  const key = process.env.EXT_SB_SERVICE_ROLE_KEY;
  if (!key) throw new Error("EXT_SB_SERVICE_ROLE_KEY is not configured");
  return createClient(url(), key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Acts as the calling user via their JWT bearer. RLS applies. */
export function sbAsUser(jwt: string): SupabaseClient {
  const anon = process.env.EXT_SB_ANON_KEY ?? "";
  return createClient(url(), anon, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${jwt}` } },
  });
}
