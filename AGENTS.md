<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## MOVIE ORBIT PROJECT RULES (apply to every task)
- Stack: Next.js (App Router) + React + TypeScript + Tailwind CSS + Supabase (Auth + Postgres) + TMDB API. Deployed on Vercel.
- This repo uses a very recent Next.js version. Before writing framework code, check the docs in node_modules/next/dist/docs because conventions changed (for example, request middleware may be called proxy.ts). Never guess old APIs.
- supabase/schema.sql is the source of truth for the database. Never invent tables or columns. If a change is truly needed, put it in supabase/migrations/NNN_name.sql and tell me to run it.
- Use @supabase/ssr for auth (cookie sessions). Browser and server clients live in lib/supabase/client.ts and lib/supabase/server.ts.
- User data lives in Supabase, never in localStorage. Row Level Security protects data, but API routes must ALSO check the session, validate input, and return proper status codes (400, 401, 403).
- Never expose TMDB keys to the browser; TMDB calls go through API routes.
- Keep the existing look and components. Reuse them. Keep files small and typed.
- Every page needs loading, empty and error states.
- Do not ask me questions; make reasonable assumptions and list them in 3 to 5 bullets at the end of your reply.
- After finishing a task: run npm run lint and npm run build, fix all errors, then git add -A and commit with a clear message. Do not touch unrelated files.
