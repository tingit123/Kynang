#!/usr/bin/env python3
"""
Immutable Release State Machine & Atomic Journal Manager (V6-04/07/08).
Tracks deployment states on disk via atomic os.replace() writes and detects
interrupted/partial migrations (RECOVERY_REQUIRED) before allowing another deploy.
Never stores secrets or passwords in the state journal.
"""
from __future__ import annotations

import json
import os
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, Optional

VALID_STATES = {
    "STARTED",
    "BACKUP_OK",
    "MIGRATION_STARTED",
    "MIGRATION_OK",
    "SERVICES_STARTED",
    "SMOKE_OK",
    "COMMITTED",
    "FAILED",
    "RECOVERY_REQUIRED",
}

ALLOWED_TRANSITIONS = {
    None: {"STARTED"},
    "COMMITTED": {"STARTED"},
    "FAILED": {"STARTED"},
    "STARTED": {"BACKUP_OK", "MIGRATION_STARTED", "FAILED"},
    "BACKUP_OK": {"MIGRATION_STARTED", "FAILED"},
    "MIGRATION_STARTED": {"MIGRATION_OK", "RECOVERY_REQUIRED"},
    "MIGRATION_OK": {"SERVICES_STARTED", "FAILED", "RECOVERY_REQUIRED"},
    "SERVICES_STARTED": {"SMOKE_OK", "FAILED", "RECOVERY_REQUIRED"},
    "SMOKE_OK": {"COMMITTED", "FAILED"},
    "RECOVERY_REQUIRED": set(),  # Must be explicitly cleared by owner after DB verification/restore
}


class ReleaseStateError(RuntimeError):
    pass


class ReleaseStateMachine:
    def __init__(self, state_dir: Path) -> None:
        self.state_dir = Path(state_dir)
        self.state_dir.mkdir(parents=True, exist_ok=True)
        self.journal_path = self.state_dir / "release_state.json"

    def read(self) -> Optional[Dict[str, object]]:
        if not self.journal_path.exists():
            return None
        return json.loads(self.journal_path.read_text(encoding="utf-8"))

    def _atomic_write(self, payload: Dict[str, object]) -> None:
        fd, tmp_name = tempfile.mkstemp(dir=str(self.state_dir), prefix=".release_state_", suffix=".tmp")
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                json.dump(payload, f, indent=2, ensure_ascii=False)
                f.flush()
                os.fsync(f.fileno())
            os.replace(tmp_name, self.journal_path)
        except Exception:
            if os.path.exists(tmp_name):
                os.unlink(tmp_name)
            raise

    def transition(
        self,
        new_state: str,
        release_id: str,
        image_digest: str = "",
        previous_release_id: Optional[str] = None,
        note: str = "",
    ) -> Dict[str, object]:
        if new_state not in VALID_STATES:
            raise ReleaseStateError(f"Invalid release state: {new_state}")
        cur = self.read()
        cur_state = cur.get("state") if cur else None
        if cur_state == "RECOVERY_REQUIRED":
            raise ReleaseStateError(
                "Deployment halted: journal is in RECOVERY_REQUIRED state. "
                "Owner must verify DB/migration consistency before clearing recovery lock."
            )
        if cur_state == "MIGRATION_STARTED" and new_state == "STARTED":
            raise ReleaseStateError(
                "Incomplete migration detected from previous interrupted run; "
                "transition to RECOVERY_REQUIRED instead of re-running migration blindly."
            )
        allowed = ALLOWED_TRANSITIONS.get(cur_state, set())
        if new_state not in allowed:
            raise ReleaseStateError(f"Illegal release transition: {cur_state} -> {new_state}")

        prev_committed = previous_release_id
        if prev_committed is None and cur:
            prev_committed = cur.get("last_committed_release_id")
        last_committed = release_id if new_state == "COMMITTED" else (cur.get("last_committed_release_id") if cur else None)

        record = {
            "state": new_state,
            "release_id": release_id,
            "image_digest": image_digest,
            "previous_release_id": prev_committed,
            "last_committed_release_id": last_committed,
            "updated_at_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "note": note,
        }
        self._atomic_write(record)
        return record

    def can_rollback(self, schema_backward_compatible: bool = True) -> tuple[bool, str]:
        cur = self.read()
        if not cur or not cur.get("previous_release_id"):
            return False, "No previous committed release exists (first deploy cannot fabricate rollback)."
        if not schema_backward_compatible:
            return False, "Schema migration is irreversible; owner-approved DB restore or forward-fix required."
        return True, f"Rollback eligible to {cur['previous_release_id']}"


def _cli() -> int:
    import argparse

    parser = argparse.ArgumentParser(description="Kynang Immutable Release State Machine CLI")
    parser.add_argument("--state-dir", required=True, help="Directory storing release_state.json")
    sub = parser.add_subparsers(dest="cmd", required=True)

    sub.add_parser("status", help="Print current release state JSON")

    p_tr = sub.add_parser("transition", help="Transition release state atomically")
    p_tr.add_argument("--state", required=True, choices=sorted(VALID_STATES))
    p_tr.add_argument("--release-id", required=True)
    p_tr.add_argument("--image-digest", default="")
    p_tr.add_argument("--note", default="")

    p_rb = sub.add_parser("can-rollback", help="Check if rollback is eligible")
    p_rb.add_argument("--irreversible-schema", action="store_true")

    args = parser.parse_args()
    sm = ReleaseStateMachine(Path(args.state_dir))
    if args.cmd == "status":
        cur = sm.read()
        print(json.dumps(cur or {"state": None}, indent=2, ensure_ascii=False))
        return 0
    if args.cmd == "transition":
        rec = sm.transition(
            args.state,
            release_id=args.release_id,
            image_digest=args.image_digest,
            note=args.note,
        )
        print(json.dumps(rec, indent=2, ensure_ascii=False))
        return 0
    if args.cmd == "can-rollback":
        ok, msg = sm.can_rollback(schema_backward_compatible=not args.irreversible_schema)
        print(json.dumps({"eligible": ok, "reason": msg}, ensure_ascii=False))
        return 0 if ok else 1
    return 2


if __name__ == "__main__":
    raise SystemExit(_cli())
