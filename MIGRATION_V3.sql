-- ============================================================================
-- MIGRATION V3 — permite que admins gravem em sync_jobs / audit_log
-- Rode este SQL no Supabase SQL Editor uma única vez.
-- ============================================================================

-- Grants faltando pra INSERT/UPDATE
grant insert, update on public.sync_jobs to authenticated;
grant insert on public.audit_log to authenticated;

-- Policies de escrita (só admin)
drop policy if exists "sync_admin_insert" on public.sync_jobs;
drop policy if exists "sync_admin_update" on public.sync_jobs;
create policy "sync_admin_insert" on public.sync_jobs for insert to authenticated
  with check (public.is_admin());
create policy "sync_admin_update" on public.sync_jobs for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "audit_admin_insert" on public.audit_log;
create policy "audit_admin_insert" on public.audit_log for insert to authenticated
  with check (public.is_admin());
