import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { Logo } from "@/components/Logo";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "F1 Draft League — Fantasy F1 com seus amigos" },
      { name: "description", content: "Monte seu time de 3 pilotos + reserva + equipe, com budget de $100M. Ligas públicas e privadas, sync ao vivo da OpenF1." },
    ],
  }),
  ssr: false,
  component: Landing,
});

function Landing() {
  const { userId, ready } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (ready && userId) navigate({ to: "/dashboard", replace: true });
  }, [ready, userId, navigate]);

  if (!ready) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Carregando…</div>;
  if (userId) return null;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border/60 backdrop-blur supports-[backdrop-filter]:bg-background/70 sticky top-0 z-40">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
          <Link to="/" className="flex items-center gap-2">
            <Logo className="h-9 w-9" />
            <span className="font-display text-lg font-bold tracking-tight">
              F1 <span className="text-primary">DRAFT</span> LEAGUE
            </span>
          </Link>
          <nav className="flex items-center gap-2">
            <Link to="/auth" className="rounded-md px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground">Entrar</Link>
            <Link to="/auth" className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90">Criar conta</Link>
          </nav>
        </div>
      </header>

      <section className="relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-1 racing-stripe" />
        <div className="mx-auto grid max-w-7xl gap-12 px-6 py-20 lg:grid-cols-2 lg:py-32">
          <div className="flex flex-col justify-center">
            <span className="mb-4 inline-flex w-fit items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-medium uppercase tracking-wider text-primary">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
              Temporada 2026 — em sync com OpenF1
            </span>
            <h1 className="font-display text-5xl font-black leading-[1.05] tracking-tight md:text-7xl">
              Monta teu time.<br />
              <span className="text-primary">Bate teus amigos.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-muted-foreground">
              Fantasy F1 com budget de <span className="font-semibold text-foreground">$100M</span>, 3 pilotos + reserva + equipe. Pontuação automática via OpenF1.
            </p>
            <div className="mt-8 flex gap-3">
              <Link to="/auth" className="rounded-md bg-primary px-6 py-3 font-bold text-primary-foreground hover:bg-primary/90">Começar grátis</Link>
              <Link to="/auth" className="rounded-md border border-border px-6 py-3 font-bold hover:bg-accent">Já tenho conta</Link>
            </div>
          </div>
          <div className="hidden lg:flex items-center justify-center">
            <div className="racing-stripe h-64 w-64 rounded-2xl border border-primary/40 shadow-2xl" />
          </div>
        </div>
      </section>
    </div>
  );
}
