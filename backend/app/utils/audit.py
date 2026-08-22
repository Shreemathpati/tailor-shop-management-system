from sqlalchemy.orm import Session
from app import models


def log_action(db: Session, user: models.User, action: str, entity_type: str,
                entity_id: str | None = None, details: dict | None = None):
    """Best-effort audit trail. Never raises -- a logging failure must not
    block the underlying business operation."""
    try:
        entry = models.AuditLog(
            organization_id=user.organization_id,
            user_id=user.id,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            details=details or {},
        )
        db.add(entry)
        db.commit()
    except Exception:
        db.rollback()
