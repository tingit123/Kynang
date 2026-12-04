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

## 4. Kiến trúc 1 Database duy nhất (`skill_intelligence`) & Khởi động bằng Docker Compose
Hệ thống sử dụng **duy nhất 1 database `skill_intelligence`** trên MySQL (`mysql-db`), bỏ hoàn toàn database tách rời `skillgap_db`:
- **35 bảng + 7 SQL view phân tích gốc** (`01_skill_intelligence.sql.gz`): phục vụ Dashboard Tổng quan, Bảng xếp hạng Nhà tuyển dụng, Crawler và AI Chatbox (`jobs`, `jobs_raw`, `cvs_raw`, `companies`, `workers`, `skills`, `job_skills`, `worker_skills`, `v_skill_metrics_*`...).
- **Dùng chung 5 bảng lõi** (`users` với PK `user_id INT UNSIGNED` và 4 role chuẩn `admin`/`worker`/`employer`/`course_provider`, `companies`, `employers`, `workers`, `course_providers`) và tạo thêm các bảng nghiệp vụ tuyển dụng/thông báo (`job_postings`, `job_applications`, `filter_profiles`, `analysis_runs`, `application_evidence`, `notification_*`...) ngay trong `skill_intelligence` lúc FastAPI khởi động (`APP_STARTUP_DB_WRITES=true`).

### Trường hợp A — Bản clone sạch (volume mới)
```bash
docker compose up -d --build
```
Khi volume `mysql_data` chưa tồn tại:
1. MySQL tự nạp `database/init_docker/01_skill_intelligence.sql.gz` để tạo `skill_intelligence` (35 bảng + 7 view) và cấp quyền cho `skillgap_user`.
2. `core-api` khởi động, bổ sung các cột nghiệp vụ cần thiết, tạo các bảng tuyển dụng/thông báo còn thiếu trong `skill_intelligence` và khởi tạo tài khoản quản trị mặc định (`admin@skillgap.com` / `admin123`).

### Seed dữ liệu tuyển dụng tổng hợp (tùy chọn, chạy lại không trùng)
Bản clone sạch mặc định chỉ tạo tài khoản quản trị (`admin@skillgap.com`) và không tự chèn dữ liệu tuyển dụng. Khi cần sẵn dữ liệu kiểm thử cục bộ cho luồng Nhà tuyển dụng, Ứng viên và **Tuyển dụng nhanh** (không chạy trên DB vận hành thật), chạy:
```bash
docker compose exec core-api python -m src.scripts.seed_demo_recruitment
```
- **Nguồn dữ liệu**: Tự tạo mới hoàn toàn và ghi thẳng vào các bảng nghiệp vụ trong `skill_intelligence` qua SQLAlchemy ORM (không lấy từ `survey_responses`, crawler, dump hay thông tin người thật; không làm thay đổi bảng `jobs` và số liệu Dashboard).
- **Tài khoản Nhà tuyển dụng riêng biệt**: Tạo tài khoản `hr.mekong@example.com` (mật khẩu `employer123`) tách biệt khỏi các tài khoản doanh nghiệp hiện có.
- **Create-only & chống đè dữ liệu người dùng**: Dùng email giả không gửi đi được theo RFC 2606 (`@example.com`), gắn cờ nhận diện nội bộ `source_platform = "synthetic_seed"` + `duplicate_hash` cố định. Chạy lại nhiều lần không nhân đôi bản ghi; nếu gặp email trùng thuộc tài khoản thường/không chứng minh được liên kết với bộ seed thì **bỏ qua** (không sửa thông tin và không gắn hồ sơ).

## 5. Nâng cấp Volume cũ & Khôi phục MySQL
- **Lưu ý khi đã có volume:** `git pull` không tự chạy lại `/docker-entrypoint-initdb.d/*` trên volume `mysql_data` đã tồn tại.
- **Cách 1 — Nâng cấp bảo toàn dữ liệu trên volume cũ:**
  ```bash
  python database/upgrade_existing_volume.py
  docker compose up -d --force-recreate
  ```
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
