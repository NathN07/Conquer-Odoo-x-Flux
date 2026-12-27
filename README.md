# Dharti Agri Rentals (धरती कृषि रेंटल्स)

A unified farm machinery rental management platform for **Dharti Agri Rentals** (40 villages near Indore: 8 tractors, 5 seed drills, 2 combine harvesters, 2 straw reapers, small tools store, and 10 operators).

**Live Web App:** https://dharti-agri-rentals.vercel.app

**New here? Read [STRUCTURE.md](STRUCTURE.md) to see which folder does what.**

---

## The Problem & Features Mapped to `docs/problem.pdf`

| Scene in `problem.pdf` | Implemented Solution |
|---|---|
| **Calls before the monsoon** | Unified **Request Inbox** (`/inbox`) for phone calls, manual **missed call** quick entry, WhatsApp text/voice notes, and **Farmer App** self-booking. Returning farmers' fields are saved once in canonical **acres** with district-configurable **bigha** conversion. |
| **After the 100 mm rain** | **Scheduler & Fair Queue** (`/scheduler`) ordered by request time then crop urgency, with audited manual queue overrides (`queue_override_audit`), sarpanch/farmer group discounts, inter-village travel buffers, server-enforced overlap prevention (`btree_gist` exclusion constraints), and **Bulk Rain Reschedule**. |
| **Stuck in the black soil** | **Operator Job Card** (Web `/job-card` + Expo Go `apps/mobile`) with start/end hour meter, actual acres, stuck-time & dispute flags (routed to **Manager Review**), private field photo upload (`job-photos`), diesel fill logging, and **on-screen farmer signature** or **4-digit OTP**. |
| **Whitefly in August** | **Small Tools Desk** (`/tools`) for battery sprayers & water pumps (`₹300/day`, `₹1,000` deposit), condition tracking, Asia/Kolkata calendar-day late fee calculation, itemised damage deductions, and deposit refunds. |
| **The wheat harvest in March** | **Fleet & Maintenance** (`/maintenance`) with engine-hour service alerts, pre-season spare parts inventory, instant breakdown reporting (notifying mechanic + waiting farmers), and automatic **straw reaper follow-up** requests after every combine harvest. |
| **The owner, after the wheat is sold** | **Owner Dashboard** (`/`) with Today / This Week / This Season toggle, **Total Money Owed (All-Time)**, **Who Owes Us**, **Machines** status strip, Recharts earnings vs diesel/repair & village dues charts, CSV/share export, and **Bills & Dues** (`/billing`) supporting Cash, UPI, and Mandi Credit (0% GST). |

---

## Architecture

- **Monorepo (`pnpm` workspaces)**:
  - `apps/web`: React 19, TypeScript (strict), Vite, Tailwind CSS v4, TanStack Query, React Router, Recharts.
  - `apps/mobile`: Expo SDK 58 (Expo Router, `expo-secure-store`, `expo-sqlite` offline queue, `expo-image-picker`, `expo-file-system`, `react-native-svg` touch signature) for **Farmers** (self-booking) and **Operators** (field job cards).
  - `packages/shared`: Canonical domain constants, district bigha-to-acre conversion, integer-paise billing & Asia/Kolkata calendar-day late fee helpers, Zod schemas, and generated Supabase database types.
  - `supabase/`: Postgres migrations, `btree_gist` exclusion constraints, `SECURITY DEFINER` / `SECURITY INVOKER` RPCs, Row-Level Security (RLS) for `owner`, `manager`, `staff`, `operator`, `mechanic`, and `farmer`, private `job-photos` storage bucket, and demo seed data (`is_demo = true`).

---

## Setup

1. **Install dependencies**:
   ```bash
   pnpm install
   ```
2. **Environment variables**:
   - Copy `.env.example` to `apps/web/.env.local` and `apps/mobile/.env.local` with your Supabase project URL and public anon/publishable key (never commit `.env.local` or put `service_role` keys in client apps).
3. **Database & Types**:
   ```bash
   npx supabase login
   npx supabase link --project-ref <PROJECT_REF>
   npx supabase db push --remote --include-seed
   npx supabase gen types typescript --linked > packages/shared/src/database.types.ts
   ```
4. **Run locally**:
   - Web: `pnpm dev:web` (`http://localhost:5173`)
   - Mobile (Expo Go on Android): `cd apps/mobile && npx expo start`
   - Checks: `pnpm build && pnpm typecheck && pnpm lint && pnpm test`

---

## Demo Roles (No Passwords Committed)

Set your demo password in an ignored `.env.local` (`DEMO_USER_PASSWORD`) when running `scripts/verify-live.mjs`:
- **Owner**: `owner@dharti-demo.com` (Full access + Rates & Settings)
- **Manager**: `manager@dharti-demo.com` (Inbox, Scheduler, Billing, Tools, Maintenance)
- **Operator**: `operator@dharti-demo.com` (Job Card only — web & Expo Go)
- **Mechanic**: `mechanic@dharti-demo.com` (Fleet & Maintenance only)
- **Farmer (Expo Go)**: Phone OTP login (e.g. `9826111001` for seeded returning farmer Babulal Patidar)

---

## Owner-Editable Assumptions (Where `problem.pdf` Gives No Value)

All defaults live in `owner_settings` and are editable by the Owner on `/settings` (existing confirmed bookings keep their frozen rates):
- **Straw Reaper rate**: `₹1,200 / acre`
- **Operator default hourly pay**: `₹150 / hour`
- **Farmer group booking discount**: `10%`
- **Small tool late fee**: `₹150 / day`
- **Stuck-time charge**: `0%` (excluded unless Manager approves partial/full charge)
- **Default inter-village travel buffer**: `30 minutes`
- **Default district bigha factor (Indore/Malwa)**: `0.625 acres / bigha`

---

## Simulated / Not Built

- **WhatsApp Cloud API (`WHATSAPP_MODE=simulate`)**: Outbound confirmations, rain reschedules, OTPs, bills, payment reminders, and breakdown alerts are logged in simple Hindi to `whatsapp_messages` in simulate mode. Live Meta Cloud API webhook/template sending is not connected.
- **Farmer & Job OTPs (Demo Mode Only)**: OTPs are hashed with SHA-256, expire, and have limited attempts on the server, but are also returned to the UI (`DEMO MODE ONLY`) so they can be tested without live WhatsApp/SMS delivery.
- **Android APK Build**: Tested in **Expo Go** (SDK 58) and verified via `npx expo export --platform android`; a standalone EAS `.apk` build has not been generated.
