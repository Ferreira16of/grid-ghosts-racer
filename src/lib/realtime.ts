// Realtime helpers — auto-invalidate React Query caches when Supabase tables change.
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { sb } from "./sb";

type Table = string;

/** Subscribes to postgres_changes on N tables and invalidates queryKeys on any change. */
export function useRealtimeInvalidate(tables: Table[], queryKeys: (string | number | null | undefined)[][]) {
  const qc = useQueryClient();
  useEffect(() => {
    const channel = sb.channel(`rt-${tables.join("-")}-${Math.random().toString(36).slice(2, 6)}`);
    for (const t of tables) {
      channel.on(
        "postgres_changes" as any,
        { event: "*", schema: "public", table: t },
        () => {
          for (const key of queryKeys) qc.invalidateQueries({ queryKey: key });
        }
      );
    }
    channel.subscribe();
    return () => {
      sb.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tables.join("|"), JSON.stringify(queryKeys)]);
}

/** Global realtime bootstrapper — mounted once in AppShell to keep common queries fresh. */
export function useGlobalRealtime(userId: string | null) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!userId) return;
    const ch = sb
      .channel(`global-${userId}`)
      .on("postgres_changes" as any, { event: "*", schema: "public", table: "profiles" }, () => qc.invalidateQueries({ queryKey: ["profile"] }))
      .on("postgres_changes" as any, { event: "*", schema: "public", table: "friendships" }, () => {
        qc.invalidateQueries({ queryKey: ["friends"] });
        qc.invalidateQueries({ queryKey: ["friend-requests"] });
        qc.invalidateQueries({ queryKey: ["pending-friend-count"] });
      })
      .on("postgres_changes" as any, { event: "*", schema: "public", table: "league_members" }, () => qc.invalidateQueries({ queryKey: ["my-leagues"] }))
      .on("postgres_changes" as any, { event: "*", schema: "public", table: "drivers" }, () => qc.invalidateQueries({ queryKey: ["drivers-2026"] }))
      .on("postgres_changes" as any, { event: "*", schema: "public", table: "teams" }, () => qc.invalidateQueries({ queryKey: ["teams-2026"] }))
      .on("postgres_changes" as any, { event: "*", schema: "public", table: "gps" }, () => qc.invalidateQueries({ queryKey: ["all-gps"] }))
      .on("postgres_changes" as any, { event: "*", schema: "public", table: "gp_picks" }, () => qc.invalidateQueries({ queryKey: ["pick"] }))
      .subscribe();
    return () => { sb.removeChannel(ch); };
  }, [userId, qc]);
}
