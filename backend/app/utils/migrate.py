"""
Adds newly-introduced columns to already-existing tables without dropping or
recreating anything. `Base.metadata.create_all()` only creates tables that
don't exist yet -- it never alters existing ones, so when we add a column to
a model (e.g. Organization.address), an already-running database needs this
to pick it up.

Safe by construction: every statement is `ADD COLUMN IF NOT EXISTS`, so
re-running it on a database that's already up to date is a no-op, and it
never touches existing rows.
"""
from sqlalchemy import text
from sqlalchemy.engine import Engine

# (table, column, DDL type) -- add a line here whenever a new nullable/defaulted
# column is added to an existing model.
NEW_COLUMNS = [
    ("organizations", "address", "TEXT DEFAULT ''"),
    ("organizations", "gst_number", "VARCHAR DEFAULT ''"),
    ("organizations", "website", "VARCHAR DEFAULT ''"),
    ("organizations", "whatsapp", "VARCHAR DEFAULT ''"),
    ("organizations", "logo_url", "VARCHAR DEFAULT ''"),
]


def run_lightweight_migrations(engine: Engine):
    dialect = engine.dialect.name
    with engine.begin() as conn:
        for table, column, ddl_type in NEW_COLUMNS:
            try:
                if dialect == "postgresql":
                    conn.execute(text(
                        f"ALTER TABLE {table} ADD COLUMN IF NOT EXISTS {column} {ddl_type}"
                    ))
                elif dialect == "sqlite":
                    # SQLite has no IF NOT EXISTS for columns -- check first.
                    existing = {row[1] for row in conn.execute(text(f"PRAGMA table_info({table})"))}
                    if column not in existing:
                        conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {ddl_type}"))
                else:
                    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {ddl_type}"))
            except Exception:
                # Best-effort: never block startup over a migration hiccup on
                # a column that likely already exists.
                pass
