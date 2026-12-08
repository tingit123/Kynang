# BRANCH INTEGRATION MATRIX — KYNANG / SKILL LENS LAB (V7)

**Ngày kiểm kê:** 08/12/2026 | **Base `origin/main`:** `e3b9bc9b16472fa581e7bb551174efc68f66dcb5`

| Branch / Ref | HEAD SHA | Merge-Base với `origin/main` | Behind / Ahead | Quyết định (Disposition) | Lý do & Bằng chứng |
| :--- | :--- | :--- | :---: | :--- | :--- |
| `origin/main` | `e3b9bc9b` | `e3b9bc9b` | `0 / 0` | **TARGET_MAIN** | Chứa đầy đủ V1–V7 security remediation, MySQL 8.4.4 LTS, `FRONTEND_ONLY` mode, `HeavyJobAdmission`, `release_manager.py`, CI `always()` gate |
| `origin/Loc` | `e3b9bc9b` | `e3b9bc9b` | `0 / 0` | **MERGED (FF)** | Đã hợp nhất fast-forward sạch vào `origin/main` |
| `origin/Tin` | `bb732b87` | `bb732b87` | `2 / 0` | **ALREADY_INCLUDED** | Toàn bộ 16 commit UI/CV/Employer đã nằm trong lịch sử `main` (đã audit & loại bỏ demo login bypass ở commit sau) |
| `origin/Nhien` | `a15bc893` | `a15bc893` | `19 / 0` | **ALREADY_INCLUDED** | Toàn bộ thay đổi đã nằm trong lịch sử `main` |
| `origin/hoang` | `79def900` | `984d7242` | `58 / 5` | **SUPERSEDED** | Chỉ sửa 1 file monolith cũ `apps/admin-web-dashboard/index.html` (đã refactor & tích hợp đầy đủ LMS/ZaloPay/Course Studio vào `frontend/admin-web-dashboard/src/features/courses/` theo `MERGE_HOANG_20261114.md`) |
| `origin/thien` | `a26ed593` | `a26ed593` | `98 / 0` | **ALREADY_INCLUDED / SUPERSEDED** | 98 commit phía sau `main`, chứa commit cũ `.env`/`.bak` (không merge lại) |
| `origin/dependabot/*` (18 nhánh) | Nhiều SHA | `99bd6596` | `1 / 1` | **DEFERRED_DEPENDABOT** | Nhánh tự động nâng cấp thư viện do `.github/dependabot.yml` vừa tạo; không merge tự động trước khi test hồi quy từng PR |
