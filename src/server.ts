import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

const SUPABASE_URL = (
  process.env.EXT_SB_URL?.startsWith("http")
    ? process.env.EXT_SB_URL
    : "https://dnrspalsqemdycqfenvs.supabase.co"
).replace(/\/$/, "");

const API_PROXY_PREFIX = "/sb";

function corsHeaders(request: Request) {
  return {
    "access-control-allow-origin": request.headers.get("origin") ?? "*",
    "access-control-allow-methods": "GET,HEAD,POST,PUT,PATCH,DELETE,OPTIONS",
    "access-control-allow-headers":
      request.headers.get("access-control-request-headers") ??
      "authorization, apikey, content-type, x-client-info, x-supabase-api-version, prefer, range",
    "access-control-max-age": "86400",
  };
}

function isSupabaseProxyRequest(pathname: string) {
  return pathname === API_PROXY_PREFIX || pathname.startsWith(`${API_PROXY_PREFIX}/`);
}

async function proxySupabase(request: Request, url: URL): Promise<Response> {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  }

  const upstreamPath = url.pathname.slice(API_PROXY_PREFIX.length) || "/";
  const upstreamUrl = `${SUPABASE_URL}${upstreamPath}${url.search}`;
  const headers = new Headers(request.headers);
  const forwardedAuthorization = headers.get("x-f1dl-authorization");

  // These belong to this app/proxy, not the upstream Supabase request.
  headers.delete("host");
  headers.delete("origin");
  headers.delete("referer");
  headers.delete("x-forwarded-host");
  headers.delete("x-forwarded-proto");
  headers.delete("x-f1dl-authorization");

  const anonKey = process.env.EXT_SB_ANON_KEY ??
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRucnNwYWxzcWVtZHljcWZlbnZzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA5MzA3MTgsImV4cCI6MjA5NjUwNjcxOH0.UbOxPwKxnrJYjxjfNmEJz0HQgyvcGn4KbwqN8qnMudQ";
  if (!headers.get("apikey")) headers.set("apikey", anonKey);
  if (forwardedAuthorization) headers.set("authorization", forwardedAuthorization);
  else if (!headers.get("authorization")) headers.set("authorization", `Bearer ${anonKey}`);

  const init: RequestInit = {
    method: request.method,
    headers,
    redirect: "manual",
  };

  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = request.body;
    // Required when proxying a ReadableStream body in modern fetch runtimes.
    (init as RequestInit & { duplex: "half" }).duplex = "half";
  }

  const upstream = await fetch(upstreamUrl, init);
  const responseHeaders = new Headers(upstream.headers);
  // Avoid forwarding stale compression/length metadata after the runtime has
  // potentially decoded or re-streamed the upstream body.
  responseHeaders.delete("content-encoding");
  responseHeaders.delete("content-length");
  responseHeaders.delete("transfer-encoding");
  responseHeaders.set("access-control-allow-origin", request.headers.get("origin") ?? "*");
  responseHeaders.set("access-control-allow-methods", "GET,HEAD,POST,PUT,PATCH,DELETE,OPTIONS");
  responseHeaders.set(
    "access-control-allow-headers",
    request.headers.get("access-control-request-headers") ??
      "authorization, apikey, content-type, x-client-info, x-supabase-api-version, prefer, range",
  );

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!body.includes('"unhandled":true') || !body.includes('"message":"HTTPError"')) {
    return response;
  }

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const url = new URL(request.url);
      if (isSupabaseProxyRequest(url.pathname)) {
        return await proxySupabase(request, url);
      }

      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response);
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
