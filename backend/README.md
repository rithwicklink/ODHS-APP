# Need API (FastAPI)

Backend for the Need customer web app and partner app. It uses the PostgreSQL
schema in [`db/`](db/README.md).

Implemented so far: **sign-in**, **profile & addresses**, and the **service catalogue**.

## Run locally

```bash
cd backend
python -m venv .venv
source .venv/bin/activate              # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
cp .env.example .env                   # then fill in the values
python db/migrate.py --seed           # create the tables (uses DATABASE_URL)
python db/migrate.py --demo           # optional: demo services, areas and reviews to browse (development only)
uvicorn app.main:create_app --factory --reload
```

Interactive docs: http://localhost:8000/v1/docs

In development, OTP codes are printed in the server log instead of being sent by SMS.

## Tests

The tests create a temporary database, so they need a Postgres user that is
allowed to create databases:

```bash
export TEST_DATABASE_URL=postgresql://postgres:password@localhost:5432/postgres
pytest
```

Google and SMS are faked, so the tests make no network calls.

## Auth endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/v1/auth/google/login?app=&redirect=` | Start Google sign-in; redirects to Google |
| GET | `/v1/auth/google/callback` | Google returns here; redirects to the app with `?code=` or `?error=` |
| POST | `/v1/auth/exchange` | Swap the one-time code for tokens |
| POST | `/v1/auth/otp/send` | Send an SMS sign-in code |
| POST | `/v1/auth/otp/verify` | Sign in with the code |
| POST | `/v1/auth/refresh` | New access token (rotates the refresh token) |
| POST | `/v1/auth/logout` | Sign out this device |

The sign-in responses include `needsOnboarding`: true until the user has a name,
a phone number (verified or not) and at least one saved address (the customer setup screen).

**Phone numbers without SMS:** until an SMS service is connected, the apps save the
number with `PATCH /v1/me {"phone": ...}`. It is stored unverified (`phoneVerified: false`).
It becomes verified when that number signs in with an OTP or uses `/v1/me/phone/verify`.
Proving a number with a code wins: an account that only typed the number in loses it
(and is asked for a number again at setup).

## Catalogue endpoints (public, no sign-in)

| Method | Path | Purpose |
|---|---|---|
| GET | `/v1/categories?city=kozhikode` | Categories with the number of services in the city |
| GET | `/v1/cities/{city}/services` | Services customers can book. Query: `category` (code), `q` (search), `availableToday`, `providerType` (`agency`/`individual`), `locality` (id of a locality the provider serves), `sort` (`rating`, `popular`, `price_asc`, `price_desc`), `limit` (max 50), `offset`. Returns `{items, total, limit, offset}` |
| GET | `/v1/services/{slug}` | One service with its provider, `photos`, `moreFromProvider` (up to 4) and the city `policy` |
| GET | `/v1/services/{slug}/reviews?limit=10&offset=0` | Reviews, newest first (hidden ones left out), with `summary` (average, count, stars breakdown). Names are shown as "Asha M." |
| GET | `/v1/services/{slug}/time-slots?date=YYYY-MM-DD` | Slots for this service: like `/v1/time-slots`, and also closed when the provider is full (`reason: "full"`) or, today, when the service takes no same-day bookings (`"no_same_day"`) |
| GET | `/v1/time-slots?city=kozhikode&date=YYYY-MM-DD` | Slots for a date (default today, city time). Today: started slots are `available: false`; Express is today only, until the last slot ends. Up to 30 days ahead. Each slot has a `reason` when not available. |

Rules behind these answers:

- **Slot capacity:** a provider can take as many bookings in one slot as it has
  people: an individual 1, an agency its `staff_count`. Bookings of any of the
  provider's services count; cancelled ones do not.
- **`availableToday`** on a service is true when the service takes same-day
  bookings and at least one of today's slots has not started and still has room.
- **`policy`** (every service item): the city's `visitingFee`, `platformFee` and
  `freeCancellationHours` (columns on `cities`, migration 035). The cancellation
  rule is enforced once the bookings API adds cancelling.
- **Photos** live in `service_photos` (migration 035). Partners will upload them from
  the partner app once file storage is chosen; until then services show no photos.

Only active services from **verified** partners in **live** cities are listed.
Until partners can register, `python db/migrate.py --demo` loads demo data (`db/demo/`):
8 partners with 13 services, the areas each one serves, and demo customers with
completed past bookings and reviews (so ratings come from real reviews). It refuses to
run when `ENVIRONMENT=production`.

## Profile and address endpoints

All need `Authorization: Bearer <accessToken>`, except `/v1/cities/...`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/v1/me` | Signed-in user's profile (+ `phoneVerified`, `needsPhone`, `needsOnboarding`) |
| PATCH | `/v1/me` | Change `fullName`, `gender` (`male`, `female`, `other`, `prefer_not_to_say`) and/or `phone` (saved unverified; `409 phone_in_use` if another account has it) |
| POST | `/v1/me/phone/send` | Send a code to verify a number (for when SMS is connected) |
| POST | `/v1/me/phone/verify` | Save the number as verified with the code |
| GET | `/v1/me/addresses` | Saved addresses, default first |
| POST | `/v1/me/addresses` | Save an address (the first one becomes the default) |
| PATCH | `/v1/me/addresses/{id}` | Edit an address; `{"isDefault": true}` makes it the default |
| DELETE | `/v1/me/addresses/{id}` | Delete an address (the newest other one becomes the default; the last one can't be deleted) |
| GET | `/v1/cities/{slug}/localities` | Localities served in a city, e.g. `kozhikode` |

### Google sign-in from the apps

1. Open `GET /v1/auth/google/login?app=partner_app&redirect=need-partner://auth`
   in a browser tab (web) or an in-app browser (mobile, e.g. `expo-web-browser`).
2. After Google, the browser lands on `redirect` with `?code=...`, or `?error=...`
   if sign-in failed. Possible errors: `access_denied`, `login_expired`,
   `state_mismatch`, `account_blocked`, `account_conflict`, `email_not_verified`,
   `google_exchange_failed`, `google_unavailable`, `google_error`.
3. `POST /v1/auth/exchange {"code": "..."}` within 60 seconds. The code works once.

`redirect` must be listed for that app in `ALLOWED_REDIRECTS`.

### Tokens

- **Access token:** a JWT valid for 15 minutes. Send it as `Authorization: Bearer <token>`.
- **Refresh token:** lasts 30 days, renewed on each use, and replaced on every
  `/auth/refresh`, so always keep the newest one.
  - Mobile apps get it in the response body and send it back as `{"refreshToken": "..."}`.
  - Web apps (`customer_web`, `admin_web`) get it as an httpOnly cookie, and the
    body has `refreshToken: null`. Call the API with `credentials: "include"`.

Sign-in responses include `isNewUser`, `needsPhone` (no verified phone yet,
which is required before booking) and `hasPartner` (has registered a business).

### Errors

Every error has the same shape:

```json
{"error": {"code": "otp_invalid", "message": "Incorrect code", "attemptsLeft": 4}}
```

## Not done yet

- **Real SMS sending.** Only the development console sender exists. Production
  won't start with it; add a provider (e.g. MSG91 after DLT registration) in
  `app/auth/sms.py`.
- **The other endpoint groups** from the API plan.
