from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app import models, schemas
from app.deps import get_current_user
from app.utils.audit import log_action

router = APIRouter(prefix="/business-profile", tags=["business-profile"])


@router.get("", response_model=schemas.OrganizationOut)
def get_business_profile(db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    org = db.query(models.Organization).filter(models.Organization.id == current_user.organization_id).first()
    if not org:
        raise HTTPException(status_code=404, detail="Business profile not found")
    return org


@router.put("", response_model=schemas.OrganizationOut)
def update_business_profile(
    payload: schemas.OrganizationUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    if current_user.role != models.UserRole.owner:
        raise HTTPException(status_code=403, detail="Only the business owner can edit the business profile")
    org = db.query(models.Organization).filter(models.Organization.id == current_user.organization_id).first()
    if not org:
        raise HTTPException(status_code=404, detail="Business profile not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(org, field, value)
    db.commit()
    db.refresh(org)
    log_action(db, current_user, "business_profile.updated", "organization", org.id)
    return org
