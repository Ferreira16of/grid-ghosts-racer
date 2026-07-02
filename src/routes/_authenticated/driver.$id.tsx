import { createFileRoute, useParams, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { sb } from "@/lib/sb";
import { DriverAvatar } from "@/components/DriverAvatar";
import { fmtMoney } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/driver/$id")({
  head: () => ({ meta: [{ title: "Piloto — F1 Draft" }] }),
  component: DriverProfile,
});

function DriverProfile() {
  const { id } = useParams({ from: "/_authenticated/driver/$id" });

  const { data: driver } = useQuery({
    queryKey: ["driver-profile", id],
    queryFn: async () => (await sb.from("drivers").select("*, teams(name,short_code,color_hex)").eq("id", id).maybeSingle()).data,
  });

  const { data: priceHistory } = useQuery({
    queryKey: ["driver-prices", id],
    queryFn: async () => (await sb.from("pricing_history").select("price, created_at, gps(name, round)").eq("driver_id", id).order("created_at")).data ?? [],
  });

  const { data: picksCount } = useQuery({
    queryKey: ["driver-picks", id],
    queryFn: async () => {
      const { count } = await sb.from("gp_picks").select("*", { count: "exact", head: true })
        .or(`driver1_id.eq.${id},driver2_id.eq.${id},driver3_id.eq.${id}`);
      return count ?? 0;
    },
  });

  if (!driver) return <div className="text-muted-foreground">Carregando…</div>;
  const team = (driver as any).teams;
  const fullName = `${driver.first_name} ${driver.last_name}`;

  return (
    <div className="space-y-6">
      <Link to="/dashboard" className="text-xs text-muted-foreground hover:underline">← Voltar</Link>

      <div className="rounded-xl border-2 p-5 flex items-center gap-4" style={{ borderColor: team?.color_hex, background: `linear-gradient(90deg, ${team?.color_hex}22, transparent)` }}>
        <DriverAvatar url={driver.headshot_url} name={driver.last_name} color={team?.color_hex} size={96} />
        <div className="flex-1">
          <div className="text-xs uppercase tracking-wider font-semibold" style={{ color: team?.color_hex }}>{team?.name}</div>
          <h1 className="font-display text-3xl font-bold">{fullName}</h1>
          <div className="text-sm text-muted-foreground">#{driver.number} · {driver.short_code} · {driver.country ?? "—"}</div>
        </div>
        <div className="text-right">
          <div className="text-xs text-muted-foreground">Preço atual</div>
          <div className="font-display text-2xl font-bold">{fmtMoney(driver.price)}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Pontos totais" value={driver.total_points} />
        <Stat label="Vezes escalado" value={picksCount ?? 0} />
        <Stat label="Número" value={`#${driver.number}`} />
        <Stat label="ABV" value={driver.short_code} />
      </div>

      <section>
        <h2 className="font-bold mb-2">Histórico de preços</h2>
        <div className="rounded-xl border border-border bg-card divide-y divide-border">
          {priceHistory?.length ? priceHistory.map((h: any, i: number) => (
            <div key={i} className="p-3 flex justify-between text-sm">
              <span>{h.gps?.name ?? "—"} (R{h.gps?.round})</span>
              <span className="font-bold">{fmtMoney(h.price)}</span>
            </div>
          )) : <div className="p-3 text-sm text-muted-foreground">Sem histórico ainda — sync um GP no admin.</div>}
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: any }) {
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="font-display font-bold text-xl mt-0.5">{value}</div>
    </div>
  );
}
