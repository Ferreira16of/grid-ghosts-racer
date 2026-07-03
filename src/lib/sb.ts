// Browser-safe Supabase client pointing to the external Supabase project.
// The Lovable preview monkey-patches window.fetch and can break Supabase auth
// requests with `TypeError: Failed to fetch`. For browser Supabase calls we use
// a tiny XMLHttpRequest-backed fetch adapter, which keeps the app working in
// preview, Netlify, and production.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

declare const __EXT_SB_URL__: string;
declare const __EXT_SB_ANON_KEY__: string;

const FALLBACK_SB_URL = "https://dnrspalsqemdycqfenvs.supabase.co";
// Public anon key. This is intentionally allowed in the client bundle and only
// works within the database RLS rules.
const FALLBACK_SB_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRucnNwYWxzcWVtZHljcWZlbnZzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA5MzA3MTgsImV4cCI6MjA5NjUwNjcxOH0.UbOxPwKxnrJYjxjfNmEJz0HQgyvcGn4KbwqN8qnMudQ";

function injectedString(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function directUrl() {
  const injected = injectedString(typeof __EXT_SB_URL__ === "undefined" ? "" : __EXT_SB_URL__);
  return injected.startsWith("http") ? injected.replace(/\/$/, "") : FALLBACK_SB_URL;
}

export const SB_URL = directUrl();
export const SB_BROWSER_URL =
  typeof window !== "undefined" ? `${window.location.origin}/sb` : SB_URL;
export const SB_ANON_KEY =
  injectedString(typeof __EXT_SB_ANON_KEY__ === "undefined" ? "" : __EXT_SB_ANON_KEY__) ||
  FALLBACK_SB_ANON_KEY;

function parseXhrHeaders(rawHeaders: string) {
  const headers = new Headers();
  rawHeaders
    .trim()
    .split(/[\r\n]+/)
    .filter(Boolean)
    .forEach((line) => {
      const index = line.indexOf(":");
      if (index <= 0) return;
      headers.append(line.slice(0, index).trim(), line.slice(index + 1).trim());
    });
  return headers;
}

async function requestBody(request: Request): Promise<XMLHttpRequestBodyInit | null> {
  if (request.method === "GET" || request.method === "HEAD") return null;
  const contentType = request.headers.get("content-type") ?? "";
  if (
    contentType.includes("application/json") ||
    contentType.includes("text/") ||
    contentType.includes("application/x-www-form-urlencoded")
  ) {
    return await request.text();
  }
  return await request.blob();
}

async function xhrFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const request = new Request(input, init);
  const body = await requestBody(request);

  return await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(request.method, request.url, true);
    xhr.responseType = "text";
    xhr.withCredentials = false;
    xhr.timeout = 20000;

    request.headers.forEach((value, key) => {
      try {
        // In the Lovable preview, same-origin requests containing a raw
        // Authorization header can be intercepted by the preview auth bridge.
        // Send it under an app-specific name; our /sb proxy restores it server-side.
        if (request.url.includes("/sb/") && key.toLowerCase() === "authorization") {
          xhr.setRequestHeader("x-f1dl-authorization", value);
          return;
        }
        xhr.setRequestHeader(key, value);
      } catch {
        // Ignore forbidden browser-managed headers.
      }
    });

    const abort = () => {
      xhr.abort();
      reject(new DOMException("The operation was aborted.", "AbortError"));
    };

    if (request.signal.aborted) return abort();
    request.signal.addEventListener("abort", abort, { once: true });

    xhr.onload = () => {
      request.signal.removeEventListener("abort", abort);
      const status = xhr.status === 1223 ? 204 : xhr.status;
      // Response() throws if given a non-null body (even "") alongside a
      // null-body status. Supabase replies 204 with an empty body by default
      // on inserts/updates/deletes, which was throwing here and leaving the
      // promise unsettled forever — the request had already succeeded
      // server-side, but callers never saw the response.
      const nullBodyStatus = status === 204 || status === 205 || status === 304;
      resolve(
        new Response(nullBodyStatus ? null : xhr.responseText, {
          status,
          statusText: xhr.statusText,
          headers: parseXhrHeaders(xhr.getAllResponseHeaders()),
        }),
      );
    };
    xhr.onerror = () => {
      request.signal.removeEventListener("abort", abort);
      reject(new TypeError("Falha de rede ao conectar no Supabase."));
    };
    xhr.ontimeout = () => {
      request.signal.removeEventListener("abort", abort);
      reject(new TypeError("Tempo esgotado ao conectar no Supabase."));
    };
    xhr.onabort = () => {
      request.signal.removeEventListener("abort", abort);
      reject(new DOMException("The operation was aborted.", "AbortError"));
    };

    xhr.send(body);
  });
}

let _client: SupabaseClient | null = null;

export function getSb(): SupabaseClient {
  if (_client) return _client;
  _client = createClient(SB_BROWSER_URL, SB_ANON_KEY, {
    auth: {
      persistSession: typeof window !== "undefined",
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: "f1dl-auth",
    },
    global: typeof window !== "undefined" ? { fetch: xhrFetch } : undefined,
  });
  return _client;
}

// Convenience export — only safe to use in browser-reachable code paths.
export const sb = getSb();
