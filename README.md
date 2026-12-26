# FixNear India

Electronics and appliance repair marketplace connecting customers in India with verified local technicians for on-demand repairs, GST billing, and Annual Maintenance Contracts (AMCs).

See `ARCHITECTURE_OVERVIEW.md` for the full codebase overview, database schema, and feature guide.

## Local Development

1. Install dependencies:
   ```sh
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your Supabase credentials (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`).
3. Set up the database in **one step**:
   - **Supabase SQL Editor (recommended for a fresh project):** copy and paste `supabase/bootstrap_full_database.sql` into the SQL Editor and run it once. It creates the `private` schema, enums, all 27 tables, deferred foreign keys, indexes, RLS policies, column-level grants, storage buckets (`repair-images`, `technician-docs`, `gst-bills`), triggers, and the 15 default repair categories.
   - **Supabase CLI:** run `supabase db push` (or `supabase db reset`), which applies the matching single baseline migration at `supabase/migrations/20261226000000_baseline.sql`.
4. In Supabase **Authentication → URL Configuration**, add `http://localhost:3000` (and your production URL) to **Redirect URLs**. Enable **Google** under **Authentication → Providers** if you want Google sign-in.
5. Start the dev server:
   ```sh
   npm run dev
   ```

## Email & 6-Digit OTP Setup (Resend Custom SMTP)

Supabase's built-in mailer is rate-limited to ~2 emails/hour. Configure **Resend** (free tier: 3,000 emails/month, 100/day) as Custom SMTP in **Supabase Dashboard → Authentication → Emails → SMTP Settings**:

| Setting | Value |
|---|---|
| Enable Custom SMTP | On |
| Host | `smtp.resend.com` |
| Port | `465` |
| Username | `resend` |
| Password | Your Resend API key (`re_...`) |
| Sender email | A verified domain address (e.g., `noreply@akashyadav.online`) |
| Sender name | `FixNear India` |

Then update the OTP email templates:
1. Under **Authentication → Providers → Email**, make sure **Email** is enabled and **Email OTP length** is set to `6`.
2. Under **Authentication → Email Templates**, update both **Confirm signup** and **Magic Link** to include the 6-digit token:

```html
<h2>Your FixNear India verification code</h2>
<p>Enter this 6-digit code to verify your email and continue:</p>
<p style="font-size:28px;font-weight:700;letter-spacing:6px;">{{ .Token }}</p>
<p>If you didn't request this code, you can safely ignore this email.</p>
```

For optional app-level transactional emails (contact-form confirmations, booking notifications), set `RESEND_API_KEY` and `RESEND_FROM_EMAIL` in your server environment and call `sendEmail()` from `src/lib/email.server.ts`. It safely no-ops if `RESEND_API_KEY` is not set.

## Scripts

- `npm run dev` — Start Vite dev server on `http://0.0.0.0:3000`
- `npm run build` — Build standalone Node.js production bundle (Nitro `node-server` preset)
- `npm run lint` — Run ESLint
