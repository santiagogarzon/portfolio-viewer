# Portfolio Viewer

Full-stack web app to ingest brokerage PDF statements (Schwab, Argentine brokers, anything Claude can read), extract data with the Anthropic API, and show each client a private, interactive dashboard.

## Stack

- Next.js 14 (App Router) · React 18 · TypeScript
- Supabase (Postgres + Auth + Storage) with Row Level Security
- Tailwind CSS
- Recharts for interactive charts
- Anthropic Messages API (default model `claude-sonnet-4-6`; optional `ANTHROPIC_MODEL`) for PDF extraction

## Roles

- **admin** — you. Uploads PDFs, creates clients, manages brokers. Can preview any client's dashboard.
- **client** — end users. Only see their own published data; no admin UI is reachable.

## Prerequisites

- Node.js 18+ and npm
- A free Supabase project (https://supabase.com)
- An Anthropic API key (https://console.anthropic.com)

## 1. Install

```bash
cd portfolio-viewer
npm install
```

## 2. Supabase setup

1. Create a new project in Supabase.
2. Open **SQL Editor**, paste the contents of `supabase/schema.sql`, and run it. This creates all tables, RLS policies, the `statements` Storage bucket, and seeds three brokers.
3. Copy from **Settings → API**:
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon` public key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` key → `SUPABASE_SERVICE_ROLE_KEY` *(server-only — never exposed to the browser)*
4. In **Authentication → URL Configuration**, add `http://localhost:3000/reset` (and your prod URL) to the allow list, so the password-recovery magic link works.

## 3. Create your admin user

There is no public signup — the admin is created manually once.

In Supabase, go to **Authentication → Users → Add user** and create yourself with an email + password. Then in the SQL Editor, run:

```sql
insert into public.profiles (id, email, full_name, role)
values (
  (select id from auth.users where email = 'YOU@example.com'),
  'YOU@example.com',
  'Santi',
  'admin'
);
```

## 4. Environment variables

Copy the template and fill it in:

```bash
cp .env.local.example .env.local
```

```
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...
ANTHROPIC_API_KEY=sk-ant-...
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

## 5. Run

```bash
npm run dev
```

Open http://localhost:3000 and log in with the admin user you created. You'll land on `/admin`.

## 6. Creating client accounts (end users)

There is **no self-registration**. Only an **admin** can create a client login.

1. Log in as admin and open **Clients** → [`/admin/clients`](http://localhost:3000/admin/clients).
2. Click **New client** and fill in **full name**, **email** (this becomes their login), **broker**, and **account number**.
3. Submit. The app creates a Supabase Auth user, a `profiles` row with `role = client`, and a `clients` row. A **temporary password** appears **once** in a green banner at the top — copy it (or use **Copy**) and send it to the client through a channel you trust.
4. **Close the banner with × only after** you have saved the password somewhere safe; it is not shown again. The app **does not store** the password — it cannot be retrieved later.
5. If you missed it: in **Clients**, use **New password** next to that client (confirms, then shows a **new** temporary password once; the previous password stops working). Alternatively, the client can use **Forgot your password?** on the login page so Supabase emails them a reset link (see step 8), or you can set a new password in the Supabase dashboard under **Authentication → Users**.
6. Tell the client to open your site (e.g. `http://localhost:3000` in dev), go to **Log in**, and sign in with that **email** and **temporary password**.
7. They should open **Profile** and **change their password** (recommended before first real use).
8. If they forget the password, they can use **Forgot your password?** on the login page (`/recover`) so Supabase sends a reset link to their email (configure **Authentication → URL** in Supabase as in §2).

You can **deactivate** a client from the clients table so they can no longer sign in; **View as client** lets you preview their dashboard (including drafts) without their password.

## What the app does

### Admin (`/admin`)

- **Brokers** (`/admin/brokers`) — simple CRUD (name + country). Seeded with Schwab (NY), Broker Argentina 1, Broker Argentina 2.
- **Clients** (`/admin/clients`) — create client logins (step-by-step in **§6**). On creation the app:
  1. Creates a Supabase Auth user with a generated temporary password (shown once — copy it, give it to the client).
  2. Creates a `profiles` row with `role = 'client'`.
  3. Creates a `clients` row linked to the user.
  Rows can be activated/deactivated. **New password** regenerates a temporary password if the first one was lost. Each row has a **View as client** button that opens the admin preview of that client's dashboard (`/admin/clients/[id]/preview`) including drafts.
- **Upload** (`/admin/upload`):
  1. Pick client, select **one or more PDFs** (multi-select). Each file is processed in order: upload to Storage, then Claude extraction.
  2. Each PDF is stored in the private `statements` bucket under `<client_id>/<timestamp>-<filename>.pdf`.
  3. The server calls the configured Claude model (default `claude-sonnet-4-6`) with the PDF as base64 and the extraction prompt.
  4. The admin sees a **result per file** (errors shown inline). Expand **Edit** to fix fields, holdings, or transactions. **Confirm and publish** saves one statement; **Publish all** publishes every successfully extracted file in sequence.
  5. Publishing writes each statement to the DB with `status = 'published'` and inserts holdings/transactions rows. The client can then see them.
- **Statements** (`/admin/statements`) — full list with Publish/Unpublish/Delete. Deleting also removes the PDF blob from Storage.

### Client (`/dashboard`)

RLS keeps this tight: a client can only read their own `clients` row, their own `published` statements, and the holdings/transactions linked to those statements. There is no way to see another client's data.

- Header: name, broker, account, and year/month selectors.
- Cards: current portfolio value, month return ($ and %), YTD return ($ and %), dividends (month and YTD).
- Line chart: portfolio evolution across every available month (filtered by the year selector when a month is chosen).
- Donut chart: current composition by type (ETF / Equity / Bond / Cash / Other). Clicking a segment filters the holdings table.
- Holdings table: symbol, description, type, quantity, price, value, unrealized G/L, % of account. Sortable by every column, filterable by type.
- Bar chart: dividends per month of the selected year.
- Transactions table: date, category, symbol, description, amount, realized G/L. Filter by buys / sells / dividends / interest / all.

### Profile (`/profile`)

Everyone can change their own password (requires the current one). The profile screen also shows email and role.

### Password recovery

The `/recover` page sends a Supabase password-reset email pointing to `/reset`, where the user sets a new password.

### Idle timeout

Middleware refreshes a `pv-last-seen` cookie on every request. If the gap exceeds 24h, the session is signed out and the user is redirected to `/login?idle=1`.

### Access logs

Every login, logout, and password change is recorded in `public.access_logs` with timestamp, IP (from `x-forwarded-for`), and user agent. Only admins can read the table (RLS).

### Rate limiting

The PDF upload/extraction endpoint is capped at 60 calls/minute per admin user (in-memory), to allow batch uploads. Swap for Redis if you deploy behind multiple instances.

## i18n

Top-right toggle switches between ES and EN (stored in `localStorage`). All UI strings live in `src/lib/i18n.tsx` — add more keys as you need them.

## Extending to new brokers

The extraction prompt is broker-agnostic: it asks Claude for a canonical JSON schema. Any statement Claude can read (Schwab, Argentine brokers, etc.) will map onto the same shape. When a broker's statement has an unusual layout:

1. Upload one sample.
2. Review the extracted fields on the preview page and correct anything wrong before publishing.
3. If a particular broker is consistently wrong, tweak the prompt in `src/lib/anthropic.ts` to mention that broker's conventions.

## Project layout

```
portfolio-viewer/
├── middleware.ts                  — session idle timeout
├── supabase/schema.sql            — tables, RLS, Storage bucket, seed brokers
├── src/
│   ├── app/
│   │   ├── login, recover, reset, profile
│   │   ├── dashboard/             — client dashboard
│   │   ├── admin/                 — admin panels (clients, brokers, upload, statements)
│   │   └── api/
│   │       ├── auth/              — log, change-password
│   │       ├── brokers, clients, statements  — CRUD
│   │       └── upload/            — extract + publish with Claude
│   ├── components/                — charts, tables, nav, language toggle
│   └── lib/
│       ├── supabase/              — browser, server, admin (service-role) clients
│       ├── anthropic.ts           — PDF → JSON extraction
│       ├── auth.ts                — requireAdmin / requireClient helpers
│       ├── dashboardData.ts       — shared data loaders
│       ├── format.ts              — money/number/date formatters
│       ├── i18n.tsx               — ES/EN dictionary and provider
│       └── rateLimit.ts
└── .env.local.example
```

## Security notes

- **RLS is enforced everywhere.** The anon key alone cannot read cross-client data even if the client forges a request, because every select, insert, update, and delete goes through a RLS policy keyed on `auth.uid()` and the `role` column in `profiles`.
- The `service_role` key is only imported from `src/lib/supabase/admin.ts`, which is only loaded from API routes (server-side) — never from a Client Component. Never commit it.
- PDFs live in the private `statements` bucket. Clients can read (via RLS) only objects under their own `<client_id>/` folder. Use signed URLs for downloads if you add a download feature.
- The `raw_json` column is only readable by admins (RLS).
- Admin-only routes (`/admin/*`) are guarded server-side by `requireAdmin()` inside the layout. The client-side nav is a convenience; the real check is in the RSC layout.

## Troubleshooting

- **"Claude returned invalid JSON"** — rare but happens on very noisy statements. Open the admin preview and use the **Retry** button, or ask Claude for a different prompt by editing `EXTRACTION_PROMPT`.
- **Password recovery email not arriving** — Supabase emails go to spam in dev. Check the **Authentication → Logs** section and/or set up a custom SMTP provider.
- **403 on storage download** — you likely hit RLS. Signed URLs work around this for legitimate reads.

## License

Private use — Santi / RoyCapital.
