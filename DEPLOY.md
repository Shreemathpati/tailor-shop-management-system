# Deploying to Render

This repo includes a `render.yaml` Blueprint that provisions all three pieces in one go:

- **tailor-saas-db** — Postgres database
- **tailor-saas-backend** — FastAPI web service
- **tailor-saas-frontend** — React/Vite static site

## Steps

1. Push this repo to GitHub (already done if you're reading this from the repo).
2. In the Render dashboard: **New → Blueprint**, connect this repo, and Render will
   read `render.yaml` and propose all three services.
3. Click **Apply**. Render will:
   - Create the Postgres database
   - Build and deploy the backend (`pip install -r requirements.txt`,
     `uvicorn app.main:app --host 0.0.0.0 --port $PORT`)
   - Build and deploy the frontend (`npm install && npm run build`, publishing `dist/`)
   - Wire `DATABASE_URL` from the database into the backend automatically
   - Generate a random `SECRET_KEY` for the backend automatically
4. **After the first deploy**, Render assigns real subdomains (e.g.
   `tailor-saas-backend-xxxx.onrender.com` if the plain name is taken). Check both
   service URLs, then:
   - On the **backend** service → Environment → set `FRONTEND_ORIGIN` to the
     frontend's actual URL.
   - On the **frontend** service → Environment → set `VITE_API_URL` to the
     backend's actual URL, then trigger **Manual Deploy** (Vite bakes env vars in
     at build time, so a redeploy is required after changing this).
5. Visit the frontend URL. Registering the first account creates your organization.

## Notes

- Database tables are created automatically on backend startup
  (`Base.metadata.create_all` + a lightweight column-migration step in
  `backend/app/utils/migrate.py`) — no manual migration step needed.
- Render's free Postgres plan expires after 30 days unless upgraded to a paid plan.
- The frontend static site includes a SPA rewrite rule (`/* → /index.html`) so
  client-side routes (`react-router-dom`) work on refresh/direct link.
- Real secrets live only in Render's environment variable dashboard, never in
  the repo. `backend/.env.example` and `frontend/.env.example` show what's needed
  for local development.
