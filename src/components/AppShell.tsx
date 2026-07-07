import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Logo } from "./Logo";
import { useAuth, useIsAdmin, useMyProfile } from "@/lib/auth";
import { fmtMoney } from "@/lib/format";
import { sb } from "@/lib/sb";
import { useGlobalRealtime } from "@/lib/realtime";
import { LogOut, LayoutDashboard, Calendar, Trophy, User, Shield, Users, ChevronLeft } from "lucide-react";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { userId, signOut } = useAuth();
  const { data: isAdmin } = useIsAdmin(userId);
  const { data: profile } = useMyProfile(userId);
  const router = useRouter();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useGlobalRealtime(userId);

  const { data: pendingCount } = useQuery({
    queryKey: ["pending-friend-count", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { count } = await sb
        .from("friendships")
        .select("id", { count: "exact", head: true })
        .eq("addressee_id", userId!)
        .eq("status", "pending");
      return count ?? 0;
    },
  });

  const nav = [
    { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { to: "/calendar", label: "Calendário", icon: Calendar },
    { to: "/leagues", label: "Ligas", icon: Trophy },
    { to: "/friends", label: "Amigos", icon: Users, badge: pendingCount },
    { to: "/profile", label: "Perfil", icon: User },
  ];

  const isRootRoute = pathname === "/dashboard" || pathname === "/";
  const pageTitle = titleForPath(pathname);

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-2 sm:px-4">
          <Link to="/dashboard" className="flex items-center gap-2 shrink-0">
            <Logo className="h-8 w-8" />
            <span className="hidden xs:inline font-display text-sm font-bold tracking-tight">
              F1 <span className="text-primary">DRAFT</span>
            </span>
          </Link>

          <nav className="flex-1 flex items-center gap-0.5 overflow-x-auto no-scrollbar">
            {nav.map((n) => (
              <Link
                key={n.to}
                to={n.to}
                className="relative flex items-center gap-1.5 rounded-md px-2 lg:px-3 py-1.5 text-xs lg:text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground whitespace-nowrap transition active:scale-95"
                activeProps={{ className: "relative flex items-center gap-1.5 rounded-md px-2 lg:px-3 py-1.5 text-xs lg:text-sm font-semibold bg-accent text-foreground whitespace-nowrap transition" }}
              >
                <n.icon className="h-4 w-4" />
                <span className="hidden sm:inline">{n.label}</span>
                {!!n.badge && n.badge > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-4 h-4 rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground grid place-items-center">
                    {n.badge}
                  </span>
                )}
              </Link>
            ))}
            {isAdmin && (
              <Link
                to="/admin"
                className="flex items-center gap-1.5 rounded-md px-2 lg:px-3 py-1.5 text-xs lg:text-sm font-medium text-primary hover:bg-primary/10 whitespace-nowrap transition active:scale-95"
                activeProps={{ className: "flex items-center gap-1.5 rounded-md px-2 lg:px-3 py-1.5 text-xs lg:text-sm font-semibold bg-primary/10 text-primary whitespace-nowrap" }}
              >
                <Shield className="h-4 w-4" /><span className="hidden sm:inline">Admin</span>
              </Link>
            )}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {profile && (
              <div className="hidden md:block text-right text-xs leading-tight">
                <div className="font-semibold">@{profile.handle}</div>
                <div className="text-muted-foreground">{fmtMoney(profile.budget_current)} • {profile.total_points} pts</div>
              </div>
            )}
            <button
              onClick={async () => { await signOut(); router.navigate({ to: "/auth", replace: true }); }}
              className="rounded-md border border-border p-2 text-muted-foreground hover:text-foreground transition active:scale-95"
              title="Sair"
              aria-label="Sair"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Sub-header com botão de voltar (mobile-first) */}
        {!isRootRoute && (
          <div className="border-t border-border/40 bg-background/70">
            <div className="mx-auto flex h-10 max-w-7xl items-center gap-2 px-2 sm:px-4">
              <button
                onClick={() => {
                  if (window.history.length > 1) router.history.back();
                  else router.navigate({ to: "/dashboard" });
                }}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-accent transition active:scale-95"
                aria-label="Voltar"
              >
                <ChevronLeft className="h-4 w-4" /> Voltar
              </button>
              {pageTitle && <span className="text-xs text-muted-foreground truncate">{pageTitle}</span>}
            </div>
          </div>
        )}
      </header>
      <main className="mx-auto max-w-7xl px-3 sm:px-6 py-4 sm:py-6">{children}</main>
    </div>
  );
}

function titleForPath(p: string): string {
  if (p.startsWith("/gp/")) return "Escalação";
  if (p.startsWith("/driver/")) return "Piloto";
  if (p.startsWith("/leagues/")) return "Liga";
  if (p === "/leagues") return "Ligas";
  if (p === "/calendar") return "Calendário";
  if (p === "/friends") return "Amigos";
  if (p === "/profile") return "Perfil";
  if (p.startsWith("/admin")) return "Admin";
  return "";
}
