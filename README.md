# JanRakshAI

**AI-powered crime prediction and patrol management for Indian police.**

JanRakshAI gives a police command center a live picture of city risk and gives
patrol units a mobile field app. It forecasts where and when crime is most
likely, plans patrol routes with an XGBoost model, tracks FIRs, complaints and
alerts, and includes a multilingual assistant that speaks 13 Indian languages.

Every forecast, patrol plan and crowd figure comes with the evidence behind it
(past incidents at that hour, the day and season, likely crime types, lighting
and CCTV gaps, planned events, field reports), so officers can check the
reasoning instead of trusting a black box.

It runs on Vercel with **no external API keys** and works out of the box in
demo mode.

---

## Contents

- [Features](#features)
- [Demo logins](#demo-logins)
- [Architecture](#architecture)
- [Deploy to Vercel](#deploy-to-vercel)
- [Configuration](#configuration)
- [Local development](#local-development)
- [The multilingual assistant](#the-multilingual-assistant)
- [Install as an app (PWA)](#install-as-an-app-pwa)
- [The prediction model](#the-prediction-model)
- [Security](#security)
- [Testing](#testing)
- [Project structure](#project-structure)
- [Limitations](#limitations)
- [License](#license)

---

## Features

**Command center (administrators)**
- Dashboard: the riskiest zones for the next four hours with the main reason for each, which of them have no active patrol, open alerts, FIRs, and the busiest zones right now.
- Hotspots: risk this hour for every zone, an hour-by-hour chart for today, the factors behind each score, the most likely crimes, and the street clusters where past incidents happened. "Plan patrol here" creates a patrol whose stops sit on those clusters.
- AI patrol planning: one patrol per two-hour window. Stops are placed on real incident clusters from the historical data and ordered into a walking route; each plan states why those zones were chosen and why that many officers. A coverage view lists high-risk zones without a patrol.
- FIR management: view details and photo evidence, assign an investigating officer, update status and notes, and bulk-import FIRs from a CSV file (a template is provided in the upload dialog).
- Complaints and alerts: resolve, escalate and link complaints to zones.
- Live monitoring: map of active patrols with routes and zones, body-cam status, message or alert a unit, broadcast to all patrols, and full-screen view.
- Patrol planning: view a patrol's route, change its zone, lead officer and team, and export or send the day's plan.
- Crowd: how full each zone is compared with its comfortable capacity (open space at one person per square metre), with the reasons. Administrators add planned events (festivals, processions, matches) with expected attendance; officers' field reports override the model for 90 minutes.
- Officer management: add officers, set or reset passwords, activate or suspend accounts, promote to administrator.
- Settings: change your password, choose light, dark or system theme, install the app, and see live system status.

**Patrol unit (officers, mobile-first)**
- Your own active patrol: the next stop and the evidence for going there, check-in, GPS location sharing, and today's risk in your zone with the reasons.
- One-tap emergency SOS to the command center.
- Route map with checkpoints, field FIR filing with GPS and up to 3 photos (taken with the camera or chosen from the gallery), alerts with acknowledgement, patrol history.
- Body camera: uses the device camera (rear camera preferred) to record video clips and take time-stamped snapshots. Clips stay on the device until you download them, and the command center sees when a unit is recording. Clear messages explain what to do if camera access is blocked.

**Mobile app for patrol units (React Native)**
- A native Android and iOS app in [`mobile/`](mobile/README.md), built with React Native and Expo. It covers SOS, the current patrol with check-in and GPS location sharing, zone risk with its reasons, a native route map with walking directions, field FIRs with camera photos and GPS, alerts, patrol history and the multilingual assistant. It uses the same backend as the web app.

**For everyone**
- Multilingual assistant in English, Hindi, Bengali, Marathi, Telugu, Tamil, Gujarati, Kannada, Malayalam, Punjabi, Odia, Urdu and Assamese, with voice input and read-aloud. Staff can ask for a shift briefing, coverage gaps, any zone by name, complaints, FIRs or alerts; answers come from live data and link to the right page.
- Light and dark themes that follow the device setting.
- Works on phones, tablets and desktops. Installable as an app, with an install prompt on supported browsers.
- Maps with a legend, zone names when zoomed in and numbered route stops.
- Free maps: [OpenFreeMap](https://openfreemap.org/) vector tiles built from [OpenStreetMap](https://www.openstreetmap.org/) data, with no API key, registration or usage limits. Standard OpenStreetMap tiles are used automatically if a device cannot show vector maps.

## Demo logins

Demo mode is on by default (`SEED_DEMO_DATA=true`). The login page has one-click
**Demo Admin** and **Demo Patrol** buttons. You can also sign in manually:

| Role | Email | Password |
|------|-------|----------|
| Administrator (command center) | `a.deshmukh@janrakshai.demo` | `demo@1234` |
| Patrol officer (field app) | `p.kulkarni@janrakshai.demo` | `demo@1234` |

Three more demo officers exist, along with demo complaints, FIRs, alerts and patrols.
All names and data are fictional.

> For real use, set `SEED_DEMO_DATA=false`. Demo accounts are then locked and can no
> longer sign in. Create your own administrator with `ADMIN_EMAIL` and `ADMIN_PASSWORD`.

## Architecture

```
Browser / installed app
        |
        v
Next.js frontend (Vercel project 1, root: frontend/)
        |   same-origin /api/* requests are proxied (no CORS needed)
        v
FastAPI backend (Vercel project 2, root: backend/, Python serverless function)
        |-- XGBoost crime model (evaluated with numpy)
        |-- Multilingual assistant (built in, no external API)
        v
PostgreSQL (recommended)  or  temporary SQLite (zero-config demo)
```

| Part | Technology |
|------|------------|
| Frontend | Next.js 16, React 19, Tailwind CSS 4, Radix UI, Leaflet |
| Backend | FastAPI, SQLAlchemy 2, Pydantic 2 |
| Machine learning | XGBoost severity classifier, run with numpy at request time |
| Database | PostgreSQL (production) or SQLite (local / demo) |
| Maps | Leaflet + MapLibre GL with OpenFreeMap vector tiles, falling back to OpenStreetMap tiles (free, no key) |

## Deploy to Vercel

You create **two Vercel projects from this one repository**: one for the backend
and one for the frontend. No paid services or API keys are required.

### 1. Backend project

1. In Vercel, choose **Add New > Project** and import this repository.
2. Set **Root Directory** to `backend`.
3. Leave **Framework Preset** as `Other`. It is picked up from `backend/vercel.json`.
4. Click **Deploy**. With no environment variables it runs in demo mode.
5. Open `https://<your-backend>.vercel.app/api/health`. It should report `"status": "healthy"`.
   Interactive API docs are at `/docs`.

### 2. Frontend project

1. Choose **Add New > Project** and import the same repository again.
2. Set **Root Directory** to `frontend`. Next.js is detected automatically.
3. Add one environment variable:

   | Name | Value |
   |------|-------|
   | `BACKEND_URL` | Your backend URL from step 1, for example `https://janrakshai-api.vercel.app` (no trailing slash) |

4. Click **Deploy**. Open the site and use the demo buttons on `/login`.

> If you change `BACKEND_URL` later, **redeploy** the frontend. The proxy is
> configured at build time.

### 3. Keep data permanently (recommended)

Without a database the backend uses **temporary SQLite storage**. That is fine for
a demo, but data can reset whenever Vercel starts a fresh server instance. To keep
data permanently:

1. In the backend project, open **Storage > Create Database > Neon (Postgres)**.
   Neon is free to start. You can also use Supabase or any PostgreSQL provider.
2. Vercel adds `DATABASE_URL` (or `POSTGRES_URL`) to the project automatically.
   Both are supported.
3. Set these environment variables, then redeploy the backend:

   | Name | Value |
   |------|-------|
   | `AUTH_SECRET` | A long random string, for example from `python -c "import secrets; print(secrets.token_urlsafe(48))"` |
   | `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Your administrator account (password of at least 8 characters) |
   | `SEED_DEMO_DATA` | `false` for real use, `true` to keep the demo accounts |

Tables are created and migrated automatically on start-up. Admin > Settings >
System status shows whether storage is permanent.

## Configuration

Every variable is optional.

### Backend (`backend/.env.example`)

| Variable | Default | Purpose |
|----------|---------|---------|
| `DATABASE_URL` / `POSTGRES_URL` | (empty) | PostgreSQL connection string. Empty means SQLite. |
| `AUTH_SECRET` | derived | Secret used to sign login sessions. Set it in production. |
| `AUTH_TOKEN_TTL_HOURS` | `12` | Session length |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | (empty) | Create or reset an administrator at start-up |
| `SEED_DEMO_DATA` | `true` | Demo data and one-click demo logins |
| `DEMO_PASSWORD` | `demo@1234` | Password for the demo accounts |
| `CORS_ORIGINS`, `CORS_ORIGIN_REGEX` | localhost | Only needed if browsers call the API directly |
| `APP_TIMEZONE` | `Asia/Kolkata` | Time zone used for current-hour predictions |
| `ENABLE_API_DOCS` | `true` | Serve `/docs` and `/redoc` |
| `ASSISTANT_LLM_URL`, `ASSISTANT_LLM_MODEL`, `ASSISTANT_LLM_API_KEY` | (empty) | Optional open-source LLM for the assistant (see below) |
| `LOG_LEVEL` | `INFO` | Logging level |

### Frontend (`frontend/.env.example`)

| Variable | Default | Purpose |
|----------|---------|---------|
| `BACKEND_URL` | `http://localhost:8000` locally | Backend address. `/api/*` is proxied to it. |
| `NEXT_PUBLIC_API_URL` | (empty) | Call the backend directly from the browser instead of proxying |
| `NEXT_PUBLIC_MAP_STYLE_URL` | OpenFreeMap Positron | Vector map style |
| `NEXT_PUBLIC_MAP_TILE_URL`, `NEXT_PUBLIC_MAP_ATTRIBUTION` | OpenStreetMap | Force raster tiles from another source |

## Local development

**Backend** (Python 3.12 or newer):

```bash
cd backend
```

```bash
python -m venv .venv && source .venv/bin/activate
```

```bash
pip install -r requirements.txt
```

```bash
uvicorn app:app --reload --port 8000
```

**Frontend** (Node 20.9 or newer), in a second terminal:

```bash
cd frontend
```

```bash
cp .env.example .env.local
```

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000 and use the demo buttons on the login page.

## The multilingual assistant

The assistant button appears in the bottom-right corner of every page. It is
built into the backend: there is **no third-party chatbot API, no key and no
usage limit**.

- **13 languages.** The script you type in is detected automatically: Devanagari,
  Bengali-Assamese, Gurmukhi, Gujarati, Odia, Tamil, Telugu, Kannada, Malayalam
  and Urdu. You can also pick a reply language. Hinglish keywords are understood too.
- **Citizens (signed out)** get emergency numbers valid across India (112 and
  others), how to report a crime, safety tips and how to request access.
  Police data is never shown to signed-out users.
- **Officers (signed in)** also get live answers: highest-risk zones (from the AI
  model), the forecast for any zone by name, complaint and FIR statistics, open
  alerts, their own patrol and crowd levels.
- **Voice.** The microphone input and read-aloud use the browser's built-in speech
  features where the device supports them.

**Optional free-form chat and translation.** To let the assistant answer open
questions and translate arbitrary text, point it at any OpenAI-compatible
endpoint. A self-hosted open-source model costs nothing per message and has no
usage limit. For example, with [Ollama](https://ollama.com):

```bash
ollama pull llama3.1
```

Then set `ASSISTANT_LLM_URL=http://<your-server>:11434/v1` and
`ASSISTANT_LLM_MODEL=llama3.1` on the backend. If the model is unreachable, the
assistant falls back to its built-in answers.

## Install as an app (PWA)

JanRakshAI is a Progressive Web App:

- **Android, Chrome or Edge:** open the browser menu and choose **Install app** or **Add to Home screen**.
- **iPhone or iPad (Safari):** tap **Share**, then **Add to Home Screen**.
- **Desktop Chrome or Edge:** click the install icon in the address bar, or use Admin > Settings > Install app.

Supported browsers also show a small install prompt a few seconds after the page opens.
Choosing **Not now** hides it for 14 days.

The service worker caches only static files and an offline page. Police data and
API responses are never stored on the device.

## The prediction model

- `backend/dataset/xgboost_crime_model.json` is an XGBoost classifier with
  31 features, trained on `crime_dataset.csv` (49,333 incidents; see `dataset/EDA.ipynb`).
  It predicts crime **severity from 1 to 4**.
- `services/xgb_numpy.py` evaluates the model's trees with numpy, so the
  serverless bundle is about 120 MB instead of about 290 MB with xgboost and scipy.
  `tests/test_xgb_numpy.py` checks that the output matches xgboost exactly.
- `services/crime_engine.py` combines several signals into a risk level and patrol plan:
  - the model's expected severity
  - historical incident volume for each zone and hour
  - weekday, month and holiday effects (Indian holidays come from the `holidays` package)
  - the zone's base risk
- After retraining the model or changing the dataset, rebuild the runtime artifacts:

  ```bash
  cd backend && pip install -r requirements-dev.txt && python scripts/build_artifacts.py
  ```

## Security

- **Authentication.** Passwords are hashed with scrypt. Sessions are signed bearer
  tokens that expire (12 hours by default). Changing a password signs out other
  devices, and suspending an account ends its sessions immediately.
- **Roles.** Administrators manage officers, zones, patrol generation and public
  submissions. Officers do field work. Every API endpoint except health, login
  and the public forms requires sign-in.
- **Abuse protection.** Login, public forms and the assistant are rate limited.
  Public forms include a bot honeypot.
- **Input validation.** Every input is checked for length, format, enum values,
  coordinate ranges and date ranges. Invalid requests get a clear 422 error, and
  internal errors never expose details.
- **Privacy.** Contact and access-request submissions, which include personal data,
  are visible to administrators only.
- **Headers.** Security headers are set on both apps. API responses are never cached.

## Testing

```bash
cd backend && pip install -r requirements-dev.txt && pytest
```

There are 93 backend tests. They cover:
- every endpoint
- authentication and roles
- more than 20 invalid-input cases
- legacy malformed data
- all 13 assistant languages
- the numpy model's equivalence with xgboost
- sessions surviving a fresh serverless instance

To run them against PostgreSQL, set `TEST_DATABASE_URL=postgres://...`.

```bash
cd frontend && npm run typecheck && npm run build
```

## Project structure

```
backend/
  api/index.py          Vercel serverless entry point
  app.py                FastAPI app: middleware, error handling, routers
  database.py           Engine, sessions, automatic migrations
  models.py             SQLAlchemy models
  schemas.py            Shared validation types
  security.py           Password hashing, tokens, roles, rate limiting
  seed.py               Zones, demo data, demo and admin accounts
  routers/              auth, assistant, zones, patrols, complaints, firs,
                        alerts, officers, hotspots, predictions, crowd, public
  services/             crime_engine, xgb_numpy, assistant (+ translations)
  dataset/              Model, features, artifacts, zones, crime dataset
  scripts/              Offline artifact builder
  tests/                pytest suite
mobile/                 React Native (Expo) patrol app; see mobile/README.md
  src/app/              Screens: sign in, shift, route, field FIR, alerts,
                        history, assistant
  src/lib/              API client, secure session storage, hooks
frontend/
  app/                  Pages: public site, /login, /admin/*, /patrol/*
  components/           App shell, city map, assistant widget, UI kit
  lib/                  API client, session handling, formatting, hooks
  public/               Icons, service worker, offline page
```

## Limitations

- Body-cam recordings are kept in the browser on the device; they are not uploaded or streamed to the command center. The camera needs HTTPS (Vercel provides it) or `localhost`.
- The public events list is maintained in `frontend/app/events/events-content.tsx`.
- Crowd estimates without a field report or planned event are typical-day estimates for that kind of area; the app says so on every such figure.
- There is no live weather feed; forecasts use the seasonal norm (rain June to September).
- Without `DATABASE_URL`, data on Vercel is temporary. See [Keep data permanently](#3-keep-data-permanently-recommended).
- Maps load from OpenFreeMap, falling back to OpenStreetMap. If a network blocks both,
  all data layers are still shown, with a notice instead of the street map.

## License

MIT. See [LICENSE](LICENSE).
