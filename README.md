# AirCare — Urban Air Quality Assistant

AirCare turns Open-Meteo air-quality and weather data into an understandable city dashboard, hourly forecast, practical daily planner, indoor-air guide, and grounded conversational assistant. It labels CAMS values as model estimates and never presents them as official CPCB station readings.

## The problem

City air-quality information can be difficult to interpret and is often disconnected from everyday decisions such as when to exercise, commute, ventilate a home, or take extra care around sensitive household members.

## The solution

AirCare combines real Open-Meteo data with a transparent CPCB-style pollutant sub-index calculation. It highlights missing data, stores guest reports locally and signed-in reports privately in Supabase, provides useful rule-based AI assistance when Gemini is unavailable, and keeps recommendations traceable to their data and limitations.

## Features

- Search cities using Open-Meteo geocoding or request browser location permission.
- Current CAMS air-quality estimates, pollutant concentrations, weather, timestamp, and model/station caveats.
- Interactive OpenStreetMap centered on the selected model-grid coordinate—no invented monitoring stations.
- Hourly estimated AQI, PM2.5, and PM10 trends with missing values left blank.
- Personalized activity planning with preferred time and optional household sensitivities.
- Practical indoor-air guidance, including advice against ozone generators and overclaiming plants.
- Gemini assistant through a server-side Vercel function, with a privacy-conscious rule-based fallback.
- Optional Supabase authentication with persistent sessions, email verification, password reset/change, and account-scoped profiles.
- Profile personalization for preferred city, theme, activity, schedule, and household sensitivities.
- Consent controls for essential and functional browser storage. Analytics is not installed and remains off.
- Private pollution reports for signed-in users; guest reports remain in browser localStorage.
- Profile and account settings, confirmed account deletion, and privacy, terms, and cookie information pages.
- Responsive interface, keyboard-accessible controls, and light/dark themes.

## Architecture

```text
React + TypeScript + Vite
├── src/lib/api.ts                 Open-Meteo geocoding, air, weather
├── src/lib/aqi.ts                 CPCB-style pollutant sub-indices
├── src/lib/recommendations.ts     Deterministic daily plan
├── src/lib/assistant.ts           Gemini request + fallback answers
├── src/lib/supabase.ts            Optional browser Supabase client
├── src/contexts/AuthContext.tsx   Auth session, profile, and account actions
├── src/components/Account.tsx    Auth, profile, settings, and policy screens
├── src/components/AirMap.tsx      Leaflet / OpenStreetMap
├── src/App.tsx                    Responsive dashboard and views
├── supabase/migrations/           Profile/private-report tables and RLS
└── api/
    ├── chat.ts                    Validated, rate-limited Gemini function
    ├── delete-account.ts          Verified server-side account deletion
    └── health.ts                  Health check
```

### Technology

React, TypeScript, Vite, Tailwind CSS, Lucide React, Recharts, Leaflet, OpenStreetMap, Open-Meteo, Supabase, Google GenAI SDK, Vercel Functions, and Vitest.

## Data sources

