from datetime import datetime, timedelta
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app import models, schemas
from app.deps import get_current_user
from app.utils.money import order_totals

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/stats", response_model=schemas.DashboardStats)
def stats(db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    org_id = current_user.organization_id
    today_start = datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    today_end = today_start + timedelta(days=1)

    base_orders = db.query(models.Order).filter(
        models.Order.organization_id == org_id, models.Order.is_deleted == False,  # noqa: E712
    )

    orders_received_today = base_orders.filter(
        models.Order.order_date >= today_start, models.Order.order_date < today_end
    ).count()

    orders_due_today = base_orders.filter(
        models.Order.delivery_date >= today_start,
        models.Order.delivery_date < today_end,
        models.Order.status != models.OrderStatus.delivered,
    ).count()

    orders_ready = base_orders.filter(models.Order.status == models.OrderStatus.ready).count()

    orders_delivered_today = base_orders.filter(
        models.Order.status == models.OrderStatus.delivered,
        models.Order.updated_at >= today_start,
        models.Order.updated_at < today_end,
    ).count()

    new_customers_today = db.query(models.Customer).filter(
        models.Customer.organization_id == org_id,
        models.Customer.created_at >= today_start,
        models.Customer.created_at < today_end,
    ).count()

    todays_orders = base_orders.filter(
        models.Order.order_date >= today_start, models.Order.order_date < today_end
    ).all()
    sales_today = round(sum(o.price - o.discount + o.tax for o in todays_orders), 2)

    todays_payments = db.query(models.Payment).filter(
        models.Payment.organization_id == org_id,
        models.Payment.created_at >= today_start,
        models.Payment.created_at < today_end,
        models.Payment.type != models.PaymentType.refund,
    ).all()
    payments_collected_today = round(sum(p.amount for p in todays_payments), 2)

    all_open_orders = base_orders.filter(models.Order.status != models.OrderStatus.cancelled).all()
    pending_payments_total = 0.0
    overdue_orders = 0
    now = datetime.utcnow()
    for o in all_open_orders:
        _, _, balance = order_totals(db, o)
        if balance > 0.01:
            pending_payments_total += balance
        if (o.delivery_date and o.delivery_date < now
                and o.status not in (models.OrderStatus.delivered, models.OrderStatus.cancelled)):
            overdue_orders += 1

    return schemas.DashboardStats(
        orders_received_today=orders_received_today,
        orders_due_today=orders_due_today,
        orders_ready=orders_ready,
        orders_delivered_today=orders_delivered_today,
        new_customers_today=new_customers_today,
        sales_today=sales_today,
        payments_collected_today=payments_collected_today,
        pending_payments_total=round(pending_payments_total, 2),
        overdue_orders=overdue_orders,
    )
