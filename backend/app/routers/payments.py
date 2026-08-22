from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app import models, schemas
from app.deps import get_current_user
from app.utils.audit import log_action
from app.utils.money import order_totals

router = APIRouter(tags=["payments"])


@router.get("/orders/{order_id}/payments", response_model=list[schemas.PaymentOut])
def list_payments(order_id: str, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    order = db.query(models.Order).filter(
        models.Order.id == order_id,
        models.Order.organization_id == current_user.organization_id,
    ).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    return db.query(models.Payment).filter(models.Payment.order_id == order_id).order_by(
        models.Payment.created_at
    ).all()


@router.post("/orders/{order_id}/payments", response_model=schemas.PaymentOut, status_code=201)
def add_payment(
    order_id: str,
    payload: schemas.PaymentCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    order = db.query(models.Order).filter(
        models.Order.id == order_id,
        models.Order.organization_id == current_user.organization_id,
    ).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    if payload.amount <= 0:
        raise HTTPException(status_code=400, detail="Payment amount must be greater than zero")

    if payload.type != models.PaymentType.refund:
        _, _, balance = order_totals(db, order)
        if payload.amount > balance + 0.01:
            raise HTTPException(
                status_code=400,
                detail=f"Payment of {payload.amount} exceeds remaining balance of {balance}",
            )

    payment = models.Payment(
        organization_id=current_user.organization_id,
        order_id=order_id,
        customer_id=order.customer_id,
        amount=payload.amount,
        method=payload.method,
        type=payload.type,
        notes=payload.notes,
        received_by=current_user.id,
    )
    db.add(payment)
    db.commit()
    db.refresh(payment)
    log_action(db, current_user, "payment.added", "payment", payment.id,
               {"order_id": order_id, "amount": payload.amount, "type": payload.type.value})
    return payment


@router.get("/orders/{order_id}/balance")
def get_balance(order_id: str, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    order = db.query(models.Order).filter(
        models.Order.id == order_id,
        models.Order.organization_id == current_user.organization_id,
    ).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    total, paid, balance = order_totals(db, order)
    return {"total": total, "paid": paid, "balance": balance}