- Air quality and hourly forecast: [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api), using CAMS model output.
- City search: [Open-Meteo Geocoding API](https://open-meteo.com/en/docs/geocoding-api).
- Weather: [Open-Meteo Forecast API](https://open-meteo.com/en/docs).
- Basemap: [OpenStreetMap](https://www.openstreetmap.org/copyright).
- Optional AI: Google Gemini through the server-side [Google GenAI SDK](https://ai.google.dev/gemini-api/docs).

## AQI methodology and data limitations

AirCare applies the CPCB-style linear sub-index formula to the published Indian AQI concentration breakpoints. Each available pollutant produces an independent sub-index; the displayed index is the maximum valid sub-index, never an average. Pollutant values are rounded to the nearest integer concentration before matching the published bands. CO is converted from Open-Meteo µg/m³ to mg/m³ for its concentration breakpoints.

A usable overall index requires at least three valid pollutant sub-indices, including PM2.5 or PM10. Out-of-breakpoint values and missing measurements are excluded; insufficient data yields “Unavailable,” not a substitute value. Categories follow Indian National AQI bands: Good (0–50), Satisfactory (51–100), Moderate (101–200), Poor (201–300), Very poor (301–400), Severe (401+).

**This is an estimated, CPCB-style index applied to model data—not the official CPCB AQI.** CAMS is model-grid atmospheric data rather than a local reference-grade monitor. The app does not apply the official averaging windows needed for a regulatory AQI, and hourly estimates do not represent street-level exposure. No monitoring stations, user reports, or sensor readings are fabricated. Open-Meteo attribution and model limitations apply. Forecasts are uncertain and can change.

## Local setup

Requirements: Node.js 20+ and npm.

```powershell
cd "C:\Users\USER\OneDrive\Desktop\AirCare – Urban Air Quality Assistant"
npm install
npm run dev
```

The guest dashboard works without Supabase or Gemini. To exercise Vercel serverless functions locally, install the Vercel CLI and run `vercel dev`.

### Supabase setup

1. Create a Supabase project and open its SQL Editor.
2. Run [`supabase/migrations/202611260001_profiles_and_private_reports.sql`](./supabase/migrations/202611260001_profiles_and_private_reports.sql). This creates profiles, private pollution reports, triggers, and RLS policies. Re-run it when updating this project's schema.
3. In Supabase Authentication settings, configure the site URL and allowed redirect URLs for localhost and your deployed domain. Configure email verification and SMTP according to your project needs.
4. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` using the project URL and public anon/publishable key from Supabase.
5. To test account deletion locally, run the app with `vercel dev` and set the server variables listed below. The server-only service-role key is privileged: never prefix it with `VITE_`, expose it to client code, or commit it.

The browser uses only the public key. Profile and private-report access depends on the migration's RLS policies; never disable RLS to work around setup errors. Authenticated users can access only rows with their own `auth.uid()`. Deleting a Supabase Auth user cascades to that user's profile and private reports.

### Environment variables

Copy `.env.example` to `.env.local` for local Vercel Functions, or configure these on Vercel:

| Variable | Required | Purpose |
|---|---:|---|
| `VITE_SUPABASE_URL` | No | Public Supabase project URL for browser authentication and RLS-protected reads/writes. |
| `VITE_SUPABASE_ANON_KEY` | No | Public Supabase anon/publishable key. RLS must remain enabled. |
| `SUPABASE_URL` | For account deletion | Server-only Supabase project URL. |
| `SUPABASE_ANON_KEY` | For account deletion | Server-only public key used to verify the caller's bearer session. |
| `SUPABASE_SERVICE_ROLE_KEY` | For account deletion | Privileged server-only key used only by the deletion function. Never expose or commit it. |
| `GEMINI_API_KEY` | No | Server-only Google Gemini API key. Without it, the client uses safe rule-based fallback responses. |
| `GEMINI_MODEL` | No | Gemini model name; defaults to `gemini-3.8-flash`. |

Never use a `VITE_` prefix for Gemini or Supabase service-role secrets. Do not commit `.env`, `.env.local`, or any real credentials.

## Commands

```powershell
npm run dev       # Vite development server
npm run test      # Unit tests
npm run lint      # TypeScript check
npm run build     # TypeScript check and production build
npm run preview   # Preview production bundle locally
```

## Deployment to Vercel

1. Push this project to a public GitHub repository.
2. Import the repository in Vercel; use the Vite preset. The checked-in `vercel.json` sets build command `npm run build`, output directory `dist`, and the SPA fallback. Vercel discovers functions under `api/`.
3. Apply the Supabase SQL migration and configure Supabase Authentication redirect URLs for your deployed domain.
4. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to Vercel for the frontend. Add `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` for server-side account deletion. Add `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`) for Gemini. Keep privileged keys server-only.
5. In Supabase Auth URL Configuration, set the deployed app URL as Site URL and add it to the allowed redirect URLs (for example `https://your-domain.vercel.app/**`).
6. Deploy. Vercel serves API functions under `/api/` and the client as a static Vite build.
7. Verify `/api/health`, guest city search/live data, signup/login/profile persistence, private reports, account deletion, and chat fallback/Gemini.

## Screenshots

Screenshots can be added here after deployment.

## Privacy and limitations

- The browser calls Open-Meteo directly. Location is only sent as coordinates to fetch air/weather data when a city or current location is selected.
- The Gemini function receives only the question, selected city name, relevant current/forecast readings, and selected activity/sensitivity preferences. The server does not log prompts or API keys.
- Guest observation reports are local browser demo data. Signed-in reports are private Supabase rows; there is no public feed or moderation.
- Supabase profiles and reports are stored in the configured project; its owner is responsible for access, backups, retention, and deletion policy. Do not collect real personal data until the policies and deployment configuration have been reviewed.
- Consent and functional preferences are stored in localStorage, not cookies. Essential Supabase session storage is required for sign-in. No analytics provider is installed.
- Account deletion requires the server-side Supabase service-role configuration. If it is absent, the API reports that deletion is not configured rather than simulating success.
- The profile can save a language preference, but translations beyond English are not currently implemented.
- The Gemini rate limit is an in-memory per-function-instance guard and is not a globally coordinated quota.
- Official CPCB station readings, clinical advice, exposure models, notifications, and offline data are not provided.
- OpenStreetMap tiles and Google Fonts require network access.

## Future improvements

- Integrate verified official monitoring station feeds with provenance.
- Persist reports through a privacy-reviewed, moderated database.
- Add user-consented alerting, accessibility testing with assistive technology, and region-specific health guidance.
- Add source-specific AQI averaging windows and richer forecast uncertainty when inputs support them.
