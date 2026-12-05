# Movie Orbit Test Plan

Manual test cases for the running app, plus notes on the automated unit tests.

## Prerequisites

- Supabase project created and `supabase/schema.sql` plus
  `supabase/migrations/001_grant_api_privileges.sql` applied.
- `.env.local` contains the Supabase URL/anon key and TMDB credentials.
- Three test accounts exist: a regular user, a moderator, and an admin
  (promote staff with SQL, see the README).
- `npm run dev` is running at http://localhost:3000.

## Manual test cases

| ID | Feature | Steps | Expected result | Status |
| --- | --- | --- | --- | --- |
| AUTH-01 | Sign up | Open `/signup`. Enter a display name, a new email, a password of at least 6 characters, pick Free, and submit. | Account is created. A confirmation message appears, or the user is signed in if email confirmation is disabled in Supabase. A matching `profiles` row exists. | Manual |
| AUTH-02 | Sign up validation | Submit the signup form with an empty name, invalid email, or a 5-character password. | The form shows a specific validation message and no account is created. | Manual |
| AUTH-03 | Login | Open `/login`, enter the user's email and password, and submit. | User is redirected to the requested page (or `/dashboard`), the navbar shows the display name/plan, and the watchlist loads. | Manual |
| AUTH-04 | Login failure | Enter a valid email with the wrong password. | "Incorrect email or password." is shown; no session is created. | Manual |
| AUTH-05 | Logout | While signed in, click **Logout** in the navbar. | Session ends, the navbar shows Log in/Sign up, and protected pages redirect to `/login`. | Manual |
| AUTH-06 | Session persistence | Sign in, then refresh the page and open a new tab. | The user stays signed in in both tabs (Supabase cookie session). | Manual |
| AUTH-07 | Route protection | Sign out and open `/watchlist`, `/dashboard`, and `/rooms` directly. | Each route redirects to `/login` and preserves the intended path in `?next=`. | Manual |
| AUTH-08 | Staff route protection | Sign in as a regular user and open `/admin`. | The user is redirected to `/dashboard` and cannot load staff data. | Manual |
| WATCH-01 | Add to watchlist | Sign in, open a movie from `/browse`, and click **Add to watchlist**. | Success message appears, the movie shows status "Plan to watch", and the watchlist count increases by one. | Manual |
| WATCH-02 | Watchlist persistence | Add a movie, then reload `/watchlist` and sign out/in again. | The item and its status/notes are still present because they are stored in Supabase. | Manual |
| WATCH-03 | Update status and notes | In `/watchlist`, change a title to "Watching", save private notes, then set it to "Watched". | Each change is saved, a watched timestamp is set, and the dashboard/analytics counts update. | Manual |
| WATCH-04 | Remove from watchlist | Click **Remove** on a watchlist card and confirm. | The card disappears, the count decreases, and refreshing keeps it removed. | Manual |
| WATCH-05 | Duplicate add | Add the same movie twice (or open two tabs and add it in both). | The app reports that the movie is already in the watchlist; the unique `(user_id, tmdb_id)` constraint is respected. | Manual |
| REVIEW-01 | Create a rating and review | Open a movie detail page, choose a rating from 1 to 10, enter a review body, and submit. | The rating/review is saved, shown on the movie page, and reflected in the watchlist rating and dashboard average. | Manual |
| REVIEW-02 | Edit or delete own review | Submit a review, then reopen the movie and change the rating/body (or delete it). | Only the signed-in author can edit/delete; changes persist after refresh. | Manual |
| REVIEW-03 | Rating validation | Try to submit no rating, a rating outside 1-10, or use the form while signed out. | The action is blocked with a validation message or login prompt; nothing is written to `reviews`. | Manual |
| MOD-01 | Review moderation | Sign in as a moderator or admin, open `/admin/queue` (or `/admin`), and hide a visible review. | The review disappears from public movie pages, is marked hidden in the database, and staff can still see/restore it. | Manual |
| MOD-02 | Moderation permissions | Sign in as a regular user and try to open `/admin/queue`, then call the review API like a staff member would via a direct request. | The page redirects to `/dashboard` and the request is rejected by session/role checks and RLS. | Manual |
| STREAM-01 | Streaming availability | Open a movie detail page with known TMDB provider data. | The streaming section lists providers grouped by rent/buy/stream and shows the region used by TMDB. | Manual |
| STREAM-02 | Streaming empty state | Open a movie with no provider data for the current region. | The availability card shows a friendly "not available to stream" message instead of an empty box or an error. | Manual |
| STREAM-03 | Availability error state | Temporarily use an invalid TMDB key or block the TMDB host, then open a movie page. | The availability card shows an error message with a retry action; the rest of the movie page still renders. | Manual |
| REC-01 | Cold start recommendations | Sign in with a brand-new account that has no watchlist or reviews. | The recommendations area shows trending titles and a hint to add/rate movies to unlock personalised picks. | Manual |
| REC-02 | Personalised recommendations | Add/rate several movies in one genre, then reload the dashboard or home page. | Recommendations load, exclude titles already in the watchlist/reviews, and show reasons such as "Matches your taste for Drama" or "Because you rated X 9/10". | Manual |
| REC-03 | Recommendation exclusion | Note a title in the recommendation list, add it to the watchlist, and refresh recommendations. | That title no longer appears in recommendations. | Manual |
| ANALYTICS-01 | Total hours and titles | Mark two movies as watched with known runtimes. Open `/dashboard`. | Total hours equal the sum of watched runtimes (rounded to 2 decimals) and the watched-title count is correct. | Manual |
| ANALYTICS-02 | Streak with a gap | Watch a movie today and yesterday, skip a day, then watch another. Check the streak. | The current streak stops at the gap (for example 2 days), and the longest streak uses the best historical run. | Manual |
| ANALYTICS-03 | Zero-filled months | Have watched data in only one of the last 3 months and open the monthly chart. | All months in the selected range appear with labels, and months with no activity show 0 instead of being missing. | Manual |
| ANALYTICS-04 | Empty analytics | Sign in with an account that has no watched titles. | Analytics shows an empty state explaining that marking a title watched unlocks charts; no crash or NaN values. | Manual |
| PARTY-01 | Create a watch party | Sign in as a user, open `/rooms`, enter a room name, and click **Create room**. | A room is created with a 6-character code, the creator is the host/member, and the room detail page opens. | Manual |
| PARTY-02 | Join a watch party | Sign in as a second user, open `/rooms`, enter the first room's code, and join. | The second user becomes a member and sees the room, host, and member list. An invalid code shows a friendly error. | Manual |
| PARTY-03 | Nominate and vote | In an open room, nominate a movie (from the watchlist or search), vote for a nomination, then change the vote. | Nominations appear for all members in real time, each user has one vote per room, and changing the vote moves the count. | Manual |
| PARTY-04 | Close a watch party | As the host, close the room. Then try nominating or voting from another account. | The room is marked closed for all members, nominations/votes are disabled, and RLS blocks new writes. | Manual |
| PARTY-05 | Non-host close | As a non-host member, try to close the room or update its status. | The action is rejected; only the host can close the room. | Manual |

## Automated unit tests

`npm test` runs Vitest in a Node environment. These tests cover pure logic and
do not need Supabase or TMDB:

- `tests/recommendations.test.ts`: status genre weights, review rating boosts
  and penalties, top-genre selection, candidate scoring, reason text, cold
  start detection, and exclusion of owned titles.
- `tests/analytics.test.ts`: total watched hours, watched-title counts, genre
  breakdown, zero-filled months across a year boundary, active days, current
  streak with a gap, and longest streak.

Both suites must pass before merging.
