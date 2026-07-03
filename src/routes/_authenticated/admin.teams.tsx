import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { sb } from "@/lib/sb";
import { toast } from "sonner";
import { fmtMoney } from "@/lib/format";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/admin/teams")({ component: AdminTeams });

type Team = { id: string; name: string; short_code: string; color_hex: string; price: number; total_points: number };

function AdminTeams() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["admin-teams"],
    queryFn: async () => (await sb.from("teams").select("*").eq("season_id", 2026).order("price", { ascending: false })).data as Team[] ?? [],
  });
  const [editing, setEditing] = useState<Team | null>(null);
  const [creating, setCreating] = useState(false);

  async function del(id: string) {
    if (!confirm("Excluir equipe?")) return;
    const { error } = await sb.from("teams").delete().eq("id", id);
    if (error) toast.error(error.message); else qc.invalidateQueries({ queryKey: ["admin-teams"] });
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold">Equipes</h1>
        <Button size="sm" onClick={() => setCreating(true)}>+ Nova equipe</Button>
      </div>
      <div className="grid gap-2">
        {data?.map(t => (
          <div key={t.id} className="rounded-lg border border-border bg-card p-3 flex items-center gap-3" style={{ borderLeftColor: t.color_hex, borderLeftWidth: 6 }}>
            <div className="flex-1">
              <div className="font-bold">{t.name} <span className="text-xs text-muted-foreground">({t.short_code})</span></div>
              <div className="text-xs text-muted-foreground">{fmtMoney(t.price)} • {t.total_points} pts</div>
            </div>
            <button onClick={() => setEditing(t)} className="text-xs text-primary hover:underline">editar</button>
            <button onClick={() => del(t.id)} className="text-xs text-destructive hover:underline">excluir</button>
          </div>
        ))}
      </div>
      <TeamEditDialog
        open={!!editing || creating}
        team={editing}
        onClose={() => { setEditing(null); setCreating(false); }}
        onSaved={() => qc.invalidateQueries({ queryKey: ["admin-teams"] })}
      />
    </div>
  );
}

function TeamEditDialog({ open, team, onClose, onSaved }: { open: boolean; team: Team | null; onClose: () => void; onSaved: () => void }) {
  const isNew = !team;
  const [state, setState] = useState<any>({});
  useEffect(() => {
    if (!open) return;
    setState(team ?? { name: "", short_code: "", color_hex: "#888888", price: 10000000 });
  }, [open, team]);
  const setF = (patch: any) => setState((s: any) => ({ ...s, ...patch }));

  async function save() {
    const payload = { name: state.name, short_code: state.short_code.toUpperCase(), color_hex: state.color_hex, price: +state.price };
    try {
      if (isNew) {
        const { error } = await sb.from("teams").insert({ ...payload, season_id: 2026 });
        if (error) throw error;
      } else {
        const { error } = await sb.from("teams").update(payload).eq("id", team!.id);
        if (error) throw error;
      }
      toast.success("Salvo"); onSaved(); onClose();
    } catch (e: any) {
      toast.error(e?.message ?? "Erro ao salvar");
    }
  }

  return (
    <Dialog open={open} onOpenChange={o => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{isNew ? "Nova equipe" : `Editar ${team?.name}`}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2"><Label>Nome</Label><Input value={state.name} onChange={e => setF({ ...state, name: e.target.value })} /></div>
          <div><Label>ABV</Label><Input maxLength={4} value={state.short_code} onChange={e => setF({ ...state, short_code: e.target.value.toUpperCase() })} /></div>
          <div><Label>Cor</Label><Input type="color" value={state.color_hex} onChange={e => setF({ ...state, color_hex: e.target.value })} /></div>
          <div className="col-span-2"><Label>Preço ($)</Label><Input type="number" value={state.price} onChange={e => setF({ ...state, price: +e.target.value })} /></div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button onClick={save}>Salvar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
