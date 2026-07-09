import { createFileRoute } from "@tanstack/react-router";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-F1DL-Authorization",
  "Access-Control-Max-Age": "86400",
};

type Body = {
  action?: "calendar" | "drivers" | "results" | "close_market";
  gpId?: string;
  year?: number;
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { "Content-Type": "application/json", ...CORS },
  });
}

export const Route = createFileRoute("/api/public/admin/openf1-sync")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      POST: async ({ request }) => {
        try {
          const jwt =
            request.headers.get("x-f1dl-authorization")?.replace(/^Bearer\s+/i, "") ??
            request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
            "";
          const sync = await import("@/lib/openf1-sync.server");
          const isAdmin = await sync.verifyAdminFromJwt(jwt);
          if (!isAdmin) return json({ ok: false, error: "forbidden" }, 403);

          const body = (await request.json().catch(() => ({}))) as Body;
          const ctx = await sync.createSyncContext();
          let result: unknown;
          if (body.action === "calendar") result = await sync.syncCalendar(ctx, body.year ?? 2026);
          else if (body.action === "drivers") result = await sync.syncDrivers(ctx, body.year ?? 2026);
          else if (body.action === "results") {
            if (!body.gpId) return json({ ok: false, error: "gpId obrigatório" }, 400);
            result = await sync.syncGpResults(ctx, body.gpId);
          } else if (body.action === "close_market") result = await sync.closeMarket(ctx);
          else return json({ ok: false, error: "ação inválida" }, 400);

          return json({ ok: true, result, log: ctx.log });
        } catch (error) {
          return json({ ok: false, error: error instanceof Error ? error.message : String(error) }, 500);
        }
      },
    },
  },
});