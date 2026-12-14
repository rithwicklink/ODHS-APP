# Need API (FastAPI)

Backend for the Need customer web app and partner app. It uses the PostgreSQL
schema in [`db/`](db/README.md).

Implemented so far: **sign-in**, **profile & addresses**, the **service catalogue** and **bookings**
(customer booking + partner accept/decline/start/complete).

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
To test on a phone without reading the log, set a fixed test code in `.env`:
`DEV_OTP_CODE=1234` (every sign-in code is then 1234; refused in production).

**Partner app on a phone (Expo Go):** start the API so other devices on your Wi-Fi can
reach it: `uvicorn app.main:create_app --factory --reload --host 0.0.0.0`. The app finds
the API at your computer's address, port 8000. If the phone can't connect, allow port
8000 through the computer's firewall (Windows asks the first time; choose Private networks).

**Partner app in a browser** (`npx expo start --web`, port 8081): add
`http://localhost:8081` to `CORS_ORIGINS`, and for Google sign-in add
`http://localhost:8081/auth` to the `partner_app` list in `ALLOWED_REDIRECTS`.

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
  `freeCancellationHours` (columns on `cities`, migration 035). Fees are ₹0 for now
  and are copied onto each booking when it is made.
- **Photos** live in `service_photos` (migration 035). Partners will upload them from
  the partner app once file storage is chosen; until then services show no photos.

Only active services from **verified** partners in **live** cities are listed.
Until partners can register, `python db/migrate.py --demo` loads demo data (`db/demo/`):
8 partners with 13 services, the areas each one serves, team members for two agencies,
one partner still under review, and demo customers with completed past bookings and
reviews (so ratings come from real reviews). It refuses to run when `ENVIRONMENT=production`.

Demo partner sign-in phones (partner app, test code):

| Phone | Partner |
|---|---|
| 70000 00001 | Calicut CoolTech AC Care (agency, team of 2) |
| 70000 00002 | Malabar Deep Cleaners (agency, team of 3) |
| 70000 00003 | Shaji Plumbing Works (individual) — *Leaking Pipe & Tap Repair* |
| 70000 00004 | Rajan K. (Master Electrician) |
| 70000 00005 – 08 | Zamorin Car & Sofa Spa, ElectroFix, AquaFlow, BreezeCare |
| 70000 00009 | Fresh Start Electricals — under review (no jobs) |
| any other number | No business: "Registration coming soon" |

## Booking endpoints

All need `Authorization: Bearer <accessToken>`.

Customer (web app):

| Method | Path | What it does |
|---|---|---|
| POST | `/v1/bookings` | Book: `{serviceId (slug), date, timeSlotId, addressId, notes?, paymentMethod: "pay_after" \| "pay_now"}`. Returns the booking with its `code` (e.g. `KC-1001`), `startOtp` and `respondBy` |
| GET | `/v1/bookings?view=upcoming\|past&limit=20&offset=0` | My bookings. Upcoming = waiting, confirmed, in progress; past = completed and cancelled |
| GET | `/v1/bookings/{code}` | One booking with its status history (`events`) |
| POST | `/v1/bookings/{code}/cancel` | Cancel (`{reason?}`) while waiting or confirmed |
| POST | `/v1/bookings/{code}/reschedule` | Change the date and slot (`{date, timeSlotId}`). While waiting: applies at once and the provider's 15 minutes start again. Once confirmed: a request the provider accepts or declines (see rules) |
| POST | `/v1/bookings/{code}/review` | Rate a completed booking (`{rating: 1-5, comment?}` up to 1000 characters). Adds or changes the review for 30 days after completion (`review_locked` after) |
| GET | `/v1/bookings/{code}/alternatives` | After a decline or no answer: up to 5 other providers of the same category who serve the address's area and are free in the same date and slot (`slotOpen: false` once it has passed) |

