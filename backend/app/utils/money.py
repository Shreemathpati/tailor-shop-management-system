from sqlalchemy.orm import Session
from app import models


def order_totals(db: Session, order: models.Order) -> tuple[float, float, float]:
    """Single source of truth for order money math, used by the orders list,
    order detail, invoice PDF, and Excel export -- so balances can never
    drift between screens.

    total   = price - discount + tax
    paid    = sum(advance/partial/final) - sum(refund)
    balance = total - paid
    """
    total = round(order.price - order.discount + order.tax, 2)
    payments = db.query(models.Payment).filter(models.Payment.order_id == order.id).all()
    paid = 0.0
    for p in payments:
        if p.type == models.PaymentType.refund:
            paid -= p.amount
        else:
            paid += p.amount
    paid = round(paid, 2)
    balance = round(total - paid, 2)
    return total, paid, balance
