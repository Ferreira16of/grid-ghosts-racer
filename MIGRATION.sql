-- ============================================================================
-- F1 DRAFT LEAGUE — Migration completa
-- Cole tudo no SQL Editor do Supabase e clique Run.
-- Idempotente: pode rodar de novo sem quebrar.
-- ============================================================================

-- ---------- EXTENSIONS ------------------------------------------------------
create extension if not exists "pgcrypto";

-- ---------- ENUMS -----------------------------------------------------------
do $$ begin
  create type public.app_role as enum ('admin', 'moderator', 'user');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.session_kind as enum ('fp1','fp2','fp3','quali','sprint_quali','sprint','race');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.friendship_status as enum ('pending','accepted','blocked');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.league_kind as enum ('public','private');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.sync_status as enum ('running','success','error');
exception when duplicate_object then null; end $$;

-- ---------- HELPER: updated_at trigger -------------------------------------
create or replace function public.tg_set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ============================================================================
-- 1. PROFILES
-- ============================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  handle text unique not null,
  display_name text,
  avatar_url text,
  budget_initial integer not null default 100000000,    -- $100M em centavos? não — em "unidades" (100M)
  budget_current integer not null default 100000000,
  total_points integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint handle_format check (handle ~ '^[a-z0-9_]{3,24}$')
);

grant select on public.profiles to anon, authenticated;
grant insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;

alter table public.profiles enable row level security;

drop policy if exists "profiles_public_read" on public.profiles;
create policy "profiles_public_read" on public.profiles for select using (true);

drop policy if exists "profiles_self_update" on public.profiles;
create policy "profiles_self_update" on public.profiles for update
  using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "profiles_self_insert" on public.profiles;
create policy "profiles_self_insert" on public.profiles for insert
  with check (auth.uid() = id);

drop trigger if exists tg_profiles_updated on public.profiles;
create trigger tg_profiles_updated before update on public.profiles
  for each row execute function public.tg_set_updated_at();

-- ============================================================================
-- 2. USER ROLES (separada do profile — anti privilege escalation)
-- ============================================================================
create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;

alter table public.user_roles enable row level security;

drop policy if exists "user_roles_self_read" on public.user_roles;
create policy "user_roles_self_read" on public.user_roles for select
  to authenticated using (user_id = auth.uid());

-- Security-definer helper (não recursivo em RLS)
create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select public.has_role(auth.uid(), 'admin') $$;

drop policy if exists "user_roles_admin_all" on public.user_roles;
create policy "user_roles_admin_all" on public.user_roles for all
  to authenticated using (public.is_admin()) with check (public.is_admin());

-- ============================================================================
-- 3. AUTO-PROFILE ON SIGNUP
-- ============================================================================
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public, auth
as $$
declare
  base_handle text;
  final_handle text;
  i int := 0;
begin
  base_handle := lower(regexp_replace(coalesce(new.raw_user_meta_data->>'handle',
                                               split_part(new.email,'@',1)),
                                      '[^a-z0-9_]', '', 'g'));
  if length(base_handle) < 3 then base_handle := 'racer' || substr(new.id::text,1,6); end if;
  if length(base_handle) > 20 then base_handle := substr(base_handle,1,20); end if;
  final_handle := base_handle;
  while exists (select 1 from public.profiles where handle = final_handle) loop
    i := i + 1;
    final_handle := base_handle || i::text;
  end loop;
  insert into public.profiles (id, handle, display_name)
  values (new.id, final_handle, coalesce(new.raw_user_meta_data->>'display_name', final_handle))
  on conflict (id) do nothing;
  insert into public.user_roles (user_id, role) values (new.id, 'user')
  on conflict do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- 4. FRIENDSHIPS
-- ============================================================================
create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  addressee_id uuid not null references auth.users(id) on delete cascade,
  status public.friendship_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);

grant select, insert, update, delete on public.friendships to authenticated;
grant all on public.friendships to service_role;

