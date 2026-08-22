from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from app.database import get_db
from app import models, schemas
from app.security import hash_password, verify_password, create_access_token
from app.deps import get_current_user

router = APIRouter(prefix="/auth", tags=["auth"])

DEFAULT_GARMENTS = ["Shirt", "Pant", "Kurta", "Suit", "Blazer", "Dress"]

DEFAULT_TEMPLATES = {
    "Shirt": ["Length", "Shoulder", "Chest", "Waist", "Sleeve", "Collar", "Cuff"],
    "Pant": ["Length", "Waist", "Hip", "Thigh", "Knee", "Bottom", "Inseam"],
    "Kurta": ["Length", "Shoulder", "Chest", "Waist", "Sleeve", "Collar"],
    "Suit": ["Chest", "Waist", "Shoulder", "Sleeve Length", "Jacket Length"],
    "Blazer": ["Chest", "Waist", "Shoulder", "Sleeve Length", "Length"],
    "Dress": ["Bust", "Waist", "Hip", "Length", "Shoulder"],
}


@router.post("/register", response_model=schemas.TokenResponse, status_code=201)
def register(payload: schemas.RegisterRequest, db: Session = Depends(get_db)):
    existing = db.query(models.User).filter(models.User.email == payload.email).first()
    if existing:
        raise HTTPException(status_code=400, detail="An account with this email already exists")

    org = models.Organization(
        name=payload.business_name,
        owner_name=payload.owner_name,
        email=payload.email,
        mobile=payload.mobile,
        country=payload.country,
        city=payload.city,
        currency=payload.currency,
    )
    db.add(org)
    db.flush()  # get org.id before commit

    owner = models.User(
        organization_id=org.id,
        name=payload.owner_name,
        email=payload.email,
        password_hash=hash_password(payload.password),
        role=models.UserRole.owner,
    )
    db.add(owner)
    db.flush()

    # Seed default garment types + measurement templates so the shop can
    # start creating customers/orders immediately after signup.
    for garment_name in DEFAULT_GARMENTS:
        gt = models.GarmentType(organization_id=org.id, name=garment_name)
        db.add(gt)
        db.flush()
        fields = [{"name": f, "type": "number", "unit": "in", "options": []}
                   for f in DEFAULT_TEMPLATES.get(garment_name, [])]
        db.add(models.MeasurementTemplate(
            organization_id=org.id, garment_type_id=gt.id, fields=fields
        ))

    db.commit()

    token = create_access_token({"sub": owner.id})
    return schemas.TokenResponse(access_token=token)


@router.post("/login", response_model=schemas.TokenResponse)
def login(form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.email == form.username).first()
    if not user or not verify_password(form.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Incorrect email or password")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is deactivated")
    token = create_access_token({"sub": user.id})
    return schemas.TokenResponse(access_token=token)


@router.get("/me", response_model=schemas.MeResponse)
def me(current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    org = db.query(models.Organization).filter(models.Organization.id == current_user.organization_id).first()
    return schemas.MeResponse(
        user=schemas.UserOut.model_validate(current_user),
        organization_name=org.name,
        currency=org.currency,
    )


@router.post("/staff", response_model=schemas.UserOut, status_code=201)
def create_staff(
    payload: schemas.UserCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Owner/manager adds a staff account scoped to their own organization."""
    if current_user.role not in (models.UserRole.owner, models.UserRole.manager):
        raise HTTPException(status_code=403, detail="Only owner or manager can add staff")
    existing = db.query(models.User).filter(models.User.email == payload.email).first()
    if existing:
        raise HTTPException(status_code=400, detail="A user with this email already exists")
    user = models.User(
        organization_id=current_user.organization_id,
        name=payload.name,
        email=payload.email,
        password_hash=hash_password(payload.password),
        role=payload.role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user