Each booking also has `provider.phone` and `provider.memberPhone` (only while confirmed
or in progress), `address.id`, `reschedules` (oldest first), `pendingReschedule`,
`canReschedule`, `reschedulesLeft`, `review` (with `editableUntil`) and `canReview`.

Partner (partner app; signed in with Google or the test code and `app: "partner_app"`):

| Method | Path | What it does |
|---|---|---|
| GET | `/v1/partner/me` | My business: name, type, `verificationStatus` (pending/verified/rejected), areas, categories, `team`, `services`, `offerTimeoutMinutes`. Works before verification; 404 `not_a_partner` when the account has no business |

Jobs (verified partners only):

| Method | Path | What it does |
|---|---|---|
| GET | `/v1/partner/jobs?tab=new\|upcoming\|completed\|cancelled` | Jobs. New jobs show the customer's first name and area only |
| GET | `/v1/partner/jobs/{code}` | One job. Full name, phone and address appear once accepted |
| POST | `/v1/partner/jobs/{code}/accept` | Accept (`{memberId?}` to assign an agency team member) |
| POST | `/v1/partner/jobs/{code}/decline` | Decline (`{reason?}`); the customer sees "Declined by provider" |
| POST | `/v1/partner/jobs/{code}/start` | Start with the customer's 4-digit code (`{code}`) |
| POST | `/v1/partner/jobs/{code}/complete` | Mark done; "pay after service" becomes collected |
| POST | `/v1/partner/jobs/{code}/reschedule/accept` | Accept the customer's time change; the job moves (same start code) |
| POST | `/v1/partner/jobs/{code}/reschedule/decline` | Keep the original time (`{reason?}`, shown to the customer) |

Rules:

- **Changing the time (reschedule):** up to 2 per booking (every request counts), one
  open request at a time, not once started, and once confirmed only until the
  free-cancellation time. A request holds the new slot (it counts towards the provider's
  capacity, view `partner_slot_holds`) and must be answered within the city's offer
  timeout, or before the new slot starts if sooner. Declined or unanswered (`expired`):
  the booking keeps its original time. Cancelling or starting closes an open request.
  Express can't be chosen as a new time. Tables: `booking_reschedules`,
  `bookings.reschedule_count` (migration 037).
- **Provider must answer in 15 minutes** (per city: `cities.offer_timeout_minutes`), or
  before the slot starts if that is sooner. If not, the booking is cancelled as
  "Provider didn't respond" (`cancelCode: "no_response"`). A background check runs every
  minute (`OFFER_EXPIRY_INTERVAL_SECONDS`, 0 turns it off) and every read checks too.
- **Booking checks:** your phone number must be saved, the address must be yours and in
  an area the provider serves (`area_not_served`), and the slot must still be open
  (`slot_unavailable` with a `reason`: past, full, …). The same slot capacity as the
  catalogue applies, so two people can't book the last place.
- **Cancelling:** free any time while waiting. Once confirmed it is still allowed inside
  the free-cancellation window but marked `lateCancellation: true` (no fee yet).
- **Pay now** is a placeholder: the booking is saved with `paymentStatus: "pending"`
  (shown as unpaid). Pay after service is `pay_after_service`, then `collected`.
- **Start code:** 5 wrong tries lock it (`start_code_locked`); jobs can't start before
  their date (`too_early`).
- Every status change is logged in `booking_events` with who did it (customer,
  partner or system). Migration 036 adds the fee columns, `cancel_code`,
  `late_cancellation`, the `KC-1001…` code sequence and the respond time.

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
- **Online payment.** Pay now only saves the booking as unpaid.
- **Partner registration** from the app, and saving services, team, documents and
  bank details from the partner app.
- **Push notifications** for new jobs (the partner app checks every 15 s while open).
- **The other endpoint groups** from the API plan (admin, …).
- **Notifications for customers** outside the website (SMS / push / email). The website
  shows booking changes while it is open, and on the next visit.
- **GST invoices.** The website's receipt is marked "not a tax invoice".
