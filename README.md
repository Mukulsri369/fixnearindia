# FixNear India

Electronics and appliance repair marketplace connecting customers in India with verified local technicians for on-demand repairs, GST billing, and Annual Maintenance Contracts (AMCs).

See `ARCHITECTURE_OVERVIEW.md` for the full codebase overview, database schema, and feature guide.

## Local Development

1. Install dependencies:
   ```sh
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your Supabase credentials (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`).
3. Apply the SQL migrations in `supabase/migrations/` in chronological order to your Supabase project (see `supabase/migrations/20261226000000_standalone_fixes.sql` for storage buckets, contact messages, review triggers, and AMC lifecycle fixes).
4. In Supabase **Authentication → URL Configuration**, add `http://localhost:3000` (and your production URL) to **Redirect URLs**. Enable **Google** under **Authentication → Providers** if you want Google sign-in.
5. Start the dev server:
   ```sh
   npm run dev
   ```

## Scripts

- `npm run dev` — Start Vite dev server on `http://0.0.0.0:3000`
- `npm run build` — Build standalone Node.js production bundle (Nitro `node-server` preset)
- `npm run lint` — Run ESLint
