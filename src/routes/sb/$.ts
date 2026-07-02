import { createFileRoute } from "@tanstack/react-router";

const SUPABASE_URL = (
  process.env.EXT_SB_URL?.startsWith("http")
    ? process.env.EXT_SB_URL
    : "https://dnrspalsqemdycqfenvs.supabase.co"
).replace(/\/$/, "");
const ANON_KEY =
  process.env.EXT_SB_ANON_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRucnNwYWxzcWVtZHljcWZlbnZzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA5MzA3MTgsImV4cCI6MjA5NjUwNjcxOH0.UbOxPwKxnrJYjxjfNmEJz0HQgyvcGn4KbwqN8qnMudQ";

function corsHeaders(request: Request) {
  return {
    "access-control-allow-origin": request.headers.get("origin") ?? "*",
    "access-control-allow-methods": "GET,HEAD,POST,PUT,PATCH,DELETE,OPTIONS",
    "access-control-allow-headers":
      request.headers.get("access-control-request-headers") ??
      "authorization, apikey, content-type, x-client-info, x-supabase-api-version, prefer, range, x-f1dl-authorization",
    "access-control-max-age": "86400",
  };
}

async function handler({ request }: { request: Request }) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  }

  const url = new URL(request.url);
  const upstreamPath = url.pathname.replace(/^\/sb/, "") || "/";
  const upstreamUrl = `${SUPABASE_URL}${upstreamPath}${url.search}`;
  const headers = new Headers(request.headers);
  const forwardedAuthorization = headers.get("x-f1dl-authorization");

  headers.delete("host");
  headers.delete("origin");
  headers.delete("referer");
  headers.delete("x-forwarded-host");
  headers.delete("x-forwarded-proto");
  headers.delete("x-f1dl-authorization");

  if (!headers.get("apikey")) headers.set("apikey", ANON_KEY);
  if (forwardedAuthorization) headers.set("authorization", forwardedAuthorization);
  else if (!headers.get("authorization")) headers.set("authorization", `Bearer ${ANON_KEY}`);

  const init: RequestInit = { method: request.method, headers, redirect: "manual" };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = request.body;
    (init as RequestInit & { duplex: "half" }).duplex = "half";
  }

  const upstream = await fetch(upstreamUrl, init);
  const responseHeaders = new Headers(upstream.headers);
  responseHeaders.delete("content-encoding");
  responseHeaders.delete("content-length");
  responseHeaders.delete("transfer-encoding");
  Object.entries(corsHeaders(request)).forEach(([key, value]) => responseHeaders.set(key, value));

  // 204/205/304 cannot carry a body — passing upstream.body throws in Workers.
  const nullBody = upstream.status === 204 || upstream.status === 205 || upstream.status === 304;
  return new Response(nullBody ? null : upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}

export const Route = createFileRoute("/sb/$")({
  server: {
    handlers: {
      GET: handler,
      POST: handler,
      PUT: handler,
      PATCH: handler,
      DELETE: handler,
      OPTIONS: handler,
    },
  },
});
