from datetime import datetime
from typing import Optional, Any
from pydantic import BaseModel, EmailStr, Field
from app.models import UserRole, OrderStatus, PaymentMethod, PaymentType


# ---------- Auth ----------
class RegisterRequest(BaseModel):
    owner_name: str
    business_name: str
    mobile: str
    email: EmailStr
    password: str = Field(min_length=6)
    country: str = "India"
    city: str = ""
    currency: str = "INR"


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserOut(BaseModel):
    id: str
    name: str
    email: str
    role: UserRole
    organization_id: str

    class Config:
        from_attributes = True


class MeResponse(BaseModel):
    user: UserOut
    organization_name: str
    currency: str


class UserCreate(BaseModel):
    name: str
    email: EmailStr
    password: str = Field(min_length=6)
    role: UserRole = UserRole.receptionist


# ---------- Customers ----------
class CustomerCreate(BaseModel):
    full_name: str
    mobile: str
    whatsapp: str = ""
    email: str = ""
    address: str = ""
    city: str = ""
    dob: str = ""
    notes: str = ""
    tags: list[str] = []


class CustomerUpdate(BaseModel):
    full_name: Optional[str] = None
    mobile: Optional[str] = None
    whatsapp: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = None
    dob: Optional[str] = None
    notes: Optional[str] = None
    tags: Optional[list[str]] = None


class CustomerOut(BaseModel):
    id: str
    full_name: str
    mobile: str
    whatsapp: str
    email: str
    address: str
    city: str
    dob: str
    notes: str
    tags: list[str]
    created_at: datetime

    class Config:
        from_attributes = True


# ---------- Garment types / measurement templates ----------
class GarmentTypeOut(BaseModel):
    id: str
    name: str

    class Config:
        from_attributes = True


class GarmentTypeCreate(BaseModel):
    name: str


class MeasurementFieldSpec(BaseModel):
    name: str
    type: str = "number"  # number | text | dropdown | checkbox | notes
    unit: str = ""
    options: list[str] = []


class MeasurementTemplateCreate(BaseModel):
    garment_type_id: str
    fields: list[MeasurementFieldSpec]


class MeasurementTemplateOut(BaseModel):
    id: str
    garment_type_id: str
    fields: list[dict]

    class Config:
        from_attributes = True


class MeasurementCreate(BaseModel):
    garment_type_id: str
    values: dict[str, Any]
    notes: str = ""


class MeasurementOut(BaseModel):
    id: str
    customer_id: str
    garment_type_id: str
    version: int
    values: dict
    notes: str
    created_by: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


# ---------- Orders ----------
class OrderCreate(BaseModel):
    customer_id: str
    garment_type_id: str
    measurement_id: Optional[str] = None
    quantity: int = 1
    fabric: str = ""
    color: str = ""
    design_notes: str = ""
    special_instructions: str = ""
    price: float = 0
    discount: float = 0
    tax: float = 0
    delivery_date: Optional[datetime] = None
    assigned_to: Optional[str] = None


class OrderUpdate(BaseModel):
    fabric: Optional[str] = None
    color: Optional[str] = None
    design_notes: Optional[str] = None
    special_instructions: Optional[str] = None
    price: Optional[float] = None
    discount: Optional[float] = None
    tax: Optional[float] = None
    delivery_date: Optional[datetime] = None
    assigned_to: Optional[str] = None
    quantity: Optional[int] = None


class OrderStatusUpdate(BaseModel):
    status: OrderStatus


class OrderOut(BaseModel):
    id: str
    order_number: str
    customer_id: str
    garment_type_id: str
    measurement_id: Optional[str]
    quantity: int
    fabric: str
    color: str
    design_notes: str
    special_instructions: str
    price: float
    discount: float
    tax: float
    order_date: datetime
    delivery_date: Optional[datetime]
    status: OrderStatus
    assigned_to: Optional[str]
    created_at: datetime
    balance: float = 0
    total: float = 0
    paid: float = 0

    class Config:
        from_attributes = True


# ---------- Payments ----------
class PaymentCreate(BaseModel):
    amount: float
    method: PaymentMethod = PaymentMethod.cash
    type: PaymentType = PaymentType.advance
    notes: str = ""


class PaymentOut(BaseModel):
    id: str
    order_id: str
    customer_id: str
    amount: float
    method: PaymentMethod
    type: PaymentType
    notes: str
    created_at: datetime

    class Config:
        from_attributes = True


# ---------- Business profile ----------
class OrganizationOut(BaseModel):
    id: str
    name: str
    owner_name: str
    email: str
    mobile: str
    country: str
    city: str
    currency: str
    address: str
    gst_number: str
    website: str
    whatsapp: str
    logo_url: str

    class Config:
        from_attributes = True


class OrganizationUpdate(BaseModel):
    name: Optional[str] = None
    owner_name: Optional[str] = None
    mobile: Optional[str] = None
    country: Optional[str] = None
    city: Optional[str] = None
    currency: Optional[str] = None
    address: Optional[str] = None
    gst_number: Optional[str] = None
    website: Optional[str] = None
    whatsapp: Optional[str] = None


# ---------- History ----------
class HistoryEntry(BaseModel):
    date: datetime
    action: str
    entity_type: str
    entity_id: Optional[str]
    user_name: Optional[str]
    details: dict


# ---------- Export filters ----------
class ExportFilter(BaseModel):
    preset: Optional[str] = "all_time"  # today|yesterday|week|month|year|all_time|custom
    date_from: Optional[str] = None
    date_to: Optional[str] = None


# ---------- Dashboard ----------
class DashboardStats(BaseModel):
    orders_received_today: int
    orders_due_today: int
    orders_ready: int
    orders_delivered_today: int
    new_customers_today: int
    sales_today: float
    payments_collected_today: float
    pending_payments_total: float
    overdue_orders: int
