import io
from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app import models, schemas
from app.deps import get_current_user
from app.utils.audit import log_action
from app.utils.dates import resolve_date_range
from app.utils.excel import new_workbook, write_sheet, write_summary_sheet
from app.utils.money import order_totals

router = APIRouter(prefix="/reports", tags=["reports"])

VALID_DATASETS = {"customers", "orders", "measurements", "payments", "history"}


@router.get("/export")
def export_business_report(
    datasets: str = "customers,orders,measurements,payments,history",
    preset: Optional[str] = "month",
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Owner/manager-only, tenant-scoped, multi-sheet business export. Every
    query below is filtered by current_user.organization_id -- this endpoint
    can never see another shop's data."""
    if current_user.role not in (models.UserRole.owner, models.UserRole.manager, models.UserRole.accountant):
        raise HTTPException(status_code=403, detail="You do not have permission to export business reports")

    wanted = {d.strip() for d in datasets.split(",") if d.strip() in VALID_DATASETS}
    if not wanted:
        raise HTTPException(status_code=400, detail="No valid datasets selected")

    start, end = resolve_date_range(
        preset,
        datetime.fromisoformat(date_from).date() if date_from else None,
        datetime.fromisoformat(date_to).date() if date_to else None,
    )

    def in_range(dt):
        if dt is None:
            return False
        if start and dt < start:
            return False
        if end and dt >= end:
            return False
        return True

    org_id = current_user.organization_id
    wb = new_workbook()

    customers = {c.id: c for c in db.query(models.Customer).filter(
        models.Customer.organization_id == org_id, models.Customer.is_deleted == False)}  # noqa: E712
    garment_types = {g.id: g.name for g in db.query(models.GarmentType).filter(
        models.GarmentType.organization_id == org_id)}
    users = {u.id: u.name for u in db.query(models.User).filter(models.User.organization_id == org_id)}

    counts = {}

    if "customers" in wanted:
        rows = [c for c in customers.values() if in_range(c.created_at)]
        write_sheet(wb, "Customers",
            ["Customer ID", "Name", "Mobile", "WhatsApp", "Email", "City", "Registered", "Tags"],
            [[c.id, c.full_name, c.mobile, c.whatsapp, c.email, c.city,
              c.created_at.strftime("%d-%b-%Y"), ", ".join(c.tags or [])] for c in rows],
        )
        counts["Customers"] = len(rows)

    if "orders" in wanted:
        orders = [o for o in db.query(models.Order).filter(
            models.Order.organization_id == org_id, models.Order.is_deleted == False,  # noqa: E712
        ) if in_range(o.order_date)]
        rows = []
        total_sales = total_paid_sum = total_pending = 0.0
        for o in orders:
            total, paid, balance = order_totals(db, o)
            total_sales += total
            total_paid_sum += paid
            total_pending += max(balance, 0)
            rows.append([
                o.order_number, customers.get(o.customer_id).full_name if customers.get(o.customer_id) else "—",
                o.order_date.strftime("%d-%b-%Y"), garment_types.get(o.garment_type_id, "—"), o.quantity,
                o.fabric, o.color, o.price, o.discount, o.tax, total, paid, balance,
                o.status.value.replace("_", " ").title(),
                o.delivery_date.strftime("%d-%b-%Y") if o.delivery_date else "",
            ])
        write_sheet(wb, "Orders",
            ["Order #", "Customer", "Order Date", "Garment", "Qty", "Fabric", "Color",
             "Price", "Discount", "Tax", "Total", "Paid", "Balance", "Status", "Delivery Date"],
            rows, currency_cols={7, 8, 9, 10, 11, 12},
        )
        counts["Orders"] = len(orders)
        counts["Total Sales"] = f"{total_sales:,.2f}"
        counts["Total Collected"] = f"{total_paid_sum:,.2f}"
        counts["Total Pending"] = f"{total_pending:,.2f}"

    if "measurements" in wanted:
        rows = [m for m in db.query(models.Measurement).filter(
            models.Measurement.organization_id == org_id,
        ) if in_range(m.created_at)]
        write_sheet(wb, "Measurements",
            ["Customer", "Garment Type", "Version", "Fields", "Notes", "Date", "Created By"],
            [[
                customers.get(m.customer_id).full_name if customers.get(m.customer_id) else "—",
                garment_types.get(m.garment_type_id, "—"), m.version,
                "; ".join(f"{k}: {v}" for k, v in (m.values or {}).items()), m.notes,
                m.created_at.strftime("%d-%b-%Y"), users.get(m.created_by, "—"),
            ] for m in rows],
        )
        counts["Measurements"] = len(rows)

    if "payments" in wanted:
        orders_by_id = {o.id: o.order_number for o in db.query(models.Order).filter(
            models.Order.organization_id == org_id)}
        rows = [p for p in db.query(models.Payment).filter(
            models.Payment.organization_id == org_id,
        ) if in_range(p.created_at)]
        write_sheet(wb, "Payments",
            ["Payment Date", "Order #", "Customer", "Amount", "Method", "Type", "Notes"],
            [[
                p.created_at.strftime("%d-%b-%Y"), orders_by_id.get(p.order_id, "—"),
                customers.get(p.customer_id).full_name if customers.get(p.customer_id) else "—",
                p.amount, p.method.value.replace("_", " ").title(), p.type.value.title(), p.notes,
            ] for p in rows], currency_cols={3},
        )
        counts["Payments"] = len(rows)

    if "history" in wanted:
        rows = [log for log in db.query(models.AuditLog).filter(
            models.AuditLog.organization_id == org_id,
        ).order_by(models.AuditLog.created_at.desc()) if in_range(log.created_at)]
        write_sheet(wb, "History", ["Date", "Time", "Activity", "User", "Entity", "Details"],
            [[
                log.created_at.strftime("%d-%b-%Y"), log.created_at.strftime("%H:%M"),
                log.action.replace(".", " ").replace("_", " ").title(),
                users.get(log.user_id, "—"), log.entity_type,
                ", ".join(f"{k}: {v}" for k, v in (log.details or {}).items()),
            ] for log in rows],
        )
        counts["History Entries"] = len(rows)

    org = db.query(models.Organization).filter(models.Organization.id == org_id).first()
    period_label = f"Period: {preset.replace('_', ' ').title() if preset else 'All time'}"
    write_summary_sheet(wb, f"{org.name} — Business Report", period_label, list(counts.items()))

    buffer = io.BytesIO()
    wb.save(buffer)
    buffer.seek(0)

    log_action(db, current_user, "report.exported", "organization", org_id,
               {"datasets": datasets, "preset": preset})

    filename = f"Business_Report_{datetime.utcnow().strftime('%Y%m%d')}.xlsx"
    return StreamingResponse(
        buffer,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
