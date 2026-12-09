# Movie Orbit

Movie Orbit is a role-aware movie tracking web app. It combines TMDB discovery
with a persistent watchlist, ratings and reviews, streaming availability,
personalised recommendations, viewing analytics, and real-time Watch Party
rooms. Everything a user creates is stored in Supabase and protected by Row
Level Security.

## Live URL

Production deployment placeholder:

```
https://movie-orbit-tau.vercel.app/
```

## The six features

| # | Proposal feature | What is implemented |
| --- | --- | --- |
| 1 | Personal watchlist and viewing tracker | Add TMDB movies, move them between Plan to watch, Watching, and Watched, keep private notes, and see the list after signing in from any device. |
| 2 | Ratings, reviews, and moderation | Rate a watched movie from 1 to 10, publish a review, edit or delete your own review, and let moderators/admins hide or restore reviews from the staff queue. |
| 3 | Streaming availability | Movie pages show where a title can be streamed, rented, or bought for the current TMDB region, with loading, empty, and error states. |
| 4 | Personalised recommendations | Recommendations are scored from watchlist statuses and review ratings, exclude titles the user already owns, explain why each pick was chosen, and fall back to trending titles on a cold start. |
| 5 | Viewing analytics | The dashboard totals watched hours, counts titles, breaks down genres, zero-fills monthly charts, and reports current and longest watch streaks. |
| 6 | Watch Party | Signed-in users create a room with a 6-character code, others join, members nominate movies, everyone votes once per room, and the host closes the room. Updates arrive through Supabase Realtime. |

Authentication, profiles, and route protection are the foundation shared by all
six features.

## Tech stack

- Next.js 16 (App Router, Server Components, route handlers)
- React 19 and TypeScript
- Tailwind CSS 4
- Supabase Auth, Postgres, Row Level Security, and Realtime
- TMDB API (server-side only)
- Recharts for analytics charts
- Lucide React icons
- Vitest for unit tests

## Setup

### 1. Create the Supabase project

1. Create a project at https://supabase.com.
2. Open **SQL Editor** and run the whole of `supabase/schema.sql`. This file is
   the source of truth for tables, functions, RLS policies, and grants, and it
   resets the app tables when run.
3. Run `supabase/migrations/001_grant_api_privileges.sql` so the anon and
   authenticated roles can reach the tables through PostgREST. RLS still
   decides which rows are visible.

### 2. Configure environment variables

Copy `.env.example` to `.env.local` and fill in:

```bash
NEXT_PUBLIC_SUPABASE_URL=your-project-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
TMDB_API_KEY=your-tmdb-v3-key
# or use a v4 token instead of TMDB_API_KEY:
# TMDB_BEARER_TOKEN=your-tmdb-v4-token
# TMDB_API_READ_ACCESS_TOKEN=your-tmdb-v4-token
```

- Only the Supabase URL and anon key are exposed to the browser. Never put the
  Supabase service-role key or a TMDB key in a `NEXT_PUBLIC_*` variable.
- TMDB requests go through API routes, so the TMDB key stays on the server.
- Restart the dev server after changing `.env.local`.

### 3. Install and run

```bash
npm install
npm run dev
```

Open http://localhost:3000. If Supabase email confirmation is enabled, confirm
the signup email before logging in; for local demos you can disable confirmation
in **Supabase → Authentication → Providers → Email**.

### 4. Promote an admin

Sign up in the app first, then run this in the Supabase SQL Editor with your own
email:

```sql
update public.profiles
set role = 'admin'
where email = 'you@example.com';
```

Refresh the app. Moderators can be promoted the same way with
`role = 'moderator'`.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Next.js development server. |
| `npm run build` | Create a production build and type-check the app. |
| `npm run start` | Serve the production build. |
| `npm run lint` | Run ESLint. |
| `npm test` | Run the Vitest unit suites in `tests/`. |

## Routes

