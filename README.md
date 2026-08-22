# Tailor Management SaaS — Lean Core MVP

A working, multi-tenant tailoring-shop management system: FastAPI + PostgreSQL
backend, React (Vite) frontend. Built from the full product spec, scoped to the
**lean core** so what you get is real, running, tested functionality rather than
screens with no logic behind them.

> **Updating from an earlier copy of this project?** See "What's new in this
> update" below — your existing database is safe, nothing is reset or lost.

## What's actually implemented (and tested end-to-end)

- **Multi-tenant architecture** — every table carries `organization_id`; every
  query filters by the logged-in user's org **server-side** (verified: a second
  shop gets a clean 404 when trying to fetch or export another shop's customer).
- **Auth & roles** — JWT login, Owner/Manager/Receptionist/Tailor/Accountant
  roles, owner/manager can add staff, sensitive actions are role-checked
  server-side (verified: a receptionist gets a 403 editing the business profile
  or exporting business reports).
- **Customers** — CRUD, edit modal, search by name/mobile/WhatsApp, filter by
  tag, sort, soft delete with a confirmation dialog, profile summary (orders,
  spend, pending balance, measurement count, customer-since).
- **Versioned measurements** — every save creates a *new* version row; nothing
  is ever overwritten. Full history is browsable per garment type, with a
  "View" modal for any past version.
- **Smart order entry** — creating an order for a customer + garment
  auto-attaches their latest measurement, with a "use this / skip" choice.
- **Order workflow** — New → Measurement → Cutting → Stitching → Quality Check
  → Ready → Delivered, plus Alteration Required / Cancelled, filterable by
  status, garment, and date range.
- **Payments & balance math** — one function (`utils/money.py`) is the single
  source of truth for total/paid/balance, used everywhere so numbers can't
  drift between screens. Overpayment is rejected server-side.
- **Real PDF invoices** — generated with ReportLab from live order/payment data.
- **Real Excel exports** — per-customer report and business-wide report, both
  multi-sheet `.xlsx` files generated live from the database with openpyxl:
  bold frozen header row, autofilter, currency/date formatting, auto column
  width, and a Summary cover sheet. Filterable by
  today/yesterday/week/month/year/custom range.
- **Unified customer history** — a single chronological timeline built
  entirely from the existing audit log (no separate tracking system),
  covering customer edits, measurement versions, order status changes,
  payments, and invoice downloads.
- **Business Profile** — view/edit shop details (address, GST number,
  WhatsApp, website, currency), owner-only editing enforced server-side.
- **Dashboard** — today's orders, sales, collections, pending balance,
  overdue count, plus a dismissible onboarding checklist for first-time setup.
- **Audit log table** — every meaningful action recorded with who/what/when.

## What's new in this update

Building on the lean core, this round added the following, without touching
any existing data or breaking existing functionality:

- Edit Customer modal, with validation and a friendly success/error toast
- Measurement "Update" button + version history "View" modal
- Customer Payments tab and History (timeline) tab
- Download Customer History as Excel, with a date-range picker
- Business-wide Reports & Export page (choose datasets + date range)
- Business Profile page + header dropdown menu (Business Profile / Reports / Logout)
- New Organization fields: address, GST number, website, WhatsApp — added via
  a safe in-place migration (`utils/migrate.py`) that runs
  `ADD COLUMN IF NOT EXISTS` on startup, so **your existing PostgreSQL data is
  untouched**
- Tag filter + sort on the Customers list
- Friendlier empty states throughout ("+ Add Your First Customer", etc.)
- Dismissible onboarding checklist on the Dashboard
- Toast notifications and a reusable confirm dialog for destructive actions
- Reorganized sidebar (Main / Reports / Settings)

Regression-tested together with everything from the original build: tenant
isolation, measurement versioning, balance math, invoice generation, and role
permissions all still pass.

## What's intentionally NOT in this build (Phase 2 roadmap)

- WhatsApp/SMS notifications, communication history
- Multi-branch, wedding events, bulk/corporate orders, inventory & suppliers
- AI business insights / AI assistant, QR codes, loyalty tiers
- Subscription plans, localization (Hindi/Marathi), granular per-permission
  toggles (roles are enforced now; per-action permission editing is not)
- Kanban drag-and-drop board (status changes happen via the status tape on
  the order page)
- Alembic migrations (currently uses `create_all` + a lightweight
  column-patcher — fine while the schema is still settling; swap in Alembic
  once it stabilizes)

---

## Setup

