from datetime import datetime, date
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app import models, schemas
from app.deps import get_current_user
from app.utils.audit import log_action
from app.utils.money import order_totals

router = APIRouter(prefix="/orders", tags=["orders"])


def _next_order_number(db: Session, organization_id: str) -> str:
    count = db.query(models.Order).filter(models.Order.organization_id == organization_id).count()
    return f"ORD-{count + 1:05d}"


def _to_out(db: Session, order: models.Order) -> schemas.OrderOut:
    total, paid, balance = order_totals(db, order)
    data = schemas.OrderOut.model_validate(order).model_dump()
    data.update(total=total, paid=paid, balance=balance)
    return schemas.OrderOut(**data)


@router.get("", response_model=list[schemas.OrderOut])
def list_orders(
    status: Optional[models.OrderStatus] = None,
    customer_id: Optional[str] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    page: int = 1,
    page_size: int = 25,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    q = db.query(models.Order).filter(
        models.Order.organization_id == current_user.organization_id,
        models.Order.is_deleted == False,  # noqa: E712
    )
    if status:
        q = q.filter(models.Order.status == status)
    if customer_id:
        q = q.filter(models.Order.customer_id == customer_id)
    if date_from:
        q = q.filter(models.Order.order_date >= date_from)
    if date_to:
        q = q.filter(models.Order.order_date <= date_to)
    q = q.order_by(models.Order.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    return [_to_out(db, o) for o in q.all()]


@router.post("", response_model=schemas.OrderOut, status_code=201)
def create_order(
    payload: schemas.OrderCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    customer = db.query(models.Customer).filter(
        models.Customer.id == payload.customer_id,
        models.Customer.organization_id == current_user.organization_id,
    ).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")

    measurement_id = payload.measurement_id
    if not measurement_id:
        # Auto-attach the customer's latest measurement for this garment,
        # per the "smart measurement" workflow in the spec.
        latest = db.query(models.Measurement).filter(
            models.Measurement.customer_id == customer.id,
            models.Measurement.garment_type_id == payload.garment_type_id,
            models.Measurement.organization_id == current_user.organization_id,
        ).order_by(models.Measurement.version.desc()).first()
        measurement_id = latest.id if latest else None

    order = models.Order(
        organization_id=current_user.organization_id,
        order_number=_next_order_number(db, current_user.organization_id),
        customer_id=customer.id,
        garment_type_id=payload.garment_type_id,
        measurement_id=measurement_id,
        quantity=payload.quantity,
        fabric=payload.fabric,
        color=payload.color,
        design_notes=payload.design_notes,
        special_instructions=payload.special_instructions,
        price=payload.price,
        discount=payload.discount,
        tax=payload.tax,
        delivery_date=payload.delivery_date,
        assigned_to=payload.assigned_to,
        status=models.OrderStatus.new,
        created_by=current_user.id,
    )
    db.add(order)
    db.flush()
    db.add(models.OrderStatusHistory(order_id=order.id, status=models.OrderStatus.new, changed_by=current_user.id))
    db.commit()
    db.refresh(order)
    log_action(db, current_user, "order.created", "order", order.id)
    return _to_out(db, order)


def _get_order_or_404(db: Session, current_user: models.User, order_id: str) -> models.Order:
    order = db.query(models.Order).filter(
        models.Order.id == order_id,
        models.Order.organization_id == current_user.organization_id,
        models.Order.is_deleted == False,  # noqa: E712
    ).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    return order


@router.get("/{order_id}", response_model=schemas.OrderOut)
def get_order(order_id: str, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    order = _get_order_or_404(db, current_user, order_id)
    return _to_out(db, order)


@router.put("/{order_id}", response_model=schemas.OrderOut)
def update_order(
    order_id: str,
    payload: schemas.OrderUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    order = _get_order_or_404(db, current_user, order_id)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(order, field, value)
    order.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(order)
    log_action(db, current_user, "order.updated", "order", order.id)
    return _to_out(db, order)


@router.put("/{order_id}/status", response_model=schemas.OrderOut)
def update_order_status(
    order_id: str,
    payload: schemas.OrderStatusUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    order = _get_order_or_404(db, current_user, order_id)
    order.status = payload.status
    order.updated_at = datetime.utcnow()
    db.add(models.OrderStatusHistory(order_id=order.id, status=payload.status, changed_by=current_user.id))
    db.commit()
    db.refresh(order)
    log_action(db, current_user, "order.status_changed", "order", order.id, {"status": payload.status.value})
    return _to_out(db, order)


@router.get("/{order_id}/history")
def order_history(order_id: str, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    _get_order_or_404(db, current_user, order_id)
    rows = db.query(models.OrderStatusHistory).filter(
        models.OrderStatusHistory.order_id == order_id
    ).order_by(models.OrderStatusHistory.changed_at).all()
    return [
        {"status": r.status, "changed_by": r.changed_by, "changed_at": r.changed_at}
        for r in rows
    ]
