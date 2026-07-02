import { Link, useRouter } from "@tanstack/react-router";
import { Logo } from "./Logo";
import { useAuth, useIsAdmin, useMyProfile } from "@/lib/auth";
import { fmtMoney } from "@/lib/format";
import { LogOut, LayoutDashboard, Calendar, Trophy, User, Shield, Users } from "lucide-react";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { userId, signOut } = useAuth();
  const { data: isAdmin } = useIsAdmin(userId);
  const { data: profile } = useMyProfile(userId);
  const router = useRouter();

  const nav = [
    { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { to: "/calendar", label: "Calendário", icon: Calendar },
    { to: "/leagues", label: "Ligas", icon: Trophy },
    { to: "/friends", label: "Amigos", icon: Users },
    { to: "/profile", label: "Perfil", icon: User },
  ];

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link to="/dashboard" className="flex items-center gap-2">
            <Logo className="h-8 w-8" />
            <span className="font-display text-base font-bold tracking-tight">
              F1 <span className="text-primary">DRAFT</span>
            </span>
          </Link>
          <nav className="hidden md:flex items-center gap-1">
            {nav.map((n) => (
              <Link
                key={n.to}
                to={n.to}
                className="rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
                activeProps={{ className: "rounded-md px-3 py-1.5 text-sm font-semibold bg-accent text-foreground" }}
              >
                <span className="inline-flex items-center gap-1.5"><n.icon className="h-4 w-4" />{n.label}</span>
              </Link>
            ))}
            {isAdmin && (
              <Link
                to="/admin"
                className="rounded-md px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary/10"
                activeProps={{ className: "rounded-md px-3 py-1.5 text-sm font-semibold bg-primary/10 text-primary" }}
              >
                <span className="inline-flex items-center gap-1.5"><Shield className="h-4 w-4" />Admin</span>
              </Link>
            )}
          </nav>
          <div className="flex items-center gap-3">
            {profile && (
              <div className="hidden sm:block text-right text-xs">
                <div className="font-semibold">@{profile.handle}</div>
                <div className="text-muted-foreground">{fmtMoney(profile.budget_current)} • {profile.total_points} pts</div>
              </div>
            )}
            <button
              onClick={async () => { await signOut(); router.navigate({ to: "/auth", replace: true }); }}
              className="rounded-md border border-border p-2 text-muted-foreground hover:text-foreground"
              title="Sair"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
        <nav className="md:hidden border-t border-border/60 overflow-x-auto">
          <div className="flex gap-1 px-2 py-1 min-w-max">
            {nav.map((n) => (
              <Link key={n.to} to={n.to} className="rounded-md px-2 py-1 text-xs font-medium text-muted-foreground" activeProps={{ className: "rounded-md px-2 py-1 text-xs font-semibold bg-accent text-foreground" }}>
                {n.label}
              </Link>
            ))}
            {isAdmin && <Link to="/admin" className="rounded-md px-2 py-1 text-xs font-medium text-primary">Admin</Link>}
          </div>
        </nav>
      </header>
      <main className="mx-auto max-w-7xl px-4 sm:px-6 py-6">{children}</main>
    </div>
  );
}
