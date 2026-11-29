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

## 4. Khởi động bằng Docker Compose
```bash
docker compose up -d --build
```
Khi chạy lần đầu với volume trống, MySQL container tự động nạp schema và bộ dữ liệu đã ẩn danh thông tin cá nhân từ `database/init_docker/01_skill_intelligence.sql.gz` vào `/docker-entrypoint-initdb.d/`.

## 5. Khởi tạo / Khôi phục MySQL
- **Trường hợp 1 — Dữ liệu chia sẻ tích hợp sẵn:** Tự động nạp ở lần `docker compose up` đầu tiên khi volume `mysql_data` chưa tồn tại.
- **Trường hợp 2 — Khôi phục từ bản snapshot đầy đủ ngoài Git (nếu được cấp riêng):**
  ```bash
  docker compose exec -T mysql-db mysql -u root -p"$MYSQL_ROOT_PASSWORD" skill_intelligence < path/to/snapshot.sql
  ```
- **Lưu ý khi đã có volume:** `git pull` chỉ cập nhật file snapshot trong `database/init_docker/`, **không** tự ghi đè MySQL volume đã tồn tại ở các lần khởi động lại sau.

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
