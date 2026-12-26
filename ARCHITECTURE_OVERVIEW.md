# FixNear India — Architecture Overview

> Single source of truth generated from a full audit of the repository (`.lovable/`, `roadmap.md`, `AGENTS.md`, `src/`, `supabase/`, `fixnear-local/`, `package.json`, `vite.config.ts`, and `.env.example`).
> No existing frontend or backend code was modified to produce this document.

---

## 1. Project Overview & Plan (from `.lovable` & `roadmap.md`)

**Core Purpose:** FixNear India is a two-sided electronics & appliance repair marketplace connecting customers in India with verified local technicians for on-demand repairs, invoicing/GST billing, and Annual Maintenance Contracts (AMCs).

**Target Users & Roles (`public.app_role`):**
- **Customer** (`customer`): Registers owned appliances/equipment, books repair requests, chats with interested technicians, selects a technician, approves/pays invoices, downloads GST bills, and requests/manages AMC contracts.
- **Technician** (`technician`): Completes multi-step onboarding (skills/equipment/brands/services, service areas, qualifications, documents, payment details), gets approved by an admin, browses nearby repair & AMC jobs, sends offers, chats in shared threads, completes repairs with invoices/GST bills, and fulfills AMC contracts under a 6-hour response SLA.
- **Admin** (`admin`): Reviews/approves/suspends technician applications and KYC documents, reviews custom catalog requests, views paginated platform-wide repair & AMC requests, and grants/revokes admin access by email.

**Origin & Runtime Notes:**
- Imported from GitHub (`Mukulsri369/fixnearindia`, originally built with Lovable on TanStack Start + Supabase + `@lovable.dev/vite-tanstack-config`).
- Migrated in this workspace to run on **Node.js 22 + npm** with Nitro pinned to `preset: "node-server"` and Vite serving on `0.0.0.0:3000`.
- `fixnear-local/` is a separate, older plain-React (`react-router-dom` + JS) snapshot embedded in the repo and is **not** used by the active root TanStack Start app.

### Completed vs. Pending Items (from `.lovable/plan/*.md` & `roadmap.md`)

| Plan Document | Scope | Status | Verification Notes |
| --- | --- | --- | --- |
| `plan-admin-management-page-2026-08-30.md` | Admins tab in `/admin` to list, grant by email, and revoke admins (self-revoke blocked) | **Implemented** | Built in `src/lib/admin-users.functions.ts` & `src/routes/_authenticated/admin.tsx` |
| `show-my-requests-to-everyone-on-the-dashboard-2026-08-31.md` | Show "My Requests" & "Book a Repair" to all roles; real count + 3 recent requests on dashboard | **Implemented** | Built in `src/routes/_authenticated/dashboard.tsx` using `getMyRepairRequests` |
| `make-equipment-skills-selection-fast-during-technician-onboa-2026-09-03.md` | Global equipment search, trade presets, smart skill/service suggestions, upgraded `ChipPicker`, custom catalog add | **Implemented** | Built in `src/lib/catalog-search.ts`, `src/lib/trade-presets.ts`, `src/components/onboarding/ChipPicker.tsx`, and `src/routes/register-technician.tsx` |
| `shared-technician-conversation-for-nearby-jobs-2026-10-02.md` | Shared job thread visible to matching approved technicians; post after sending offer | **Partially implemented / verify** | RLS updated (`private.can_post_request_message`), `RequestChat` added to `available-jobs.tsx`, but `RequestChat` filters messages by `technicianId` when passed and shows generic `sender_role` label without technician name/alias |
| `customer-asset-register-and-repair-request-linking-2026-10-02.md` | Private `/assets` CRUD; require owned asset for new repairs; prefill brand/model/category | **Implemented** | Built in `src/lib/assets.functions.ts`, `src/routes/_authenticated/assets.tsx`, `src/routes/_authenticated/new-request.tsx`, baseline `supabase/bootstrap_full_database.sql` |
| `amc-requests-and-asset-service-contracts-2026-10-02.md` | Full AMC request, offer, chat, payment activation, cancellation, renewal, 6h SLA auto-assignment, convert-to-AMC, expiry/reminders | **Mostly implemented (gaps noted in §5)** | Tables/RLS/cron/routes/server functions exist; gaps around asset-wide repair history, `canSend` prop on `amc.$id.tsx`, duplicate expiry notification risk, and clickable notification links |
| `roadmap.md` | All 9 listed checkboxes (`[x]`) | **Marked complete** | Location filters, admin overview, technician-only rating tile, AMC lifecycle, active-AMC routing, convert-to-AMC |

