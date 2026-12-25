# Need customer web app (SvelteKit)

The web app customers use to book home services and buy supplies.
Built with **SvelteKit · Svelte 5 · Tailwind**. See the [repository README](../README.md)
for the other parts of Need.

```sh
cd web
npm install
npm run dev
```

Sign-in, the profile and the services catalogue use the real API in
[`../backend`](../backend/README.md). Bookings and sales are still in-memory mocks.

## Sign-in and the API

1. Start the backend (see its README) on `http://localhost:8000`.
2. Optional: `cp .env.example .env` if the API runs on another URL (`PUBLIC_API_BASE_URL`).
3. `npm run dev` and open `http://localhost:5173` (this exact origin is the one the
   backend allows for CORS and the Google redirect).

How it works:

- **Continue with Google** sends the browser to `GET /v1/auth/google/login?app=customer_web`.
  The backend talks to Google and comes back to `/auth/callback?code=…`, which swaps the
  one-time code for a session (`POST /v1/auth/exchange`).
- **Mobile number** sends an OTP (`POST /v1/auth/otp/send`) and verifies it
  (`POST /v1/auth/otp/verify`). In development the backend prints the code in its log.
- The access token is kept in memory only. The refresh token is an httpOnly cookie set by
  the API, so a page reload calls `POST /v1/auth/refresh` to sign back in.
- Pages under `src/routes/(app)` need a signed-in user; others are sent to `/`.
- **Setup after sign-in:** until the user has a name, a mobile number and an
  address (`needsOnboarding` from the API), the landing page shows the setup steps:
  name & gender → mobile number (skipped if the account has one, e.g. OTP users) →
  location. Signed-in pages send unfinished users back there.
- **Mobile number without SMS:** there is no SMS service yet, so a number typed in
  during setup or on the profile page is saved without a code and shown as
  "Not verified". The code screens can come back once SMS is connected
  (`sendPhoneCode` / `verifyPhone` in `src/lib/api/me.ts`).
- **My Profile** (`/profile`, person icon in the top bar): edit name, gender, mobile
  number and saved addresses (add, edit, set default, delete).

## Services catalogue

Services, categories and time slots come from the public catalogue endpoints (no sign-in
needed). For sample services on your machine, load the dev-only demo data once:
`python db/migrate.py up --demo` (in `backend/`).

- **Services** (`/services`): filter by category, agency/person, area served, search and
  "Available today"; sort by rating, most booked or price; 12 at a time with **Load more**.
  It starts with the area of your default address. Filters are kept in the link
  (e.g. `/services?category=plumbing&locality=all&sort=price_asc&today=1`), so Back,
  reload and shared links keep them.
- **Service page** (`/services/<slug>`): photos (or a category banner), description,
  what's included, the provider, customer reviews (5 at a time), more services from the
  same provider and a **Book now** button. Fees and the cancellation window come from
  the city's settings in the API.
- **Home** (`/dashboard`): category counts, most-booked services and top agencies.
- **Slot selection** (`/slot-select?service=<slug>`): a scrollable strip of 30 days ahead and that service's
  time slots; slots that have passed, Express on later days, and slots where the provider
  is fully booked ("Full") can't be picked. The total includes the city's fees.
- **Address:** slot selection lists your saved addresses and starts with the default one.
  Addresses in areas the provider doesn't serve can't be picked; add or edit them in
  Profile.
- **Confirm** sends the booking to the API (`POST /v1/bookings`). The provider then has
  15 minutes to accept; the page shows the booking code and the start code. Pay now
  saves the booking as unpaid until online payment is added. Opening Confirm without a
  chosen service goes back to `/services`.
- **My Bookings** (`/history`): Upcoming and Past tabs with the real status (waiting,
  confirmed, declined, didn't respond, cancelled, completed), the start code, Cancel
  (with an optional reason; a warning when it's late) and Book again. It refreshes every
  20 seconds, and the clock icon in the header shows a dot when you have upcoming bookings.
  Completed jobs not yet rated show **Rate this service**.
- **Booking page** (`/history/<code>`): timeline (booked, accepted, time changes, started,
  completed, cancelled with who and why), visit details, start code, price breakdown and
  payment, refreshed every 20 seconds. Actions:
  - **Change date & time** (up to 2 times): while waiting it applies at once; once
    confirmed the provider must accept, and until then the old time stays.
  - **Call** the provider (and the assigned team member) while confirmed or in progress.
  - **Other providers free at this time** after a decline or no answer, with **Book this
    instead** (Confirm opens with the same date, slot, address and notes).
  - **Rate this service** (1–5 stars and a comment, editable for 30 days); it appears on
    the service page.
  - **Receipt** (`/history/<code>/receipt`) for completed jobs: **Print / Save as PDF**
    uses the browser's own print; marked "not a tax invoice".
- **Status notices** on every signed-in page: accepted, couldn't take it, didn't respond,
  started, completed, new time accepted or declined. Checked every 20 seconds; the browser
  remembers what it last saw, so changes made while you were away show on your next visit.

Code: `src/lib/api/catalogue.ts` and `src/lib/api/bookings.ts` (calls and types),
`src/lib/components/` (DateStrip, RescheduleDialog, ReviewBox, StatusNotices),
`src/lib/booking-timeline.ts`,
`src/lib/state/booking.svelte.ts` (the booking being made), `src/lib/catalogue-style.ts` (icon and
colour per category).

Code: `src/lib/api/` (HTTP client, auth, profile/address calls), `src/lib/state/session.svelte.ts`
(who is signed in), `src/routes/auth/callback/` (Google return page),
`src/routes/(app)/profile/` and `src/lib/components/AddressForm.svelte`.

---

# sv

Everything you need to build a Svelte project, powered by [`sv`](https://github.com/sveltejs/cli).

## Creating a project

If you're seeing this, you've probably already done this step. Congrats!

```sh
# create a new project
npx sv create my-app
```

To recreate this project with the same configuration:

```sh
# recreate this project
npx sv@1.3.0 create --template minimal --types ts --add prettier eslint tailwindcss="plugins:typography" sveltekit-adapter="adapter:node" --install npm ODHS-app
```

## Adding features

Add features to your project with `sv add`:

```sh
npx sv add
```

For example, to add Tailwind CSS:

```sh
npx sv add tailwindcss
```

## Developing

Once you've created a project and installed dependencies with `npm install` (or `pnpm install` or `yarn`), start a development server:

```sh
npm run dev

# or start the server and open the app in a new browser tab
npm run dev -- --open
```

## Building

To create a production version of your app:

```sh
npm run build
```

You can preview the production build with `npm run preview`.
