from .celery_app import celery_app
from ..database import SessionLocal
from ..models.asset import Asset
from ..models.activity import Notification, NotificationType
from ..models.user import User
from ..services.notification_preferences import ASSIGNMENT, wants_in_app
from datetime import datetime, timezone, timedelta


@celery_app.task(name="send_due_date_reminders")
def send_due_date_reminders():
    """Send notifications for assets due within 24 hours."""
    db = SessionLocal()
    try:
        now = datetime.now(timezone.utc)
        window_end = now + timedelta(hours=24)
        assets = db.query(Asset).filter(
            Asset.due_date >= now,
            Asset.due_date <= window_end,
            Asset.assignee_id.isnot(None),
            Asset.deleted_at.is_(None),
        ).all()
        for asset in assets:
            # Avoid duplicate reminders: check if one was sent in the last hour
            recent = db.query(Notification).filter(
                Notification.user_id == asset.assignee_id,
                Notification.type == NotificationType.due_soon,
                Notification.asset_id == asset.id,
                Notification.created_at >= now - timedelta(hours=1),
            ).first()
            if not recent:
                assignee = db.get(User, asset.assignee_id)
                if wants_in_app(assignee, ASSIGNMENT):
                    db.add(Notification(
                        user_id=asset.assignee_id,
                        type=NotificationType.due_soon,
                        asset_id=asset.id,
                    ))
        db.commit()
    finally:
        db.close()
