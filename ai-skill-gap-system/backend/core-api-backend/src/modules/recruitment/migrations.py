"""Non-destructive migration from the prior filter format and selection audit."""
import json
from sqlalchemy import inspect, text
from src.models.quick_hire import FilterProfile
from src.services.evidence_matcher import digest


def migrate(engine, session_factory):
    if engine.dialect.name == "mysql":
        with engine.begin() as connection:
            role = next(c for c in inspect(connection).get_columns("users") if c["name"] == "role")
            existing = getattr(role["type"], "enums", None) or []
            # Normalize any legacy role rows into the 4 canonical roles of `skill_intelligence`.
            if "candidate" in existing:
                connection.execute(text("UPDATE users SET role = 'worker' WHERE role = 'candidate'"))
            if "provider" in existing:
                connection.execute(text("UPDATE users SET role = 'course_provider' WHERE role = 'provider'"))
            for table, column in [("filter_profiles", "cutpoints"), ("application_status_events", "batch_id")]:
                definition = next((c for c in inspect(connection).get_columns(table) if c["name"] == column), None)
                if definition and not definition["nullable"]:
                    connection.execute(text(f"ALTER TABLE {table} MODIFY COLUMN {column} {definition['type']} NULL"))
            # F12-01: Collision-free 3NF mapping column on job_postings
            jp_cols = {c["name"] for c in inspect(connection).get_columns("job_postings")}
            if "source_3nf_job_id" not in jp_cols:
                connection.execute(text("ALTER TABLE job_postings ADD COLUMN source_3nf_job_id INT NULL UNIQUE"))
            jp_ind = next((c for c in inspect(connection).get_columns("job_postings") if c["name"] == "industry"), None)
            if jp_ind and not jp_ind["nullable"]:
                connection.execute(text("ALTER TABLE job_postings MODIFY COLUMN industry VARCHAR(100) NULL"))
    with session_factory() as db:
        for profile in db.query(FilterProfile).all():
            items = [{key: item[key] for key in ("label", "kind", "level")} for item in profile.items]
            name = "[DEMO] Bộ lọc kỹ năng" if profile.name == "[DEMO] Bộ lọc 50/70" else profile.name
            data = {"name": name, "items": items}
            new_hash = digest(json.dumps(data, sort_keys=True, ensure_ascii=False))
            if profile.items != items or profile.profile_hash != new_hash or profile.name != name:
                profile.items, profile.name, profile.profile_hash = items, name, new_hash
        db.commit()
