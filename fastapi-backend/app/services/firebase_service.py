"""Firebase Realtime Database integration with graceful local fallback."""

import logging
import os
from typing import Any, Dict, List, Optional

logger = logging.getLogger(__name__)


class FirebaseService:
    """Publishes live traffic telemetry, emergency alerts, and history to Firebase RTDB."""

    def __init__(
        self,
        credentials_path: Optional[str] = None,
        database_url: Optional[str] = None,
    ) -> None:
        self.credentials_path = credentials_path or os.getenv("FIREBASE_CREDENTIALS_PATH", "")
        self.database_url = database_url or os.getenv("FIREBASE_DATABASE_URL", "")
        self.enabled = False
        self._db = None
        self._initialize()

    def _initialize(self) -> None:
        if not self.credentials_path or not self.database_url:
            logger.info(
                "Firebase credentials or database URL not set; running in local in-memory mode."
            )
            return

        if not os.path.exists(self.credentials_path):
            logger.warning(
                "Firebase credentials file not found at %s; running in local in-memory mode.",
                self.credentials_path,
            )
            return

        try:
            import firebase_admin
            from firebase_admin import credentials, db

            if not firebase_admin._apps:
                cred = credentials.Certificate(self.credentials_path)
                firebase_admin.initialize_app(cred, {"databaseURL": self.database_url})
            self._db = db
            self.enabled = True
            logger.info("Connected to Firebase Realtime Database: %s", self.database_url)
        except Exception as exc:  # pragma: no cover - depends on external Firebase creds
            logger.warning("Failed to initialize Firebase Admin SDK: %s", exc)
            self.enabled = False
            self._db = None

    def sync_live_state(self, state: Dict[str, Any]) -> None:
        """Overwrite `/intersection/live` with the current intersection snapshot."""
        if not self.enabled or self._db is None:
            return
        try:
            self._db.reference("intersection/live").set(state)
        except Exception as exc:  # pragma: no cover
            logger.error("Firebase sync_live_state error: %s", exc)

    def push_emergency_alert(self, alert: Dict[str, Any]) -> None:
        """Append an emergency preemption event under `/intersection/alerts`."""
        if not self.enabled or self._db is None:
            return
        try:
            self._db.reference("intersection/alerts").push(alert)
        except Exception as exc:  # pragma: no cover
            logger.error("Firebase push_emergency_alert error: %s", exc)

    def push_history_snapshot(self, snapshot: Dict[str, Any]) -> None:
        """Record periodic telemetry snapshot under `/intersection/history`."""
        if not self.enabled or self._db is None:
            return
        try:
            self._db.reference("intersection/history").push(snapshot)
        except Exception as exc:  # pragma: no cover
            logger.error("Firebase push_history_snapshot error: %s", exc)

    def get_recent_alerts(self, limit: int = 20) -> List[Dict[str, Any]]:
        """Read recent emergency alerts from Firebase when connected."""
        if not self.enabled or self._db is None:
            return []
        try:
            raw = self._db.reference("intersection/alerts").order_by_key().limit_to_last(limit).get()
            if not isinstance(raw, dict):
                return []
            return list(raw.values())[::-1]
        except Exception as exc:  # pragma: no cover
            logger.error("Firebase get_recent_alerts error: %s", exc)
            return []
