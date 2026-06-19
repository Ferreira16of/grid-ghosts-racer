import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { sb } from "@/lib/sb";
import { toast } from "sonner";
import { fmtMoney } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/teams")({ component: AdminTeams });

function AdminTeams() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["admin-teams"],
    queryFn: async () => (await sb.from("teams").select("*").eq("season_id", 2026).order("price", { ascending: false })).data ?? [],
  });
  const [form, setForm] = useState({ name: "", short_code: "", color_hex: "#888888", price: 5000000 });

  async function create() {
    if (!form.name || !form.short_code) return;
    const { error } = await sb.from("teams").insert({ ...form, season_id: 2026 });
    if (error) toast.error(error.message); else { setForm({ name: "", short_code: "", color_hex: "#888888", price: 5000000 }); qc.invalidateQueries({ queryKey: ["admin-teams"] }); }
  }
  async function update(id: string, patch: any) {
    const { error } = await sb.from("teams").update(patch).eq("id", id);
    if (error) toast.error(error.message); else qc.invalidateQueries({ queryKey: ["admin-teams"] });
  }
  async function del(id: string) {
    if (!confirm("Excluir?")) return;
    await sb.from("teams").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["admin-teams"] });
  }
  return (
    <div className="space-y-5">
      <h1 className="font-display text-2xl font-bold">Equipes</h1>
      <div className="rounded-xl border border-border bg-card p-4 grid grid-cols-2 md:grid-cols-5 gap-2">
        <input placeholder="Nome" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="rounded border border-input bg-background px-2 py-1 text-sm" />
        <input placeholder="ABV" value={form.short_code} onChange={e => setForm({ ...form, short_code: e.target.value.toUpperCase() })} className="rounded border border-input bg-background px-2 py-1 text-sm" />
        <input type="color" value={form.color_hex} onChange={e => setForm({ ...form, color_hex: e.target.value })} className="rounded h-8" />
        <input type="number" value={form.price} onChange={e => setForm({ ...form, price: +e.target.value })} className="rounded border border-input bg-background px-2 py-1 text-sm" />
        <button onClick={create} className="rounded bg-primary px-3 py-1 text-sm font-bold text-primary-foreground">Add</button>
      </div>
      <div className="grid gap-2">
        {data?.map(t => (
          <div key={t.id} className="rounded-lg border border-border bg-card p-3 flex items-center gap-3" style={{ borderLeftColor: t.color_hex, borderLeftWidth: 6 }}>
            <div className="flex-1">
              <div className="font-bold">{t.name} <span className="text-xs text-muted-foreground">({t.short_code})</span></div>
              <div className="text-xs text-muted-foreground">{fmtMoney(t.price)} • {t.total_points} pts</div>
            </div>
            <input type="number" defaultValue={t.price} onBlur={e => { if (+e.target.value !== t.price) update(t.id, { price: +e.target.value }); }} className="w-28 rounded border border-input bg-background px-2 py-1 text-xs" />
            <input type="color" defaultValue={t.color_hex} onBlur={e => { if (e.target.value !== t.color_hex) update(t.id, { color_hex: e.target.value }); }} className="h-8 w-10" />
            <button onClick={() => del(t.id)} className="text-xs text-destructive">excluir</button>
          </div>
        ))}
      </div>
    </div>
  );
}