### 1. Backend (FastAPI + PostgreSQL)

**Requirements:** Python 3.11 or 3.12 (avoid 3.14 — some packages don't have
wheels for it yet), PostgreSQL running locally or reachable.

```bash
cd backend
python -m venv venv
venv\Scripts\activate          # Windows
# source venv/bin/activate     # macOS/Linux

pip install -r requirements.txt

copy .env.example .env         # Windows
# cp .env.example .env         # macOS/Linux
```

Edit `.env`:
```
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/tailor_saas
SECRET_KEY=<generate something long and random>
```

Create the database (one time, skip if you already have it from before):
```bash
psql -U postgres -c "CREATE DATABASE tailor_saas;"
```

Run the API:
```bash
uvicorn app.main:app --reload
```

Tables are created automatically on first startup, and any new columns are
added to your existing tables automatically too (see `utils/migrate.py`) —
no manual migration steps needed even if you're updating an existing
database. Open `http://localhost:8000/docs` for the interactive API explorer.

### 2. Frontend (React + Vite)

```bash
cd frontend
npm install
copy .env.example .env         # Windows
# cp .env.example .env         # macOS/Linux
npm run dev
```

Open `http://localhost:5173`. If this is a fresh install, click **Create your
workroom** and sign up — this creates your organization, owner account, and
seeds default garment types (Shirt, Pant, Kurta, Suit, Blazer, Dress) with
starter measurement fields.

### 3. First walkthrough

1. Register (or log in) → you land on the dashboard, with a setup checklist.
2. **Business Profile** (top-right menu) → fill in address, GST number, etc.
3. **Customers → + Add Your First Customer** → add someone.
4. Open the customer → **Measurements** tab → add a measurement for a garment.
5. **Orders → + New order** → pick the customer + garment → the latest
   measurement is auto-suggested → set price → create.
6. On the order page, move the status tape forward as work progresses,
   record a payment, and download the invoice PDF.
7. Back on the customer, try **⇩ Download History** for a per-customer Excel
   report, or go to **Reports & Download** in the sidebar for a business-wide
   export.

---

## Project structure

```
backend/
  app/
    main.py             FastAPI app, CORS, table creation, startup migration
    config.py             Settings from .env
    database.py             SQLAlchemy engine/session
    models.py                  All tables (organization_id on every tenant table)
    schemas.py                   Pydantic request/response models
    security.py                    Password hashing, JWT
    deps.py                          get_current_user, require_roles
    routers/
      auth.py                          register/login/me/staff
      customers.py                       CRUD, summary, history, Excel export
      measurements.py                      templates + versioned measurements
      orders.py                              workflow + status history
      payments.py                              balance-safe payment recording
      invoices.py                                real PDF generation
      dashboard.py                                 today's stats
      organizations.py                               business profile view/edit
      reports.py                                       business-wide Excel export
    utils/
      money.py            order total/paid/balance (single source of truth)
      audit.py              best-effort audit logging
      dates.py                 date-range resolver for filters/exports
      excel.py                   shared multi-sheet workbook formatting
      migrate.py                   safe in-place column migrations
frontend/
  src/
    api/client.js        axios instance with auth header + 401 handling
    context/
      AuthContext.jsx      login/register/logout/current user
      ToastContext.jsx       success/error notifications
    components/
      Sidebar.jsx, Layout.jsx, UserMenu.jsx     shell + navigation
      Badge.jsx, StatusTape.jsx                  order status display
      ConfirmDialog.jsx, DateFilterModal.jsx      reusable dialogs
      OnboardingChecklist.jsx                      first-time setup guide
    pages/
      Login.jsx, Register.jsx
      Dashboard.jsx
      Customers.jsx, CustomerDetail.jsx      (Overview/Measurements/Orders/Payments/History tabs)
      Orders.jsx, NewOrder.jsx, OrderDetail.jsx
      BusinessProfile.jsx
      Reports.jsx
```

## Notes on scaling this later

- Swap `Base.metadata.create_all` + `utils/migrate.py` for Alembic once the
  schema is stable, so you get real migrations instead of hand-written
  `ADD COLUMN` statements.
- The `organization_id` filter pattern in every router is what makes tenant
  isolation real rather than cosmetic — keep that pattern for every new
  table/route.
- `utils/money.py`, `utils/audit.py`, `utils/dates.py`, and `utils/excel.py`
  are meant to be the shared places new features (inventory reports, more
  export types) pull from, so totals, history, and formatting stay consistent.
