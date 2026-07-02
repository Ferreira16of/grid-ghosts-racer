import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { sb } from "@/lib/sb";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UserPlus, Check, X } from "lucide-react";

export const Route = createFileRoute("/_authenticated/friends")({
  head: () => ({ meta: [{ title: "Amigos — F1 Draft" }] }),
  component: Friends,
});

function Friends() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");

  const { data: friendships } = useQuery({
    queryKey: ["friendships", userId],
    enabled: !!userId,
    queryFn: async () => (await sb.from("friendships").select("*, requester:profiles!friendships_requester_id_fkey(handle,display_name,avatar_url), addressee:profiles!friendships_addressee_id_fkey(handle,display_name,avatar_url)")).data ?? [],
  });

  const { data: results } = useQuery({
    queryKey: ["friend-search", search],
    enabled: search.length >= 2,
    queryFn: async () => (await sb.from("profiles").select("id, handle, display_name, avatar_url").ilike("handle", `%${search}%`).neq("id", userId!).limit(10)).data ?? [],
  });

  async function sendRequest(addressee_id: string) {
    const { error } = await sb.from("friendships").insert({ requester_id: userId, addressee_id, status: "pending" });
    if (error) toast.error(error.message); else { toast.success("Pedido enviado"); qc.invalidateQueries({ queryKey: ["friendships"] }); }
  }
  async function respond(id: string, status: "accepted" | "blocked") {
    const { error } = await sb.from("friendships").update({ status }).eq("id", id);
    if (error) toast.error(error.message); else qc.invalidateQueries({ queryKey: ["friendships"] });
  }
  async function remove(id: string) {
    await sb.from("friendships").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["friendships"] });
  }

  const pendingIn = (friendships ?? []).filter((f: any) => f.status === "pending" && f.addressee_id === userId);
  const pendingOut = (friendships ?? []).filter((f: any) => f.status === "pending" && f.requester_id === userId);
  const accepted = (friendships ?? []).filter((f: any) => f.status === "accepted");

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">Amigos</h1>

      <section className="rounded-xl border border-border bg-card p-4 space-y-3">
        <h2 className="font-bold text-sm">Buscar usuários</h2>
        <Input placeholder="handle (mín. 2 letras)…" value={search} onChange={e => setSearch(e.target.value.toLowerCase())} />
        {results && results.length > 0 && (
          <div className="space-y-1">
            {results.map((p: any) => (
              <div key={p.id} className="flex items-center justify-between rounded p-2 hover:bg-accent">
                <span className="text-sm">@{p.handle} <span className="text-muted-foreground">— {p.display_name}</span></span>
                <Button size="sm" variant="outline" onClick={() => sendRequest(p.id)}><UserPlus className="h-3 w-3 mr-1" /> Adicionar</Button>
              </div>
            ))}
          </div>
        )}
      </section>

      {pendingIn.length > 0 && (
        <section>
          <h2 className="font-bold mb-2">Pedidos recebidos ({pendingIn.length})</h2>
          <div className="rounded-xl border border-border bg-card divide-y divide-border">
            {pendingIn.map((f: any) => (
              <div key={f.id} className="p-3 flex items-center justify-between">
                <span className="text-sm">@{f.requester?.handle}</span>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => respond(f.id, "accepted")}><Check className="h-3 w-3" /></Button>
                  <Button size="sm" variant="destructive" onClick={() => respond(f.id, "blocked")}><X className="h-3 w-3" /></Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="font-bold mb-2">Amigos ({accepted.length})</h2>
        <div className="rounded-xl border border-border bg-card divide-y divide-border">
          {accepted.length ? accepted.map((f: any) => {
            const other = f.requester_id === userId ? f.addressee : f.requester;
            return (
              <div key={f.id} className="p-3 flex items-center justify-between">
                <span className="text-sm">@{other?.handle} <span className="text-muted-foreground">— {other?.display_name}</span></span>
                <button onClick={() => remove(f.id)} className="text-xs text-destructive hover:underline">remover</button>
              </div>
            );
          }) : <div className="p-3 text-sm text-muted-foreground">Nenhum amigo ainda.</div>}
        </div>
      </section>

      {pendingOut.length > 0 && (
        <section>
          <h2 className="font-bold mb-2">Pedidos enviados</h2>
          <div className="rounded-xl border border-border bg-card divide-y divide-border">
            {pendingOut.map((f: any) => (
              <div key={f.id} className="p-3 flex items-center justify-between text-sm text-muted-foreground">
                <span>@{f.addressee?.handle}</span>
                <button onClick={() => remove(f.id)} className="text-xs hover:underline">cancelar</button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
