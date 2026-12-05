# Movie Orbit

Movie Orbit is a clean, role-aware movie tracking and recommendation web app built with Next.js.
It combines TMDB-powered discovery with watchlist management, plan onboarding, and staff workflows.

## Live URL

Primary production URL:
https://movie-tracker-calius-projects.vercel.app/

## Highlights

- Modern Next.js App Router project with TypeScript and Tailwind CSS 4
- TMDB-powered browse, search, discover, and movie detail experiences
- Personal watchlist with status, rating, and notes
- Plan flow with Free and Ad-free onboarding
- Role-aware pages for user dashboard and staff moderation
- Supabase Auth with cookie sessions, profiles, roles, and plans

## App Routes

- / (home)
- /browse
- /movie/[id]
- /watchlist (login required)
- /premium
- /dashboard (login required)
- /admin (staff only)
- /admin/overview
- /admin/queue
- /admin/recommendations
- /login
- /signup
- /api/tmdb/search
- /api/tmdb/discover
- /api/tmdb/movie/[id]

## Tech Stack

- Next.js 16 (App Router)
- React 19
- TypeScript
- Tailwind CSS 4
- Lucide React
- Supabase (Auth + Postgres)
- TMDB API

## Database Setup

1. Create a Supabase project.
2. Run `supabase/schema.sql` in the Supabase SQL Editor.
3. Run `supabase/migrations/001_admin_set_role.sql` to enable admin role management.
4. Sign up in the app, then promote yourself with:

```sql
update public.profiles set role = 'admin' where email = 'YOUR_EMAIL@example.com';
```

`supabase/schema.sql` is the source of truth for tables, RLS policies, and functions.
Plan changes use the `set_my_plan` RPC. Admin role changes use the `set_user_role` RPC from the migration.

## Environment Variables

Copy .env.example to .env.local and set values:

- NEXT_PUBLIC_SUPABASE_URL=
- NEXT_PUBLIC_SUPABASE_ANON_KEY=
- TMDB_API_KEY=
- NEXT_PUBLIC_TMDB_API_KEY=
- TMDB_BEARER_TOKEN=
- TMDB_API_READ_ACCESS_TOKEN=

TMDB setup:

- Use either TMDB_API_KEY or TMDB_BEARER_TOKEN/TMDB_API_READ_ACCESS_TOKEN.
- Keep sensitive keys in .env.local.
- Restart dev server after changing environment variables.

## Local Development

1. Install dependencies.

```bash
npm install
```

2. Run development server.

```bash
npm run dev
```

3. Open http://localhost:3000

## Quality Checks

```bash
npm run lint
npm run build
```

Both commands should pass before deployment.

## Authentication Notes

- Browser and server Supabase clients live in `lib/supabase/client.ts` and `lib/supabase/server.ts`.
- `proxy.ts` refreshes the cookie session on each request.
- `/watchlist` and `/dashboard` require a session; `/admin` requires a moderator or admin role.
- The Ad-free plan uses a demo checkout: no payment is collected, and `profiles.plan` changes instantly.

## Repository Structure

- app/: routes and API handlers
- components/: reusable UI and state logic
- lib/: utility modules (TMDB, Supabase, auth, types)
- supabase/: SQL schema and migrations

## License

This project is currently maintained as a private repository.
