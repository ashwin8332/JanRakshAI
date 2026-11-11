# JanRakshAI

AI-powered crime prediction and patrol management for city police: a command
center for admins and a field app for patrol units.

| Part | Stack | Folder |
|------|-------|--------|
| Frontend | Next.js 16, React 19, Tailwind CSS 4, Google Maps | `frontend/` |
| Backend API | FastAPI, SQLAlchemy, XGBoost model (evaluated with numpy) | `backend/` |
| Database | PostgreSQL in production, SQLite for local dev | — |

```
Browser ──► Next.js (frontend project) ──/api/* rewrite──► FastAPI (backend project) ──► PostgreSQL
```

The browser only ever talks to the frontend's origin. Next.js proxies `/api/*`
to the backend, so no CORS setup is needed.

---

## Deploy to Vercel

You create **two Vercel projects from this one repository**: one for the
backend, one for the frontend.

### 1. Database (recommended)

Create a PostgreSQL database, for example with Vercel's Neon integration
(Storage → Create → Neon), Supabase or Neon directly. Copy its connection
string (`postgres://…`).

> Without `DATABASE_URL` the API still runs, but it uses SQLite in `/tmp`,
> which is **wiped whenever the serverless instance is recycled**. That's fine
> for a quick demo, not for real data.

### 2. Backend project

1. Vercel → **Add New → Project** → import this repo.
2. **Root Directory:** `backend`
3. **Framework Preset:** `Other` (picked up from `backend/vercel.json`).
4. **Environment Variables:**

   | Name | Value |
   |------|-------|
   | `DATABASE_URL` | your PostgreSQL connection string |
   | `SEED_DEMO_DATA` | `true` to add demo officers, complaints, FIRs and alerts to an empty DB (optional) |

5. Deploy. Check `https://<backend>.vercel.app/api/health` and the interactive docs at `/docs`.

Tables are created and the 30 city zones are seeded automatically on first start.

### 3. Frontend project

1. Vercel → **Add New → Project** → import the same repo again.
2. **Root Directory:** `frontend` (Next.js is detected automatically).
3. **Environment Variables:**

   | Name | Value |
   |------|-------|
   | `BACKEND_URL` | the backend URL from step 2, e.g. `https://janrakshai-api.vercel.app` (no trailing slash) |
   | `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Google Maps JavaScript API key with the *Maps JavaScript API* enabled (needed for the map pages) |

4. Deploy. If you change `BACKEND_URL` later, **redeploy**, because rewrites are fixed at build time.

Optional: enable **Analytics** in the frontend project to use Vercel Web Analytics (already wired in).

---

## Local development

**Backend** (Python 3.12+):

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

This uses SQLite at `backend/janrakshai.db` unless `DATABASE_URL` is set
(see `backend/.env.example`).

**Frontend** (Node 20.9+):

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

Open http://localhost:3000. Use the demo buttons on `/login` to get into the
Admin and Patrol consoles.

### Tests

```bash
cd backend && pip install -r requirements-dev.txt && pytest
```

```bash
cd frontend && npm run typecheck && npm run build
```

Set `TEST_DATABASE_URL=postgres://…` to run the backend suite against PostgreSQL.

---

## The prediction model

* `backend/dataset/xgboost_crime_model.json` is an XGBoost classifier
  (31 features) trained on `crime_dataset.csv` (see `dataset/EDA.ipynb`).
  It predicts crime **severity (1–4)**.
* At runtime `services/xgb_numpy.py` evaluates the trees with plain numpy.
  This keeps the serverless bundle at about 120 MB instead of about 290 MB
  with xgboost and scipy. `tests/test_xgb_numpy.py` checks that the output
  matches xgboost exactly.
* `services/crime_engine.py` combines the model's expected severity with the
  historical crime volume per zone and hour (with weekday, month and holiday
  effects) and the zone's base risk. The result is a risk level and a set of
  patrol recommendations.
* If you retrain the model or change the dataset, regenerate the runtime
  artifacts:

  ```bash
  cd backend && python scripts/build_artifacts.py
  ```

## Known limitations

* **Login is demo-only.** `/login` stores the chosen role in `localStorage`,
  and the API endpoints are not authenticated. Add real authentication (for
  example Clerk or Auth0 on the frontend plus token verification in FastAPI)
  before handling real police data.
* These screens still show illustrative data rather than live API data: the
  admin overview, settings and events pages, and the patrol dashboard, alerts,
  body-cam and history pages.

## License

MIT. See [LICENSE](LICENSE).
