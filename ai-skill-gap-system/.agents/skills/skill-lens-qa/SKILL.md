---
name: skill-lens-qa
description: Verification checklist for Skill Lens LAB backend modules, frontend feature assets, API parity, and protected research hashes.
---

# Skill Lens LAB QA Checklist

1. Verify Backend import: `docker exec skillgap_api python -c "import src.main"`.
2. Verify Frontend JS syntax: `node --check` on all `.js` files in `frontend/admin-web-dashboard/src/features/`.
3. Verify Nginx static assets return `200 OK` on `http://localhost:8080/`.
4. Verify `/openapi.json` routes and `/api/dashboard/analytics` KPIs across `2025_ALL`, `2026_Q2`, `2026_Q3`, `2026_ALL`.
5. Verify SHA-256 hashes of `research/` and `backend/core-api-backend/src/data/allowed_skills.json` remain unchanged.
