import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { sb } from "@/lib/sb";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/results")({ component: AdminResults });

const RACE_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

function AdminResults() {
  const qc = useQueryClient();
  const { data: gps } = useQuery({ queryKey: ["gps-r"], queryFn: async () => (await sb.from("gps").select("*").eq("season_id", 2026).order("round")).data ?? [] });
  const { data: drivers } = useQuery({ queryKey: ["drivers-r"], queryFn: async () => (await sb.from("drivers").select("*, teams(short_code,color_hex)").eq("season_id", 2026).order("number")).data ?? [] });
  const [gpId, setGpId] = useState("");
  useEffect(() => { if (!gpId && gps?.[0]) setGpId(gps[0].id); }, [gps, gpId]);

  const { data: session } = useQuery({
    queryKey: ["session", gpId],
    enabled: !!gpId,
    queryFn: async () => {
      let { data } = await sb.from("sessions").select("*").eq("gp_id", gpId).eq("kind", "race").maybeSingle();
      if (!data) {
        const ins = await sb.from("sessions").insert({ gp_id: gpId, kind: "race" }).select().single();
        data = ins.data;
      }
      return data;
    },
  });

  const { data: results } = useQuery({
    queryKey: ["results", session?.id],
    enabled: !!session?.id,
    queryFn: async () => (await sb.from("race_results").select("*").eq("session_id", session!.id)).data ?? [],
  });
  const byDriver = new Map(results?.map(r => [r.driver_id, r]) ?? []);

  async function setPos(driverId: string, pos: number | null) {
    if (!session) return;
    const points = pos && pos >= 1 && pos <= 10 ? RACE_POINTS[pos - 1] : 0;
    const { error } = await sb.from("race_results").upsert({ session_id: session.id, driver_id: driverId, position: pos, points_awarded: points, status: pos ? "Finished" : null }, { onConflict: "session_id,driver_id" });
    if (error) toast.error(error.message); else qc.invalidateQueries({ queryKey: ["results"] });
  }
  async function applyToProfiles() {
    if (!session || !gpId) return;
    // For each pick of this GP, sum points from driver1/2/3 (reserve replaces if driver DNF)
    const { data: picks } = await sb.from("gp_picks").select("*").eq("gp_id", gpId);
    if (!picks) return;
    let updated = 0;
    for (const p of picks) {
      const ids = [p.driver1_id, p.driver2_id, p.driver3_id];
      let total = 0;
      for (const id of ids) total += byDriver.get(id)?.points_awarded ?? 0;
      await sb.from("gp_picks").update({ total_points: total, locked: true }).eq("id", p.id);
      // bump profile total
      const { data: prof } = await sb.from("profiles").select("total_points").eq("id", p.user_id).maybeSingle();
      await sb.from("profiles").update({ total_points: (prof?.total_points ?? 0) + total }).eq("id", p.user_id);
      await sb.from("league_members").update({ total_points: (prof?.total_points ?? 0) + total }).eq("user_id", p.user_id).eq("league_id", p.league_id);
      updated++;
    }
    toast.success(`Aplicado em ${updated} picks`);
  }

  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-bold">Resultados de corrida</h1>
      <select value={gpId} onChange={e => setGpId(e.target.value)} className="rounded border border-input bg-background px-3 py-2 text-sm">
        {gps?.map(g => <option key={g.id} value={g.id}>R{g.round} — {g.name}</option>)}
      </select>
      <button onClick={applyToProfiles} className="ml-2 rounded bg-primary px-3 py-2 text-sm font-bold text-primary-foreground">Aplicar pontos aos picks</button>

      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs uppercase"><tr><th className="p-2 text-left">Piloto</th><th className="p-2 text-left">Posição</th><th className="p-2 text-left">Pts</th></tr></thead>
          <tbody>
            {drivers?.map((d: any) => {
              const r = byDriver.get(d.id);
              return (
                <tr key={d.id} className="border-t border-border">
                  <td className="p-2">#{d.number} {d.last_name} <span className="text-xs text-muted-foreground">{d.teams?.short_code}</span></td>
                  <td className="p-2"><input type="number" min={1} max={20} defaultValue={r?.position ?? ""} onBlur={e => setPos(d.id, e.target.value ? +e.target.value : null)} className="w-16 rounded border border-input bg-background px-2 py-0.5 text-sm" /></td>
                  <td className="p-2 font-bold">{r?.points_awarded ?? 0}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
