import enum
import uuid
from datetime import datetime

from sqlalchemy import (
    Column, String, Integer, Float, Boolean, DateTime, ForeignKey, Enum, Text, JSON
)
from sqlalchemy.orm import relationship
from app.database import Base


def gen_uuid():
    return str(uuid.uuid4())


class UserRole(str, enum.Enum):
    owner = "owner"
    manager = "manager"
    receptionist = "receptionist"
    tailor = "tailor"
    accountant = "accountant"


class OrderStatus(str, enum.Enum):
    new = "new"
    measurement = "measurement"
    cutting = "cutting"
    stitching = "stitching"
    quality_check = "quality_check"
    ready = "ready"
    delivered = "delivered"
    alteration_required = "alteration_required"
    cancelled = "cancelled"


class PaymentMethod(str, enum.Enum):
    cash = "cash"
    upi = "upi"
    card = "card"
    bank_transfer = "bank_transfer"
    other = "other"


class PaymentType(str, enum.Enum):
    advance = "advance"
    partial = "partial"
    final = "final"
    refund = "refund"


class Organization(Base):
    __tablename__ = "organizations"
    id = Column(String, primary_key=True, default=gen_uuid)
    name = Column(String, nullable=False)
    owner_name = Column(String, nullable=False)
    email = Column(String, nullable=False, unique=True)
    mobile = Column(String, nullable=False)
    country = Column(String, default="India")
    city = Column(String, default="")
    currency = Column(String, default="INR")
    address = Column(Text, default="")
    gst_number = Column(String, default="")
    website = Column(String, default="")
    whatsapp = Column(String, default="")
    logo_url = Column(String, default="")
    created_at = Column(DateTime, default=datetime.utcnow)

    users = relationship("User", back_populates="organization")


class User(Base):
    __tablename__ = "users"
    id = Column(String, primary_key=True, default=gen_uuid)
    organization_id = Column(String, ForeignKey("organizations.id"), nullable=False, index=True)
    name = Column(String, nullable=False)
    email = Column(String, nullable=False, index=True)
    password_hash = Column(String, nullable=False)
    role = Column(Enum(UserRole), default=UserRole.receptionist)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    organization = relationship("Organization", back_populates="users")


class GarmentType(Base):
    __tablename__ = "garment_types"
    id = Column(String, primary_key=True, default=gen_uuid)
    organization_id = Column(String, ForeignKey("organizations.id"), nullable=False, index=True)
    name = Column(String, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class MeasurementTemplate(Base):
    __tablename__ = "measurement_templates"
    id = Column(String, primary_key=True, default=gen_uuid)
    organization_id = Column(String, ForeignKey("organizations.id"), nullable=False, index=True)
    garment_type_id = Column(String, ForeignKey("garment_types.id"), nullable=False)
    # fields: JSON list like [{"name": "Chest", "type": "number", "unit": "in"}, ...]
    fields = Column(JSON, nullable=False, default=list)
    created_at = Column(DateTime, default=datetime.utcnow)


class Customer(Base):
    __tablename__ = "customers"
    id = Column(String, primary_key=True, default=gen_uuid)
    organization_id = Column(String, ForeignKey("organizations.id"), nullable=False, index=True)
    full_name = Column(String, nullable=False)
    mobile = Column(String, nullable=False, index=True)
    whatsapp = Column(String, default="")
    email = Column(String, default="")
    address = Column(Text, default="")
    city = Column(String, default="")
    dob = Column(String, default="")
    notes = Column(Text, default="")
    tags = Column(JSON, default=list)  # e.g. ["VIP", "Wedding"]
    is_deleted = Column(Boolean, default=False)
    created_by = Column(String, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class Measurement(Base):
    """Every save creates a NEW version row. Never updated in place."""
    __tablename__ = "measurements"
    id = Column(String, primary_key=True, default=gen_uuid)
    organization_id = Column(String, ForeignKey("organizations.id"), nullable=False, index=True)
    customer_id = Column(String, ForeignKey("customers.id"), nullable=False, index=True)
    garment_type_id = Column(String, ForeignKey("garment_types.id"), nullable=False)
    version = Column(Integer, nullable=False, default=1)
    values = Column(JSON, nullable=False, default=dict)  # {"Chest": "40", "Waist": "34", ...}
    notes = Column(Text, default="")
    created_by = Column(String, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class Order(Base):
    __tablename__ = "orders"
    id = Column(String, primary_key=True, default=gen_uuid)
    organization_id = Column(String, ForeignKey("organizations.id"), nullable=False, index=True)
    order_number = Column(String, nullable=False, index=True)
    customer_id = Column(String, ForeignKey("customers.id"), nullable=False, index=True)
    garment_type_id = Column(String, ForeignKey("garment_types.id"), nullable=False)
    measurement_id = Column(String, ForeignKey("measurements.id"), nullable=True)
    quantity = Column(Integer, default=1)
    fabric = Column(String, default="")
    color = Column(String, default="")
    design_notes = Column(Text, default="")
    special_instructions = Column(Text, default="")
    price = Column(Float, nullable=False, default=0)
    discount = Column(Float, default=0)
    tax = Column(Float, default=0)
    order_date = Column(DateTime, default=datetime.utcnow)
    delivery_date = Column(DateTime, nullable=True)
    status = Column(Enum(OrderStatus), default=OrderStatus.new)
    assigned_to = Column(String, ForeignKey("users.id"), nullable=True)
    is_deleted = Column(Boolean, default=False)
    created_by = Column(String, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class OrderStatusHistory(Base):
    __tablename__ = "order_status_history"
    id = Column(String, primary_key=True, default=gen_uuid)
    order_id = Column(String, ForeignKey("orders.id"), nullable=False, index=True)
    status = Column(Enum(OrderStatus), nullable=False)
    changed_by = Column(String, ForeignKey("users.id"), nullable=True)
    changed_at = Column(DateTime, default=datetime.utcnow)


class Payment(Base):
    __tablename__ = "payments"
    id = Column(String, primary_key=True, default=gen_uuid)
    organization_id = Column(String, ForeignKey("organizations.id"), nullable=False, index=True)
    order_id = Column(String, ForeignKey("orders.id"), nullable=False, index=True)
    customer_id = Column(String, ForeignKey("customers.id"), nullable=False, index=True)
    amount = Column(Float, nullable=False)
    method = Column(Enum(PaymentMethod), default=PaymentMethod.cash)
    type = Column(Enum(PaymentType), default=PaymentType.advance)
    received_by = Column(String, ForeignKey("users.id"), nullable=True)
    notes = Column(String, default="")
    created_at = Column(DateTime, default=datetime.utcnow)


class AuditLog(Base):
    __tablename__ = "audit_logs"
    id = Column(String, primary_key=True, default=gen_uuid)
    organization_id = Column(String, ForeignKey("organizations.id"), nullable=False, index=True)
    user_id = Column(String, ForeignKey("users.id"), nullable=True)
    action = Column(String, nullable=False)       # e.g. "customer.created"
    entity_type = Column(String, nullable=False)  # e.g. "customer"
    entity_id = Column(String, nullable=True)
    details = Column(JSON, default=dict)
    created_at = Column(DateTime, default=datetime.utcnow)
