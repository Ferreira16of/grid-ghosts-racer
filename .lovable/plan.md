## Escopo grande — vou entregar em blocos priorizados

Você pediu MUITAS coisas de uma vez. Para não quebrar o app, vou dividir em 4 blocos e executar em sequência nas próximas mensagens. Confirme a ordem e eu já toco o bloco 1.

### Bloco 1 — Correções críticas + Roster 2026 real (esta mensagem, se você aprovar)
- Corrigir bug em runtime `Response with null body status cannot have body` no proxy `/sb` (afeta preflight/redirects).
- Substituir seed de pilotos/equipes por elenco 2026 real que você mandou (22 pilotos, 11 equipes: McLaren, Red Bull, Mercedes, Ferrari, Aston Martin, Alpine, Williams, Racing Bulls, Haas, Audi, Cadillac) com cores oficiais, `headshot_url`, número, ABV.
- Adicionar coluna `headshot_url` em `drivers` e renderizar foto no Team Builder, Dashboard, cards de piloto.
- Adicionar **edit inline completo** em `/admin/drivers` e `/admin/teams` (modal com todos os campos, não só preço).

### Bloco 2 — Integração OpenF1 (sync automático)
- Novo módulo `src/lib/openf1.functions.ts` com server functions `admin`-guarded:
  - `syncDriversFromOpenF1(session_key)` — importa/atualiza roster.
  - `syncGpsFromOpenF1(year)` — importa calendário via `/meetings`.
  - `syncSessionResults(session_key)` — importa `/session_result` (posições finais), `/starting_grid`, `/pit`, `/laps` (volta mais rápida).
  - `computeAndApplyPoints(gp_id)` — pega resultado sincronizado + `scoring_rules` JSON e distribui pontos em `driver_results`, `team_results`, e `user_gp_scores`.
- Botão em `/admin/gps` para cada GP: **Sincronizar sessão** (quali / sprint / race) e **Aplicar pontos automaticamente**.
- Botão em `/admin/audit` para **sincronizar tudo da temporada**.

### Bloco 3 — Preços dinâmicos + fechamento de mercado
- Server function `recomputeDriverPrices()` — recalcula preço baseado em pontos dos últimos 3 GPs (fórmula: `base + performance_bonus`).
- `scheduled_market_close(gp_id)` — trava escalações quando `qualifying_start_at` chega (checked ao entrar em `/gp/$round`, já lockado no backend via RLS + coluna `is_locked`).
- Página `/admin/scoring` ganha "Gerar preços agora" e "Fechar mercado agora".

### Bloco 4 — Fantasy features faltando
- **Perfil de piloto** `/driver/$id`: últimos 5 GPs, gráfico de preço, breakdown de pontos, % de escalação global.
- **Amizades**: página `/friends` (buscar por username, enviar/aceitar pedido) + tabela `friendships` já existe.
- **Chat/comentários por liga** (opcional se der tempo).
- **Notificações**: badge no header quando pedido de amizade / mercado abrindo.
- **Netlify config final** revisado (já existe `netlify.toml`, revisar redirects SPA + env vars).

### Decisões técnicas
- OpenF1 API é pública, sem key. Chamadas via server function (evita CORS e permite cache).
- Preços recalculados via SQL RPC para ser atômico.
- Sync usa `upsert` por `driver_number + season_id` (idempotente).

### Perguntas antes de começar
1. Confirmo ordem 1 → 2 → 3 → 4? Ou você quer priorizar OpenF1 (bloco 2) primeiro?
2. Cadillac ainda não corre em 2026 oficialmente na F1 — o payload que você mandou tem Perez e Bottas na Cadillac. Uso como está (fantasy sem restrição)?
3. Fórmula de preço dinâmico: `novo_preço = preço_base * (1 + pontos_últimos_3gps / 300)`, min $4M, max $35M — ok ou você tem outra?