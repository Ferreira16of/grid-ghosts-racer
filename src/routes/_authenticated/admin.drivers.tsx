import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { sb } from "@/lib/sb";
import { toast } from "sonner";
import { fmtMoney } from "@/lib/format";
import { DriverAvatar } from "@/components/DriverAvatar";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/admin/drivers")({ component: AdminDrivers });

type Driver = {
  id: string; first_name: string; last_name: string; short_code: string;
  number: number; team_id: string; price: number; country: string | null;
  headshot_url: string | null; total_points: number; openf1_driver_number: number | null;
  teams?: { short_code: string; color_hex: string; name: string };
};

function AdminDrivers() {
  const qc = useQueryClient();
  const { data: drivers } = useQuery({
    queryKey: ["admin-drivers"],
    queryFn: async () => (await sb.from("drivers").select("*, teams(name,short_code,color_hex)").eq("season_id", 2026).order("price", { ascending: false })).data as Driver[] ?? [],
  });
  const { data: teams } = useQuery({
    queryKey: ["teams-admin"],
    queryFn: async () => (await sb.from("teams").select("*").eq("season_id", 2026).order("short_code")).data ?? [],
  });

  const [editing, setEditing] = useState<Driver | null>(null);
  const [creating, setCreating] = useState(false);

  async function del(id: string) {
    if (!confirm("Excluir piloto?")) return;
    const { error } = await sb.from("drivers").delete().eq("id", id);
    if (error) toast.error(error.message); else qc.invalidateQueries({ queryKey: ["admin-drivers"] });
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold">Pilotos</h1>
        <Button size="sm" onClick={() => setCreating(true)}>+ Novo piloto</Button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs uppercase">
            <tr>
              <th className="p-2 text-left">Foto</th>
              <th className="p-2 text-left">#</th>
              <th className="p-2 text-left">Nome</th>
              <th className="p-2 text-left">ABV</th>
              <th className="p-2 text-left">Time</th>
              <th className="p-2 text-left">Preço</th>
              <th className="p-2 text-left">Pts</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {drivers?.map((d) => (
              <tr key={d.id} className="border-t border-border">
                <td className="p-2"><DriverAvatar url={d.headshot_url} name={d.last_name} color={d.teams?.color_hex} size={36} /></td>
                <td className="p-2 font-mono">{d.number}</td>
                <td className="p-2">{d.first_name} <span className="font-bold">{d.last_name}</span></td>
                <td className="p-2"><span className="rounded px-1.5 py-0.5 text-xs font-bold text-white" style={{ background: d.teams?.color_hex }}>{d.short_code}</span></td>
                <td className="p-2">{d.teams?.short_code}</td>
                <td className="p-2">{fmtMoney(d.price)}</td>
                <td className="p-2 font-bold">{d.total_points}</td>
                <td className="p-2 flex gap-2">
                  <button onClick={() => setEditing(d)} className="text-xs text-primary hover:underline">editar</button>
                  <button onClick={() => del(d.id)} className="text-xs text-destructive hover:underline">excluir</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <DriverEditDialog
        open={!!editing || creating}
        driver={editing}
        teams={teams ?? []}
        onClose={() => { setEditing(null); setCreating(false); }}
        onSaved={() => qc.invalidateQueries({ queryKey: ["admin-drivers"] })}
      />
    </div>
  );
}

function DriverEditDialog({ open, driver, teams, onClose, onSaved }: {
  open: boolean; driver: Driver | null; teams: any[]; onClose: () => void; onSaved: () => void;
}) {
  const isNew = !driver;
  const [f, setF] = useState<any>({});
  // reset form when opening
  useState(() => setF(driver ?? { first_name: "", last_name: "", short_code: "", number: 0, team_id: teams[0]?.id, price: 10000000, country: "", headshot_url: "", openf1_driver_number: 0 }));
  const state = driver ? { ...driver, ...f } : { first_name: "", last_name: "", short_code: "", number: 0, team_id: teams[0]?.id, price: 10000000, country: "", headshot_url: "", openf1_driver_number: 0, ...f };

  async function save() {
    const payload = {
      first_name: state.first_name, last_name: state.last_name, short_code: state.short_code.toUpperCase(),
      number: +state.number, team_id: state.team_id, price: +state.price, country: state.country || null,
      headshot_url: state.headshot_url || null, openf1_driver_number: +state.openf1_driver_number || null,
    };
    if (isNew) {
      const { error } = await sb.from("drivers").insert({ ...payload, season_id: 2026 });
      if (error) return toast.error(error.message);
    } else {
      const { error } = await sb.from("drivers").update(payload).eq("id", driver!.id);
      if (error) return toast.error(error.message);
    }
    toast.success("Salvo");
    onSaved(); onClose();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>{isNew ? "Novo piloto" : `Editar ${driver?.first_name} ${driver?.last_name}`}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>Nome</Label><Input value={state.first_name} onChange={e => setF({ ...state, first_name: e.target.value })} /></div>
          <div><Label>Sobrenome</Label><Input value={state.last_name} onChange={e => setF({ ...state, last_name: e.target.value })} /></div>
          <div><Label>ABV (3 letras)</Label><Input maxLength={3} value={state.short_code} onChange={e => setF({ ...state, short_code: e.target.value.toUpperCase() })} /></div>
          <div><Label>Número</Label><Input type="number" value={state.number || ""} onChange={e => setF({ ...state, number: +e.target.value })} /></div>
          <div className="col-span-2"><Label>Time</Label>
            <select value={state.team_id ?? ""} onChange={e => setF({ ...state, team_id: e.target.value })} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
              {teams.map(t => <option key={t.id} value={t.id}>{t.name} ({t.short_code})</option>)}
            </select>
          </div>
          <div><Label>Preço ($)</Label><Input type="number" value={state.price} onChange={e => setF({ ...state, price: +e.target.value })} /></div>
          <div><Label>País</Label><Input value={state.country ?? ""} onChange={e => setF({ ...state, country: e.target.value })} /></div>
          <div className="col-span-2"><Label>Headshot URL</Label><Input value={state.headshot_url ?? ""} onChange={e => setF({ ...state, headshot_url: e.target.value })} placeholder="https://media.formula1.com/..." /></div>
          <div><Label>OpenF1 driver #</Label><Input type="number" value={state.openf1_driver_number ?? ""} onChange={e => setF({ ...state, openf1_driver_number: +e.target.value })} /></div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button onClick={save}>Salvar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
