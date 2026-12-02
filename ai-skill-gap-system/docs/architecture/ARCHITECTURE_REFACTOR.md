# Skill Lens LAB — Feature-Based Modular Monolith Architecture

## 1. Tổng quan kiến trúc

Dự án giữ nguyên root directories `frontend/` và `backend/` để bảo toàn tương thích tuyệt đối với `docker-compose.yml`, `nginx.conf`, và các nhánh làm việc khác. Bên trong Backend và Frontend đã được tổ chức lại theo mô hình **Modular Monolith + Feature-based Architecture**.

## 2. Backend (`backend/core-api-backend/src/`)

- `src/main.py`: FastAPI entrypoint, mount các router trực tiếp từ `src/modules/*`.
- `src/shared/`: Hạ tầng dùng chung (`paths.py`, `__init__.py`).
- `src/modules/<feature>/`: Mỗi nghiệp vụ gom router, service, model, schema về một module:
  - `auth/`: `router.py`, `controller.py`, `schema.py`, `model.py`
  - `dashboard/`: `router.py`, `analytics.py`, `observed_analytics.py`, `reporting_scope.py`, `reference_charts.py`, `filter_counts.py`, `cv_province_allocation.py`
  - `crawler/`: `admin_router.py`, `data_router.py`, `lakehouse_service.py`, `data_source.py`, `grounded_skill_extraction.py`
  - `skills/`: `router.py`, `model.py`, `metrics.py`
  - `jobs/`: `router.py`, `model.py`
  - `surveys/`: `router.py`, `model.py`
  - `cv_analyzer/`: `router.py`, `matching.py`, `original.py`, `evidence_matcher.py`, `evidence_model.py`
  - `insights/`: `router.py`, `chatbot.py`, `cv_analysis.py`, `cv_catalog.py`, `cv_parser.py`, `employer_matching.py`, `knowledge.py`, `trend_engine.py`
  - `courses/`: `router.py`, `model.py`
  - `recruitment/`: `process_router.py`, `quick_hire_router.py`, `evidence_router.py`, `notifications_router.py`, `process_model.py`, `quick_hire_model.py`, `notification_model.py`, `migrations.py`, `notification_delivery.py`, `employer_rankings.py`
- `src/routers/`, `src/backend/`, `src/models/`, `src/controllers/`, `src/schemas/`: Giữ lớp re-export tương thích ngược để không làm gãy script hoặc test cũ.

## 3. Frontend (`frontend/admin-web-dashboard/`)

- `index.html`: Rút gọn từ `27,963` dòng xuống **70 dòng** app shell (`<head>` CSS/lib + các `[data-template]` slot + `template-loader.js`).
- `src/styles/`: 12 stylesheet theo chức năng giữ nguyên thứ tự cascade (`base.css`, `layout.css`, `dashboard.css`, `candidates.css`, `admin-crawler.css`, `courses.css`, `employer.css`, `skills.css`, `responsive.css`, `public-layout.css`, `employer-portal.css`, `overrides.css`) + `src/chatbox-cv.css`.
- `src/features/`: Tổ chức theo từng tính năng (gồm HTML view/modal, JS logic, và `shared/template-loader.js`):
  - `shared/`: `template-loader.js`, `core-state.js`
  - `layout/`: `sidebar.html`, `topbar.html`, `public-layout.html`, `router.js`
  - `auth/`: `modals.html`, `auth-and-guards.js`, `profile-and-modals.js`
  - `dashboard/`: `view.html`, `document-preview-modal.html`, `charts-and-shifts.js`, `filters-and-live-sync.js`
  - `skills/`: `soft-skills-view.html`, `soft-skills-modal.html`, `market-modal.html`, `soft-skills.js`, `industry-explore.js`
  - `candidates/`: `recommendation-view.html`, `jobs-view.html`, `workers-view.html`, `modals.html`, `jobs-and-notifications.js`, `recommendation.js`
  - `employers/`: `ranking-view.html`, `ranking-modal.html`, `employers-view.html`, `portal-view.html`, `job-modal.html`, `ranking.js`, `job-modal-and-live-db.js`, `portal.js`
  - `provider/`: `quick-enroll-modal.html`, `portal-and-market.js`, `courses-crud.js`
  - `courses/`: `courses-view.html`, `modals.html`, `catalog.js`, `classroom-and-cert.js`, `zalopay-and-studio.js`
  - `cv/`: `cv-upload-view.html`, `cv-upload.js`
  - `crawler/`: `admin-crawler.js`
  - `admin/`: `admin-view.html`, `admin-boot.js`
  - `chatbot/`: `chatbox.html` (kết hợp `src/chatbox-cv.js`, `src/ai-chat-prompts.js`)

## 4. Kế hoạch đổi tên thư mục gốc (Đề xuất riêng, chưa thực hiện)

Nếu muốn đổi `frontend/` -> `frontend/` và `backend/` -> `backend/` giống cấu trúc tham khảo:
- Cần cập nhật volume mounts và build contexts trong `docker-compose.yml` và `docker-compose.demo.yml`.
- Cần cập nhật `COPY`/`WORKDIR` nếu có trong `Dockerfile` và đường dẫn trong các script kiểm thử.
- Không nên thực hiện tự động khi chưa thống nhất với các nhánh khác trên Git.
