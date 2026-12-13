# Setup

## Run locally
```bash
npm install
# Postgres: any local database or a Supabase project
echo 'DATABASE_URL=postgres://user:pass@localhost:5432/crm' > .env.local
psql "$DATABASE_URL" -f supabase/schema.sql   # or paste it in the Supabase SQL Editor
npm run load        # loads data/*.csv into the raw source tables (only if empty)
npm run resolve     # identity resolution, idempotent
npm run check:truth # compares the result with the synthetic ground truth
npm test            # normalisation unit tests
npm run dev
```
`npm run generate` rebuilds the CSVs and the ground truth from a fixed seed (same seed, same files).

## Deploy (Supabase + Vercel)
1. **Supabase** → New project. SQL Editor → paste all of `supabase/schema.sql` → Run.
2. Supabase → **Connect** → copy the **Transaction pooler** connection string (port 6543) and put your database password in it.
3. **Vercel** → Add New Project → import this repository. Before deploying, add two environment variables:
   - `DATABASE_URL` = the pooler string from step 2
   - `ADMIN_TOKEN` = any secret word you choose
4. Deploy. Open `https://<project>.vercel.app/admin`, type the admin token, click **1 · Load CSVs**, then **2 · Run identity resolution**.
5. Open the site in a private window on a phone and click through every screen.

## Security choices
- The app only talks to Postgres from server code with `DATABASE_URL` (no `NEXT_PUBLIC_` variable, nothing in the browser).
- RLS is enabled on every table with no policies, which closes Supabase's public REST API: the anon key cannot read or write anything. The server connection bypasses RLS.
- `/admin` actions require `ADMIN_TOKEN`; visitors can look at the page but cannot run anything.
- `.env.local` is git-ignored. No key is committed.
