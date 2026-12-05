-- =====================================================================
-- MOVIE ORBIT - LEAN SCHEMA (coursework scope)
-- Save in the repo as supabase/schema.sql, then run the WHOLE file once in
-- Supabase Dashboard > SQL Editor.
-- WARNING: section 0 drops and recreates these tables (wipes their data).
-- =====================================================================

-- 0. RESET --------------------------------------------------------------
drop trigger if exists on_auth_user_created on auth.users;
drop table if exists public.room_votes, public.room_nominations, public.room_members,
  public.watch_rooms, public.reviews, public.watchlist_items, public.profiles cascade;

-- 1. TABLES -------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text,
  role text not null default 'user' check (role in ('user','moderator','admin')),
  plan text not null default 'free' check (plan in ('free','adfree')),
  created_at timestamptz not null default now()
);

-- watchlist + viewing records (a "watched" row with watched_at IS a viewing record)
create table public.watchlist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tmdb_id integer not null,
  title text not null,
  poster_path text,
  genres jsonb not null default '[]'::jsonb,   -- [{"id":18,"name":"Drama"}]
  runtime_minutes integer,
  status text not null default 'plan' check (status in ('plan','watching','watched')),
  notes text,
  watched_at timestamptz,                      -- set when status becomes 'watched'
  added_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, tmdb_id)
);

-- ratings + reviews (single source of truth for ratings)
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  author_name text,
  tmdb_id integer not null,
  title text,
  rating integer not null check (rating between 1 and 10),
  body text,
  is_hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, tmdb_id)
);

-- watch party
create table public.watch_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  host_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  status text not null default 'open' check (status in ('open','closed')),
  created_at timestamptz not null default now()
);

create table public.room_members (
  room_id uuid not null references public.watch_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text,
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table public.room_nominations (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.watch_rooms(id) on delete cascade,
  tmdb_id integer not null,
  title text not null,
  poster_path text,
  nominated_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (room_id, tmdb_id)
);

-- one vote per user per room; changing your vote = upsert
create table public.room_votes (
  room_id uuid not null references public.watch_rooms(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nomination_id uuid not null references public.room_nominations(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create index on public.watchlist_items (user_id, status);
create index on public.reviews (tmdb_id);

-- 2. FUNCTIONS ----------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, new.email,
          coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email,'@',1)));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('moderator','admin'));
$$;

create or replace function public.is_room_member(rid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.room_members where room_id = rid and user_id = auth.uid());
$$;

create or replace function public.is_room_open(rid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.watch_rooms where id = rid and status = 'open');
$$;

-- Free <-> Ad-free plan switch (mock checkout, no payment)
create or replace function public.set_my_plan(new_plan text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if new_plan not in ('free','adfree') then raise exception 'invalid plan'; end if;
  update public.profiles set plan = new_plan where id = auth.uid();
end $$;

create or replace function public.create_room(room_name text) returns public.watch_rooms
language plpgsql security definer set search_path = public as $$
declare r public.watch_rooms; c text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  loop
    c := upper(substr(md5(random()::text), 1, 6));
    exit when not exists (select 1 from public.watch_rooms where code = c);
  end loop;
  insert into public.watch_rooms (code, name, host_id) values (c, room_name, auth.uid()) returning * into r;
  insert into public.room_members (room_id, user_id, display_name)
  values (r.id, auth.uid(), (select display_name from public.profiles where id = auth.uid()));
  return r;
end $$;

create or replace function public.join_room(room_code text) returns public.watch_rooms
language plpgsql security definer set search_path = public as $$
declare r public.watch_rooms;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select * into r from public.watch_rooms where code = upper(trim(room_code)) and status = 'open';
  if not found then raise exception 'room not found or closed'; end if;
  insert into public.room_members (room_id, user_id, display_name)
  values (r.id, auth.uid(), (select display_name from public.profiles where id = auth.uid()))
  on conflict do nothing;
  return r;
end $$;

-- 3. ROW LEVEL SECURITY -------------------------------------------------
alter table public.profiles         enable row level security;
alter table public.watchlist_items  enable row level security;
alter table public.reviews          enable row level security;
alter table public.watch_rooms      enable row level security;
alter table public.room_members     enable row level security;
alter table public.room_nominations enable row level security;
alter table public.room_votes       enable row level security;

-- profiles: read own (or staff read all); no update policy (plan changes via set_my_plan)
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_staff());

-- watchlist: private to owner
create policy wl_all on public.watchlist_items for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- reviews: public read (non-hidden), owner write, staff moderate
create policy rv_select on public.reviews for select to anon, authenticated
  using (is_hidden = false or user_id = auth.uid() or public.is_staff());
create policy rv_insert on public.reviews for insert to authenticated
  with check (user_id = auth.uid());
create policy rv_update on public.reviews for update to authenticated
  using (user_id = auth.uid() or public.is_staff())
  with check (user_id = auth.uid() or public.is_staff());
create policy rv_delete on public.reviews for delete to authenticated
  using (user_id = auth.uid() or public.is_staff());

-- watch party (rooms are created/joined through the functions above)
create policy wr_select on public.watch_rooms for select to authenticated
  using (host_id = auth.uid() or public.is_room_member(id));
create policy wr_update on public.watch_rooms for update to authenticated
  using (host_id = auth.uid()) with check (host_id = auth.uid());

create policy rm_select on public.room_members for select to authenticated
  using (public.is_room_member(room_id));
create policy rm_delete on public.room_members for delete to authenticated
  using (user_id = auth.uid());

create policy rn_select on public.room_nominations for select to authenticated
  using (public.is_room_member(room_id));
create policy rn_insert on public.room_nominations for insert to authenticated
  with check (nominated_by = auth.uid() and public.is_room_member(room_id) and public.is_room_open(room_id));
create policy rn_delete on public.room_nominations for delete to authenticated
  using (nominated_by = auth.uid());

create policy rvote_select on public.room_votes for select to authenticated
  using (public.is_room_member(room_id));
create policy rvote_insert on public.room_votes for insert to authenticated
  with check (user_id = auth.uid() and public.is_room_member(room_id) and public.is_room_open(room_id));
create policy rvote_update on public.room_votes for update to authenticated
  using (user_id = auth.uid() and public.is_room_open(room_id))
  with check (user_id = auth.uid() and public.is_room_member(room_id) and public.is_room_open(room_id));
create policy rvote_delete on public.room_votes for delete to authenticated
  using (user_id = auth.uid());

-- 4. REALTIME (live voting) ---------------------------------------------
alter publication supabase_realtime add table
  public.room_votes, public.room_nominations, public.room_members, public.watch_rooms;

-- 5. AFTER YOU SIGN UP IN THE APP, PROMOTE YOURSELF (edit email, run separately):
-- update public.profiles set role = 'admin' where email = 'YOUR_EMAIL@example.com';
grant usage on schema public to anon, authenticated;

grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.watchlist_items to authenticated;
grant select on public.reviews to anon, authenticated;
grant insert, update, delete on public.reviews to authenticated;
grant select, update on public.watch_rooms to authenticated;
grant select, delete on public.room_members to authenticated;
grant select, insert, delete on public.room_nominations to authenticated;
grant select, insert, update, delete on public.room_votes to authenticated;

grant execute on function
  public.is_staff(), public.is_room_member(uuid), public.is_room_open(uuid)
  to anon, authenticated;
grant execute on function
  public.set_my_plan(text), public.create_room(text), public.join_room(text)
  to authenticated;