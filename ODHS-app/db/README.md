# Need database (PostgreSQL 16)

One file per table in `migrations/`, applied in numeric order. The schema
mirrors the domain model shared by the customer web app (`src/lib`) and the
partner app (`partner-app/src/types/domain.ts`).

```bash
DATABASE_URL=postgres://user:pass@localhost:5432/need ./db/migrate.sh --seed
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/tests/smoke_test.sql   # rolls back
```

| # | Table | Purpose |
|---|---|---|
| 000 | — | Extensions, enums, domains (`phone_in`, `money_inr`), `set_updated_at()` |
| 001 | `users` | People, linked to Firebase Auth (Google sign-in or phone OTP) |
| 002 | `device_tokens` | Push tokens for job pings / notifications |
| 003 | `cities` | Cities Need runs in; `is_live` controls launch (Kozhikode first) |
| 004 | `localities` | Neighbourhoods within a city |
| 005 | `addresses` | Customer saved addresses |
| 006 | `service_categories` | Cleaning, Plumbing, Electrical, AC Repair |
| 007 | `time_slots` | Visit windows incl. Express |
| 008 | `partners` | Agencies & individual pros, KYC status, commission, rating |
| 009 | `partner_categories` | Partner ↔ category |
| 010 | `partner_service_areas` | Partner ↔ locality |
| 011 | `partner_documents` | KYC documents and review state |
| 012 | `partner_bank_accounts` | Payout accounts (encrypted number) |
| 013 | `team_members` | Agency staff assignable to jobs |
| 014 | `service_templates` | Starter services for registration |
| 015 | `services` | Partner listings = customer catalogue |
| 016 | `bookings` | `KC-xxxx` booking / job with OTP, commission, lifecycle |
| 017 | `booking_offers` | Live job pings (accept / decline / expire) |
| 018 | `booking_events` | Status history (trigger-written) |
| 019 | `reviews` | Ratings; triggers keep service/partner averages current |
| 020 | `sellers` | Supplies shops |
| 021 | `product_categories` | Cleaning, Electrical, Repair & Tools |
| 022 | `products` | Supplies catalogue |
| 023 | `cart_items` | Shopping bag |
| 024 | `product_orders` | `ORD-xxxx` supplies orders |
| 025 | `product_order_items` | Order lines |
| 026 | `payments` | Gateway / cash transactions for bookings or orders |
| 027 | `payouts` | Partner withdrawals (UTR reference) |
| 028 | `partner_ledger` | Append-only partner balance ledger |
| 029 | views | `catalogue_services` (ServiceItem shape), `partner_balances` |

## Sign-in

Authentication is handled by Firebase: Google sign-in first, phone OTP
(Firebase Phone Auth) second. The API verifies the Firebase ID token on each
request and looks the user up by `users.firebase_uid`, so the database stores
no passwords, OTPs or sessions.

## Cities

Kozhikode is the launch city, but nothing is tied to it. Partners, addresses,
bookings, sellers and orders all carry a `city_id`. To open a new city, insert it
into `cities` with `is_live = false`, add its `localities`, and onboard partners;
then set `is_live = true, launched_at = now()`. The `catalogue_services` view only
lists live cities.

Enum values are lower snake case (`agency`, `in_progress`); the API maps them
to the app labels (`Agency`, `InProgress`).
