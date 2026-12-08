# OWNER GO-LIVE CHECKLIST — KYNANG / SKILL LENS LAB (V5)

**Cập nhật:** 07/12/2026 | **Mục tiêu:** Cloud VPS TENTEN 2 GB RAM + Vercel Frontend + Hostinger DNS
> **BẢO MẬT:** KHÔNG gửi mật khẩu, SSH private key hoặc API key thật vào khung chat. Điền trực tiếp vào `/opt/kynang/.env.production` (`chmod 600`) trên VPS và Vercel Environment Variables.

---

## 1. Thông tin hạ tầng chủ dự án cần xác nhận trước khi Go-Live
- [ ] **Loại dịch vụ TENTEN:** Xác nhận đã có **Cloud VPS Linux** (không phải SSD Shared Hosting / Vibe Hosting)
- [ ] **Cấu hình thực tế VPS:** OS (`Ubuntu 24.04 LTS x86_64`), vCPU (`>= 2`), RAM (`>= 2 GB`), SSD (`>= 50 GB`)
- [ ] **IP công khai IPv4 VPS:** `___.___.___.___` (và kiểm tra IPv6 chỉ bật `AAAA` nếu thực sự hoạt động)
- [ ] **SSH Access:** User `deploy`, SSH key-only đã kiểm tra đăng nhập từ terminal thứ 2, fingerprint host đã lưu
- [ ] **Tên miền thật (không dùng `example.com`):**
  - `WEB_DOMAIN`: `https://...` (trỏ Vercel)
  - `API_DOMAIN`: `api....` (trỏ IPv4 VPS)
  - Nhà cung cấp DNS authoritative thực tế (đã kiểm tra bằng `dig NS <domain>`)
- [ ] **Mục tiêu tải pilot:** Xác nhận tải thử nghiệm ban đầu (khuyến nghị 5–10 người dùng đồng thời trên VPS 2 GB RAM)
- [ ] **Tùy chọn AI Cloud / SMTP:** Quyết định bật hay tắt `GEMINI_API_KEY`, `GROQ_API_KEY`, `SMTP_*` trên production

---

## 2. Lệnh kiểm thử cô lập 1 lệnh (Mở khóa các Gate Docker/MySQL/2GB RAM)
Chọn **1 trong 2** cách để đóng toàn bộ gate container thực tế (`R06`, `R08`, `R09 build`, `R10`, `R13`, `R15 image scan`, `R16`):

1. **Chạy local trên máy này (sau khi mở Docker Desktop từ Start Menu và đợi trạng thái *Running*):**
   ```powershell
   wsl -- bash /mnt/d/Kynang/ai-skill-gap-system/scripts/deploy/run_v5_docker_gates.sh
   ```
2. **Hoặc chạy trên GitHub Actions Linux runner thật:**
   - Review `git status` & `git diff`, commit lên nhánh release riêng và mở PR để chạy [.github/workflows/ci.yml](file:///D:/Kynang/.github/workflows/ci.yml).

---

## 3. Trình tự Go-Live chuẩn (sau khi mọi gate BẮT BUỘC đã PASS)
1. [ ] Chạy `bash ai-skill-gap-system/scripts/deploy/check_host_resources.sh` trên VPS TENTEN
2. [ ] Chạy `bootstrap_tenten_vps.sh` (dry-run trước, sau đó `--apply --with-swap`)
3. [ ] Tạo `/opt/kynang/.env.production` (`chmod 600`) và chạy `preflight.py` -> **exit 0**
4. [ ] Trỏ DNS `A api.<domain> -> <VPS_IPv4>` và kiểm tra `dig +short A api.<domain>`
5. [ ] Chạy `deploy_vps.sh --env-file /opt/kynang/.env.production`
6. [ ] Tạo tài khoản Admin bằng `create_admin.py --password-stdin`
7. [ ] Kiểm tra `https://api.<domain>/health/ready` (`200 OK`), cổng `3306`/`8000` không lộ ra ngoài
8. [ ] Deploy & promote Frontend trên Vercel (`Root Directory: ai-skill-gap-system/frontend`, `Build: node build_vercel.mjs`, `Output: dist`)
9. [ ] Smoke test đăng nhập, đổi mật khẩu, Dashboard, CV Analyzer, Employer Portal, Logout
10. [ ] Theo dõi `docker stats` & log 15–30 phút (`OOMKilled=false`, `MemAvailable >= 250 MiB`)
