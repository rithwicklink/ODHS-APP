# Need database (PostgreSQL 16)

One file per table in `migrations/`, applied in numeric order. The schema
mirrors the domain model shared by the customer web app (`src/lib`) and the
partner app (`partner-app/src/types/domain.ts`).

## Running migrations

Run these from the `backend/` folder.

`migrate.py` applies pending files in order and records each one in a
`schema_migrations` table, so re-running only applies new files. Each file
runs in its own transaction.

```bash
pip install -r db/requirements.txt
export DATABASE_URL=postgresql://postgres:password@localhost:5432/need

python db/migrate.py --seed      # apply migrations + reference data
python db/migrate.py --demo      # ... + demo partners, services, areas and reviews (development only)
python db/migrate.py status      # applied / pending / changed files
python db/migrate.py --dry-run   # show what would run
python db/migrate.py test        # run db/tests/*.sql (rolls back)
```

Once a file has been applied to a shared database, don't edit it; add a new
numbered file. The runner stores a checksum and stops if an applied file changes.

| # | Table | Purpose |
|---|---|---|
| 000 | — | Extensions, enums, domains (`phone_in`, `money_inr`), `set_updated_at()` |
| 001 | `users` | People: customers, partner owners, ops staff |
| 002 | `oauth_accounts` | Linked Google accounts (Google `sub`) |
| 003 | `oauth_logins` | In-flight Google sign-ins: state, PKCE, one-time exchange code |
| 004 | `otp_codes` | Hashed SMS OTPs (phone sign-in, phone verification) |
| 005 | `auth_sessions` | API sessions per device (refresh hash only) |
| 006 | `device_tokens` | Push tokens for job pings / notifications |
| 007 | `cities` | Cities Need runs in; `is_live` controls launch (Kozhikode first) |
| 008 | `localities` | Neighbourhoods within a city |
| 009 | `addresses` | Customer saved addresses |
| 010 | `service_categories` | Cleaning, Plumbing, Electrical, AC Repair |
| 011 | `time_slots` | Visit windows incl. Express |
| 012 | `partners` | Agencies & individual pros, KYC status, commission, rating |
| 013 | `partner_categories` | Partner ↔ category |
| 014 | `partner_service_areas` | Partner ↔ locality |
| 015 | `partner_documents` | KYC documents and review state |
| 016 | `partner_bank_accounts` | Payout accounts (encrypted number) |
| 017 | `team_members` | Agency staff assignable to jobs |
| 018 | `service_templates` | Starter services for registration |
| 019 | `services` | Partner listings = customer catalogue |
| 020 | `bookings` | `KC-xxxx` booking / job with OTP, commission, lifecycle |
| 021 | `booking_offers` | Live job pings (accept / decline / expire) |
| 022 | `booking_events` | Status history (trigger-written) |
| 023 | `reviews` | Ratings; triggers keep service/partner averages current |
| 024 | `sellers` | Supplies shops |
| 025 | `product_categories` | Cleaning, Electrical, Repair & Tools |
| 026 | `products` | Supplies catalogue |
| 027 | `cart_items` | Shopping bag |
| 028 | `product_orders` | `ORD-xxxx` supplies orders |
| 029 | `product_order_items` | Order lines |
| 030 | `payments` | Gateway / cash transactions for bookings or orders |
| 031 | `payouts` | Partner withdrawals (UTR reference) |
| 032 | `partner_ledger` | Append-only partner balance ledger |
| 033 | views | `catalogue_services` (ServiceItem shape), `partner_balances` |
| 034 | `users.gender` | Optional gender (onboarding / profile) |

## Sign-in

Google sign-in is primary and phone OTP secondary. Google uses the OAuth 2.0
Authorization Code flow run by the API (with PKCE): the API redirects the user
to Google, receives the code on its callback, exchanges it with Google, links
the account in `oauth_accounts`, and hands the app a one-time code from
`oauth_logins` to collect its session. Google users verify a phone by OTP
before their first booking.

## Cities

Kozhikode is the launch city, but nothing is tied to it. Partners, addresses,
bookings, sellers and orders all carry a `city_id`. To open a new city, insert it
into `cities` with `is_live = false`, add its `localities`, and onboard partners;
then set `is_live = true, launched_at = now()`. The `catalogue_services` view only
lists live cities.

Enum values are lower snake case (`agency`, `in_progress`); the API maps them
to the app labels (`Agency`, `InProgress`).
