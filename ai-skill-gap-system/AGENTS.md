# AGENTS.md — Skill Lens LAB Workspace Rules

## 1. Kiến trúc hiện tại (Feature-based Modular Monolith)

- **Backend (`backend/core-api-backend/src/`)**: Logic nghiệp vụ nằm trong `src/modules/<feature>/` (`auth`, `dashboard`, `crawler`, `skills`, `jobs`, `surveys`, `cv_analyzer`, `insights`, `courses`, `recruitment`). Tài nguyên dùng chung nằm trong `src/shared/`. `src/main.py` mount router trực tiếp từ `src/modules/`.
- **Frontend (`frontend/admin-web-dashboard/`)**: `index.html` là app shell (`70` dòng). CSS nằm tại `src/styles/`, các view HTML và module JS theo tính năng nằm tại `src/features/<feature>/`, được nạp qua `src/features/shared/template-loader.js`.
- **Cấu trúc gốc**: `.agents/`, `.github/`, `backend/`, `frontend/`, `database/`, `research/`, `docs/`, `scripts/`.
- Tài liệu chi tiết kiến trúc: `docs/architecture/ARCHITECTURE_REFACTOR.md`.

## 2. Quy tắc bảo vệ tài sản & dữ liệu

1. **Tuyệt đối không sửa** thư mục `research/` (`AI_RESEARCH_REFERENCE.md`, `UNIFIED_AI_FRAMEWORK.md`, `ai_training_package/`, `skill_dictionary_v2/`).
2. **Tuyệt đối không sửa** `backend/core-api-backend/src/data/allowed_skills.json` trừ khi có nhiệm vụ tích hợp Production được phê duyệt rõ ràng.
3. **Tuyệt đối không** thay đổi schema/dữ liệu MySQL (`skill_intelligence`) hoặc chạy crawler/cleaning/training ngoài yêu cầu.
4. **Không** thay đổi UI/UX, công thức tính gap, hoặc contract API hiện hành khi refactor cấu trúc mã nguồn.

## 3. Kiểm chứng sau khi sửa

- **Backend**: Chạy `docker exec skillgap_api python -c "import src.main"` và kiểm tra `/openapi.json` cùng các endpoint `/api/dashboard/analytics`.
- **Frontend**: Chạy `node --check` trên các file `.js` đã sửa và kiểm tra render thực tế trên `http://localhost:8080/`.
