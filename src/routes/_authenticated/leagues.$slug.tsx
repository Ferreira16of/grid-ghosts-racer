import { createFileRoute, useParams } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { sb } from "@/lib/sb";
import { useAuth } from "@/lib/auth";
import { useRealtimeInvalidate } from "@/lib/realtime";
import { toast } from "sonner";
import { Send, Trash2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/leagues/$slug")({
  head: () => ({ meta: [{ title: "Liga" }] }),
  component: LeagueDetail,
});

function LeagueDetail() {
  const { slug } = useParams({ from: "/_authenticated/leagues/$slug" });
  const { userId } = useAuth();
  const qc = useQueryClient();

  const { data: league } = useQuery({
    queryKey: ["league", slug],
    queryFn: async () => (await sb.from("leagues").select("*").eq("slug", slug).maybeSingle()).data,
  });
  const { data: members } = useQuery({
    queryKey: ["league-members", league?.id],
    enabled: !!league?.id,
    queryFn: async () => (await sb.from("league_members").select("total_points, user_id, profiles:profiles!inner(handle,display_name,avatar_url)").eq("league_id", league!.id).order("total_points", { ascending: false })).data ?? [],
  });
  const { data: messages } = useQuery({
    queryKey: ["league-chat", league?.id],
    enabled: !!league?.id,
    queryFn: async () => (await sb.from("league_messages").select("*, profiles:profiles!inner(handle,avatar_url)").eq("league_id", league!.id).order("created_at", { ascending: true }).limit(200)).data ?? [],
  });

  useRealtimeInvalidate(
    ["league_messages", "league_members"],
    [["league-chat", league?.id], ["league-members", league?.id]]
  );

  const [txt, setTxt] = useState("");
  const chatRef = useRef<HTMLDivElement>(null);
  useEffect(() => { chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: "smooth" }); }, [messages]);

  async function send() {
    const body = txt.trim();
    if (!body || !league?.id || !userId) return;
    setTxt("");
    const { error } = await sb.from("league_messages").insert({ league_id: league.id, user_id: userId, body });
    if (error) toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["league-chat", league.id] });
  }

  async function delMsg(id: string) {
    const { error } = await sb.from("league_messages").delete().eq("id", id);
    if (error) toast.error(error.message);
  }

  if (!league) return <div className="text-muted-foreground">Carregando…</div>;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold">{league.name}</h1>
        <p className="text-sm text-muted-foreground">
          {league.slug === "oficial" ? "⭐ Liga oficial — todos participam" : league.kind === "private" ? `Código: ${league.invite_code}` : "Liga pública"}
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
          <h2 className="font-display text-lg font-bold mb-3">Leaderboard ({members?.length ?? 0})</h2>
          <ol className="space-y-1 max-h-96 overflow-y-auto">
            {members?.map((m: any, i) => (
              <li key={m.user_id} className="flex justify-between text-sm py-2 border-b border-border/40 last:border-0">
                <span><span className="text-muted-foreground w-6 inline-block">{i + 1}.</span> @{m.profiles?.handle}</span>
                <span className="font-bold">{m.total_points}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="rounded-xl border border-border bg-card p-4 sm:p-5 flex flex-col h-[500px]">
          <h2 className="font-display text-lg font-bold mb-3">Chat da liga</h2>
          <div ref={chatRef} className="flex-1 overflow-y-auto space-y-2 pr-2">
            {messages?.length ? messages.map((m: any) => (
              <div key={m.id} className={`flex gap-2 group ${m.user_id === userId ? "justify-end" : ""}`}>
                <div className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${m.user_id === userId ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                  <div className="text-[10px] opacity-70">@{m.profiles?.handle}</div>
                  <div className="break-words">{m.body}</div>
                </div>
                {m.user_id === userId && (
                  <button onClick={() => delMsg(m.id)} className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive" aria-label="Apagar">
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            )) : <div className="text-sm text-muted-foreground text-center py-8">Nenhuma mensagem ainda. Manda o primeiro!</div>}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); send(); }} className="mt-3 flex gap-2">
            <input value={txt} onChange={e => setTxt(e.target.value)} maxLength={500} placeholder="Escreve algo…" className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm" />
            <button type="submit" disabled={!txt.trim()} className="rounded-md bg-primary px-3 text-primary-foreground disabled:opacity-40" aria-label="Enviar"><Send className="h-4 w-4" /></button>
          </form>
        </section>
      </div>
    </div>
  );
}
