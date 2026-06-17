## Visão geral

Fantasy game de F1 (temporada 2026) com seleção livre por GP, sistema de budget dinâmico, ligas públicas/privadas, amizades, piloto reserva, scoring complexo (corrida, quali, sprint, volta rápida, pole, DNF, ultrapassagens, batidas, pitstops da equipe) e painel admin completo. Tudo rodando em cima do **Supabase** (auth + DB + edge functions) com sincronização automática via **OpenF1 API**.

> Nota sobre Supabase: na Lovable, o Supabase é integrado via "Lovable Cloud" — é literalmente o mesmo Supabase (mesmo dashboard, mesmas tabelas, mesmas edge functions, mesmo auth), só sem precisar criar conta externa. Vou ativá-lo. Você terá acesso total ao dashboard Supabase normalmente.

## Identidade visual

- Logo anexada usada como logo, favicon, OG image
- Paleta: preto carbono (#0A0A0B), vermelho F1 (#E10600), prata cromada, acentos brancos
- Tipografia: Titillium Web (oficial F1) + Inter para corpo
- Tema escuro racing, com detalhes metálicos e linhas de pista

## Estrutura de dados (Supabase)

**Auth & social**
- `profiles` — id (auth.users), handle (@único, editável), display_name, avatar, budget_current, budget_initial, created_at
- `friendships` — requester_id, addressee_id, status (pending/accepted)
- `user_roles` + enum `app_role` (admin/user) + `has_role()` security definer

**F1 dados (espelho da OpenF1)**
- `seasons` — year, active
- `gps` — season_id, round, name, country, circuit, start_date, end_date, status (upcoming/active/finished), lock_at (início do primeiro treino), openf1_meeting_key
- `sessions` — gp_id, kind (fp1/fp2/fp3/quali/sprint_quali/sprint/race), date, openf1_session_key
- `drivers` — openf1_driver_number, full_name, team_id, headshot_url, country, price_current, price_delta_last
- `teams` — name, color, logo, price_current, price_delta_last
- `race_results` — session_id, driver_id, position, grid, status (finished/dnf/dsq), fastest_lap, overtakes, crashes, points_awarded (json detalhado)
- `pitstops` — session_id, team_id, driver_id, duration_s, lap

**Ligas & picks**
- `leagues` — name, slug, owner_id, visibility (public/private), invite_code, max_members, created_at
- `league_members` — league_id, user_id, joined_at, total_points
- `gp_picks` — user_id, league_id, gp_id, driver1_id, driver2_id, driver3_id, reserve_driver_id, team_id, locked_at, total_points, breakdown (json)
- `pricing_history` — entity_type (driver/team), entity_id, gp_id, old_price, new_price

**Admin**
- `scoring_config` — chave/valor JSON editável (pontos por posição, pole, FL, DNF, overtake, crash, pit ranking)
- `sync_jobs` — tipo, status, log, started_at, finished_at
- `audit_log` — admin_id, action, payload

RLS rigoroso em todas as tabelas; `user_roles` separada; grants para `authenticated`/`anon` conforme política.

## Regras de jogo

**Budget**
- Cada conta começa com **$100M**
- Cada pick por GP deve ter: soma(price dos 3 pilotos) + price(equipe) ≤ budget_current
- Reserva: preço **menor que o piloto mais barato escolhido** e **não conta no budget**
- Após cada GP, recalcular preços por desempenho (delta baseado em pontos vs média)
- Fim de temporada: budget reseta para $100M, mas **preços persistem** atualizados

**Janela de seleção**
- Pick liberado assim que GP fica "upcoming"
- Lock automático no `lock_at` (início do FP1)
- Alterações livres até o lock

**Scoring (editável no admin via `scoring_config`)**
Padrão inicial:
- Posição final: 25/18/15/12/10/8/6/4/2/1 (top10), depois 0
- Pole: +10
- Volta mais rápida: +5
- DNF: −15
- Batida confirmada: −10
- Overtake líquido: +1 cada
- Sprint: metade dos pontos de corrida
- Quali: posição quali ×0.5

**Reserva**
- Ativa apenas se piloto titular tem status `dnf` na corrida (não no quali/treino)
- Se 2+ titulares DNF, só 1 reserva é usado (o reserva substitui o "primeiro DNF" cronológico)
- Se ambos saírem e só houver 1 reserva: 1 substituído, outro fica zerado

**Pontuação de equipe (pitstops)**
- Ranking global de TODOS os pitstops da temporada (cumulativo, todas as corridas)
- Para cada pit, posição no ranking determina pontos: top 10% → +10, top 25% → +5, mediana → 0, bottom 25% → −5, bottom 10% → −10
- Equipe ganha soma de todos seus pits no GP corrente
- Repetições contam (5 pits da mesma equipe = 5 contribuições)

## Páginas

**Públicas**
- `/` — landing com logo, CTA, próximos GPs, top ligas públicas
- `/auth` — login/cadastro (email+senha, escolha de @handle)
- `/leagues/browse` — busca de ligas públicas

**Autenticadas (`_authenticated/`)**
- `/dashboard` — resumo: budget, próximo GP, picks atuais, posição nas ligas
- `/gp/$round` — detalhes do GP, lista de pilotos/equipes com preços, formulário de pick com validação de budget em tempo real
- `/leagues` — minhas ligas + criar (public/private, gera invite link)
- `/leagues/$slug` — leaderboard, picks dos membros (após lock), chat simples opcional
- `/join/$inviteCode` — entrar em liga privada
- `/friends` — pedidos pendentes, lista, buscar por @handle
- `/profile` — editar @handle, avatar, ver histórico

**Admin (`/admin`, gate por `has_role('admin')`)**
- Dashboard: status sync, próximo GP, jobs recentes
- Gestão de temporada/GPs/sessions (criar, editar, forçar status)
- Drivers/Teams: editar preço manualmente, ver histórico
- Scoring config: editor JSON com validação
- Sync OpenF1: botão "sync agora" + cron automático
- Recalcular pontos de um GP
- Usuários: listar, banir, promover a admin
- Audit log

## Integração OpenF1

- **Edge Function `openf1-sync`** (Supabase) — chamada por cron (a cada 5 min durante GP ativo, a cada hora fora) e botão admin
- Endpoints usados: `/meetings`, `/sessions`, `/drivers`, `/position`, `/pit`, `/laps`, `/race_control`
- Após cada session terminar: popular `race_results`, `pitstops`, calcular `gp_picks.total_points`, recalcular preços, atualizar `league_members.total_points`
- Detecção de DNF: `race_control` events + ausência nas últimas voltas
- Detecção de overtakes: diff de `position` entre voltas consecutivas (ganhos líquidos)
- Detecção de crash: `race_control` flag `INCIDENT`/`CRASH` envolvendo o driver

## Credenciais iniciais

Seed: criar usuário `thony.ferreira.az@gmail.com` / `AlgumaSenha12345` com role `admin` E profile de jogador normal (@thony). Login único serve para `/admin` e jogo.

## Detalhes técnicos

- TanStack Start + TanStack Query (já no template)
- Supabase via integração Lovable (mesmo Supabase de sempre, com dashboard)
- `createServerFn` para todas operações sensíveis (pick com validação de budget, criar liga, aceitar amizade, sync)
- Edge Function Supabase apenas para o cron OpenF1 (precisa rodar fora de request HTTP do usuário)
- RLS: picks visíveis só após `lock_at`; perfis públicos por handle; ligas privadas exigem membership
- Realtime opcional no leaderboard durante corrida
- Toda lógica de budget/scoring no servidor (nunca confiar no cliente)

## Entrega

Vou construir tudo em uma sequência: ativar Supabase → schema completo + RLS + seed admin → auth + perfis + amizades → drivers/teams/gps + sync OpenF1 → ligas → picks com validação → scoring engine → painel admin → polish visual com logo.

Como é um escopo grande, vou entregar funcional em múltiplos turnos dentro deste mesmo build, sem "será feito" — cada peça que eu fizer vai estar rodando. Quando aprovar este plano, começo imediatamente pela base (Supabase + schema + auth + admin gate), que destrava todo o resto.
