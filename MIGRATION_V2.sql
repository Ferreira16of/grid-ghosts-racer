-- ============================================================================
-- F1 DRAFT LEAGUE — Migration V2 (features desta rodada)
-- Cole no SQL Editor do Supabase. Idempotente.
-- ============================================================================

-- ---------- REALTIME PUBLICATIONS -------------------------------------------
do $$
declare t text;
begin
  for t in
    select unnest(array[
      'profiles','friendships','league_members','leagues','gp_picks',
      'drivers','teams','gps','sessions','race_results','pricing_history',
      'sync_jobs','audit_log','scoring_config'
    ])
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
             when others then null;
    end;
    begin
      execute format('alter table public.%I replica identity full', t);
    exception when others then null;
    end;
  end loop;
end $$;

-- ---------- LIGA OFICIAL: cria e auto-adiciona todos os usuários --------------
insert into public.leagues (id, owner_id, name, slug, kind, description, season_id, max_members)
select
  '00000000-0000-0000-0000-00000000f1df'::uuid,
  (select id from auth.users order by created_at limit 1),
  'Liga Oficial do F1 Draft',
  'oficial',
  'public',
  'Liga padrão — todos os usuários entram automaticamente.',
  2026,
  999999
where exists (select 1 from auth.users)
  and not exists (select 1 from public.leagues where slug = 'oficial')
on conflict (id) do nothing;

-- Auto-join: quando um profile é criado, entra na oficial
create or replace function public.auto_join_official_league()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.league_members (league_id, user_id)
  select id, new.id from public.leagues where slug = 'oficial'
  on conflict do nothing;
  return new;
end $$;

drop trigger if exists tg_auto_join_official on public.profiles;
create trigger tg_auto_join_official
  after insert on public.profiles
  for each row execute function public.auto_join_official_league();

-- Backfill: adiciona todos os usuários existentes na oficial
insert into public.league_members (league_id, user_id)
select l.id, p.id
from public.profiles p
cross join public.leagues l
where l.slug = 'oficial'
on conflict do nothing;

-- ---------- CHAT DE LIGA ----------------------------------------------------
create table if not exists public.league_messages (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (length(body) between 1 and 500),
  created_at timestamptz not null default now()
);

grant select, insert, delete on public.league_messages to authenticated;
grant all on public.league_messages to service_role;

alter table public.league_messages enable row level security;

drop policy if exists "lmsg_read_members" on public.league_messages;
create policy "lmsg_read_members" on public.league_messages for select to authenticated
using (
  exists (select 1 from public.league_members lm where lm.league_id = league_messages.league_id and lm.user_id = auth.uid())
  or public.is_admin()
);
drop policy if exists "lmsg_write_members" on public.league_messages;
create policy "lmsg_write_members" on public.league_messages for insert to authenticated
with check (
  user_id = auth.uid()
  and exists (select 1 from public.league_members lm where lm.league_id = league_messages.league_id and lm.user_id = auth.uid())
);
drop policy if exists "lmsg_delete_own_or_admin" on public.league_messages;
create policy "lmsg_delete_own_or_admin" on public.league_messages for delete to authenticated
using (user_id = auth.uid() or public.is_admin());

do $$ begin
  alter publication supabase_realtime add table public.league_messages;
exception when duplicate_object then null; end $$;
alter table public.league_messages replica identity full;

-- ---------- PRICE UPDATE + MARKET CLOSE (funções server-side) -----------------
-- Preço dinâmico: novo = clamp(preço_atual * (1 + (pts_ultimo_gp - media)/500), 4M, 35M)
-- Fecha o mercado do próximo GP travando picks e recalculando preços.

create or replace function public.recompute_driver_prices(_gp_id uuid)
returns void language plpgsql security definer set search_path = public
as $$
declare avg_pts numeric;
begin
  -- média de pontos ganhos naquele GP entre todos os pilotos
  select avg(points_awarded) into avg_pts
  from public.race_results rr
  join public.sessions s on s.id = rr.session_id
  where s.gp_id = _gp_id and s.kind = 'race';
  if avg_pts is null then avg_pts := 0; end if;

  with per_driver as (
    select rr.driver_id, sum(rr.points_awarded) as pts
    from public.race_results rr
    join public.sessions s on s.id = rr.session_id
    where s.gp_id = _gp_id and s.kind = 'race'
    group by rr.driver_id
  )
  update public.drivers d
  set price = greatest(4000000, least(35000000,
    round(d.price * (1 + (coalesce(pd.pts,0) - avg_pts) / 500.0))::int
  ))
  from per_driver pd
  where pd.driver_id = d.id;

  -- snapshot em pricing_history
  insert into public.pricing_history (gp_id, driver_id, price)
  select _gp_id, id, price from public.drivers where season_id = 2026;
end $$;

grant execute on function public.recompute_driver_prices(uuid) to authenticated;

-- Fecha mercado automaticamente para GPs cujo picks_lock_at já passou e ainda tem picks abertos
create or replace function public.auto_close_market()
returns void language plpgsql security definer set search_path = public
as $$
begin
  update public.gp_picks p
  set locked = true
  from public.gps g
  where g.id = p.gp_id
    and g.picks_lock_at is not null
    and now() >= g.picks_lock_at
    and p.locked = false;
end $$;

grant execute on function public.auto_close_market() to authenticated, anon;

-- pg_cron (se instalado)
do $$
begin
  perform 1 from pg_extension where extname = 'pg_cron';
  if found then
    perform cron.unschedule('f1dl-auto-close');
    perform cron.schedule('f1dl-auto-close', '*/5 * * * *', $c$select public.auto_close_market();$c$);
  end if;
exception when others then null;
end $$;

-- ============================================================================
-- FIM V2.
-- ============================================================================
