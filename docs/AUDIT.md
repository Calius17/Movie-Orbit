# Auth + browser-storage audit

## Routes
- Public: `/`, `/browse`, `/movie/[id]`, `/premium`, `/login`, `/signup`
- Auth required: `/watchlist`, `/dashboard`
- Staff required: `/admin`, `/admin/overview`, `/admin/queue`, `/admin/recommendations`
- Demo watch party: `/party`
- TMDB API: `/api/tmdb/search`, `/api/tmdb/discover`, `/api/tmdb/movie/[id]`

## Demo auth code
- `components/movie-orbit-state.tsx`: local accounts (`loadAccounts`, `saveAccounts`, `getDemoAccounts`), local `registerUser`, `signIn`, `signOut`, `purchaseAdFreePlan`, `prepareSignupPlan`, role switching.
- `components/auth-screen.tsx`: demo staff login copy and local signup/login calls.
- `components/navbar.tsx`: renders local auth state and calls local `signOut`.
- `app/premium/page.tsx`: local plan checkout and pending-signup plan.
- `app/watchlist/page.tsx`, `app/dashboard/page.tsx`, `app/admin/*`: rely on client-only `state.isAuthenticated` / `state.role`.
- `README.md`: demo staff credentials and local-demo-mode copy.

## Demo staff accounts
- `components/movie-orbit-state.tsx` (`getDemoAccounts`): two hard-coded staff emails and passwords (admin and moderator).
- `README.md`: the same staff credentials listed under "Demo Staff Accounts".

## Browser storage keys
- `components/movie-orbit-state.tsx`: `movie-orbit-dashboard-state`, `movie-orbit-accounts`, `movie-orbit-account-data`, `movie-orbit-pending-signup-plan`, `movie-orbit-notification-prefs`, `movie-orbit-watch-parties`, `movie-orbit-home-recommendations`.
