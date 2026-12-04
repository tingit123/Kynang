# Skill Lens LAB — Project Boundaries

1. **Protected Research Assets**: Never modify `research/` (`AI_RESEARCH_REFERENCE.md`, `UNIFIED_AI_FRAMEWORK.md`, `ai_training_package/`, `skill_dictionary_v2/`).
2. **Production Skill Dictionary**: Never modify `backend/core-api-backend/src/data/allowed_skills.json` without explicit production-integration approval.
3. **Database Integrity**: Do not alter MySQL schemas or 2025/2026 production data (`skill_intelligence`).
4. **Architecture**: Keep Backend code organized in `backend/core-api-backend/src/modules/<feature>/` and Frontend code in `frontend/admin-web-dashboard/src/features/<feature>/` + `src/styles/`.