alter table public.friendships enable row level security;

drop policy if exists "friendships_read_mine" on public.friendships;
create policy "friendships_read_mine" on public.friendships for select
  to authenticated using (auth.uid() in (requester_id, addressee_id));

drop policy if exists "friendships_insert_as_requester" on public.friendships;
create policy "friendships_insert_as_requester" on public.friendships for insert
  to authenticated with check (auth.uid() = requester_id);

drop policy if exists "friendships_update_mine" on public.friendships;
create policy "friendships_update_mine" on public.friendships for update
  to authenticated using (auth.uid() in (requester_id, addressee_id));

drop policy if exists "friendships_delete_mine" on public.friendships;
create policy "friendships_delete_mine" on public.friendships for delete
  to authenticated using (auth.uid() in (requester_id, addressee_id));

drop trigger if exists tg_friendships_updated on public.friendships;
create trigger tg_friendships_updated before update on public.friendships
  for each row execute function public.tg_set_updated_at();

-- ============================================================================
-- 5. F1 STATIC DATA
-- ============================================================================
create table if not exists public.seasons (
  id integer primary key,            -- ex: 2026
  name text not null,
  is_current boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  season_id integer not null references public.seasons(id) on delete cascade,
  name text not null,
  short_code text not null,          -- "RBR", "MCL", "FER"
  color_hex text not null default '#888888',
  price integer not null default 5000000,  -- $5M default
  total_points integer not null default 0,
  unique (season_id, short_code)
);

create table if not exists public.drivers (
  id uuid primary key default gen_random_uuid(),
  season_id integer not null references public.seasons(id) on delete cascade,
  team_id uuid references public.teams(id) on delete set null,
  number integer not null,
  first_name text not null,
  last_name text not null,
  short_code text not null,          -- "VER", "NOR"
  country text,
  headshot_url text,
  price integer not null default 5000000,
  total_points integer not null default 0,
  openf1_driver_number integer,
  unique (season_id, number)
);

create table if not exists public.gps (
  id uuid primary key default gen_random_uuid(),
  season_id integer not null references public.seasons(id) on delete cascade,
  round integer not null,
  name text not null,                -- "Bahrain Grand Prix"
  short_name text not null,          -- "Bahrain"
  circuit_name text,
  country text,
  starts_at timestamptz,
  race_at timestamptz,
  picks_lock_at timestamptz,         -- = quali start
  openf1_meeting_key integer,
  unique (season_id, round)
);

create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  gp_id uuid not null references public.gps(id) on delete cascade,
  kind public.session_kind not null,
  starts_at timestamptz,
  ends_at timestamptz,
  openf1_session_key integer,
  unique (gp_id, kind)
);

-- Grants F1 static data: public read
grant select on public.seasons, public.teams, public.drivers, public.gps, public.sessions to anon, authenticated;
grant all on public.seasons, public.teams, public.drivers, public.gps, public.sessions to service_role;

alter table public.seasons  enable row level security;
alter table public.teams    enable row level security;
alter table public.drivers  enable row level security;
alter table public.gps      enable row level security;
alter table public.sessions enable row level security;

-- Public read policies
do $$ begin
  drop policy if exists "seasons_public_read"  on public.seasons;
  drop policy if exists "teams_public_read"    on public.teams;
  drop policy if exists "drivers_public_read"  on public.drivers;
  drop policy if exists "gps_public_read"      on public.gps;
  drop policy if exists "sessions_public_read" on public.sessions;
end $$;
create policy "seasons_public_read"  on public.seasons  for select using (true);
create policy "teams_public_read"    on public.teams    for select using (true);
create policy "drivers_public_read"  on public.drivers  for select using (true);
create policy "gps_public_read"      on public.gps      for select using (true);
create policy "sessions_public_read" on public.sessions for select using (true);

