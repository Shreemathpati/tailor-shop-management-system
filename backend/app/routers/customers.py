import io
from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database import get_db
from app import models, schemas
from app.deps import get_current_user
from app.utils.audit import log_action
from app.utils.dates import resolve_date_range
from app.utils.excel import new_workbook, write_sheet, write_summary_sheet
from app.utils.money import order_totals

router = APIRouter(prefix="/customers", tags=["customers"])


@router.get("", response_model=list[schemas.CustomerOut])
def list_customers(
    search: Optional[str] = None,
    tag: Optional[str] = None,
    sort: str = "newest",  # newest | oldest | name
    page: int = 1,
    page_size: int = 25,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    q = db.query(models.Customer).filter(
        models.Customer.organization_id == current_user.organization_id,
        models.Customer.is_deleted == False,  # noqa: E712
    )
    if search:
        like = f"%{search}%"
        q = q.filter(or_(
            models.Customer.full_name.ilike(like),
            models.Customer.mobile.ilike(like),
            models.Customer.whatsapp.ilike(like),
            models.Customer.email.ilike(like),
        ))
    if tag:
        # tags is stored as a JSON array; portable "contains" check done in
        # Python below keeps this working the same on SQLite (dev) and
        # Postgres (prod) without relying on a JSON operator that differs
        # between the two.
        pass

    if sort == "oldest":
        q = q.order_by(models.Customer.created_at.asc())
    elif sort == "name":
        q = q.order_by(models.Customer.full_name.asc())
    else:
        q = q.order_by(models.Customer.created_at.desc())

    results = q.all()
    if tag:
        results = [c for c in results if tag in (c.tags or [])]

    start = (page - 1) * page_size
    return results[start:start + page_size]


@router.post("", response_model=schemas.CustomerOut, status_code=201)
def create_customer(
    payload: schemas.CustomerCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    customer = models.Customer(
        organization_id=current_user.organization_id,
        created_by=current_user.id,
        **payload.model_dump(),
    )
    db.add(customer)
    db.commit()
    db.refresh(customer)
    log_action(db, current_user, "customer.created", "customer", customer.id)
    return customer


def _get_customer_or_404(db: Session, current_user: models.User, customer_id: str) -> models.Customer:
    customer = db.query(models.Customer).filter(
        models.Customer.id == customer_id,
        models.Customer.organization_id == current_user.organization_id,  # tenant isolation
        models.Customer.is_deleted == False,  # noqa: E712
    ).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    return customer


@router.get("/{customer_id}", response_model=schemas.CustomerOut)
def get_customer(
    customer_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return _get_customer_or_404(db, current_user, customer_id)


@router.put("/{customer_id}", response_model=schemas.CustomerOut)
def update_customer(
    customer_id: str,
    payload: schemas.CustomerUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    customer = _get_customer_or_404(db, current_user, customer_id)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(customer, field, value)
    db.commit()
    db.refresh(customer)
    log_action(db, current_user, "customer.updated", "customer", customer.id)
    return customer


@router.delete("/{customer_id}", status_code=204)
def delete_customer(
    customer_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Soft delete only -- financial/history records must stay auditable."""
    customer = _get_customer_or_404(db, current_user, customer_id)
    customer.is_deleted = True
    db.commit()
    log_action(db, current_user, "customer.deleted", "customer", customer.id)
    return None


@router.get("/{customer_id}/summary")
def customer_summary(
    customer_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Powers the customer profile header: totals, pending balance, last order."""
    customer = _get_customer_or_404(db, current_user, customer_id)
    orders = db.query(models.Order).filter(
        models.Order.customer_id == customer.id,
        models.Order.organization_id == current_user.organization_id,
        models.Order.is_deleted == False,  # noqa: E712
    ).all()
    payments = db.query(models.Payment).filter(
        models.Payment.customer_id == customer.id,
        models.Payment.organization_id == current_user.organization_id,
    ).all()

    total_spent = sum(o.price - o.discount + o.tax for o in orders)
    total_paid = sum(p.amount if p.type != models.PaymentType.refund else -p.amount for p in payments)
    pending_balance = round(total_spent - total_paid, 2)
    last_order = max(orders, key=lambda o: o.order_date) if orders else None

    measurements = db.query(models.Measurement).filter(
        models.Measurement.customer_id == customer.id,
        models.Measurement.organization_id == current_user.organization_id,
    ).all()
    last_measurement = max(measurements, key=lambda m: m.created_at) if measurements else None

    return {
        "total_orders": len(orders),
        "total_spent": round(total_spent, 2),
        "pending_balance": pending_balance,
        "last_order_date": last_order.order_date if last_order else None,
        "customer_since": customer.created_at,
        "num_measurements": len(measurements),
        "last_measurement_date": last_measurement.created_at if last_measurement else None,
    }


@router.get("/{customer_id}/history", response_model=list[schemas.HistoryEntry])
def customer_history(
    customer_id: str,
    preset: Optional[str] = "all_time",
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Unified, chronological activity feed for one customer, built entirely
    from the existing audit log -- no separate tracking system."""
    customer = _get_customer_or_404(db, current_user, customer_id)
    start, end = resolve_date_range(
        preset,
        datetime.fromisoformat(date_from).date() if date_from else None,
        datetime.fromisoformat(date_to).date() if date_to else None,
    )

    q = db.query(models.AuditLog).filter(
        models.AuditLog.organization_id == current_user.organization_id,
    )
    if start:
        q = q.filter(models.AuditLog.created_at >= start)
    if end:
        q = q.filter(models.AuditLog.created_at < end)
    q = q.order_by(models.AuditLog.created_at.desc())

    # Audit entries relate to a customer either directly (entity_type=customer)
    # or indirectly via a detail payload (order/measurement/payment carrying
    # customer_id) -- filter both so the timeline is genuinely complete.
    order_ids = {o.id for o in db.query(models.Order.id).filter(models.Order.customer_id == customer_id)}
    entries = []
    for log in q.all():
        matches = (
            (log.entity_type == "customer" and log.entity_id == customer_id)
            or (log.entity_type == "measurement" and (log.details or {}).get("customer_id") == customer_id)
            or (log.entity_type in ("order", "payment") and (
                log.entity_id in order_ids or (log.details or {}).get("order_id") in order_ids
            ))
        )
        if not matches:
            continue
        user = db.query(models.User).filter(models.User.id == log.user_id).first()
        entries.append(schemas.HistoryEntry(
            date=log.created_at,
            action=log.action,
            entity_type=log.entity_type,
            entity_id=log.entity_id,
            user_name=user.name if user else None,
            details=log.details or {},
        ))
    return entries


@router.get("/{customer_id}/export")
def export_customer(
    customer_id: str,
    preset: Optional[str] = "all_time",
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Real, dynamically-generated multi-sheet .xlsx for one customer:
    profile, measurements, orders, payments, and history -- filtered to the
    requested date range."""
    customer = _get_customer_or_404(db, current_user, customer_id)
    start, end = resolve_date_range(
        preset,
        datetime.fromisoformat(date_from).date() if date_from else None,
        datetime.fromisoformat(date_to).date() if date_to else None,
    )

    def in_range(dt):
        if start and dt < start:
            return False
        if end and dt >= end:
            return False
        return True

    garment_types = {g.id: g.name for g in db.query(models.GarmentType).filter(
        models.GarmentType.organization_id == current_user.organization_id)}

    measurements = [m for m in db.query(models.Measurement).filter(
        models.Measurement.customer_id == customer_id,
        models.Measurement.organization_id == current_user.organization_id,
    ).order_by(models.Measurement.garment_type_id, models.Measurement.version) if in_range(m.created_at)]

    orders = [o for o in db.query(models.Order).filter(
        models.Order.customer_id == customer_id,
        models.Order.organization_id == current_user.organization_id,
        models.Order.is_deleted == False,  # noqa: E712
    ) if in_range(o.order_date)]

    order_ids = [o.id for o in orders]
    payments = [p for p in db.query(models.Payment).filter(
        models.Payment.customer_id == customer_id,
        models.Payment.organization_id == current_user.organization_id,
    ) if in_range(p.created_at)]

    users = {u.id: u.name for u in db.query(models.User).filter(
        models.User.organization_id == current_user.organization_id)}

    wb = new_workbook()

    write_sheet(wb, "Customer", ["Field", "Value"], [
        ["Customer ID", customer.id],
        ["Name", customer.full_name],
        ["Mobile", customer.mobile],
        ["WhatsApp", customer.whatsapp],
        ["Email", customer.email],
        ["Address", customer.address],
        ["City", customer.city],
        ["Customer Since", customer.created_at.strftime("%d-%b-%Y")],
        ["Tags", ", ".join(customer.tags or [])],
    ])

    write_sheet(wb, "Measurements",
        ["Garment Type", "Version", "Fields", "Notes", "Date", "Created By"],
        [[
            garment_types.get(m.garment_type_id, "—"),
            m.version,
            "; ".join(f"{k}: {v}" for k, v in (m.values or {}).items()),
            m.notes,
            m.created_at.strftime("%d-%b-%Y"),
            users.get(m.created_by, "—"),
        ] for m in measurements],
    )

    order_rows = []
    for o in orders:
        total, paid, balance = order_totals(db, o)
        order_rows.append([
            o.order_number, o.order_date.strftime("%d-%b-%Y"),
            garment_types.get(o.garment_type_id, "—"), o.quantity, o.fabric, o.color,
            o.price, o.discount, o.tax, total, paid, balance,
            o.status.value.replace("_", " ").title(),
            o.delivery_date.strftime("%d-%b-%Y") if o.delivery_date else "",
        ])
    write_sheet(wb, "Orders",
        ["Order #", "Order Date", "Garment", "Qty", "Fabric", "Color", "Price",
         "Discount", "Tax", "Total", "Paid", "Balance", "Status", "Delivery Date"],
        order_rows, currency_cols={6, 7, 8, 9, 10, 11},
    )

    order_number_by_id = {o.id: o.order_number for o in orders}
    write_sheet(wb, "Payments",
        ["Payment Date", "Order #", "Amount", "Method", "Type", "Notes"],
        [[
            p.created_at.strftime("%d-%b-%Y"), order_number_by_id.get(p.order_id, "—"),
            p.amount, p.method.value.replace("_", " ").title(), p.type.value.title(), p.notes,
        ] for p in payments], currency_cols={2},
    )

    history_rows = []
    order_ids_set = set(order_ids)
    for log in db.query(models.AuditLog).filter(
        models.AuditLog.organization_id == current_user.organization_id,
    ).order_by(models.AuditLog.created_at.desc()):
        matches = (
            (log.entity_type == "customer" and log.entity_id == customer_id)
            or (log.entity_type == "measurement" and (log.details or {}).get("customer_id") == customer_id)
            or (log.entity_type in ("order", "payment") and (
                log.entity_id in order_ids_set or (log.details or {}).get("order_id") in order_ids_set
            ))
        )
        if matches and in_range(log.created_at):
            history_rows.append([
                log.created_at.strftime("%d-%b-%Y"), log.created_at.strftime("%H:%M"),
                log.action.replace(".", " ").replace("_", " ").title(),
                users.get(log.user_id, "—"),
                ", ".join(f"{k}: {v}" for k, v in (log.details or {}).items()),
            ])
    write_sheet(wb, "History", ["Date", "Time", "Activity", "User", "Details"], history_rows)

    write_summary_sheet(wb, f"{customer.full_name} — Customer Report",
        f"Period: {preset.replace('_', ' ').title() if preset else 'All time'}", [
            ("Total Orders", str(len(orders))),
            ("Total Measurements", str(len(measurements))),
            ("Total Payments Recorded", str(len(payments))),
        ])

    buffer = io.BytesIO()
    wb.save(buffer)
    buffer.seek(0)

    log_action(db, current_user, "customer.exported", "customer", customer.id, {"preset": preset})

    safe_name = "".join(c for c in customer.full_name if c.isalnum() or c in " _-").strip().replace(" ", "_")
    filename = f"{safe_name or 'Customer'}_Report.xlsx"
    return StreamingResponse(
        buffer,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
