# Need

On-demand home services, launching in Kozhikode, Kerala.

| Folder | What it is | Stack | Used by |
| --- | --- | --- | --- |
| [`web/`](web/README.md) | Customer web app | SvelteKit · Svelte 5 · Tailwind | Customers booking services and buying supplies |
| [`partner-app/`](partner-app/README.md) | Partner mobile app | React Native · Expo · TypeScript | Agencies and individual pros taking jobs |
| [`backend/`](backend/README.md) | API server | FastAPI · Python | Both apps |
| [`backend/db/`](backend/db/README.md) | Database schema and migrations | PostgreSQL 16 | The backend |

Each folder is built, run and deployed on its own. See its README for setup.

## Quick start

```bash
# Backend (needs PostgreSQL; fill in backend/.env first, see backend/README.md)
cd backend
pip install -r requirements-dev.txt
python db/migrate.py --seed
uvicorn app.main:create_app --factory --reload

# Customer web app
cd web && npm install && npm run dev

# Partner app
cd partner-app && npm install && npm start
```

## Status

- **Database:** full schema done.
- **Backend:** sign-in done (Google OAuth and phone OTP). The other endpoint groups are next.
- **Apps:** both still use in-memory mock data; they will switch to the backend as its endpoints are built.