---

## 2. Folder & File Structure

```text
/
├── .env.example                 # Required env var names (Supabase + optional LOVABLE_API_KEY)
├── .lovable/
│   ├── project.json             # Lovable template metadata (tanstack_start_ts_current)
│   └── plan/*.md                # 6 historical feature plans audited above
├── AGENTS.md                    # Repo architecture invariants (assets, AMC, admin overview, tests)
├── ARCHITECTURE_OVERVIEW.md     # This document
├── README.md                    # Lovable origin README
├── roadmap.md                   # High-level checklist (all items marked [x])
├── components.json              # shadcn/ui configuration (new-york, Tailwind v4 CSS vars)
├── eslint.config.js             # ESLint + TypeScript + React Hooks + Prettier
├── package.json                 # Active root app deps & scripts (`dev`, `build`, `lint`)
├── tsconfig.json                # Strict TS config with `@/* -> ./src/*`
├── vite.config.ts               # @lovable.dev/vite-tanstack-config, Nitro node-server, port 3000
├── public/
│   ├── favicon.ico
│   └── images/hero-technician.jpg
├── fixnear-local/               # LEGACY snapshot: standalone Vite + react-router-dom JS app (unused)
│   ├── README.md
│   ├── package.json
│   ├── supabase/schema.sql
│   └── src/                     # Older JS pages/components/services
├── supabase/
│   ├── config.toml              # Supabase project_id = "gfzcstmhzkcwombiqzpc"
│   └── migrations/              # 17 incremental Postgres/RLS/storage/cron migrations
└── src/
    ├── router.tsx               # TanStack Router + React QueryClient initialization
    ├── routeTree.gen.ts         # Auto-generated TanStack Router route tree
    ├── server.ts                # SSR entry wrapper (catches/normalizes h3 500 responses)
    ├── start.ts                 # Global middlewares: errorMiddleware + attachSupabaseAuth
    ├── styles.css               # Tailwind v4 `@theme` design tokens (light/dark OKLCH palette)
    ├── hooks/
    │   ├── use-auth.tsx         # Client AuthProvider (Supabase session listener)
    │   └── use-mobile.tsx       # Responsive breakpoint hook
    ├── integrations/
    │   ├── lovable/index.ts     # Google/OAuth broker via @lovable.dev/cloud-auth-js
    │   └── supabase/
    │       ├── client.ts        # Browser/SSR anon client (with safe unconfigured fallback stub)
    │       ├── client.server.ts # Service-role admin client (bypasses RLS; server-only)
    │       ├── auth-attacher.ts # Global functionMiddleware attaching Bearer access token
    │       ├── auth-middleware.ts # Server middleware verifying JWT via getClaims()
    │       ├── previewAuthStorage.ts # postMessage storage broker for Lovable preview, else localStorage
    │       └── types.ts         # Generated Supabase Database TypeScript definitions
    ├── components/
    │   ├── Header.tsx           # Fixed navbar, nav links, NotificationBell, Language/Theme toggles, auth CTAs
    │   ├── Footer.tsx           # Company/Legal/Technician links & static Bangalore contact info
    │   ├── ThemeProvider.tsx    # Light/dark class toggle persisted in `fixnear-theme`
    │   ├── LanguageProvider.tsx # Runtime English↔Hindi DOM translator via MutationObserver + server fn
    │   ├── LanguageToggle.tsx   # UI toggle for EN/HI
    │   ├── ThemeToggle.tsx      # UI toggle for light/dark
    │   ├── NotificationBell.tsx # Popover polling `getMyNotifications` every 30s
    │   ├── AdminRequestOverview.tsx # Shared paginated (100/page) repair + AMC overview for admin
    │   ├── RequestChat.tsx      # Collapsible repair request thread
    │   ├── AmcChat.tsx          # Collapsible AMC thread
    │   ├── CategoryCard.tsx     # Landing page category card
    │   ├── FeatureCard.tsx      # Landing page feature card
    │   ├── onboarding/ChipPicker.tsx # Searchable/grouped multi-select chip picker with suggestions
    │   └── ui/                  # shadcn/ui Radix primitives (46 files)
    ├── lib/
    │   ├── admin-users.functions.ts # Admin request overview + list/grant/revoke admins
    │   ├── amc.functions.ts     # AMC request, offer, chat, selection, pay/activate, cancel
    │   ├── amc-lifecycle.server.ts # Lazy expiry & 7-day reminder runner (service role)
    │   ├── assets.functions.ts  # Customer asset CRUD
    │   ├── auth.functions.ts    # Profile, role, technician status, legacy registerTechnician, signOut
    │   ├── billing.functions.ts # GST bill context, save, PDF attach, signed URL
    │   ├── categories.functions.ts # Public category list (returns [] if Supabase unconfigured)
    │   ├── marketplace.functions.ts # Nearby jobs, offers, chat, select tech, invoice lifecycle, admin techs
    │   ├── notifications.functions.ts # Read & mark notifications read
    │   ├── notify.server.ts     # Service-role notification fan-out helpers
    │   ├── onboarding.functions.ts # Multi-step technician onboarding, file uploads, catalog reqs, admin review
    │   ├── repairs.functions.ts # Repair creation (with AMC routing), reads, assignments, image upload
    │   ├── translate.functions.ts # Calls ai.gateway.lovable.dev (Gemini 2.5 Flash) using LOVABLE_API_KEY
    │   ├── catalog-search.ts    # Memoized fuzzy/prefix/abbreviation search across technician catalog
    │   ├── equipment-brands.ts  # Static equipment brand lists by category
    │   ├── india-locations.ts   # Static Indian states & cities dataset
    │   ├── request-view-rules.ts # Browser-safe visibility/location helper rules
    │   ├── request-view-rules.test.ts # Node test suite for request-view-rules
    │   ├── technician-catalog.ts # Large static catalog (segments, categories, equipment, skills, services)
    │   ├── trade-presets.ts     # Quick-pick trade presets & skill suggestions for onboarding
    │   ├── error-capture.ts     # Last captured SSR error buffer
    │   ├── error-page.ts        # HTML fallback for 500 SSR errors
    │   ├── lovable-error-reporting.ts # Optional editor error forwarding hook
    │   └── utils.ts             # `cn()` Tailwind class-merge helper
    └── routes/                  # TanStack Router file-based routes (see §3)
```

---

## 3. Frontend Architecture & User Flow

### Framework, Shell & Global Providers
- **Routing:** File-based TanStack Router (`src/routes/`, generated into `src/routeTree.gen.ts`) with TanStack Start SSR (`src/server.ts`) and React Query (`QueryClient` injected into router context in `src/router.tsx`).
- **Root Layout (`src/routes/__root.tsx`):** Wraps `<Outlet />` with:
  1. `QueryClientProvider`
  2. `ThemeProvider` (`localStorage` key: `fixnear-theme`)
  3. `LanguageProvider` (`localStorage` keys: `fixnear-language`, `fixnear-hi-cache`; translates live DOM text nodes/attributes to Hindi via `translateTexts`)
  4. `AuthProvider` (subscribes to `supabase.auth.getUser()` & `onAuthStateChange`)
  5. Persistent `Header`, `<main className="flex-1 pt-16">`, `Footer`, and Sonner `Toaster`.
- **Auth Middleware Chain:** `src/start.ts` registers `attachSupabaseAuth` globally so every `createServerFn` RPC call from the browser automatically attaches `Authorization: Bearer <access_token>`.
- **Protected Routes (`src/routes/_authenticated/route.tsx`):** Uses `ssr: false` and checks `supabase.auth.getUser()` in `beforeLoad`, redirecting unauthenticated visitors to `/auth?redirect=<href>`.
- **Styling:** Tailwind CSS v4 (`@import "tailwindcss" source(none);`) with OKLCH CSS variables in `src/styles.css`, `framer-motion` animations, `lucide-react` icons, and shadcn/ui components.

### Route Inventory

| Route Path | File | Access | Purpose |
| --- | --- | --- | --- |
| `/` | `src/routes/index.tsx` | Public (SSR loader) | Landing page: hero, DB-backed categories, how it works, features, CTAs |
| `/about` | `src/routes/about.tsx` | Public | About FixNear India |
| `/contact` | `src/routes/contact.tsx` | Public | Static contact info + non-functional contact form UI |
| `/privacy` | `src/routes/privacy.tsx` | Public | Privacy policy |
| `/terms` | `src/routes/terms.tsx` | Public | Terms of service |
| `/auth` | `src/routes/auth.tsx` | Public | Email/password login & signup, forgot password, Google OAuth (`lovable.auth`) |
| `/reset-password` | `src/routes/reset-password.tsx` | Public | Password reset landing page |
| `/register-technician` | `src/routes/register-technician.tsx` | Public entry (auth required to save/submit) | Multi-step technician onboarding wizard (1,405 lines) with global search, trade presets, `ChipPicker`, file uploads, custom catalog requests |
| `/dashboard` | `src/routes/_authenticated/dashboard.tsx` | Authenticated | Stats (role, phone, repair count, technician-only rating tile), 3 recent requests, role-based quick actions, admin request overview |
| `/profile` | `src/routes/_authenticated/profile.tsx` | Authenticated | Update full name & phone (inline `updateProfile` server fn) |
| `/assets` | `src/routes/_authenticated/assets.tsx` | Authenticated | Customer asset register CRUD (add/edit/remove owned appliances) |
| `/new-request` | `src/routes/_authenticated/new-request.tsx` | Authenticated | Book repair linked to an owned asset (blocks form if no assets registered), uploads repair images |
| `/requests` | `src/routes/_authenticated/requests.tsx` | Authenticated | Customer's repair request list |
| `/request/$id` | `src/routes/_authenticated/request.$id.tsx` | Authenticated | Repair details, interested technicians & selection, per-tech chat, invoice approve/pay, GST bill link, "Convert to AMC" CTA |
| `/bill/$id` | `src/routes/_authenticated/bill.$id.tsx` | Authenticated | GST tax invoice editor & client-side PDF generator (`jspdf`) uploaded to `gst-bills` bucket |
| `/nearby-technicians` | `src/routes/_authenticated/nearby-technicians.tsx` | Authenticated | Browse approved technicians filtered by category/location |
| `/amcs` | `src/routes/_authenticated/amcs.tsx` | Authenticated | Customer AMC list with days-left countdown |
| `/new-amc` | `src/routes/_authenticated/new-amc.tsx` | Authenticated | Request AMC (30/90/180/365 days) for owned asset; supports `?assetId&repairId&technicianId` conversion mode |
| `/amc/$id` | `src/routes/_authenticated/amc.$id.tsx` | Authenticated | AMC detail, offer selection, payment activation, immediate cancel, reactivate, chat, contract repair history |
| `/available-jobs` | `src/routes/_authenticated/available-jobs.tsx` | Approved Technician | Open repair marketplace with state/city filters, offer submission, shared `RequestChat` |
| `/technician-requests` | `src/routes/_authenticated/technician-requests.tsx` | Approved Technician | Assigned/completed jobs, start job, complete job with invoice, GST bill link |
| `/technician-amcs` | `src/routes/_authenticated/technician-amcs.tsx` | Approved Technician | Active/past AMC contracts, state/city-filtered open AMC opportunities & direct invitations, offer submission, `AmcChat` |
| `/admin` | `src/routes/_authenticated/admin.tsx` | Admin | Tabs: Applications (review/verify docs/status transitions), Repair & AMC requests (`AdminRequestOverview`), Catalog requests, Admins management |

### Core End-to-End User Journeys
1. **Customer On-Demand Repair:** Sign up (`/auth` → `createProfileIfMissing`) → Register appliance (`/assets`) → Book repair (`/new-request`, asset pre-fills category/brand/model) → If no active AMC, request enters open marketplace & notifies matching technicians → Chat & select technician (`/request/$id`) → Technician starts & completes job issuing invoice (`/technician-requests`) → Customer approves & marks invoice paid (`/request/$id`) → Generate/view GST bill PDF (`/bill/$id`).
2. **Customer AMC & Direct Routing:** Request AMC (`/new-amc`) or click **Convert to AMC** on a paid repair (`/request/$id`) → Matching approved technicians (or only the invited technician) send priced offers (`/technician-amcs`) → Customer selects offer & records payment (`/amc/$id`), activating a contract with a 6-hour SLA → Future repairs for that asset skip the public marketplace and auto-assign directly to the contracted technician → On cancel/expiry, new repairs return to the open marketplace.
3. **Technician Onboarding:** `/register-technician` wizard saves drafts via `saveOnboardingStep`, uploads KYC/docs to `technician-docs`, supports fast search/trade presets/custom catalog requests → `submitOnboarding` writes normalized technician rows → Admin reviews docs & sets status to `active` in `/admin`, unlocking `/available-jobs`, `/technician-requests`, and `/technician-amcs`.

---

## 4. Backend / Supabase Flow

### Client & Server Architecture
- **`src/integrations/supabase/client.ts`:** Lazy Proxy creating the anon/publishable `@supabase/supabase-js` client from `VITE_SUPABASE_URL`/`VITE_SUPABASE_PUBLISHABLE_KEY` (falling back to `process.env.*` during SSR). Handles opaque `sb_publishable_*` keys by stripping `Authorization: Bearer <apikey>`. Uses `previewAuthStorage.ts` (postMessage broker inside Lovable preview iframe, `localStorage` otherwise). Returns a safe no-op stub when env vars are missing so the app still boots.
- **`src/integrations/supabase/auth-middleware.ts` (`requireSupabaseAuth`):** Server-side TanStack middleware that reads the `Authorization: Bearer <jwt>` header, validates the JWT with `supabase.auth.getClaims(token)`, and injects a **caller-scoped** `context.supabase` client (RLS enforced) plus `context.userId` and `context.claims`.
- **`src/integrations/supabase/client.server.ts` (`supabaseAdmin`):** Lazy Proxy using `SUPABASE_SERVICE_ROLE_KEY` (**bypasses RLS**). Used strictly inside server-only helpers (`notify.server.ts`, `amc-lifecycle.server.ts`) and privileged multi-row mutations (AMC selection/payment/cancellation, admin user management, repair creation with AMC auto-assignment, repair image uploads).
- **`src/lib/*.functions.ts`:** RPC endpoints exposed via `createServerFn` with Zod `inputValidator` schemas:
  - `categories.functions.ts` — public read (`getCategories`; returns `[]` if env vars missing).
  - `auth.functions.ts` — `getCurrentUserProfile`, `getTechnicianRegistrationStatus`, `getCurrentUserRole`, `createProfileIfMissing` (also grants admin to hardcoded `PLATFORM_ADMIN_EMAIL`), `registerTechnician` (legacy single-shot registration), `signOut`.
  - `assets.functions.ts` — `getMyAssets`, `createCustomerAsset`, `updateCustomerAsset`, `deleteCustomerAsset`.
  - `repairs.functions.ts` — `createRepairRequest` (checks active AMC, routes directly or opens to marketplace), `getMyRepairRequests`, `getRepairRequest`, `findMatchingTechnicians`, `requestAssignment`, `getTechnicianAssignments`, `updateAssignmentStatus`, `uploadRepairImage`.
  - `marketplace.functions.ts` — `getTechnicianContext`, `getAvailableRequests`, `expressInterest`, `getRequestMessages`, `postRequestMessage`, `getRequestInterests`, `selectTechnician`, `startJob`, `completeJobWithInvoice`, `getInvoiceForRequest`, `updateInvoiceStatus`, `getAdminTechnicians`, `setTechnicianApproval`, `getNearbyTechnicians`.
  - `amc.functions.ts` — `createAmcRequest`, `getMyAmcs`, `getAmcDetail`, `getAmcMessages`, `postAmcMessage`, `getTechnicianAmcs`, `submitAmcOffer`, `selectAmcOffer`, `payAndActivateAmc`, `cancelAmc`.
  - `billing.functions.ts` — `getBillContext`, `saveGstBill`, `attachBillPdf`, `getBillPdfUrl`.
  - `onboarding.functions.ts` — `getOnboardingState`, `saveOnboardingStep`, `uploadOnboardingFile`, `createCatalogRequest`, `submitOnboarding`, `getOnboardingApplications`, `setOnboardingStatus`, `getCatalogRequests`, `setCatalogRequestStatus`, `getTechnicianDocumentUrl`.
  - `admin-users.functions.ts` — `getAdminRequestOverview` (caller-scoped, paginated 100/page), `listAdmins`, `grantAdminByEmail`, `revokeAdmin`.
  - `notifications.functions.ts` — `getMyNotifications` (limit 30), `markNotificationsRead`.
  - `translate.functions.ts` — `translateTexts` (calls `https://ai.gateway.lovable.dev/v1/chat/completions` with `google/gemini-2.5-flash`).

### Database Schema (`supabase/migrations/`) — 22 Tables + 1 Enum

**Enum:** `public.app_role` (`'admin'`, `'customer'`, `'technician'`).

| Domain | Table | Key Relationships / Constraints | RLS Summary |
| --- | --- | --- | --- |
| Identity | `user_roles` | `user_id -> auth.users`, `UNIQUE(user_id, role)` | Users read own; admins manage all |
| Identity | `profiles` | `user_id -> auth.users`, `full_name`, `phone`, `avatar_url` | Users manage own; technicians read customers for their jobs; admins manage all |
| Catalog | `categories` | `name`, `slug`, `icon`, `description` | Public/auth read; admins manage |
| Catalog | `custom_catalog_requests` | `kind`, `name`, `description`, `status` | Users manage own; admins manage all |
| Technicians | `technicians` | `profile_id -> profiles`, `is_approved`, `avg_rating`, `total_reviews`, unique email/phone indexes | Self manage; public/auth read approved; admins manage all |
| Technicians | `technician_categories` | `technician_id -> technicians`, `category_id -> categories` | Self manage; admins manage all |
| Technicians | `technician_service_areas` | `technician_id -> technicians`, city/state/pincode/pan_india | Self manage; admins manage all |
| Technicians | `technician_onboarding` | Draft JSON state, status, review notes | Self manage; admins manage all |
| Technicians | `technician_capabilities` | Equipment/skill/brand/service rows, indexed | Self manage; signed-in read approved; admins manage all |
| Technicians | `technician_qualifications` | Education rows | Self & admins only |
| Technicians | `technician_certifications` | Cert rows | Self & admins only |
| Technicians | `technician_documents` | KYC/doc storage paths | Self & admins only |
| Technicians | `technician_payment_details` | Bank/UPI details | Self & admins only |
| Assets | `customer_assets` | `customer_id`, `category_id -> categories`, brand/model/serial/purchase_date | Owner-only CRUD (`customer_id = auth.uid()`) |
| Repairs | `repair_requests` | `customer_id`, `category_id`, `asset_id -> customer_assets`, `amc_contract_id -> amc_contracts`, `response_due_at`, `status`, `priority` | Customer own; matching/assigned technicians via `private.technician_can_view_request`; admins all |
| Repairs | `repair_request_images` | `repair_request_id -> repair_requests` | Customer & admins |
| Repairs | `request_assignments` | `repair_request_id`, `technician_id`, `status`, `repair_notes`, `parts_replaced`, `amount` | Technician create/read/update own; customer manage on own requests; admins all |
| Repairs | `request_messages` | `repair_request_id`, `technician_id`, `sender_id`, `sender_role`, `body` | Read via `private.can_access_request_thread`; insert via `private.can_post_request_message` (requires customer, assignment/interest, or admin) |
| Billing | `invoices` | Request/assignment link, `amount`, `repair_notes`, `parts_replaced`, `status` | Customer read; technician create; participants update; admins all |
| Billing | `gst_bills` | Request/invoice link, `pdf_path`, tax fields | Technician manages own; customer reads for own request |
| Reviews | `reviews` | `assignment_id -> request_assignments`, `reviewer_id`, `reviewee_id`, `rating` (1–5) | Users read own; admins manage all |
| AMC | `amc_requests` | `asset_id`, `category_id`, `requested_days` (30/90/180/365), `invited_technician_id`, `source_repair_request_id`, `selected_offer_id`; unique pending index per asset (`open`/`selected`) | Customer create/read; matching approved tech (or invited tech) read via `private.can_view_amc_request`; admins read |
| AMC | `amc_offers` | `amc_request_id`, `technician_id`, `UNIQUE(amc_request_id, technician_id)`, `price`, `status` | Participants read; approved matching tech insert |
| AMC | `amc_messages` | `amc_request_id`, `technician_id`, `sender_id`, `sender_role` | Participants read; customer or tech *with an offer* insert |
| AMC | `amc_contracts` | `amc_request_id` (unique), `offer_id` (unique), `asset_id`, `technician_id`, `response_sla_hours = 6`, `starts_at`, `ends_at`, `status`; partial unique index for **1 active contract per asset** | Read by customer, contracted technician, or admin; writes via service role |
| Alerts | `notifications` | `user_id`, `type`, `title`, `body`, `data` (jsonb), `read` | Users manage own; admins manage all |

**Storage Buckets:**
- `repair-images` (owner-scoped policies via `public.can_access_repair_object`; uploaded via `supabaseAdmin` in `repairs.functions.ts`).
- `technician-docs` (technician own + admin read policies).
- `gst-bills` (technician upload/update own; bill parties read via signed URLs in `billing.functions.ts`).

**Database Triggers & Scheduled Jobs:**
- `update_*_updated_at` triggers across core tables using `private.update_updated_at_column()`.
- `notify_admins_on_technician_insert` trigger via `private.notify_admins_new_technician()`.
- `private.process_amc_expiry_and_reminders()` scheduled daily (`15 0 * * *`) via `pg_cron` **only if the `pg_cron` extension exists**.

### Environment Variables (`.env.example`)
| Variable | Scope | Usage |
| --- | --- | --- |
| `SUPABASE_URL` | Server (SSR / server functions) | Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Server | Publishable/anon key for caller-scoped clients & `getCategories` |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only | Privileged `supabaseAdmin` client (never expose to client) |
| `VITE_SUPABASE_URL` | Client & SSR | Browser Supabase URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Client & SSR | Browser publishable key |
| `VITE_SUPABASE_PROJECT_ID` / `SUPABASE_PROJECT_ID` | Config | Project reference (`gfzcstmhzkcwombiqzpc`) |
| `VITE_SUPABASE_ANON_KEY` | Legacy/optional | Present in `.env.example` (active `client.ts` reads `VITE_SUPABASE_PUBLISHABLE_KEY`) |
| `LOVABLE_API_KEY` | Server only | Powers English→Hindi translation in `translate.functions.ts` |

---

## 5. Known Gaps, Mismatches & Next Steps

### Plan vs. Implementation Mismatches
1. **AMC repair history scope (`src/lib/amc.functions.ts`):** `getAmcDetail` queries `repair_requests.eq("amc_contract_id", contract.id)` instead of including all past & active repairs for `asset_id`. The plan specified showing all past and active repairs for that asset.
2. **AMC detail chat permissions (`src/routes/_authenticated/amc.$id.tsx`):** `<AmcChat>` is rendered without `canSend`, so an approved technician who hasn't sent an offer yet sees an enabled input box that fails RLS on submit (unlike `technician-amcs.tsx`, which properly passes `canSend={Boolean(mine)}`).
3. **Notification Bell deep links (`src/components/NotificationBell.tsx`):** `notify.server.ts` and `amc-lifecycle.server.ts` store `repair_request_id` / `amc_request_id` in `notifications.data`, but `NotificationBell.tsx` renders plain non-clickable `<li>` items with no navigation link to `/request/$id` or `/amc/$id`.
4. **Duplicate AMC expiry notifications & schema drift:** `private.process_amc_expiry_and_reminders()` (DB cron) inserts `type = 'amc_expiring'` with `data: { contract_id, asset_id }` and sets `expiry_notice_sent_at`, while `src/lib/amc-lifecycle.server.ts` inserts `type = 'amc_expiry_reminder'` with `data: { amc_request_id }` and does **not** set `expiry_notice_sent_at`—risking duplicate `amc_expired` notifications when both run.
5. **Non-transactional AMC mutations (`src/lib/amc.functions.ts`):** `selectAmcOffer`, `payAndActivateAmc`, and `cancelAmc` perform sequential `supabaseAdmin` writes instead of atomic Postgres RPC transactions; partial failures can leave `amc_requests`, `amc_offers`, and `amc_contracts` out of sync.
6. **Shared technician conversation thread (`src/components/RequestChat.tsx`):** Messages show only `sender_role` (`"technician"`) with no label distinguishing multiple interested technicians, and passing `technicianId` hides messages from other technicians.

### Missing Integrations, Static/Hardcoded Data & Unwired UI
1. **No connected Supabase environment yet:** `.env` is absent; the app runs in preview mode with an unconfigured fallback client until Supabase keys (or a replacement backend) are configured.
2. **Contact form is non-functional (`src/routes/contact.tsx`):** Form inputs have no React state, `onSubmit`, or backend handler; the contact email/phone/address are static placeholders (`support@fixnear.in`, `+91 80 1234 5678`, Bangalore).
3. **Reviews & ratings aren't wired up:** The `reviews` table exists in Postgres, and `avg_rating`/`total_reviews` are displayed across the UI, but there is **no** UI or server function to submit reviews. The technician Rating card in `dashboard.tsx` is hardcoded to `—`.
4. **Payments are simulated:** Both repair invoices (`updateInvoiceStatus` "Mark as paid") and AMC activation (`payAndActivateAmc`) record payment directly in Postgres without an external payment gateway (Razorpay/Stripe/etc.).
5. **Hindi translation tied to Lovable gateway:** `src/lib/translate.functions.ts` calls `ai.gateway.lovable.dev` with `LOVABLE_API_KEY`; without that key it silently returns untranslated English.
6. **Google OAuth tied to Lovable Cloud Auth:** `src/integrations/lovable/index.ts` uses `@lovable.dev/cloud-auth-js` (`/~oauth/initiate`), which won't work outside Lovable unless switched to standard `supabase.auth.signInWithOAuth({ provider: "google" })`.
7. **Hardcoded Lovable preview URLs & owner email:**
   - `src/routes/__root.tsx` and `src/routes/index.tsx` point `og:image`/`twitter:image` to `https://id-preview--5e5a2763-8d97-4eba-bf3e-b0c5d3930af4.lovable.app/images/hero-technician.jpg` instead of `/images/hero-technician.jpg`.
   - `src/lib/auth.functions.ts` hardcodes `PLATFORM_ADMIN_EMAIL = "mukul.srivastava.025@gmail.com"`.
   - Landing page hero copy hardcodes `"Now serving Bangalore, expanding across India"` and `"4.9 average rating"`.
8. **Admin user lookup scaling limit (`src/lib/admin-users.functions.ts`):** `listAdmins` and `grantAdminByEmail` call `supabaseAdmin.auth.admin.listUsers({ perPage: 1000 })` without pagination.
9. **Inline server function in route file:** `updateProfile` is defined directly in `src/routes/_authenticated/profile.tsx` rather than in `src/lib/auth.functions.ts`.
10. **Pre-existing lint debt & test import issue:** `npm run lint` reports ~2,944 errors (mostly Prettier formatting and `@typescript-eslint/no-explicit-any`). `src/lib/request-view-rules.test.ts` uses extensionless import (`./request-view-rules`), which fails under Node's `--experimental-strip-types`.
11. **Legacy directory cleanup:** `fixnear-local/` duplicates an older plain-React app inside the repository and can confuse searches/contributors.

### Recommended Next Steps (Priority Order)
1. **Decide & wire backend infrastructure:** Connect real Supabase credentials (apply `supabase/migrations/` + create storage buckets `repair-images`, `technician-docs`, `gst-bills`) or migrate to another backend; replace Lovable-specific Google OAuth & `LOVABLE_API_KEY` translation if running standalone.
2. **Fix high-impact bugs:** Unify AMC lifecycle expiry/notifications (`expiry_notice_sent_at`), move multi-row AMC transitions into DB transactions/RPCs, pass `canSend` in `amc.$id.tsx`, and make `NotificationBell` items link to `/request/$id` and `/amc/$id`.
3. **Complete missing core flows:** Implement customer review submission (updating `avg_rating`/`total_reviews` and the dashboard rating tile), wire `/contact` form, and optionally integrate a real payment gateway (e.g., Razorpay).
4. **Harden & clean up:** Move `PLATFORM_ADMIN_EMAIL` to an env var, update OG/Twitter URLs to local/production assets, fix `admin-users.functions.ts` pagination, move `updateProfile` into `src/lib/auth.functions.ts`, decide whether to archive/remove `fixnear-local/`, and run Prettier/ESLint cleanup.
