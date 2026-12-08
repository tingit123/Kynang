# FRONTEND LIVE RELEASE REPORT — VERCEL + HOSTINGER DNS (`https://skillgap.sbs`)

**Ngày phát hành:** 08/12/2026 | **Trạng thái:** **`FRONTEND_ONLY_LIVE`** *(VPS Backend TENTEN 2 GB RAM hoãn sang giai đoạn sau theo quyết định chủ dự án)*

---

## 1. Thông tin triển khai Vercel (Thực tế)
- **Vercel Team / Scope:** `loc-1443` (`xuanlocmtp-6503`, Hobby Plan)
- **Project:** `kynang-skill-lens-lab`
- **Deployment ID:** `dpl_GLH8wyQv89q7tu3g4r22rt1JbKbp` (`READY`, `production`)
- **Source Commit (`origin/main`):** `e3b9bc9b16472fa581e7bb551174efc68f66dcb5` (CI PASS xanh tại [Run 48097523899](https://github.com/tingit123/Kynang/actions/runs/48097523899))
- **Build Mode:** `PUBLIC_DEPLOY_MODE=FRONTEND_ONLY`, `PUBLIC_AUTH_URL=/auth`, `PUBLIC_API_BASE=""` (`88` dashboard + `91` auth files, `<meta name="robots" content="noindex, nofollow">`)
- **Public URLs:**
  - Custom Domain Apex: **`https://skillgap.sbs`** (`HTTP 200 OK`, TLS Cert `cert_w9gvpLQbAHjj3KL0yk6ozGWd`, expires `2027-03-08`)
  - Custom Domain WWW: **`https://www.skillgap.sbs`** (`HTTP 200 OK`, TLS Cert `cert_S17AfDe95QDLZ52cLkEpRt62`, expires `2027-03-08`)
  - Vercel Alias: **`https://kynang-skill-lens-lab.vercel.app`** (`HTTP 200 OK`)

---

## 2. Xác minh Route & Security Headers trên Public URL
- `/` → `HTTP 200 OK`
- `/auth` → `HTTP 200 OK` (form đăng nhập/đăng ký bị khóa an toàn, không thu thập email/mật khẩu)
- `/api/test-404` → `HTTP 404` (không bị SPA fallback sang 200 HTML)
- `/index.html.backup_period_restructure` → `HTTP 404` (chặn tuyệt đối file backup)
- Headers: `Strict-Transport-Security: max-age=63072000`, `Content-Security-Policy: frame-ancestors 'self'`, `Referrer-Policy: strict-origin-when-cross-origin`

---

## 3. Thay đổi DNS Hostinger (`skillgap.sbs`) & Rollback
- **Nameservers giữ nguyên:** `cosmos.dns-parking.com`, `nova.dns-parking.com`
- **Bản ghi đã cập nhật (đã xác minh qua authoritative NS & `1.1.1.1`):**
  - `A @`: `2.57.91.91` (TTL 50) → **`216.198.79.1`** (TTL 300)
  - `CNAME www`: `skillgap.sbs` (TTL 300) → **`b86acc25de6e90d6.vercel-dns-017.com`** (TTL 300)
- **Bản ghi giữ nguyên tuyệt đối:** `TXT _dmarc`, `TXT @ (v=spf1 -all)`, `MX @`. Không tạo bản ghi `api.skillgap.sbs` trong giai đoạn này.
- **Rollback DNS:** Xem bản sao lưu trước thay đổi tại `docs/evidence/v7/hostinger_dns_rollback_skillgap_sbs.json`.
