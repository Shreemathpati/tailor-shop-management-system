from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import Base, engine
from app.config import settings
from app import models  # noqa: F401 -- ensures models are registered on Base
from app.utils.migrate import run_lightweight_migrations
from app.routers import (
    auth, customers, measurements, orders, payments, invoices, dashboard,
    organizations, reports,
)

app = FastAPI(title="Tailor Management SaaS API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.FRONTEND_ORIGIN],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup():
    # Lean-MVP note: using create_all instead of Alembic migrations to avoid
    # the migration-conflict pain from earlier projects. Swap in Alembic
    # once the schema stabilizes -- see README "Next steps".
    Base.metadata.create_all(bind=engine)
    run_lightweight_migrations(engine)


@app.get("/")
def root():
    return {"status": "ok", "service": "tailor-management-saas-api"}


@app.get("/health")
def health():
    return {"status": "healthy"}


app.include_router(auth.router)
app.include_router(customers.router)
app.include_router(measurements.router)
app.include_router(orders.router)
app.include_router(payments.router)
app.include_router(invoices.router)
app.include_router(dashboard.router)
app.include_router(organizations.router)
app.include_router(reports.router)
