-- ==========================================================================
-- MIGRATION V4 — histórico de pontuação de equipes por GP + grants/policies
-- Rode no SQL Editor do Supabase. Idempotente.
-- ===========================================================================

create table if not exists public.team_results (
  id uuid primary key default gen_random_uuid(),
  gp_id uuid not null references public.gps(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  pit_rank_points integer not null default 0,
  best_pit_ms integer,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (gp_id, team_id)
);

grant select on public.team_results to anon, authenticated;
grant all on public.team_results to service_role;

alter table public.team_results enable row level security;

drop policy if exists "team_results_public_read" on public.team_results;
create policy "team_results_public_read" on public.team_results for select using (true);

drop policy if exists "team_results_admin" on public.team_results;
create policy "team_results_admin" on public.team_results for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop trigger if exists tg_team_results_updated on public.team_results;
create trigger tg_team_results_updated before update on public.team_results
  for each row execute function public.tg_set_updated_at();

do $$ begin
  alter publication supabase_realtime add table public.team_results;
exception when duplicate_object then null;
         when others then null;
end $$;

alter table public.team_results replica identity full;

-- Garante que o service_role tenha todos os privilégios usados pelo sync.
grant all on public.race_results, public.pitstops, public.pricing_history, public.gp_picks,
  public.drivers, public.teams, public.profiles, public.league_members, public.sessions,
  public.gps, public.sync_jobs, public.audit_log to service_role;
