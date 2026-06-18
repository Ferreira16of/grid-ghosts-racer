# F1 Fantasy Draft League — Plano de Build

Tudo rodando via **Supabase externo** (projeto `dnrspalsqemdycqfenvs`) que você criou. Chaves REST já configuradas. A senha do banco vai ser usada uma única vez: você cola o SQL de schema no SQL Editor do Supabase. Daí pra frente, tudo é API.

## O que vai ser entregue

### 1. Login unificado (user + admin)
- Email `thony.ferreira.az@gmail.com` + senha `AlgumaSenha12345`
- Mesmo login funciona em `/dashboard` (jogador) **e em `/admin`** (admin)
- Role `admin` atribuída via tabela `user_roles` (não no profile, sem privilege escalation)
- Função `has_role()` SECURITY DEFINER pra checagens em RLS

### 2. Schema do banco (Postgres / Supabase)
```text
profiles              perfil + handle (@thony) + budget_current/initial ($100M)
user_roles            (user_id, role: 'admin'|'user') — separada do profile
friendships           pedidos e aceitação de amizade
seasons               temporadas F1
gps                   GPs (round, nome, circuito, datas)
sessions              sessões de cada GP (FP1/2/3, Quali, Sprint, Race)
teams                 escuderias
drivers              pilotos + preço atual + team_id
race_results          resultado por sessão (posição, pontos calculados, DNF, voltas rápidas, ultrapassagens)
pitstops              pitstops por equipe/sessão (tempo + ranking)
leagues              ligas (pública/privada, invite_code, owner)
league_members        membros + pontos totais
gp_picks              picks por (user, league, gp): 3 pilotos + reserva + team
pricing_history       histórico de preços por GP
scoring_config        configuração editável de pontos (admin)
sync_jobs             histórico de sync com OpenF1
audit_log             log de ações de admin
```

Tudo com **RLS** ativo. Picks: só dono lê/edita antes da quali, todos da liga leem depois. Profiles públicos pra leaderboards. user_roles auth-only com `has_role()`.

### 3. Regras do jogo (implementadas server-side)
- **Budget**: $100M por conta
- **3 pilotos + 1 reserva + 1 equipe** por GP
- **Reserva** precisa ser mais barato que o mais barato dos 3 escolhidos, **não conta no budget**
- **Preços recalculados** após cada GP (algoritmo: variação baseada em performance vs preço)
- **Pitstop ranking da equipe** (cumulativo todas as sessões):
  - top 10% → +10 pts
  - 10–25% → +5
  - 25–75% → 0
  - 75–90% → -5
  - bottom 10% → -10
- **Picks travam** quando a Quali do GP começa
- **Substituição automática**: se piloto picado tem DNS, o reserva entra

### 4. Pontuação (configurável no admin)
Categorias com pesos default editáveis:
- Corrida (1º=25, 2º=18, … 10º=1)
- Quali (pole=10, top10 decrescente)
- Sprint (1º=8, … 8º=1)
- Volta rápida (+5 se top10)
- Pole position (+10)
- DNF (-15)
- Crash/colisão causada (-10)
- Ultrapassagens limpas (+1 cada)
- Penalidades (-5 cada)

### 5. Sync OpenF1 (sem edge function — usa server function + cron externo)
- `createServerFn` `syncOpenF1` que puxa: `/meetings`, `/sessions`, `/drivers`, `/position`, `/pit`, `/laps`, `/race_control`
- Detecta DNFs, ultrapassagens, batidas via race_control messages
- Endpoint público `/api/public/cron/sync-openf1` (verifica token compartilhado) — você pluga em qualquer cron grátis (cron-job.org, GitHub Actions)
- Admin pode disparar sync manual no painel

