import { createFileRoute, Outlet, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth, useIsAdmin } from "@/lib/auth";
import { Shield, Users, Flag, Car, Building2, Settings, ListChecks, Activity } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [{ title: "Admin — F1 Draft" }] }),
  component: AdminLayout,
});

const links = [
  { to: "/admin", label: "Dashboard", icon: Shield, exact: true },
  { to: "/admin/drivers", label: "Pilotos", icon: Car },
  { to: "/admin/teams", label: "Equipes", icon: Building2 },
  { to: "/admin/gps", label: "GPs", icon: Flag },
  { to: "/admin/results", label: "Resultados", icon: ListChecks },
  { to: "/admin/scoring", label: "Pontuação", icon: Settings },
  { to: "/admin/users", label: "Usuários", icon: Users },
  { to: "/admin/audit", label: "Audit/Sync", icon: Activity },
];

function AdminLayout() {
  const { userId, ready } = useAuth();
  const { data: isAdmin, isLoading, isFetched } = useIsAdmin(userId);
  const navigate = useNavigate();
  const resolved = ready && !!userId && isFetched && !isLoading;
  useEffect(() => {
    if (resolved && !isAdmin) navigate({ to: "/dashboard", replace: true });
  }, [resolved, isAdmin, navigate]);
  if (!resolved) return <div className="text-muted-foreground p-6">Verificando permissões…</div>;
  if (!isAdmin) return null;
  return (
    <div className="grid md:grid-cols-[220px_1fr] gap-6">
      <aside className="space-y-1">
        <h2 className="font-display text-sm uppercase tracking-wider text-muted-foreground mb-2 px-2">Admin</h2>
        {links.map(l => (
          <Link key={l.to} to={l.to} className="flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-accent"
            activeOptions={l.exact ? { exact: true } : undefined}
            activeProps={{ className: "flex items-center gap-2 rounded-md px-3 py-2 text-sm bg-primary/10 text-primary font-semibold" }}>
            <l.icon className="h-4 w-4" /> {l.label}
          </Link>
        ))}
      </aside>
      <div><Outlet /></div>
    </div>
  );
}
