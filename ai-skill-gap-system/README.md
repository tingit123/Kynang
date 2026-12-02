# SkillLed LAB — AI Skill Gap Analysis System

Hướng dẫn triển khai toàn bộ hệ thống (Frontend, Backend, MySQL `skill_intelligence`) bằng Docker Compose từ nhánh `Loc`.

## 1. Yêu cầu hệ thống
- **Docker** & **Docker Compose** (v2 trở lên)
- **Git**
- Cấu hình tối thiểu: RAM 4 GB, ổ cứng trống >= 3 GB

## 2. Clone nhánh `Loc`
```bash
git clone -b Loc https://github.com/tingit123/Kynang.git
cd Kynang
```

## 3. Thiết lập biến môi trường
Sao chép `.env.example` thành `.env` (không commit `.env` lên Git):
```bash
cp .env.example .env
```
Mặc định `.env.example` kết nối Backend tới MySQL container (`mysql-db:3306`, database `skill_intelligence`).

## 4. Kiến trúc 2 Schema & Khởi động bằng Docker Compose
Hệ thống dùng **1 máy chủ MySQL (`mysql-db`) chứa 2 schema tách biệt theo thiết kế** (không trộn chung):
- **`skillgap_db`** (OLTP ứng dụng, cấu hình qua `DB_NAME`): Auth/RBAC, Tin tuyển dụng của Nhà tuyển dụng, Hồ sơ ứng tuyển, Đối chiếu CV, Tuyển dụng nhanh, Thông báo/Gmail. Bảng được FastAPI khởi tạo/migrate tự động lúc startup (`Base.metadata.create_all` + `ensure_col` + `recruitment_migrations.migrate` khi `APP_STARTUP_DB_WRITES=true`).
- **`skill_intelligence`** (Analytics 3NF & Crawler, cấu hình qua `CRAWLER_DB_NAME`): 35 bảng + 7 view phục vụ Dashboard Tổng quan, Bảng xếp hạng Nhà tuyển dụng và AI Chatbox.
- **Lưu ý quan trọng:** 5 bảng (`users`, `companies`, `workers`, `employers`, `course_providers`) tồn tại ở cả 2 schema với cấu trúc cột khác nhau theo mục đích riêng. **Không đặt `DB_NAME=skill_intelligence` và không đặt `CRAWLER_DB_NAME=skillgap_db`.**

### Trường hợp A — Bản clone sạch (volume mới)
```bash
docker compose up -d --build
```
Khi volume `mysql_data` chưa tồn tại:
1. MySQL tự tạo `skillgap_db` (theo `MYSQL_DATABASE`) và tự nạp `database/init_docker/01_skill_intelligence.sql.gz` để tạo `skill_intelligence` kèm `GRANT` cho `skillgap_user`.
2. `core-api` khởi động, tự tạo đủ bảng của `skillgap_db` và tài khoản quản trị mặc định (`admin@skillgap.com` / `admin123`).

### Seed dữ liệu tuyển dụng tổng hợp (tùy chọn, chạy lại không trùng)
Bản clone sạch mặc định chỉ tạo tài khoản quản trị (`admin@skillgap.com`) và không tự chèn dữ liệu tuyển dụng. Khi cần sẵn dữ liệu kiểm thử cho luồng Nhà tuyển dụng, Ứng viên và **Tuyển dụng nhanh**, chạy:
```bash
docker compose exec core-api python -m src.scripts.seed_demo_recruitment
```
- **Nguồn dữ liệu**: Tự tạo mới hoàn toàn và ghi thẳng vào các bảng nghiệp vụ sẵn có trong `skillgap_db` qua SQLAlchemy ORM (không lấy từ `survey_responses`, crawler, dump hay thông tin người thật).
- **Tài khoản Nhà tuyển dụng riêng biệt**: Tạo tài khoản `hr.mekong@example.com` (mật khẩu `employer123`) tách biệt khỏi các tài khoản doanh nghiệp hiện có.
- **Create-only & chống đè dữ liệu người dùng**: Dùng email giả không gửi đi được theo RFC 2606 (`@example.com`), gắn cờ nhận diện nội bộ `source_platform = "synthetic_seed"` + `duplicate_hash` cố định. Chạy lại nhiều lần không nhân đôi bản ghi; nếu gặp email trùng thuộc tài khoản thường/không chứng minh được liên kết với bộ seed thì **bỏ qua** (không sửa thông tin và không gắn hồ sơ).

## 5. Nâng cấp Volume cũ (bảo toàn dữ liệu `skillgap_db`) & Khôi phục MySQL
- **Lưu ý khi đã có volume:** `git pull` không tự chạy lại `/docker-entrypoint-initdb.d/*` trên volume `mysql_data` đã tồn tại.
- **Cách 1 — Nâng cấp bảo toàn dữ liệu hiện có trong `skillgap_db`:**
  ```bash
  python database/upgrade_existing_volume.py
  docker compose up -d --force-recreate
  ```
  Script chỉ kiểm tra và nạp `database/init_docker/01_skill_intelligence.sql.gz` + cấp quyền `GRANT` nếu schema `skill_intelligence` chưa có, **không** đụng tới `skillgap_db`. Sau đó `--force-recreate` cập nhật biến môi trường và mount mới; `core-api` tự bổ sung các cột mới còn thiếu trong `skillgap_db`.
- **Cách 2 — Khôi phục từ bản snapshot đầy đủ ngoài Git (nếu được cấp riêng):**
  ```bash
  docker compose exec -T mysql-db mysql -u root -p"$MYSQL_ROOT_PASSWORD" skill_intelligence < path/to/snapshot.sql
  ```

## 6. Kiểm tra dữ liệu & sức khỏe dịch vụ
```bash
docker compose ps
curl http://localhost:8000/health
curl "http://localhost:8000/api/dashboard/analytics?period=2026_Q2&location=all&kind=HARD"
```

## 7. Truy cập hệ thống
- **Dashboard Frontend:** `http://localhost:8080`
- **Backend API:** `http://localhost:8000` (Swagger Docs: `http://localhost:8000/docs`)
- **Auth Web:** `http://localhost:8081`

## 8. Xem log & Restart an toàn
```bash
docker compose logs -f core-api
docker compose restart
```

## 9. Khắc phục sự cố thường gặp
- **Port bị chiếm (`8080`, `8000`, `3307`):** Đổi `DASHBOARD_PORT`, `API_PORT`, `MYSQL_HOST_PORT` trong `.env`.
- **MySQL chưa healthy:** Đợi ~30–60s ở lần đầu nạp `01_skill_intelligence.sql.gz`; kiểm tra `docker compose logs mysql-db`.
- **Backend không kết nối được MySQL:** Kiểm tra `CRAWLER_DB_HOST=mysql-db`, `CRAWLER_DB_NAME=skill_intelligence` và `CRAWLER_DB_USER`/`CRAWLER_DB_PASSWORD` khớp `MYSQL_USER`/`MYSQL_PASSWORD`.
- **Volume đã tồn tại nhưng muốn nạp lại từ đầu:** Chỉ thực hiện khi chắc chắn không cần dữ liệu cũ (`docker compose down` rồi tạo project/volume mới). Không xóa volume Production mặc định.