### 6. Páginas
```text
/                           Landing + CTA
/auth                       Login/cadastro
/dashboard                  Visão geral: próximo GP, meu time, pontos, posição
/gp/$round                  GP atual: monta time (3+reserva+equipe), trava na quali
/leagues                    Minhas ligas
/leagues/browse             Ligas públicas
/leagues/$slug              Liga: leaderboard, picks dos amigos (após quali)
/leagues/create             Criar liga (pública/privada + invite code)
/join/$inviteCode           Entrar via convite
/friends                    Amigos + busca por @handle
/profile                    Perfil + estatísticas
/admin                      Gated por has_role('admin')
  /admin/seasons              CRUD temporadas + GPs
  /admin/drivers              CRUD pilotos + preços
  /admin/teams                CRUD equipes
  /admin/scoring              Editar config de pontuação
  /admin/sync                 Disparar sync OpenF1 + ver logs
  /admin/users                Listar usuários, atribuir role admin
  /admin/leagues              Listar/moderar todas as ligas
  /admin/audit                Ver audit log
```

### 7. Identidade visual
- Logo F1 Draft League (já no projeto)
- Tema escuro: preto carbono `#0A0A0B`, vermelho F1 `#E10600`, prata
- Fontes: Titillium Web (display, identidade F1) + Inter (texto)
- Layout racing: cards de pilotos com cores das equipes, badges de status, animações sutis

### 8. Stack técnica
- TanStack Start (já configurado)
- `@supabase/supabase-js` com URL/anon hardcoded no client (públicos, sem problema) + service_role server-only via `process.env.EXT_SB_SERVICE_ROLE_KEY`
- TanStack Query pra cache
- Server functions pra: validação de picks, cálculo de scoring, sync OpenF1, ações de admin
- Sem edge functions (não precisamos; server fn do TanStack faz o mesmo papel)

## Detalhes técnicos (pra quem se importa)

### Como tudo conversa com o Supabase externo
- **Browser**: `createClient(EXT_SB_URL, EXT_SB_ANON_KEY)` com session persistente — auth + leitura via RLS como usuário logado
- **Server functions**: `createClient(process.env.EXT_SB_URL, process.env.EXT_SB_SERVICE_ROLE_KEY)` só pra operações privilegiadas (sync, admin); pra ações do usuário, usa o token JWT do request
- **Sem Lovable Cloud**: o template tem clients gerados pro Lovable Cloud; vou criar `src/lib/sb.ts` separado pra apontar pro seu projeto

### Migration única
Vou gerar `MIGRATION.sql` com tudo (enums, tables, GRANTS, RLS, policies, triggers, funções, seed admin). Você cola no SQL Editor do Supabase 1 vez. Daí pra frente nada toca o schema (mudanças futuras = novos SQLs também por SQL Editor, ou você me dá a senha do banco quando quiser).

### Seed do admin
A migration termina criando você:
```sql
-- insere via auth.users() admin API simulada com função auxiliar,
-- OU eu rodo via service_role API depois (mais seguro)
```
Provavelmente vou criar via service_role API após o schema rodar.

## Ordem de execução

1. **Setup base** — `src/lib/sb.ts` (clients), tema, logo, fontes, landing
2. **Gerar MIGRATION.sql** — você cola no SQL Editor → confirma "rodou"
3. **Seed admin** — server function que cria seu usuário + role
4. **Auth** — `/auth` + `_authenticated` gate
5. **F1 data + admin CRUD** — seasons, GPs, drivers, teams, scoring config
6. **Ligas + picks + validação budget/reserva**
7. **Sync OpenF1** + scoring engine
8. **Páginas de jogador** — dashboard, gp, leagues, friends
9. **Painel admin completo**
10. **Polish visual**

Provavelmente vai precisar de várias mensagens pra completar tudo. Cada etapa entrega algo funcional e testável.

## Confirmação

Confirma e eu já começo pelo passo 1 e 2 (entrego o `MIGRATION.sql` na mesma mensagem). Se quiser ajustar qualquer regra (pontuação, budget, reserva, etc.) avisa agora.
