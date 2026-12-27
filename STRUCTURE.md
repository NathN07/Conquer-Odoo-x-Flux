# Which folder does what

| Folder | What is inside | Change it when |
|---|---|---|
| `apps/web/` | Website used by owner, manager, mechanic and operator | you change the website |
| `apps/mobile/` | Phone app (Expo) for farmers and operators | you change the app |
| `packages/shared/` | Rules used by both: billing, units, constants, input checks, database types | a price or calculation rule changes |
| `supabase/migrations/` | Database tables, security rules and functions, in date order | the database changes (add a new file, never edit an old one) |
| `supabase/functions/` | Server code for farmer register/login and PIN reset | farmer login changes |
| `scripts/` | Helper scripts: create demo users, check the live setup | setting up or testing |
| `.github/workflows/` | Automatic checks that run on every push | the checks change |

## Website (`apps/web/src/`)

| Folder or file | What it does |
|---|---|
| `main.tsx`, `App.tsx` | Starts the site; decides which page each role can open |
| `pages/auth/` | Sign in and staff access request |
| `pages/dashboard/` | Owner dashboard and manager home |
| `pages/bookings/` | Request inbox, scheduler, job card, WhatsApp (simulated) |
| `pages/billing/` | Bills and payments |
| `pages/equipment/` | Machines, servicing, breakdowns, small tools |
| `pages/people/` | Staff approval, farmers and PIN reset |
| `pages/settings/` | Rates and business settings |
| `components/` | Reusable pieces: `layout/` (menu), `dashboard/` (map, calendar), `equipment/` (add forms), `bookings/` (signature), `ui/` (buttons, cards, inputs) |
| `lib/` | Supabase connection, data loading, login state, language, theme |
| `__tests__/` | Website tests |

## Phone app (`apps/mobile/`)

| Folder | What it does |
|---|---|
| `app/` | Screens: `index.tsx` (start and staff), `farmer/` (farmer), `job/` (operator job card) |
| `src/components/` | Reusable pieces such as the signature pad |
| `src/lib/` | Supabase connection and offline save/sync |

## Commands (run from the main folder)

`pnpm install`, then `pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm test`.
