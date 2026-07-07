import { createFileRoute } from "@tanstack/react-router";
import { LegalShell } from "./terms";

export const Route = createFileRoute("/disclaimer")({
  head: () => ({
    meta: [
      { title: "Isenção — F1 Draft não é afiliado à Fórmula 1®" },
      { name: "description", content: "F1 Draft é um jogo de fantasy independente e não possui afiliação, patrocínio ou endosso da Fórmula 1®, FIA, equipes ou pilotos." },
      { property: "og:title", content: "Isenção — F1 Draft" },
      { property: "og:url", content: "https://f1-draft.lovable.app/disclaimer" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: "https://f1-draft.lovable.app/disclaimer" }],
  }),
  component: Disclaimer,
});

function Disclaimer() {
  return (
    <LegalShell title="Isenção de responsabilidade" updated="2026-01-01">
      <p>
        <strong>F1 Draft é um projeto independente de fantasy.</strong> Não possui qualquer afiliação, associação,
        autorização, endosso ou patrocínio da Formula One World Championship Limited, da Fédération Internationale
        de l'Automobile (FIA), das equipes, pilotos ou de qualquer detentor de direitos oficiais.
      </p>
      <p>
        As marcas <em>"F1®"</em>, <em>"Fórmula 1®"</em>, <em>"Formula 1®"</em>, <em>"FIA®"</em>, os nomes de Grandes
        Prêmios, equipes e pilotos, bem como logotipos correlatos, são de titularidade exclusiva de seus respectivos
        proprietários. São mencionados aqui apenas com propósito informativo e descritivo, no contexto de um jogo
        amador de fantasy, sem fins comerciais associados às marcas.
      </p>
      <p>
        Pontuações, calendário e resultados podem apresentar atrasos ou imprecisões e não devem ser usados como
        fonte oficial. Para informações oficiais, consulte os canais da Fórmula 1 e da FIA.
      </p>
      <p>
        Se você é titular de direitos e identificou algum uso que gostaria de discutir, entre em contato pelo
        suporte dentro do app.
      </p>
    </LegalShell>
  );
}
