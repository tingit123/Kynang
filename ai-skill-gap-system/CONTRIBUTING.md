# Contributing to Skill Lens LAB

1. Follow the Feature-based Modular Monolith structure:
   - Backend modules: `backend/core-api-backend/src/modules/<feature>/`
   - Frontend modules: `frontend/admin-web-dashboard/src/features/<feature>/` and `frontend/admin-web-dashboard/src/styles/`
   - Documentation: `docs/` (categorized into `api/`, `architecture/`, `database/`, `design/`, `engineering/`, `product/`, `qa/`, `reports/`, `reference/`)
2. Do not modify `research/` or `backend/core-api-backend/src/data/allowed_skills.json` outside approved AI integration tasks.
3. Verify syntax (`node --check`), `import src.main`, and live `http://localhost:8080/` before opening a PR.
