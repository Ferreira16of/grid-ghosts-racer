import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { sb } from "@/lib/sb";
import { toast } from "sonner";
import { fmtDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/gps")({ component: AdminGps });

function AdminGps() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["admin-gps"],
    queryFn: async () => (await sb.from("gps").select("*").eq("season_id", 2026).order("round")).data ?? [],
  });
  const [form, setForm] = useState({ round: 0, name: "", short_name: "", country: "", circuit_name: "", race_at: "", picks_lock_at: "" });

  async function create() {
    const { error } = await sb.from("gps").insert({ ...form, season_id: 2026 });
    if (error) toast.error(error.message); else { qc.invalidateQueries({ queryKey: ["admin-gps"] }); setForm({ round: 0, name: "", short_name: "", country: "", circuit_name: "", race_at: "", picks_lock_at: "" }); }
  }
  async function update(id: string, patch: any) {
    const { error } = await sb.from("gps").update(patch).eq("id", id);
    if (error) toast.error(error.message); else qc.invalidateQueries({ queryKey: ["admin-gps"] });
  }
  async function del(id: string) { if (confirm("Excluir GP?")) { await sb.from("gps").delete().eq("id", id); qc.invalidateQueries({ queryKey: ["admin-gps"] }); } }

  return (
    <div className="space-y-5">
      <h1 className="font-display text-2xl font-bold">GPs 2026</h1>
      <div className="rounded-xl border border-border bg-card p-4 grid grid-cols-2 md:grid-cols-4 gap-2">
        <input type="number" placeholder="Round" value={form.round || ""} onChange={e => setForm({ ...form, round: +e.target.value })} className="rounded border border-input bg-background px-2 py-1 text-sm" />
        <input placeholder="Nome" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="rounded border border-input bg-background px-2 py-1 text-sm" />
        <input placeholder="Short" value={form.short_name} onChange={e => setForm({ ...form, short_name: e.target.value })} className="rounded border border-input bg-background px-2 py-1 text-sm" />
        <input placeholder="País" value={form.country} onChange={e => setForm({ ...form, country: e.target.value })} className="rounded border border-input bg-background px-2 py-1 text-sm" />
        <input placeholder="Circuito" value={form.circuit_name} onChange={e => setForm({ ...form, circuit_name: e.target.value })} className="rounded border border-input bg-background px-2 py-1 text-sm col-span-2" />
        <input type="datetime-local" value={form.picks_lock_at} onChange={e => setForm({ ...form, picks_lock_at: e.target.value })} className="rounded border border-input bg-background px-2 py-1 text-sm" />
        <input type="datetime-local" value={form.race_at} onChange={e => setForm({ ...form, race_at: e.target.value })} className="rounded border border-input bg-background px-2 py-1 text-sm" />
        <button onClick={create} className="col-span-2 md:col-span-4 rounded bg-primary px-3 py-1.5 text-sm font-bold text-primary-foreground">Adicionar GP</button>
      </div>

      <div className="grid gap-2">
        {data?.map(g => (
          <div key={g.id} className="rounded-lg border border-border bg-card p-3 flex items-center gap-3 flex-wrap">
            <span className="font-display text-2xl font-bold text-primary w-10 text-center">{g.round}</span>
            <div className="flex-1 min-w-[200px]">
              <div className="font-bold">{g.name}</div>
              <div className="text-xs text-muted-foreground">{g.circuit_name} • {g.country}</div>
            </div>
            <div className="text-xs">
              <div><strong>Quali:</strong> {fmtDateTime(g.picks_lock_at)}</div>
              <div><strong>Race:</strong> {fmtDateTime(g.race_at)}</div>
            </div>
            <input type="datetime-local" defaultValue={g.picks_lock_at ? new Date(g.picks_lock_at).toISOString().slice(0, 16) : ""} onBlur={e => e.target.value && update(g.id, { picks_lock_at: new Date(e.target.value).toISOString() })} className="rounded border border-input bg-background px-2 py-1 text-xs" />
            <button onClick={() => del(g.id)} className="text-xs text-destructive">excluir</button>
          </div>
        ))}
      </div>
    </div>
  );
}
