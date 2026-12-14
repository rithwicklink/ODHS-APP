# Need Partner (React Native)

The partner app for Need, alongside the customer web app in [`../web`](../web/README.md).
It is for **service agencies and individual professionals** (cleaners, plumbers,
electricians, AC technicians) in Kozhikode: they get job requests from customers, accept
or decline them, start each visit with the customer's code and mark it complete. The
customer landing page calls this the "Partner APK".

Built with **Expo SDK 58 · React Native 0.88 · TypeScript · Expo Router · Zustand**.
It talks to the FastAPI backend in [`../backend`](../backend/README.md).

## Quick start

1. Start the backend so your phone can reach it (in `backend/`, see its README):
   ```bash
   uvicorn app.main:create_app --factory --reload --host 0.0.0.0
   ```
   For easy testing put `DEV_OTP_CODE=1234` in `backend/.env`: every sign-in code is then
   1234 (refused in production).
2. Start the app:
   ```bash
   cd partner-app
   npm install
   npm start          # scan the QR code with Expo Go (phone on the same Wi-Fi as the computer)
   ```
3. Sign in with **test sign-in**: a demo partner phone (below) and the code `1234`
   (without `DEV_OTP_CODE`, the code is printed in the backend log as "DEV SMS to …").

The app finds the API at the computer that runs `npm start`, port 8000. To use another
server, set `expo.extra.apiBaseUrl` in `app.json` (e.g. `"https://api.example.com/v1"`).
If the phone shows "Can't reach the Need server", allow port 8000 through the computer's
firewall (Windows: allow Python on Private networks).

**Demo partners** (from `python db/migrate.py up --demo`):

| Phone | Partner |
| --- | --- |
| 70000 00003 | Shaji Plumbing Works (individual). Book *Leaking Pipe & Tap Repair* on the website to send him a job |
| 70000 00002 | Malabar Deep Cleaners (agency with a team of 3) |
| 70000 00001 | Calicut CoolTech AC Care (agency with a team of 2) |
| 70000 00004 – 08 | Rajan K., Zamorin, ElectroFix, AquaFlow, BreezeCare |
| 70000 00009 | Fresh Start Electricals: shows "under review" |
| any other number | No business: shows "Registration coming soon" |

**Google sign-in** works in the browser preview (`npm run web`; add
`http://localhost:8081/auth` to the `partner_app` list in the backend's `ALLOWED_REDIRECTS`
and `http://localhost:8081` to `CORS_ORIGINS`). On a phone, Google only returns to
`localhost` or an `https://` address, so it needs the backend online at an `https://`
address first; use test sign-in until then.

| Script | What it does |
| --- | --- |
| `npm start` | Expo dev server |
| `npm run android` / `ios` / `web` | Start and open on a platform |
| `npm test` | Jest unit tests (API mapping, store, token refresh) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | `expo lint` |
| `npm run build:apk` | Installable Android APK through EAS (`preview` profile in `eas.json`) |

## Features

**Sign-in** (`src/app/(auth)`)
- **Continue with Google** (in-app browser), or **test sign-in** with phone + code until SMS is
  chosen. The session is kept on the phone and renewed automatically.
- After sign-in the app asks the server for the partner business (`GET /v1/partner/me`):
  - verified → the workspace
  - under review / not approved → a status screen with **Check again** and **Log out**
  - no business → "Registration coming soon" (registering from the app is a later step)

**Workspace** (`src/app/(tabs)`) — connected to the server
- **New job requests:** while the app is open it checks for new bookings every 15 seconds.
  A request pops up over every tab with the service, date, slot, area, price and what you
  earn, and counts down to the real deadline (15 minutes, or until the slot starts).
  **Accept** (agencies can pick a team member), **Decline** (with a reason the customer
  sees) or **Decide later** (it stays under Jobs → New). The customer's full name, phone and
  address appear only after you accept.
- **Time change requests:** when a customer asks to move a confirmed job, a popup shows the
  booked and the new time with a countdown: **Accept new time**, **Keep old time** (with a
  reason the customer sees) or **Decide later**. The job page shows the same request until
  it is answered. No answer keeps the original time.
- **Jobs:** New / Upcoming / Completed / Cancelled from the server (declined, missed and
  customer-cancelled jobs are labelled).
- **Job detail:** call or navigate to the customer, **start the visit with the customer's
  4-digit code** (checked by the server; 5 wrong tries lock it; only on the booked date)
  and **mark it complete** (Pay after service is then recorded as collected).
- **Home:** today's earnings and jobs, upcoming jobs, requests waiting for an answer.
- **Earnings:** from completed jobs, after the commission.

**Not saved to the server yet** (shown with a notice in the app): adding or editing
services, team members, business details, document upload and bank payouts.

Light and dark mode follow the system setting. The palette matches the web app's amber/orange theme.

## Project structure

```
partner-app/
├── app.json, eas.json         Expo + EAS build config (Android package com.need.partner)
└── src/
    ├── app/                   Expo Router screens (file = route)
    │   ├── _layout.tsx        Root stack: signed out → (auth), signed in → (tabs)
    │   ├── (auth)/            Welcome, sign-in (Google + test code)
    │   ├── (tabs)/            Home, Jobs, Services, Earnings, Profile (Home shows the
    │   │                      account status instead when not verified)
    │   ├── auth.tsx           Google sign-in return page
    │   ├── job/[id].tsx       Job detail: accept/decline, start with code, complete
    │   └── service/edit.tsx, team.tsx, profile-edit.tsx, documents.tsx
    ├── api/
    │   ├── http.ts            Fetch wrapper: base URL, tokens, refresh, ApiError
    │   ├── client.ts          partnerApi calls + mapping API answers to app types
    │   ├── session.ts         finishSignIn, loadAccount, signOut
    │   └── jobActions.ts      accept / decline / start / complete
    ├── hooks/useJobPings.ts   Checks for new jobs every 15 s while the app is open
    ├── store/                 Zustand store (persisted to AsyncStorage) + selectors
    ├── components/            UI kit, JobCard, JobOfferModal, AccountStatus
    ├── data/seed.ts           Kozhikode areas, service templates, document list
    ├── types/domain.ts        Shared domain model
    └── theme/                 Light/dark palette
```

## Next steps

1. **Partner registration** from the app (the old on-device wizard is in git history
   before this change) and saving services, team, documents and bank details.
2. **Push notifications** (`expo-notifications`) so new jobs arrive while the app is closed.
3. **SMS** for sign-in codes once a provider is chosen; then remove test sign-in.
4. **Secure storage:** move the refresh token from AsyncStorage to `expo-secure-store`
   before release.
5. **Build:** `npx eas-cli@latest build -p android --profile preview` produces the Partner APK.
