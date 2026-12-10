# Bộ tài liệu Demo — Skill Lens Lab

Thư mục này chứa các tệp mẫu phục vụ buổi demo quy trình tuyển dụng & gửi thông báo đa nhà tuyển dụng (Multi-Employer):

1. **`CV_Nhien1_Test2_Senior_Java_Cloud.pdf`** — CV mẫu IT (Senior Java Backend & Cloud), đạt **6/6** kỹ năng (`Java`, `SQL`, `AWS`, `Linux`, `Agile`, `Git`) trên JD IT mẫu.
2. **`CV_Nhien2_Test2_Junior_Java_SQL.pdf`** — CV mẫu IT (Junior Java Backend), đạt **4/6** kỹ năng (`Java`, `SQL`, `Agile`, `Git`; thiếu `AWS`, `Linux`) để kiểm thử bộ lọc ngưỡng kỹ năng trong **Tuyển dụng nhanh**.
3. **`Mau_Thu_Moi_Phong_Van_IT_Backend.docx`** — Mẫu thư mời phỏng vấn Word (`.docx`) tương thích trực tiếp nút **Nạp mẫu có sẵn** (`POST /api/notification-templates/import-file`), giữ nguyên định dạng in đậm, danh sách và các biến động `{{candidate_name}}`, `{{job_title}}`, `{{company_name}}`, `{{interview_time}}`, `{{interview_location}}`, `{{reply_contact}}`.

## Nạp dữ liệu JD + hồ sơ từ CSDL `skill_intelligence` cho tài khoản nhà tuyển dụng

```bash
docker compose exec core-api python -m src.scripts.seed_db_matched_demo --employer-email <email-nha-tuyen-dung>
```

- Script lấy trực tiếp nội dung CV thật từ bảng `cvs_raw`, hiển thị với họ tên và địa chỉ `@gmail.com` tự nhiên (không gắn nhãn `CV tự tạo / dữ liệu thử` trên giao diện).
- Khi gửi email thật trong buổi demo, chỉ cần tích chọn đúng 2 tài khoản Gmail bạn đã chuẩn bị sẵn.