| Route | Access | Purpose |
| --- | --- | --- |
| `/` | Public | Home page with trending, now playing, upcoming, and personalised rails. |
| `/browse` | Public | Search and discover movies. |
| `/movie/[id]` | Public | Movie details, streaming availability, rating, and reviews. |
| `/premium` | Public | Free and Ad-free plan information and the demo checkout. |
| `/login`, `/signup` | Public | Supabase email/password authentication. |
| `/watchlist` | Signed-in user | Personal watchlist, statuses, notes, and ratings. |
| `/dashboard` | Signed-in user | Analytics, recommendation status, and account shortcuts. |
| `/rooms` | Signed-in user | Create or join a Watch Party room. |
| `/rooms/[id]` | Room member | Nominations, live voting, member list, and host close action. |
| `/admin` | Moderator/admin | Staff overview and review moderation. |
| `/admin/queue` | Moderator/admin | Review moderation queue. |
| `/admin/overview` | Admin | Staff statistics and role management. |
| `/api/watchlist` | Signed-in user | GET/POST/PATCH/DELETE the user's watchlist. |
| `/api/reviews` | Signed-in user (staff for moderation) | Read, create, update, delete, hide, and restore reviews. |
| `/api/recommendations` | Signed-in user | Personalised recommendations with reasons. |
| `/api/availability/[id]` | Public | TMDB streaming availability for a movie. |
| `/api/tmdb/search` | Public | TMDB movie search. |
| `/api/tmdb/discover` | Public | TMDB discover/filter results. |
| `/api/tmdb/movie/[id]` | Public | TMDB movie details. |

## Roles

- **user** — manages their own watchlist, reviews, plan, analytics, and Watch
  Party rooms. Cannot open staff routes.
- **moderator** — everything a user can do for their own account, plus review
  moderation (`/admin`, `/admin/queue`).
- **admin** — full staff access, including the staff overview and account role
  management.

Plans are separate from roles: `free` and `adfree` are stored in
`profiles.plan` and changed with the `set_my_plan` RPC.

## Testing and quality

```bash
npm run lint
npm test
npm run build
```

All three must pass before deployment. Manual coverage is documented in
`docs/TEST_PLAN.md`.

## Known limitations

- **Streaming coverage varies by region.** Availability comes from TMDB and can
  be incomplete, outdated, or missing for titles and providers in some
  countries. The UI shows an empty state rather than guessing.
- **Demo checkout.** The Ad-free plan switch is a mock checkout: no payment is
  collected and the plan changes instantly.
- **Movies only.** There is no TV series support yet; the schema and TMDB calls
  are movie-oriented.
- **Recommendations need history.** A brand-new account gets trending titles
  until it adds or rates a few movies.
- **Watch Party is a decision room, not a video player.** It handles invites,
  nominations, and voting; playback happens on the streaming provider.

## Repository structure

- `app/` — pages, layouts, and API route handlers
- `components/` — reusable UI and client features
- `lib/` — Supabase/TMDB clients, auth helpers, and pure logic
- `supabase/` — schema, grants, and future migrations
- `tests/` — Vitest unit tests
- `docs/` — test plan and supporting documentation

## Fixes & Improvements

### Bug Fixes
- **Premium plan toggle (`app/premium/page.tsx`)**: Fixed the inverted `disabled` condition on the "Switch to Free" button so users on Ad-free can switch back to Free.
- **Watchlist card state (`app/watchlist/watchlist-client.tsx`)**: Replaced the mutable `key` (`movie.id:movie.notes`) with `movie.id` so saving notes no longer remounts cards or clears feedback.
- **Movie route validation (`app/movie/[id]/page.tsx`)**: Validated `id` as a positive integer and called `notFound()` for invalid URLs.
- **Search race condition & rating guard (`components/tmdb-search.tsx`)**: Added `AbortController` to cancel stale debounced searches and guarded `movie.rating.toFixed(1)` against non-numeric values.
- **Cleanup & security (`components/movie-orbit-state.tsx`, `components/movie-detail-page.tsx`, `app/rooms/rooms-client.tsx`)**: Cleared `setTimeout` handles on unmount, added `noopener,noreferrer` to `window.open`, and removed an ineffective post-await unmount guard.
- **API & auth hardening (`app/api/tmdb/*`, `app/api/availability/[id]`, `app/api/reviews`, `lib/api-auth.ts`)**:
  - Enforced strict positive-integer validation on movie `id` and `genres` query params.
  - Wrapped external TMDB `fetch` calls in `try/catch` and handled invalid JSON responses (returning `502` instead of unhandled `500`s).
  - Distinguished `PGRST116` (`404`) from database errors (`500`) in `PATCH /api/reviews`.
  - Logged profile query errors in `getApiSession` instead of silently ignoring them.

### Improvements
- **Branded 404 & error boundaries (`app/not-found.tsx`, `app/error.tsx`)**: Added custom dark glassmorphic Not Found and Error pages with recovery actions.
- **TMDB response caching (`app/api/tmdb/*`)**: Added `next: { revalidate }` caching (`3600s` for movie details, `300s` for search and discover) to reduce latency and avoid TMDB rate limits.
