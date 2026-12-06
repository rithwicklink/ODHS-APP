# Need Partner (React Native)

The mobile twin of the Need customer web app in [`../web`](../web/README.md). This app
is for **service agencies and individual professionals** (cleaners, plumbers,
electricians, AC technicians) in Kozhikode. They register their business, list services,
receive live job requests from customers, and track earnings. The customer
landing page calls this the "Partner APK".

Built with **Expo SDK 58 · React Native 0.88 · TypeScript · Expo Router · Zustand**.

## Quick start

```bash
cd partner-app
npm install
npm start          # scan the QR code with Expo Go, or press a / i / w
```

**Demo account:** sign in with `98765 43210` and any 4-digit OTP to open a fully
populated, verified agency (Malabar Deep Cleaners). Any other number goes through
the full registration flow.

| Script | What it does |
| --- | --- |
| `npm start` | Expo dev server |
| `npm run android` / `ios` / `web` | Start and open on a platform |
| `npm test` | Jest unit tests (store, job lifecycle, earnings) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | `expo lint` |
| `npm run build:apk` | Installable Android APK through EAS (`preview` profile in `eas.json`) |

## Features

**Onboarding & registration** (`src/app/(auth)`)
- Phone + OTP sign-in
- 6-step registration wizard: partner type (Agency / Individual) → business details
  (staff count and GSTIN for agencies, years of experience for individuals) → categories,
  base location and service areas → starter services prefilled from the customer
  catalogue → KYC documents (the document list adapts, e.g. a KSEB licence for
  electricians) and payout bank account → review and submit
- The account stays *under review* until verified. Job requests only arrive after approval.

**Partner workspace** (`src/app/(tabs)`)
- **Home:** online/offline switch, today's stats, upcoming jobs, quick actions
- **Live job pings:** a full-screen request with a 30 s countdown and accept/decline. It appears above every tab.
- **Jobs:** upcoming / completed / cancelled. In job detail you can call or navigate to the customer,
  assign a team member (agencies), **start the visit with the customer's 4-digit Service
  Start OTP**, record cash collected, and complete the job with a commission breakdown.
- **Services:** add, edit, pause, or delete services, with a live preview of how the listing
  looks in the customer app
- **Earnings:** withdrawable balance, payout requests, a 7-day chart, cash collected, payout history
- **Profile:** business details, service areas, verification documents, team management (agencies), log out

Light and dark mode follow the system setting. The palette matches the web app's amber/orange theme.

## How it connects to the customer web app

The customer app (`../web/src`, SvelteKit) still uses in-memory mocks, and so does this app. The shared
FastAPI backend in [`../backend`](../backend/README.md) is being built (sign-in is done). This app mirrors
the web app's domain model so the backend can serve both:

| Customer web app | Partner app |
| --- | --- |
| `ServiceItem` (`web/src/lib/data/services.ts`) | `ServiceItem` + `PartnerService` in `src/types/domain.ts`; `toCustomerListing()` projects one to the other |
| `BookedOrder` with `KC-xxxx` id and 4-digit `otp` (`web/src/lib/state/booking.svelte.ts`) | `Job`: the same id, and the partner enters the customer's OTP to start the visit |
| `providerType: 'Agency' \| 'Individual'` | Chosen during registration |
| Kozhikode localities, time slots, categories | Reused in `src/data/seed.ts` |

## Project structure

```
partner-app/
├── app.json, eas.json         Expo + EAS build config (Android package com.need.partner)
└── src/
    ├── app/                   Expo Router screens (file = route)
    │   ├── _layout.tsx        Root stack, auth guard via Stack.Protected
    │   ├── (auth)/            Welcome, login (OTP), registration wizard
    │   ├── (tabs)/            Home, Jobs, Services, Earnings, Profile
    │   ├── job/[id].tsx       Job detail and lifecycle
    │   ├── service/edit.tsx   Add/edit service (modal)
    │   └── team.tsx, profile-edit.tsx, documents.tsx
    ├── api/client.ts          Single API boundary (mocked) + simulated realtime job feed
    ├── store/                 Zustand store persisted to AsyncStorage + pure selectors
    ├── hooks/useJobPings.ts   Realtime subscription point for new bookings
    ├── components/            UI kit, JobCard, JobOfferModal
    ├── data/seed.ts           Demo account, service templates, Kozhikode data
    ├── types/domain.ts        Shared domain model
    └── theme/                 Light/dark palette
```

## Going to production

1. **Backend:** re-implement the functions in `src/api/client.ts` against your API
   (`expo.extra.apiBaseUrl` in `app.json`). Screens never call the network directly.
2. **Realtime jobs:** replace the timer in `src/hooks/useJobPings.ts` with a WebSocket
   or push subscription (`expo-notifications`) that calls `receiveOffer(job)`.
3. **OTP checks:** `startJob` currently compares the OTP on the device. Move that check to the server.
4. **Document upload:** wire `expo-document-picker` / `expo-image-picker` into the upload buttons
   (`register.tsx`, `documents.tsx`).
5. **Build:** `npx eas-cli@latest build -p android --profile preview` produces the Partner APK.
