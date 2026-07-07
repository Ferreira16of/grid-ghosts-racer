import { createFileRoute } from "@tanstack/react-router";
import { LegalShell } from "./terms";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Política de Privacidade — F1 Draft" },
      { name: "description", content: "Como o F1 Draft coleta, usa e protege seus dados pessoais." },
      { property: "og:title", content: "Política de Privacidade — F1 Draft" },
      { property: "og:url", content: "https://f1-draft.lovable.app/privacy" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: "https://f1-draft.lovable.app/privacy" }],
  }),
  component: Privacy,
});

function Privacy() {
  return (
    <LegalShell title="Política de Privacidade" updated="2026-01-01">
      <p>
        Esta política descreve como o F1 Draft trata os dados pessoais dos usuários, em conformidade com a
        Lei Geral de Proteção de Dados (LGPD, Lei 13.709/2018) e boas práticas de privacidade.
      </p>
      <h2>1. Quais dados coletamos</h2>
      <ul>
        <li><strong>Cadastro:</strong> e-mail, senha (armazenada apenas como hash), handle e nome de exibição.</li>
        <li><strong>Uso do jogo:</strong> escalações, ligas de que participa, pontos, histórico de picks.</li>
        <li><strong>Técnicos:</strong> data/hora de acesso, tipo de dispositivo e logs mínimos para segurança.</li>
      </ul>
      <h2>2. Como usamos</h2>
      <ul>
        <li>Operar o jogo (escalação, pontuação, ranking, chat de liga).</li>
        <li>Comunicar mudanças importantes de serviço.</li>
        <li>Prevenir fraude, spam e abuso.</li>
      </ul>
      <p>Não vendemos seus dados. Não usamos seus dados para publicidade de terceiros.</p>
      <h2>3. Compartilhamento</h2>
      <p>
        Compartilhamos apenas com fornecedores essenciais para operar o serviço (hospedagem e banco de dados),
        sob obrigações de confidencialidade. Dados públicos dentro do jogo (handle, pontos, ranking, mensagens
        em chats de liga) são visíveis a outros usuários.
      </p>
      <h2>4. Segurança</h2>
      <p>
        Aplicamos práticas de segurança padrão: transporte via HTTPS, políticas de acesso a nível de linha no banco,
        senhas com hash e princípio de menor privilégio. Nenhum sistema é 100% invulnerável — comunique incidentes.
      </p>
      <h2>5. Seus direitos (LGPD)</h2>
      <ul>
        <li>Acessar, corrigir ou apagar seus dados.</li>
        <li>Solicitar portabilidade ou revogar consentimentos.</li>
        <li>Excluir sua conta a qualquer momento pelo Perfil.</li>
      </ul>
      <h2>6. Retenção</h2>
      <p>
        Mantemos seus dados enquanto sua conta estiver ativa. Ao excluir a conta, seus dados pessoais são apagados
        em até 30 dias, exceto quando exigido por lei.
      </p>
      <h2>7. Cookies</h2>
      <p>
        Usamos armazenamento local apenas para manter você logado e lembrar preferências. Não usamos cookies de
        rastreamento publicitário.
      </p>
      <h2>8. Contato</h2>
      <p>Para exercer seus direitos ou tirar dúvidas, use o suporte dentro do aplicativo.</p>
    </LegalShell>
  );
}
