import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { sb } from "@/lib/sb";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  component: AuthLayout,
});

// Client-side backfill: if the trigger hasn't run for an existing user, ensure
// they're in the Liga Oficial. Fires once per session per user.
const joinedOfficial = new Set<string>();
async function ensureOfficialLeagueMembership(userId: string) {
  if (joinedOfficial.has(userId)) return;
  joinedOfficial.add(userId);
  try {
    const { data: league } = await sb.from("leagues").select("id").eq("slug", "oficial").maybeSingle();
    if (!league) return;
    await sb.from("league_members").insert({ league_id: league.id, user_id: userId });
  } catch {
    // ignore — likely already a member (unique conflict)
  }
}

function AuthLayout() {
  const { userId, ready } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (ready && !userId) navigate({ to: "/auth", replace: true });
    if (ready && userId) ensureOfficialLeagueMembership(userId);
  }, [ready, userId, navigate]);

  if (!ready) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Carregando…</div>;
  }
  if (!userId) return null;
  return <AppShell><Outlet /></AppShell>;
}
