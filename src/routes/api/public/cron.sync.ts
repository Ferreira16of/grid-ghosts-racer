import { createFileRoute } from "@tanstack/react-router";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export const Route = createFileRoute("/api/public/cron/sync")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      GET: async ({ request }) => handle(request),
      POST: async ({ request }) => handle(request),
    },
  },
});

async function handle(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const token = url.searchParams.get("token") ?? request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
    const secret = process.env.CRON_SECRET ?? "";
    if (!secret || token !== secret) {
      return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: { "Content-Type": "application/json", ...CORS } });
    }

    const sync = await import("@/lib/openf1-sync.server");
    const ctx = await sync.createSyncContext();
    const result = await sync.runCronSync(ctx);

    return new Response(JSON.stringify({ ok: true, ...result, log: ctx.log }, null, 2), {
      status: 200, headers: { "Content-Type": "application/json", ...CORS },
    });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e.message ?? String(e) }), {
      status: 500, headers: { "Content-Type": "application/json", ...CORS },
    });
  }
}
