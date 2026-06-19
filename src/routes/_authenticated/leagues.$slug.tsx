import { createFileRoute, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { sb } from "@/lib/sb";

export const Route = createFileRoute("/_authenticated/leagues/$slug")({
  head: () => ({ meta: [{ title: "Liga" }] }),
  component: LeagueDetail,
});

function LeagueDetail() {
  const { slug } = useParams({ from: "/_authenticated/leagues/$slug" });
  const { data: league } = useQuery({
    queryKey: ["league", slug],
    queryFn: async () => (await sb.from("leagues").select("*").eq("slug", slug).maybeSingle()).data,
  });
  const { data: members } = useQuery({
    queryKey: ["league-members", league?.id],
    enabled: !!league?.id,
    queryFn: async () => (await sb.from("league_members").select("total_points, user_id, profiles:profiles!inner(handle,display_name)").eq("league_id", league!.id).order("total_points", { ascending: false })).data ?? [],
  });

  if (!league) return <div className="text-muted-foreground">Carregando…</div>;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-3xl font-bold">{league.name}</h1>
        <p className="text-sm text-muted-foreground">{league.kind === "private" ? `Código: ${league.invite_code}` : "Liga pública"}</p>
      </div>
      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="font-display text-lg font-bold mb-3">Leaderboard</h2>
        <ol className="space-y-1">
          {members?.map((m: any, i) => (
            <li key={m.user_id} className="flex justify-between text-sm py-2 border-b border-border/40 last:border-0">
              <span><span className="text-muted-foreground w-6 inline-block">{i + 1}.</span> @{m.profiles?.handle}</span>
              <span className="font-bold">{m.total_points}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