-- Admin write
do $$ begin
  drop policy if exists "seasons_admin"  on public.seasons;
  drop policy if exists "teams_admin"    on public.teams;
  drop policy if exists "drivers_admin"  on public.drivers;
  drop policy if exists "gps_admin"      on public.gps;
  drop policy if exists "sessions_admin" on public.sessions;
end $$;
create policy "seasons_admin"  on public.seasons  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "teams_admin"    on public.teams    for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "drivers_admin"  on public.drivers  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "gps_admin"      on public.gps      for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "sessions_admin" on public.sessions for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ============================================================================
-- 6. RESULTS / PITSTOPS
-- ============================================================================
create table if not exists public.race_results (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  driver_id uuid not null references public.drivers(id) on delete cascade,
  position integer,
  grid_position integer,
  laps_completed integer default 0,
  status text,                       -- "Finished", "DNF", "DSQ", "DNS"
  is_dnf boolean default false,
  is_fastest_lap boolean default false,
  is_pole boolean default false,
  overtakes integer default 0,
  crashes_caused integer default 0,
  penalties integer default 0,
  points_awarded integer not null default 0,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (session_id, driver_id)
);

create table if not exists public.pitstops (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  driver_id uuid references public.drivers(id) on delete set null,
  duration_ms integer not null,
  lap_number integer,
  openf1_pit_key text,
  created_at timestamptz not null default now()
);

grant select on public.race_results, public.pitstops to anon, authenticated;
grant all on public.race_results, public.pitstops to service_role;

alter table public.race_results enable row level security;
alter table public.pitstops     enable row level security;

drop policy if exists "race_results_public_read" on public.race_results;
drop policy if exists "pitstops_public_read"     on public.pitstops;
create policy "race_results_public_read" on public.race_results for select using (true);
create policy "pitstops_public_read"     on public.pitstops     for select using (true);

drop policy if exists "race_results_admin" on public.race_results;
drop policy if exists "pitstops_admin"     on public.pitstops;
create policy "race_results_admin" on public.race_results for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "pitstops_admin"     on public.pitstops     for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop trigger if exists tg_results_updated on public.race_results;
create trigger tg_results_updated before update on public.race_results
  for each row execute function public.tg_set_updated_at();

-- ============================================================================
-- 7. PRICING HISTORY
-- ============================================================================
create table if not exists public.pricing_history (
  id uuid primary key default gen_random_uuid(),
  gp_id uuid not null references public.gps(id) on delete cascade,
  driver_id uuid references public.drivers(id) on delete cascade,
  team_id uuid references public.teams(id) on delete cascade,
  price integer not null,
  created_at timestamptz not null default now(),
  check ((driver_id is not null) <> (team_id is not null))
);

grant select on public.pricing_history to anon, authenticated;
grant all on public.pricing_history to service_role;
alter table public.pricing_history enable row level security;

drop policy if exists "pricing_public_read" on public.pricing_history;
drop policy if exists "pricing_admin"       on public.pricing_history;
create policy "pricing_public_read" on public.pricing_history for select using (true);
create policy "pricing_admin"       on public.pricing_history for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ============================================================================
-- 8. LEAGUES
-- ============================================================================
create table if not exists public.leagues (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  slug text unique not null,
  kind public.league_kind not null default 'private',
  invite_code text unique,
  description text,
  season_id integer not null references public.seasons(id),
  max_members integer default 50,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint slug_format check (slug ~ '^[a-z0-9-]{3,40}$')
);

