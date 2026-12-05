-- Admin-only role management.
-- profiles intentionally has no UPDATE policy, so role changes go through
-- this security-definer function instead of a direct table update.

create or replace function public.set_user_role(target_id uuid, new_role text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if new_role not in ('user', 'moderator', 'admin') then
    raise exception 'invalid role';
  end if;

  if not exists (
    select 1
    from public.profiles
    where id = auth.uid() and role = 'admin'
  ) then
    raise exception 'admin role required';
  end if;

  if target_id = auth.uid() then
    raise exception 'cannot change your own role';
  end if;

  update public.profiles set role = new_role where id = target_id;
end $$;

revoke all on function public.set_user_role(uuid, text) from public, anon;
grant execute on function public.set_user_role(uuid, text) to authenticated;
