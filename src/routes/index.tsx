import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { Logo } from "@/components/Logo";
import { useAuth } from "@/lib/auth";
import { Trophy, Users, Wallet, Timer, Flag, ChevronRight } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "F1 Draft — Fantasy da Fórmula 1" },
      { name: "description", content: "Assuma o volante como chefe de equipe: monte um time de 3 pilotos, 1 reserva e uma escuderia com US$100M, dispute ligas com amigos e domine o grid da temporada 2026." },
      { property: "og:title", content: "F1 Draft — Fantasy da Fórmula 1" },
      { property: "og:description", content: "Você é o chefe. Monta teu grid, banca teus amigos, ergue teu troféu." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://f1-draft.lovable.app/" },
    ],
    links: [{ rel: "canonical", href: "https://f1-draft.lovable.app/" }],
    scripts: [{
      type: "application/ld+json",
      children: JSON.stringify({
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: "F1 Draft",
        url: "https://f1-draft.lovable.app/",
        description: "Fantasy da Fórmula 1 — monte seu time, dispute ligas e suba no grid.",
      }),
    }],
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
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2">
            <Logo className="h-9 w-9" />
            <span className="font-display text-lg font-bold tracking-tight">
              F1 <span className="text-primary">DRAFT</span>
            </span>
          </Link>
          <nav className="flex items-center gap-2">
            <Link to="/auth" className="rounded-md px-3 sm:px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition active:scale-95">Entrar</Link>
            <Link to="/auth" className="rounded-md bg-primary px-3 sm:px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition active:scale-95 shadow-lg shadow-primary/20">Criar conta</Link>
          </nav>
        </div>
      </header>

      {/* HERO */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-1 racing-stripe" />
        <div className="absolute -top-32 -right-32 w-96 h-96 rounded-full bg-primary/20 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-40 -left-20 w-96 h-96 rounded-full bg-primary/10 blur-3xl pointer-events-none" />

        <div className="relative mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 py-16 lg:grid-cols-2 lg:py-28">
          <div className="flex flex-col justify-center">
            <span className="mb-4 inline-flex w-fit items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-medium uppercase tracking-wider text-primary">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
              Temporada 2026 • Ao vivo
            </span>
            <h1 className="font-display text-5xl font-black leading-[1.02] tracking-tight md:text-7xl">
              Você é o chefe.<br />
              <span className="text-primary">Faz o grid dos sonhos.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-muted-foreground">
              Bota o macacão de team principal: <span className="font-semibold text-foreground">US$100M</span> na mesa,
              3 pilotos titulares, 1 reserva pra segurar o azar e uma escuderia pra fechar o pacote. Cada corrida é uma
              chance de subir no pódio contra os teus amigos.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/auth" className="group inline-flex items-center gap-2 rounded-md bg-primary px-6 py-3 font-bold text-primary-foreground hover:bg-primary/90 shadow-lg shadow-primary/20 transition active:scale-95">
                Começar grátis
                <ChevronRight className="h-4 w-4 group-hover:translate-x-0.5 transition" />
              </Link>
              <Link to="/auth" className="rounded-md border border-border px-6 py-3 font-bold hover:bg-accent transition active:scale-95">Já tenho conta</Link>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-6 text-xs text-muted-foreground">
              <div className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-primary" /> Grátis pra sempre</div>
              <div className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-primary" /> Ligas com amigos</div>
              <div className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-primary" /> Ranking em tempo real</div>
            </div>
          </div>

          {/* Mock team card */}
          <div className="flex items-center justify-center">
            <div className="relative w-full max-w-md">
              <div className="absolute inset-0 racing-stripe rounded-2xl blur-2xl opacity-30" />
              <div className="relative rounded-2xl border border-border bg-card/90 backdrop-blur p-6 shadow-2xl">
                <div className="flex items-center justify-between mb-4">
                  <span className="font-display text-sm uppercase tracking-wider text-muted-foreground">Sua escalação</span>
                  <span className="rounded bg-primary/20 px-2 py-0.5 text-[10px] font-bold text-primary">GP DE MÔNACO</span>
                </div>
                <div className="space-y-2">
                  {[
                    { pos: "T1", name: "VERSTAPPEN", team: "Red Bull", price: "$32M", color: "#1E5BC6" },
                    { pos: "T2", name: "NORRIS", team: "McLaren", price: "$28M", color: "#F47600" },
                    { pos: "T3", name: "LECLERC", team: "Ferrari", price: "$26M", color: "#E80020" },
                    { pos: "R", name: "BEARMAN", team: "Haas", price: "$8M", color: "#9C9FA2" },
                  ].map((d) => (
                    <div key={d.pos} className="flex items-center gap-3 rounded-lg border border-border/50 bg-background/60 p-2.5" style={{ borderLeft: `4px solid ${d.color}` }}>
                      <span className="w-7 text-center rounded bg-primary/20 text-primary text-[10px] font-bold py-0.5">{d.pos}</span>
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-sm">{d.name}</div>
                        <div className="text-[11px] text-muted-foreground">{d.team}</div>
                      </div>
                      <span className="text-xs font-mono font-semibold">{d.price}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-4 flex justify-between text-xs text-muted-foreground">
                  <span>Orçamento usado</span>
                  <span className="font-mono font-bold text-foreground">US$94M / US$100M</span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-muted overflow-hidden">
                  <div className="h-full w-[94%] racing-stripe" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FEATURES */}
      <section className="border-y border-border/60 bg-card/30">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Wallet, title: "Budget de $100M", desc: "Monte a escalação mais eficiente do grid, corrida a corrida." },
            { icon: Users, title: "Ligas com amigos", desc: "Crie ligas privadas com convite, ou entre nas públicas." },
            { icon: Timer, title: "Fecha antes da quali", desc: "Picks travam automaticamente quando a classificação começa." },
            { icon: Trophy, title: "Ranking ao vivo", desc: "Pontos e preços recalculam sozinhos ao fim de cada GP." },
          ].map((f) => (
            <div key={f.title} className="rounded-xl border border-border bg-background/60 p-5 hover:border-primary/40 transition">
              <f.icon className="h-6 w-6 text-primary mb-3" />
              <div className="font-display font-bold">{f.title}</div>
              <div className="text-sm text-muted-foreground mt-1">{f.desc}</div>
            </div>
          ))}
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 py-16">
        <h2 className="font-display text-3xl md:text-4xl font-black text-center">Como funciona</h2>
        <p className="text-center text-muted-foreground mt-2">Três passos. Zero fricção.</p>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {[
            { n: "01", t: "Escalação", d: "3 titulares + 1 reserva + escuderia dentro do budget." },
            { n: "02", t: "Corrida", d: "Assista o GP. Seus pilotos pontuam conforme o resultado." },
            { n: "03", t: "Ranking", d: "Pontos entram automaticamente. Preços sobem/descem. Nova rodada." },
          ].map((s) => (
            <div key={s.n} className="relative rounded-2xl border border-border bg-card p-6 overflow-hidden">
              <div className="absolute -right-4 -top-4 font-display text-8xl font-black text-primary/10">{s.n}</div>
              <Flag className="h-5 w-5 text-primary" />
              <div className="font-display font-bold text-xl mt-3">{s.t}</div>
              <div className="text-sm text-muted-foreground mt-1">{s.d}</div>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-4xl px-4 sm:px-6 pb-20">
        <div className="relative rounded-3xl border border-primary/30 bg-gradient-to-br from-primary/10 via-background to-background p-8 md:p-14 text-center overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-1 racing-stripe" />
          <h3 className="font-display text-3xl md:text-5xl font-black">Bora pra grid?</h3>
          <p className="mt-3 text-muted-foreground">Crie sua conta em 20 segundos. Entra direto na Liga Oficial.</p>
          <Link to="/auth" className="mt-6 inline-flex items-center gap-2 rounded-md bg-primary px-8 py-4 font-bold text-primary-foreground hover:bg-primary/90 shadow-lg shadow-primary/30">
            Começar agora <ChevronRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <footer className="border-t border-border/60 bg-card/30">
        <div className="mx-auto max-w-7xl px-6 py-8 grid gap-6 md:grid-cols-3 text-xs text-muted-foreground">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Logo className="h-6 w-6" />
              <span className="font-display text-sm font-bold text-foreground">F1 DRAFT</span>
            </div>
            <p>Fantasy independente da temporada 2026. Feito por fãs, pra fãs.</p>
          </div>
          <div>
            <div className="font-semibold text-foreground mb-2">Legal</div>
            <ul className="space-y-1">
              <li><Link to="/terms" className="hover:text-foreground">Termos de Uso</Link></li>
              <li><Link to="/privacy" className="hover:text-foreground">Política de Privacidade</Link></li>
              <li><Link to="/disclaimer" className="hover:text-foreground">Isenção F1®</Link></li>
            </ul>
          </div>
          <div>
            <div className="font-semibold text-foreground mb-2">Aviso</div>
            <p>
              Este site <strong>não é afiliado, endossado ou patrocinado</strong> pela Formula One World
              Championship Ltd., FIA, equipes ou pilotos. "F1®" e "Fórmula 1®" são marcas de seus respectivos
              titulares. <Link to="/disclaimer" className="text-primary hover:underline">Leia a isenção completa</Link>.
            </p>
          </div>
        </div>
        <div className="border-t border-border/60">
          <div className="mx-auto max-w-7xl px-6 py-4 text-xs text-muted-foreground text-center">
            © {new Date().getFullYear()} F1 Draft • Feito com adrenalina.
          </div>
        </div>
      </footer>
    </div>
  );
}