create table if not exists public.league_members (
  league_id uuid not null references public.leagues(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  total_points integer not null default 0,
  primary key (league_id, user_id)
);

grant select on public.leagues to anon, authenticated;
grant insert, update, delete on public.leagues to authenticated;
grant all on public.leagues to service_role;
grant select, insert, delete on public.league_members to authenticated;
grant all on public.league_members to service_role;

alter table public.leagues         enable row level security;
alter table public.league_members  enable row level security;

drop policy if exists "leagues_public_read"      on public.leagues;
drop policy if exists "leagues_owner_modify"     on public.leagues;
drop policy if exists "leagues_owner_delete"     on public.leagues;
drop policy if exists "leagues_authed_create"    on public.leagues;
drop policy if exists "leagues_admin_all"        on public.leagues;
create policy "leagues_public_read" on public.leagues for select using (true);
create policy "leagues_authed_create" on public.leagues for insert to authenticated
  with check (auth.uid() = owner_id);
create policy "leagues_owner_modify" on public.leagues for update to authenticated
  using (auth.uid() = owner_id or public.is_admin())
  with check (auth.uid() = owner_id or public.is_admin());
create policy "leagues_owner_delete" on public.leagues for delete to authenticated
  using (auth.uid() = owner_id or public.is_admin());

drop policy if exists "league_members_read"   on public.league_members;
drop policy if exists "league_members_join"   on public.league_members;
drop policy if exists "league_members_leave"  on public.league_members;
create policy "league_members_read" on public.league_members for select using (true);
create policy "league_members_join" on public.league_members for insert to authenticated
  with check (auth.uid() = user_id);
create policy "league_members_leave" on public.league_members for delete to authenticated
  using (auth.uid() = user_id or exists (
    select 1 from public.leagues l where l.id = league_id and l.owner_id = auth.uid()
  ) or public.is_admin());

drop trigger if exists tg_leagues_updated on public.leagues;
create trigger tg_leagues_updated before update on public.leagues
  for each row execute function public.tg_set_updated_at();

-- ============================================================================
-- 9. PICKS (3 pilotos + reserva + equipe por GP por liga)
-- ============================================================================
create table if not exists public.gp_picks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  league_id uuid not null references public.leagues(id) on delete cascade,
  gp_id uuid not null references public.gps(id) on delete cascade,
  driver1_id uuid not null references public.drivers(id),
  driver2_id uuid not null references public.drivers(id),
  driver3_id uuid not null references public.drivers(id),
  reserve_driver_id uuid not null references public.drivers(id),
  team_id uuid not null references public.teams(id),
  budget_used integer not null,
  total_points integer not null default 0,
  locked boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, league_id, gp_id),
  check (driver1_id <> driver2_id and driver2_id <> driver3_id and driver1_id <> driver3_id),
  check (reserve_driver_id not in (driver1_id, driver2_id, driver3_id))
);

grant select, insert, update, delete on public.gp_picks to authenticated;
grant all on public.gp_picks to service_role;
alter table public.gp_picks enable row level security;

-- Read: dono sempre, ou qualquer membro da liga após picks_lock_at, ou admin
drop policy if exists "picks_read" on public.gp_picks;
create policy "picks_read" on public.gp_picks for select to authenticated using (
  user_id = auth.uid()
  or public.is_admin()
  or exists (
    select 1
    from public.gps g
    join public.league_members lm on lm.league_id = gp_picks.league_id
    where g.id = gp_picks.gp_id
      and lm.user_id = auth.uid()
      and g.picks_lock_at is not null
      and now() >= g.picks_lock_at
  )
);

drop policy if exists "picks_write_own" on public.gp_picks;
create policy "picks_write_own" on public.gp_picks for insert to authenticated
  with check (user_id = auth.uid() and not locked);

drop policy if exists "picks_update_own" on public.gp_picks;
create policy "picks_update_own" on public.gp_picks for update to authenticated
  using (user_id = auth.uid() and not locked)
  with check (user_id = auth.uid());

drop policy if exists "picks_delete_own" on public.gp_picks;
create policy "picks_delete_own" on public.gp_picks for delete to authenticated
  using (user_id = auth.uid() and not locked);

drop policy if exists "picks_admin_all" on public.gp_picks;
create policy "picks_admin_all" on public.gp_picks for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop trigger if exists tg_picks_updated on public.gp_picks;
create trigger tg_picks_updated before update on public.gp_picks
  for each row execute function public.tg_set_updated_at();

