"""
Safe cleanup helper for demo employer records (`evidence.employer@demo.local`).
Defaults to dry-run (`apply=False`) and never deletes non-demo tenants or candidate accounts.
"""
from __future__ import annotations

from sqlalchemy import text
from sqlalchemy.engine import Connection

DEMO_EMPLOYER_EMAIL = "evidence.employer@demo.local"


def clean_demo(conn: Connection, apply: bool = False) -> dict[str, int]:
    """
    Count (and optionally delete when apply=True) job postings and applications
    belonging solely to the demo employer account.
    """
    emp_rows = conn.execute(
        text("SELECT user_id FROM users WHERE LOWER(email) = :email"),
        {"email": DEMO_EMPLOYER_EMAIL},
    ).fetchall()
    emp_ids = [int(r[0]) for r in emp_rows]
    if not emp_ids:
        return {"job_postings": 0, "job_applications": 0}

    placeholders = ", ".join(f":e{i}" for i in range(len(emp_ids)))
    params = {f"e{i}": eid for i, eid in enumerate(emp_ids)}

    job_rows = conn.execute(
        text(f"SELECT id FROM job_postings WHERE employer_id IN ({placeholders})"),
        params,
    ).fetchall()
    job_ids = [int(r[0]) for r in job_rows]

    app_count = 0
    if job_ids:
        jp_ph = ", ".join(f":j{i}" for i in range(len(job_ids)))
        jp_params = {f"j{i}": jid for i, jid in enumerate(job_ids)}
        app_count = int(
            conn.execute(
                text(f"SELECT COUNT(*) FROM job_applications WHERE job_id IN ({jp_ph})"),
                jp_params,
            ).scalar()
            or 0
        )
        if apply:
            conn.execute(
                text(f"DELETE FROM job_applications WHERE job_id IN ({jp_ph})"),
                jp_params,
            )
            conn.execute(
                text(f"DELETE FROM extracted_skills WHERE job_id IN ({jp_ph})"),
                jp_params,
            )
            conn.execute(
                text(f"DELETE FROM job_postings WHERE id IN ({jp_ph})"),
                jp_params,
            )

    return {"job_postings": len(job_ids), "job_applications": app_count}
