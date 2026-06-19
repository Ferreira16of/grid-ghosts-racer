import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  component: AuthLayout,
});

function AuthLayout() {
  const { userId, ready } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (ready && !userId) navigate({ to: "/auth", replace: true });
  }, [ready, userId, navigate]);

  if (!ready) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Carregando…</div>;
  }
  if (!userId) return null;
  return <AppShell><Outlet /></AppShell>;
}
