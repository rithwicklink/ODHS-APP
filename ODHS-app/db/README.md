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
| 001 | `users` | Phone-based login identity (customers, partner owners, ops) |
| 002 | `otp_codes` | Hashed login OTPs |
| 003 | `auth_sessions` | Refresh-token sessions per device |
| 004 | `device_tokens` | Push tokens for job pings / notifications |
| 005 | `cities` | Cities Need runs in; `is_live` controls launch (Kozhikode first) |
| 006 | `localities` | Neighbourhoods within a city |
| 007 | `addresses` | Customer saved addresses |
| 008 | `service_categories` | Cleaning, Plumbing, Electrical, AC Repair |
| 009 | `time_slots` | Visit windows incl. Express |
| 010 | `partners` | Agencies & individual pros, KYC status, commission, rating |
| 011 | `partner_categories` | Partner ↔ category |
| 012 | `partner_service_areas` | Partner ↔ locality |
| 013 | `partner_documents` | KYC documents and review state |
| 014 | `partner_bank_accounts` | Payout accounts (encrypted number) |
| 015 | `team_members` | Agency staff assignable to jobs |
| 016 | `service_templates` | Starter services for registration |
| 017 | `services` | Partner listings = customer catalogue |
| 018 | `bookings` | `KC-xxxx` booking / job with OTP, commission, lifecycle |
| 019 | `booking_offers` | Live job pings (accept / decline / expire) |
| 020 | `booking_events` | Status history (trigger-written) |
| 021 | `reviews` | Ratings; triggers keep service/partner averages current |
| 022 | `sellers` | Supplies shops |
| 023 | `product_categories` | Cleaning, Electrical, Repair & Tools |
| 024 | `products` | Supplies catalogue |
| 025 | `cart_items` | Shopping bag |
| 026 | `product_orders` | `ORD-xxxx` supplies orders |
| 027 | `product_order_items` | Order lines |
| 028 | `payments` | Gateway / cash transactions for bookings or orders |
| 029 | `payouts` | Partner withdrawals (UTR reference) |
| 030 | `partner_ledger` | Append-only partner balance ledger |
| 031 | views | `catalogue_services` (ServiceItem shape), `partner_balances` |

## Cities

Kozhikode is the launch city, but nothing is tied to it. Partners, addresses,
bookings, sellers and orders all carry a `city_id`. To open a new city, insert it
into `cities` with `is_live = false`, add its `localities`, and onboard partners;
then set `is_live = true, launched_at = now()`. The `catalogue_services` view only
lists live cities.

Enum values are lower snake case (`agency`, `in_progress`); the API maps them
to the app labels (`Agency`, `InProgress`).
