import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { sb } from "@/lib/sb";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/leagues")({
  head: () => ({ meta: [{ title: "Ligas" }] }),
  component: LeaguesPage,
});

function LeaguesPage() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"public" | "private">("private");
  const [joinCode, setJoinCode] = useState("");

  const { data: mine } = useQuery({
    queryKey: ["leagues-mine", userId],
    enabled: !!userId,
    queryFn: async () => (await sb.from("league_members").select("league_id, leagues(*)").eq("user_id", userId!)).data ?? [],
  });
  const { data: publics } = useQuery({
    queryKey: ["leagues-public"],
    queryFn: async () => (await sb.from("leagues").select("*").eq("kind", "public").order("created_at", { ascending: false }).limit(20)).data ?? [],
  });

  async function create() {
    if (!name.trim() || !userId) return;
    const slug = name.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").slice(0, 40);
    const invite = kind === "private" ? Math.random().toString(36).slice(2, 10).toUpperCase() : null;
    const { data, error } = await sb.from("leagues").insert({ owner_id: userId, name, slug, kind, invite_code: invite, season_id: 2026 }).select().single();
    if (error) return toast.error(error.message);
    await sb.from("league_members").insert({ league_id: data.id, user_id: userId });
    toast.success("Liga criada!");
    setName(""); qc.invalidateQueries({ queryKey: ["leagues-mine"] });
  }

  async function joinPublic(id: string) {
    if (!userId) return;
    const { error } = await sb.from("league_members").insert({ league_id: id, user_id: userId });
    if (error) toast.error(error.message); else { toast.success("Entrou!"); qc.invalidateQueries({ queryKey: ["leagues-mine"] }); }
  }
  async function joinByCode() {
    if (!joinCode || !userId) return;
    const { data } = await sb.from("leagues").select("id").eq("invite_code", joinCode.toUpperCase()).maybeSingle();
    if (!data) return toast.error("Código inválido");
    const { error } = await sb.from("league_members").insert({ league_id: data.id, user_id: userId });
    if (error) toast.error(error.message); else { toast.success("Entrou!"); setJoinCode(""); qc.invalidateQueries({ queryKey: ["leagues-mine"] }); }
  }

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-bold">Ligas</h1>

      <div className="grid md:grid-cols-2 gap-4">
        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="font-display text-lg font-bold mb-3">Criar liga</h2>
          <div className="space-y-2">
            <input value={name} onChange={e => setName(e.target.value)} placeholder="Nome da liga" className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" />
            <div className="flex gap-2">
              <button onClick={() => setKind("private")} className={`flex-1 rounded-md py-1.5 text-sm ${kind === "private" ? "bg-primary text-primary-foreground" : "bg-muted"}`}>Privada</button>
              <button onClick={() => setKind("public")} className={`flex-1 rounded-md py-1.5 text-sm ${kind === "public" ? "bg-primary text-primary-foreground" : "bg-muted"}`}>Pública</button>
            </div>
            <button onClick={create} className="w-full rounded-md bg-primary py-2 font-bold text-primary-foreground">Criar</button>
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="font-display text-lg font-bold mb-3">Entrar com código</h2>
          <div className="flex gap-2">
            <input value={joinCode} onChange={e => setJoinCode(e.target.value.toUpperCase())} placeholder="CÓDIGO" className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm font-mono" />
            <button onClick={joinByCode} className="rounded-md bg-primary px-4 py-2 font-bold text-primary-foreground">OK</button>
          </div>
        </section>
      </div>

      <section>
        <h2 className="font-display text-lg font-bold mb-3">Minhas ligas</h2>
        <div className="grid gap-2">
          {mine?.length ? mine.map((m: any) => (
            <Link key={m.league_id} to="/leagues/$slug" params={{ slug: m.leagues.slug }} className="rounded-md border border-border p-3 hover:bg-accent flex justify-between">
              <span className="font-semibold">{m.leagues.name}</span>
              <span className="text-xs text-muted-foreground">{m.leagues.kind} {m.leagues.invite_code && `• ${m.leagues.invite_code}`}</span>
            </Link>
          )) : <p className="text-sm text-muted-foreground">Nenhuma ainda.</p>}
        </div>
      </section>

      <section>
        <h2 className="font-display text-lg font-bold mb-3">Ligas públicas</h2>
        <div className="grid gap-2">
          {publics?.map(l => (
            <div key={l.id} className="rounded-md border border-border p-3 flex justify-between items-center">
              <div>
                <div className="font-semibold">{l.name}</div>
                <div className="text-xs text-muted-foreground">{l.description}</div>
              </div>
              <button onClick={() => joinPublic(l.id)} className="rounded-md bg-primary px-3 py-1.5 text-sm font-bold text-primary-foreground">Entrar</button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
