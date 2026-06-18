import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "F1 Draft League — Fantasy F1 com seus amigos" },
      { name: "description", content: "Monte seu time de 3 pilotos + reserva + equipe, com budget de $100M. Ligas públicas e privadas, sync ao vivo da OpenF1." },
    ],
  }),
  component: Landing,
});

function Landing() {
  return (
    <div className="min-h-screen bg-background">
      {/* Top bar */}
      <header className="border-b border-border/60 backdrop-blur supports-[backdrop-filter]:bg-background/70 sticky top-0 z-40">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
          <Link to="/" className="flex items-center gap-2">
            <Logo className="h-9 w-9" />
            <span className="font-display text-lg font-bold tracking-tight">
              F1 <span className="text-primary">DRAFT</span> LEAGUE
            </span>
          </Link>
          <nav className="flex items-center gap-2">
            <Link to="/auth" className="rounded-md px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground">
              Entrar
            </Link>
            <Link to="/auth" className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
              Criar conta
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero */}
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
              Fantasy F1 com budget de <span className="font-semibold text-foreground">$100M</span>, 3 pilotos + reserva + equipe.
              Pontue em corrida, quali, sprint, pole, volta rápida, ultrapassagens — e perca pontos por DNF e batidas.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/auth" className="inline-flex items-center justify-center rounded-md bg-primary px-6 py-3 text-base font-semibold text-primary-foreground hover:bg-primary/90">
                Começar grátis
              </Link>
              <a href="#regras" className="inline-flex items-center justify-center rounded-md border border-border bg-card px-6 py-3 text-base font-medium hover:bg-accent">
                Como funciona
              </a>
            </div>
            <div className="mt-10 grid grid-cols-3 gap-6 border-t border-border/60 pt-8">
              <Stat n="$100M" l="Budget" />
              <Stat n="3 + 1" l="Pilotos + reserva" />
              <Stat n="24" l="GPs por temporada" />
            </div>
          </div>

          <div className="relative flex items-center justify-center">
            <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_center,oklch(0.58_0.24_25/.18),transparent_60%)]" />
            <div className="relative w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs uppercase tracking-wider text-muted-foreground">Próximo GP</p>
                  <h3 className="font-display text-2xl font-bold">Bahrain</h3>
                </div>
                <Logo className="h-10 w-10" />
              </div>
              <div className="mt-6 space-y-3">
                {[
                  { p: "M. Verstappen", t: "Red Bull", price: "$32.5M", color: "oklch(0.45 0.2 250)" },
                  { p: "L. Norris", t: "McLaren", price: "$28.0M", color: "oklch(0.7 0.18 50)" },
                  { p: "C. Leclerc", t: "Ferrari", price: "$26.5M", color: "oklch(0.58 0.24 25)" },
                ].map((d) => (
                  <div key={d.p} className="flex items-center justify-between rounded-lg border border-border bg-background/40 p-3">
                    <div className="flex items-center gap-3">
                      <span className="h-8 w-1 rounded-full" style={{ background: d.color }} />
                      <div>
                        <p className="font-display font-semibold">{d.p}</p>
                        <p className="text-xs text-muted-foreground">{d.t}</p>
                      </div>
                    </div>
                    <span className="font-mono text-sm font-semibold text-primary">{d.price}</span>
                  </div>
                ))}
                <div className="flex items-center justify-between rounded-lg border border-dashed border-border bg-background/20 p-3 text-sm text-muted-foreground">
                  <span>Reserva (fora do budget)</span>
                  <span className="font-mono">$8.0M</span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-primary/10 p-3">
                  <span className="text-sm font-semibold">Equipe: McLaren</span>
                  <span className="font-mono text-sm font-semibold text-primary">$5.0M</span>
                </div>
                <div className="flex items-center justify-between border-t border-border pt-3">
                  <span className="text-xs uppercase tracking-wider text-muted-foreground">Restam</span>
                  <span className="font-mono text-sm font-bold">$8.0M</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="regras" className="border-t border-border/60 carbon-bg">
        <div className="mx-auto max-w-7xl px-6 py-20">
          <h2 className="font-display text-3xl font-bold md:text-4xl">Como pontua</h2>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Tudo configurável pelo painel admin. Os defaults abaixo já refletem o spirit do fantasy F1.
          </p>
          <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <Card title="Corrida" items={["1º = +25", "Top 10 decrescente", "Volta rápida (+5)", "Liderança de voltas (+1/volta)"]} />
            <Card title="Quali" items={["Pole = +10", "Q3 = +5", "Q2 = +2", "Falhar Q1 = -2"]} />
            <Card title="Sprint" items={["1º = +8", "Top 8 decrescente", "Pole sprint = +3"]} />
            <Card title="Ultrapassagens" items={["+1 por ultrapassagem limpa", "Detectado via OpenF1"]} />
            <Card title="Penalidades" items={["DNF = -15", "Causou colisão = -10", "Stop & go = -5", "Bandeira preta = -25"]} accent />
            <Card title="Equipe (pitstops)" items={["Top 10% = +10", "10–25% = +5", "75–90% = -5", "Pior 10% = -10"]} />
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border/60">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-6 text-sm text-muted-foreground">
          <div className="flex items-center gap-2">
            <Logo className="h-6 w-6" />
            <span>F1 Draft League</span>
          </div>
          <span>Dados ao vivo via <a className="underline hover:text-foreground" href="https://openf1.org" target="_blank" rel="noreferrer">OpenF1</a></span>
        </div>
      </footer>
    </div>
  );
}

function Stat({ n, l }: { n: string; l: string }) {
  return (
    <div>
      <p className="font-display text-3xl font-bold text-primary">{n}</p>
      <p className="text-xs uppercase tracking-wider text-muted-foreground">{l}</p>
    </div>
  );
}

function Card({ title, items, accent }: { title: string; items: string[]; accent?: boolean }) {
  return (
    <div className={`rounded-xl border p-6 ${accent ? "border-primary/40 bg-primary/5" : "border-border bg-card"}`}>
      <h3 className="font-display text-lg font-bold">{title}</h3>
      <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
        {items.map((it) => (
          <li key={it} className="flex items-start gap-2">
            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-primary" />
            <span>{it}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id="f1g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="oklch(0.58 0.24 25)" />
          <stop offset="100%" stopColor="oklch(0.45 0.22 25)" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="12" fill="url(#f1g)" />
      <path d="M14 44 L24 20 L50 20 L46 28 L30 28 L28 32 L42 32 L38 40 L24 40 L22 44 Z" fill="white" />
    </svg>
  );
}