-- ============================================================================
-- 10. SCORING CONFIG (editável pelo admin)
-- ============================================================================
create table if not exists public.scoring_config (
  id integer primary key default 1,
  config jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id),
  constraint single_row check (id = 1)
);

grant select on public.scoring_config to anon, authenticated;
grant all on public.scoring_config to service_role;
alter table public.scoring_config enable row level security;

drop policy if exists "scoring_public_read" on public.scoring_config;
drop policy if exists "scoring_admin_write" on public.scoring_config;
create policy "scoring_public_read" on public.scoring_config for select using (true);
create policy "scoring_admin_write" on public.scoring_config for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

insert into public.scoring_config (id, config) values (1, '{
  "race": {"1":25,"2":18,"3":15,"4":12,"5":10,"6":8,"7":6,"8":4,"9":2,"10":1},
  "quali": {"pole":10,"q3":5,"q2":2,"failed_q1":-2},
  "sprint": {"1":8,"2":7,"3":6,"4":5,"5":4,"6":3,"7":2,"8":1,"pole":3},
  "fastest_lap": 5,
  "fastest_lap_requires_top10": true,
  "dnf": -15,
  "crash_caused": -10,
  "penalty": -5,
  "black_flag": -25,
  "overtake": 1,
  "lap_led": 1,
  "team_pitstops": {"top10":10,"top25":5,"bottom25":-5,"bottom10":-10}
}'::jsonb)
on conflict (id) do nothing;

-- ============================================================================
-- 11. SYNC JOBS / AUDIT LOG
-- ============================================================================
create table if not exists public.sync_jobs (
  id uuid primary key default gen_random_uuid(),
  kind text not null,                -- "openf1_meetings", "openf1_session", etc
  status public.sync_status not null default 'running',
  payload jsonb default '{}'::jsonb,
  result jsonb default '{}'::jsonb,
  error text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  target_table text,
  target_id text,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

grant select on public.sync_jobs, public.audit_log to authenticated;
grant all on public.sync_jobs, public.audit_log to service_role;
alter table public.sync_jobs enable row level security;
alter table public.audit_log enable row level security;

drop policy if exists "sync_admin_read" on public.sync_jobs;
drop policy if exists "audit_admin_read" on public.audit_log;
create policy "sync_admin_read"  on public.sync_jobs for select to authenticated using (public.is_admin());
create policy "audit_admin_read" on public.audit_log for select to authenticated using (public.is_admin());

-- ============================================================================
-- 12. SEED inicial (temporada 2026)
-- ============================================================================
insert into public.seasons (id, name, is_current) values (2026, '2026 Formula 1 Season', true)
on conflict (id) do update set name = excluded.name;

-- Times 2026 (placeholder com cores)
insert into public.teams (season_id, name, short_code, color_hex, price) values
  (2026, 'Red Bull Racing', 'RBR', '#1E3A8A', 8000000),
  (2026, 'Ferrari',         'FER', '#DC2626', 7500000),
  (2026, 'McLaren',          'MCL', '#F97316', 7800000),
  (2026, 'Mercedes',         'MER', '#0EA5E9', 7000000),
  (2026, 'Aston Martin',     'AST', '#10B981', 5500000),
  (2026, 'Alpine',           'ALP', '#3B82F6', 4500000),
  (2026, 'Williams',         'WIL', '#1D4ED8', 4000000),
  (2026, 'RB',               'RB',  '#2563EB', 4200000),
  (2026, 'Kick Sauber',      'SAU', '#16A34A', 3500000),
  (2026, 'Haas',              'HAS', '#9CA3AF', 3500000)
on conflict (season_id, short_code) do update
  set name = excluded.name, color_hex = excluded.color_hex;

-- ============================================================================
-- FIM. Confirma "ok" pra eu seguir com o seed do admin via service role.
-- ============================================================================
