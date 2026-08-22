import io
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle

from app.database import get_db
from app import models, schemas
from app.deps import get_current_user
from app.utils.money import order_totals
from app.utils.audit import log_action

router = APIRouter(tags=["invoices"])


@router.get("/orders/{order_id}/invoice")
def generate_invoice(
    order_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    order = db.query(models.Order).filter(
        models.Order.id == order_id,
        models.Order.organization_id == current_user.organization_id,
    ).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    customer = db.query(models.Customer).filter(models.Customer.id == order.customer_id).first()
    org = db.query(models.Organization).filter(models.Organization.id == current_user.organization_id).first()
    garment = db.query(models.GarmentType).filter(models.GarmentType.id == order.garment_type_id).first()
    payments = db.query(models.Payment).filter(models.Payment.order_id == order.id).all()
    total, paid, balance = order_totals(db, order)

    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, topMargin=20 * mm, bottomMargin=20 * mm)
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle("TitleBig", parent=styles["Title"], fontSize=20, textColor=colors.HexColor("#1B2430"))
    small = ParagraphStyle("Small", parent=styles["Normal"], fontSize=9, textColor=colors.HexColor("#555555"))
    section = ParagraphStyle("Section", parent=styles["Heading3"], textColor=colors.HexColor("#B8863B"))

    elements = []
    elements.append(Paragraph(org.name, title_style))
    elements.append(Paragraph(f"{org.city}, {org.country} &nbsp;|&nbsp; {org.mobile} &nbsp;|&nbsp; {org.email}", small))
    elements.append(Spacer(1, 10 * mm))
    elements.append(Paragraph(f"INVOICE — {order.order_number}", styles["Heading2"]))
    elements.append(Paragraph(f"Order date: {order.order_date.strftime('%d %b %Y')}"
                               f" &nbsp;|&nbsp; Delivery date: "
                               f"{order.delivery_date.strftime('%d %b %Y') if order.delivery_date else '—'}", small))
    elements.append(Spacer(1, 6 * mm))

    elements.append(Paragraph("Bill To", section))
    elements.append(Paragraph(customer.full_name, styles["Normal"]))
    elements.append(Paragraph(f"{customer.mobile}", styles["Normal"]))
    if customer.address:
        elements.append(Paragraph(customer.address, styles["Normal"]))
    elements.append(Spacer(1, 8 * mm))

    item_data = [
        ["Description", "Qty", "Price", "Discount", "Tax", "Amount"],
        [
            f"{garment.name if garment else 'Garment'}"
            + (f" — {order.fabric}" if order.fabric else "")
            + (f", {order.color}" if order.color else ""),
            str(order.quantity),
            f"{order.price:,.2f}",
            f"{order.discount:,.2f}",
            f"{order.tax:,.2f}",
            f"{total:,.2f}",
        ],
    ]
    item_table = Table(item_data, colWidths=[70 * mm, 15 * mm, 25 * mm, 25 * mm, 20 * mm, 25 * mm])
    item_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1B2430")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#DDDDDD")),
        ("ALIGN", (1, 0), (-1, -1), "RIGHT"),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
    ]))
    elements.append(item_table)
    elements.append(Spacer(1, 6 * mm))

    totals_data = [
        ["Total", f"{total:,.2f}"],
        ["Paid", f"{paid:,.2f}"],
        ["Balance Due", f"{balance:,.2f}"],
    ]
    totals_table = Table(totals_data, colWidths=[140 * mm, 40 * mm])
    totals_table.setStyle(TableStyle([
        ("FONTSIZE", (0, 0), (-1, -1), 10),
        ("ALIGN", (1, 0), (-1, -1), "RIGHT"),
        ("LINEABOVE", (0, 2), (-1, 2), 1, colors.HexColor("#1B2430")),
        ("FONTNAME", (0, 2), (-1, 2), "Helvetica-Bold"),
        ("TEXTCOLOR", (0, 2), (-1, 2), colors.HexColor("#B8863B")),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    elements.append(totals_table)
    elements.append(Spacer(1, 8 * mm))

    if payments:
        elements.append(Paragraph("Payment History", section))
        pay_data = [["Date", "Type", "Method", "Amount"]]
        for p in payments:
            pay_data.append([
                p.created_at.strftime("%d %b %Y"),
                p.type.value.title(),
                p.method.value.replace("_", " ").title(),
                f"{p.amount:,.2f}",
            ])
        pay_table = Table(pay_data, colWidths=[40 * mm, 40 * mm, 40 * mm, 40 * mm])
        pay_table.setStyle(TableStyle([
            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#DDDDDD")),
            ("FONTSIZE", (0, 0), (-1, -1), 9),
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#F7F5F1")),
            ("ALIGN", (3, 0), (3, -1), "RIGHT"),
        ]))
        elements.append(pay_table)
        elements.append(Spacer(1, 8 * mm))

    if order.special_instructions:
        elements.append(Paragraph("Special Instructions", section))
        elements.append(Paragraph(order.special_instructions, styles["Normal"]))
        elements.append(Spacer(1, 6 * mm))

    elements.append(Spacer(1, 10 * mm))
    elements.append(Paragraph(f"Generated {datetime.utcnow().strftime('%d %b %Y, %H:%M UTC')}", small))

    doc.build(elements)
    buffer.seek(0)

    log_action(db, current_user, "invoice.generated", "order", order.id)

    filename = f"Invoice_{order.order_number}.pdf"
    return StreamingResponse(
        buffer,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
