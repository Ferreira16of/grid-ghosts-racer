import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Termos de Uso — F1 Draft" },
      { name: "description", content: "Termos de uso do F1 Draft, jogo de fantasy sobre a temporada da Fórmula 1." },
      { property: "og:title", content: "Termos de Uso — F1 Draft" },
      { property: "og:url", content: "https://f1-draft.lovable.app/terms" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: "https://f1-draft.lovable.app/terms" }],
  }),
  component: Terms,
});

function Terms() {
  return (
    <LegalShell title="Termos de Uso" updated="2026-01-01">
      <p>
        Bem-vindo ao F1 Draft. Ao criar uma conta e usar a plataforma, você concorda com estes Termos.
        Se você não concorda, por favor não utilize o serviço.
      </p>
      <h2>1. O que é o F1 Draft</h2>
      <p>
        F1 Draft é um jogo gratuito de fantasy inspirado na temporada da Fórmula 1. Você monta uma escalação
        (3 titulares, 1 reserva e uma escuderia) dentro de um orçamento virtual e disputa pontos com outros
        usuários em ligas privadas ou públicas. Nenhum valor monetário real está envolvido.
      </p>
      <h2>2. Conta e responsabilidade</h2>
      <ul>
        <li>Você é responsável pelas informações que fornece e por manter sua senha em segurança.</li>
        <li>É proibido criar contas falsas, se passar por terceiros, tentar burlar mecanismos de segurança ou explorar bugs.</li>
        <li>Podemos suspender contas que violem estes Termos, façam spam, assédio ou uso indevido.</li>
      </ul>
      <h2>3. Conteúdo do usuário</h2>
      <p>
        Ao criar ligas, nomes ou mensagens no chat, você declara que o conteúdo não infringe direitos de terceiros
        e não contém ofensas, ilegalidades ou discurso de ódio. Podemos remover conteúdo que viole estas regras.
      </p>
      <h2>4. Disponibilidade</h2>
      <p>
        O serviço é oferecido "no estado em que se encontra". Podemos alterar, pausar ou descontinuar funcionalidades
        a qualquer momento. Não garantimos precisão absoluta das pontuações ou atualizações em tempo real.
      </p>
      <h2>5. Isenção sobre a Fórmula 1</h2>
      <p>
        F1 Draft <strong>não é afiliado, endossado ou patrocinado</strong> pela Formula One World Championship Limited,
        pela FIA, por equipes ou pilotos. "F1", "Fórmula 1", "Formula 1", os nomes de Grandes Prêmios,
        equipes e pilotos são marcas de seus respectivos titulares e são usados aqui apenas para fins informativos
        no contexto de um jogo amador.
      </p>
      <h2>6. Limitação de responsabilidade</h2>
      <p>
        Na máxima extensão permitida por lei, não somos responsáveis por danos indiretos, perda de dados ou
        prejuízos decorrentes do uso do serviço.
      </p>
      <h2>7. Alterações</h2>
      <p>
        Podemos atualizar estes Termos. Mudanças relevantes serão comunicadas na plataforma. O uso continuado
        após a atualização representa aceitação dos novos Termos.
      </p>
      <h2>8. Contato</h2>
      <p>Dúvidas? Entre em contato pelo perfil de suporte dentro do app.</p>
    </LegalShell>
  );
}

export function LegalShell({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border/60">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 h-14 flex items-center">
          <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">← Voltar</Link>
        </div>
      </header>
      <article className="mx-auto max-w-3xl px-4 sm:px-6 py-10 prose prose-invert prose-headings:font-display prose-headings:tracking-tight">
        <h1 className="font-display text-3xl sm:text-4xl font-black">{title}</h1>
        <p className="text-xs text-muted-foreground">Atualizado em {updated}</p>
        <div className="mt-6 space-y-4 text-sm leading-relaxed text-foreground/90 [&_h2]:font-display [&_h2]:text-lg [&_h2]:font-bold [&_h2]:mt-8 [&_h2]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1">
          {children}
        </div>
        <div className="mt-12 border-t border-border/60 pt-4 text-xs text-muted-foreground flex gap-4 flex-wrap">
          <Link to="/terms" className="hover:text-foreground">Termos</Link>
          <Link to="/privacy" className="hover:text-foreground">Privacidade</Link>
          <Link to="/disclaimer" className="hover:text-foreground">Isenção F1®</Link>
        </div>
      </article>
    </div>
  );
}
