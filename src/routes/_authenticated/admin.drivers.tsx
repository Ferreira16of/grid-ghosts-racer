import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { sb } from "@/lib/sb";
import { toast } from "sonner";
import { fmtMoney } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/drivers")({
  component: AdminDrivers,
});

function AdminDrivers() {
  const qc = useQueryClient();
  const { data: drivers } = useQuery({
    queryKey: ["admin-drivers"],
    queryFn: async () => (await sb.from("drivers").select("*, teams(short_code,color_hex)").eq("season_id", 2026).order("price", { ascending: false })).data ?? [],
  });
  const { data: teams } = useQuery({
    queryKey: ["teams-admin"],
    queryFn: async () => (await sb.from("teams").select("*").eq("season_id", 2026).order("short_code")).data ?? [],
  });

  async function update(id: string, patch: any) {
    const { error } = await sb.from("drivers").update(patch).eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Salvo"); qc.invalidateQueries({ queryKey: ["admin-drivers"] }); }
  }
  async function del(id: string) {
    if (!confirm("Excluir piloto?")) return;
    const { error } = await sb.from("drivers").delete().eq("id", id);
    if (error) toast.error(error.message); else qc.invalidateQueries({ queryKey: ["admin-drivers"] });
  }

  const [form, setForm] = useState({ first_name: "", last_name: "", short_code: "", number: 0, team_id: "", price: 5000000, country: "" });
  async function create() {
    if (!form.first_name || !form.last_name || !form.team_id) return;
    const { error } = await sb.from("drivers").insert({ ...form, season_id: 2026 });
    if (error) toast.error(error.message); else { toast.success("Criado"); setForm({ first_name: "", last_name: "", short_code: "", number: 0, team_id: "", price: 5000000, country: "" }); qc.invalidateQueries({ queryKey: ["admin-drivers"] }); }
  }

  return (
    <div className="space-y-5">
      <h1 className="font-display text-2xl font-bold">Pilotos</h1>

      <div className="rounded-xl border border-border bg-card p-4">
        <h3 className="font-bold mb-2 text-sm">Novo piloto</h3>
        <div className="grid grid-cols-2 md:grid-cols-7 gap-2">
          <input placeholder="Nome" value={form.first_name} onChange={e => setForm({ ...form, first_name: e.target.value })} className="rounded border border-input bg-background px-2 py-1 text-sm" />
          <input placeholder="Sobrenome" value={form.last_name} onChange={e => setForm({ ...form, last_name: e.target.value })} className="rounded border border-input bg-background px-2 py-1 text-sm" />
          <input placeholder="ABV" maxLength={3} value={form.short_code} onChange={e => setForm({ ...form, short_code: e.target.value.toUpperCase() })} className="rounded border border-input bg-background px-2 py-1 text-sm" />
          <input type="number" placeholder="#" value={form.number || ""} onChange={e => setForm({ ...form, number: +e.target.value })} className="rounded border border-input bg-background px-2 py-1 text-sm" />
          <select value={form.team_id} onChange={e => setForm({ ...form, team_id: e.target.value })} className="rounded border border-input bg-background px-2 py-1 text-sm">
            <option value="">Time</option>
            {teams?.map(t => <option key={t.id} value={t.id}>{t.short_code}</option>)}
          </select>
          <input type="number" placeholder="Preço" value={form.price} onChange={e => setForm({ ...form, price: +e.target.value })} className="rounded border border-input bg-background px-2 py-1 text-sm" />
          <button onClick={create} className="rounded bg-primary px-3 py-1 text-sm font-bold text-primary-foreground">Add</button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs uppercase">
            <tr><th className="p-2 text-left">#</th><th className="p-2 text-left">Nome</th><th className="p-2 text-left">ABV</th><th className="p-2 text-left">Time</th><th className="p-2 text-left">Preço</th><th className="p-2 text-left">Pontos</th><th></th></tr>
          </thead>
          <tbody>
            {drivers?.map((d: any) => (
              <tr key={d.id} className="border-t border-border">
                <td className="p-2 font-mono">{d.number}</td>
                <td className="p-2">{d.first_name} <span className="font-bold">{d.last_name}</span></td>
                <td className="p-2"><span className="rounded px-1.5 py-0.5 text-xs font-bold" style={{ background: d.teams?.color_hex, color: "#fff" }}>{d.short_code}</span></td>
                <td className="p-2">{d.teams?.short_code}</td>
                <td className="p-2">
                  <input type="number" defaultValue={d.price} onBlur={e => { if (+e.target.value !== d.price) update(d.id, { price: +e.target.value }); }} className="w-24 rounded border border-input bg-background px-2 py-0.5 text-xs" />
                  <span className="text-xs text-muted-foreground ml-1">{fmtMoney(d.price)}</span>
                </td>
                <td className="p-2 font-bold">{d.total_points}</td>
                <td className="p-2"><button onClick={() => del(d.id)} className="text-xs text-destructive hover:underline">excluir</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
