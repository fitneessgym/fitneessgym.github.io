-- FITNESS GYM employee permissions migration
-- Run this once in Supabase SQL Editor on an existing project.

alter table public.admin_users add column if not exists permissions jsonb not null default jsonb_build_object(
  'dashboard',true,'customers',true,'payments',true,'invoices',true,'debts',true,'workouts',true,'nutrition',true,'products',true,'site',false,'employees',false
);
alter table public.admin_users add column if not exists is_active boolean not null default true;

-- Admins can manage the staff directory; staff can read only their own row unless granted by the policy below.
drop policy if exists "admins can view own admin record" on public.admin_users;
drop policy if exists "staff can view admin directory" on public.admin_users;
drop policy if exists "admins can manage admin directory" on public.admin_users;
create policy "staff can view admin directory" on public.admin_users for select to authenticated
using (
  (select auth.uid()) = user_id
  or exists (select 1 from public.admin_users a where a.user_id=(select auth.uid()) and a.is_active and a.role='admin')
);
create policy "admins can manage admin directory" on public.admin_users for all to authenticated
using (exists (select 1 from public.admin_users a where a.user_id=(select auth.uid()) and a.is_active and a.role='admin'))
with check (exists (select 1 from public.admin_users a where a.user_id=(select auth.uid()) and a.is_active and a.role='admin'));

-- Permission helper for future RLS policies and server-side checks.
create or replace function public.has_fitness_permission(p_permission text)
returns boolean language sql stable security definer set search_path=public
as $$
  select exists(
    select 1 from public.admin_users a
    where a.user_id=(select auth.uid()) and a.is_active
      and (a.role='admin' or coalesce((a.permissions->>p_permission)::boolean,false))
  );
$$;
revoke all on function public.has_fitness_permission(text) from public;
grant execute on function public.has_fitness_permission(text) to authenticated;
