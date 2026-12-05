-- =====================================================================
-- 001 - GRANT API PRIVILEGES (run once in Supabase Dashboard > SQL Editor)
--
-- Tables created by supabase/schema.sql are protected by Row Level Security,
-- but PostgREST still needs table-level privileges for the anon and
-- authenticated roles. Without them every request fails with
-- 42501 "permission denied for table ..." before RLS is evaluated, which made
-- the profiles read fail and the app silently fall back to role = 'user'.
--
-- These grants do NOT weaken RLS: row visibility and writes are still
-- decided by the existing policies.
-- =====================================================================

grant usage on schema public to anon, authenticated;

grant select on all tables in schema public to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- Keep future tables created by the SQL editor exposed to the API too.
alter default privileges in schema public
  grant select on tables to anon;
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;
