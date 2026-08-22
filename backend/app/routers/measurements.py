from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app import models, schemas
from app.deps import get_current_user, require_roles
from app.utils.audit import log_action

router = APIRouter(tags=["measurements"])


# ---------- Garment types ----------
@router.get("/garment-types", response_model=list[schemas.GarmentTypeOut])
def list_garment_types(db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    return db.query(models.GarmentType).filter(
        models.GarmentType.organization_id == current_user.organization_id
    ).order_by(models.GarmentType.name).all()


@router.post("/garment-types", response_model=schemas.GarmentTypeOut, status_code=201)
def create_garment_type(
    payload: schemas.GarmentTypeCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_roles(models.UserRole.owner, models.UserRole.manager)),
):
    gt = models.GarmentType(organization_id=current_user.organization_id, name=payload.name)
    db.add(gt)
    db.commit()
    db.refresh(gt)
    return gt


# ---------- Measurement templates ----------
@router.get("/measurement-templates", response_model=list[schemas.MeasurementTemplateOut])
def list_templates(db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    return db.query(models.MeasurementTemplate).filter(
        models.MeasurementTemplate.organization_id == current_user.organization_id
    ).all()


@router.post("/measurement-templates", response_model=schemas.MeasurementTemplateOut, status_code=201)
def create_or_replace_template(
    payload: schemas.MeasurementTemplateCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_roles(models.UserRole.owner, models.UserRole.manager)),
):
    existing = db.query(models.MeasurementTemplate).filter(
        models.MeasurementTemplate.organization_id == current_user.organization_id,
        models.MeasurementTemplate.garment_type_id == payload.garment_type_id,
    ).first()
    fields = [f.model_dump() for f in payload.fields]
    if existing:
        existing.fields = fields
        db.commit()
        db.refresh(existing)
        return existing
    template = models.MeasurementTemplate(
        organization_id=current_user.organization_id,
        garment_type_id=payload.garment_type_id,
        fields=fields,
    )
    db.add(template)
    db.commit()
    db.refresh(template)
    return template


# ---------- Customer measurements (versioned) ----------
def _get_customer_scoped(db: Session, current_user: models.User, customer_id: str) -> models.Customer:
    customer = db.query(models.Customer).filter(
        models.Customer.id == customer_id,
        models.Customer.organization_id == current_user.organization_id,
    ).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    return customer


@router.get("/customers/{customer_id}/measurements", response_model=list[schemas.MeasurementOut])
def list_customer_measurements(
    customer_id: str,
    garment_type_id: str | None = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _get_customer_scoped(db, current_user, customer_id)
    q = db.query(models.Measurement).filter(
        models.Measurement.customer_id == customer_id,
        models.Measurement.organization_id == current_user.organization_id,
    )
    if garment_type_id:
        q = q.filter(models.Measurement.garment_type_id == garment_type_id)
    return q.order_by(models.Measurement.garment_type_id, models.Measurement.version.desc()).all()


@router.get("/customers/{customer_id}/measurements/latest", response_model=list[schemas.MeasurementOut])
def latest_measurement_per_garment(
    customer_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Used by the 'new order' screen to auto-suggest the latest measurement
    for each garment type -- this is what makes order entry fast."""
    _get_customer_scoped(db, current_user, customer_id)
    all_m = db.query(models.Measurement).filter(
        models.Measurement.customer_id == customer_id,
        models.Measurement.organization_id == current_user.organization_id,
    ).order_by(models.Measurement.version.desc()).all()
    latest_by_garment: dict[str, models.Measurement] = {}
    for m in all_m:
        if m.garment_type_id not in latest_by_garment:
            latest_by_garment[m.garment_type_id] = m
    return list(latest_by_garment.values())


@router.post("/customers/{customer_id}/measurements", response_model=schemas.MeasurementOut, status_code=201)
def create_measurement_version(
    customer_id: str,
    payload: schemas.MeasurementCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Always inserts a NEW version -- existing measurement rows are never
    mutated, so full history stays intact and auditable."""
    _get_customer_scoped(db, current_user, customer_id)
    last = db.query(models.Measurement).filter(
        models.Measurement.customer_id == customer_id,
        models.Measurement.garment_type_id == payload.garment_type_id,
        models.Measurement.organization_id == current_user.organization_id,
    ).order_by(models.Measurement.version.desc()).first()
    next_version = (last.version + 1) if last else 1

    m = models.Measurement(
        organization_id=current_user.organization_id,
        customer_id=customer_id,
        garment_type_id=payload.garment_type_id,
        version=next_version,
        values=payload.values,
        notes=payload.notes,
        created_by=current_user.id,
    )
    db.add(m)
    db.commit()
    db.refresh(m)
    log_action(db, current_user, "measurement.created", "measurement", m.id,
               {"customer_id": customer_id, "version": next_version})
    return m
