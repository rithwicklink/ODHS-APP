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
| 005 | `localities` | Kozhikode areas |
| 006 | `addresses` | Customer saved addresses |
| 007 | `service_categories` | Cleaning, Plumbing, Electrical, AC Repair |
| 008 | `time_slots` | Visit windows incl. Express |
| 009 | `partners` | Agencies & individual pros, KYC status, commission, rating |
| 010 | `partner_categories` | Partner ↔ category |
| 011 | `partner_service_areas` | Partner ↔ locality |
| 012 | `partner_documents` | KYC documents and review state |
| 013 | `partner_bank_accounts` | Payout accounts (encrypted number) |
| 014 | `team_members` | Agency staff assignable to jobs |
| 015 | `service_templates` | Starter services for registration |
| 016 | `services` | Partner listings = customer catalogue |
| 017 | `bookings` | `KC-xxxx` booking / job with OTP, commission, lifecycle |
| 018 | `booking_offers` | Live job pings (accept / decline / expire) |
| 019 | `booking_events` | Status history (trigger-written) |
| 020 | `reviews` | Ratings; triggers keep service/partner averages current |
| 021 | `sellers` | Supplies shops |
| 022 | `product_categories` | Cleaning, Electrical, Repair & Tools |
| 023 | `products` | Supplies catalogue |
| 024 | `cart_items` | Shopping bag |
| 025 | `product_orders` | `ORD-xxxx` supplies orders |
| 026 | `product_order_items` | Order lines |
| 027 | `payments` | Gateway / cash transactions for bookings or orders |
| 028 | `payouts` | Partner withdrawals (UTR reference) |
| 029 | `partner_ledger` | Append-only partner balance ledger |
| 030 | views | `catalogue_services` (ServiceItem shape), `partner_balances` |

Enum values are lower snake case (`agency`, `in_progress`); the API maps them
to the app labels (`Agency`, `InProgress`).
