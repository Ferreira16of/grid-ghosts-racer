import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { sb } from "@/lib/sb";

export const Route = createFileRoute("/_authenticated/admin/")({
  component: AdminDash,
});

function AdminDash() {
  const stats = useQuery({
    queryKey: ["admin-stats"],
    queryFn: async () => {
      const [users, drivers, teams, gps, leagues, picks] = await Promise.all([
        sb.from("profiles").select("*", { count: "exact", head: true }),
        sb.from("drivers").select("*", { count: "exact", head: true }),
        sb.from("teams").select("*", { count: "exact", head: true }),
        sb.from("gps").select("*", { count: "exact", head: true }),
        sb.from("leagues").select("*", { count: "exact", head: true }),
        sb.from("gp_picks").select("*", { count: "exact", head: true }),
      ]);
      return { users: users.count, drivers: drivers.count, teams: teams.count, gps: gps.count, leagues: leagues.count, picks: picks.count };
    },
  });
  return (
    <div className="space-y-5">
      <h1 className="font-display text-3xl font-bold">Painel Admin</h1>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        {Object.entries(stats.data ?? {}).map(([k, v]) => (
          <div key={k} className="rounded-xl border border-border bg-card p-4">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">{k}</div>
            <div className="font-display text-3xl font-bold mt-1 text-primary">{v ?? 0}</div>
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-primary/30 bg-primary/5 p-5">
        <h3 className="font-display font-bold mb-1">Atalhos</h3>
        <p className="text-sm text-muted-foreground">Use o menu lateral pra gerenciar pilotos, equipes, GPs, pontuação, usuários e ver logs.</p>
      </div>
    </div>
  );
}
