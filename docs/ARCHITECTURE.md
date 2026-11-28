# AirCare architecture

## Runtime shape

- **Browser SPA:** React and TypeScript, built by Vite. Dashboard components consume typed helpers in `src/lib`.
- **Environmental data:** Browser requests Open-Meteo air-quality, geocoding, and weather endpoints. The API has no app-specific secret.
- **Map:** Leaflet displays OpenStreetMap tiles and one selected model-grid estimate. It does not imply a sensor or station at that point.
- **Assistant:** The browser sends the minimal relevant context to `/api/chat`. The Vercel function validates it and calls Gemini server-side. Any request failure yields a client-side deterministic response.
- **Health:** `/api/health` returns a simple API readiness response.
- **Authentication and profiles:** When configured, Supabase Auth persists the browser session. Profile rows are selected and updated only under account-scoped RLS policies; guests can use the dashboard without signing in.
- **Reports:** Guest reports remain in browser storage. Signed-in reports are stored in Supabase and protected by RLS.
- **Account deletion:** `/api/delete-account` validates the bearer session and same-origin request, then deletes the authenticated user through a server-only service-role key. Auth-user cascade constraints remove the profile and private reports.
- **Consent:** Essential authentication storage is required. Optional city/theme preferences are stored in localStorage only after functional consent. No analytics provider is installed, and analytics remains disabled.

## Data flow

1. Select the default city, search with Open-Meteo Geocoding, or grant browser location permission.
2. Fetch current and hourly CAMS output plus current weather for the selected coordinates.
3. Calculate each available pollutant sub-index independently; require at least three valid sub-indices including particulate matter for overall AQI.
4. Render missing values as unavailable and label all CAMS-derived values as model estimates.
5. Generate a deterministic plan using current AQI, the forecast, activity, preferred time, and optional sensitivity selections.
6. If Gemini is configured, send only the relevant question and context to the API route. On failure, answer with rule-based templates.
7. When signed in, load the profile and private reports through the public Supabase client; PostgreSQL RLS restricts access to the authenticated user. Never put the service-role key in the browser.

## Deployment

Vite emits the SPA into `dist`. Vercel deploys the files under `api/` as serverless functions. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as public client configuration. Set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` only as server environment variables for account deletion; set `GEMINI_API_KEY` server-side for Gemini. Secrets are never bundled into the frontend. The in-memory rate limits are best-effort per function instance, not distributed limiters.
