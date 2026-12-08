# Hướng Dẫn Triển Khai Frontend (Vercel) & Cấu Hình DNS (Hostinger)

> **Trạng thái:** Chưa deploy thật. Các giá trị `<DOMAIN>`, `<WEB_DOMAIN>`, `<API_DOMAIN>`, `<VPS_PUBLIC_IPV4>` là placeholder do chủ dự án điền khi đã có VPS và tên miền.

---

## 1. Bảng thông tin chủ dự án cần chuẩn bị trước Go-Live

| Tham số | Ví dụ (KHÔNG dùng thật) | Giá trị thật của chủ dự án |
|---|---|---|
| `DOMAIN` | `skilllens.vn` | *(chủ dự án điền)* |
| `WEB_DOMAIN` | `skilllens.vn` hoặc `app.skilllens.vn` | *(chủ dự án điền)* |
| `API_DOMAIN` | `api.skilllens.vn` | *(chủ dự án điền)* |
| `VPS_PUBLIC_IPV4` | `203.0.113.10` | *(chủ dự án điền)* |
| `VPS_PUBLIC_IPV6` (nếu có) | *(để trống nếu không dùng)* | *(chủ dự án điền)* |
| `AUTHORITATIVE_DNS` | `ns1.dns-parking.com` (kiểm bằng `dig NS`) | *(chủ dự án điền)* |
| `VERCEL_PROJECT` | `kynang-web` | *(chủ dự án điền)* |
| `CADDY_EMAIL` | `ops@skilllens.vn` | *(chủ dự án điền)* |

---

## 2. Triển khai Frontend 1-Project trên Vercel

Dự án hợp nhất Dashboard (`/`) và Auth Web (`/auth/`) vào **1 Vercel Project duy nhất** (cùng origin) để loại bỏ hoàn toàn vấn đề cross-origin iframe / wildcard `postMessage`.

### Cấu hình Vercel Project
- **Root Directory:** `ai-skill-gap-system/frontend`
- **Install Command:** *(để trống — không cần `npm install`)*
- **Build Command:** `node build_vercel.mjs`
- **Output Directory:** `dist`

### Biến môi trường công khai trên Vercel (KHÔNG ĐẶT SECRET)
- **Phương án Direct HTTPS API (đơn giản, không bị giới hạn timeout upload/SSE của Vercel proxy):**
  - `PUBLIC_API_BASE` = `https://<API_DOMAIN>`
  - `PUBLIC_AUTH_URL` = `/auth`
  - Trên VPS `.env.production`: đặt `CORS_ORIGINS=https://<WEB_DOMAIN>`, `COOKIE_SECURE=true`, `COOKIE_SAMESITE=none` (vì cross-origin HTTPS).
- **Phương án Same-Origin Proxy (`/api/*`):**
  - Thêm rewrite `{ "source": "/api/:path*", "destination": "https://<API_DOMAIN>/api/:path*" }` lên ĐẦU mảng `rewrites` trong `vercel.json`.
  - Đặt `PUBLIC_API_BASE` = `""` (chuỗi rỗng), `PUBLIC_AUTH_URL` = `/auth`.
  - Trên VPS `.env.production`: đặt `COOKIE_SAMESITE=lax`, `COOKIE_SECURE=true`.
  - *Lưu ý giới hạn Vercel:* Nếu upload CV lớn (>4.5 MB) hoặc SSE stream dài (`/api/crawler/stream`), ưu tiên **Phương án Direct HTTPS API** để không chạm giới hạn payload/timeout của Vercel Edge/Proxy.

### Kiểm tra build local trước khi đẩy lên Vercel
```bash
cd ai-skill-gap-system/frontend
PUBLIC_API_BASE="https://<API_DOMAIN>" PUBLIC_AUTH_URL="/auth" node build_vercel.mjs
```
Script `build_vercel.mjs` tự động loại bỏ toàn bộ file `*.backup*`, `.env*`, `nginx.conf`, `.sql`, `.md` và fail build nếu phát hiện placeholder hoặc `localhost`.

---

## 3. Cấu hình DNS tại Hostinger (Không đổi registrar, bảo toàn Email)

### Bước 1: Kiểm tra Nameserver có thẩm quyền (Authoritative DNS)
```bash
dig +short NS <DOMAIN>
```
Chỉ sửa DNS tại Hostinger hPanel nếu NS đang trỏ về Hostinger (`dns-parking.com` / `hostinger-dns.com`). Nếu NS đang ở Cloudflare hoặc nhà cung cấp khác, chỉnh bản ghi tại nơi đó.

### Bước 2: Add Domain trên Vercel trước để lấy bản ghi chính xác
1. Vào **Vercel Dashboard -> Project -> Settings -> Domains -> Add `<WEB_DOMAIN>`**.
2. Ghi lại chính xác bản ghi **A / CNAME / TXT** mà Vercel hiển thị tại thời điểm đó (KHÔNG dùng IP cũ từ bài hướng dẫn cũ).

### Bước 3: Bảng bản ghi DNS cần thêm/cập nhật tại Hostinger hPanel
*(hPanel -> Domains -> DNS / Nameservers -> Manage DNS Records)*

| Loại | Name / Host | Giá trị (Points to) | TTL | Ghi chú |
|---|---|---|---|---|
| `A` hoặc `CNAME` | `@` (hoặc `app`) | *(lấy chính xác từ Vercel Domains UI)* | `300` | Trỏ Frontend tới Vercel |
| `CNAME` (nếu dùng `www`) | `www` | *(lấy chính xác từ Vercel Domains UI)* | `300` | Redirect về canonical domain |
| `TXT` (nếu Vercel yêu cầu) | `_vercel` | *(giá trị verify từ Vercel)* | `300` | Xác minh quyền sở hữu |
| `A` | `api` | `<VPS_PUBLIC_IPV4>` | `300` | Trỏ Backend API tới VPS Caddy |
| `AAAA` *(chỉ khi VPS có IPv6 thật)* | `api` | `<VPS_PUBLIC_IPV6>` | `300` | Bỏ qua nếu không cấu hình IPv6 |

- **BẮT BUỘC GIỮ NGUYÊN** toàn bộ bản ghi `MX`, `TXT` (SPF/DKIM/DMARC) hiện có để không gián đoạn email.
- Trước khi sửa, chụp lại/xuất toàn bộ bảng DNS hiện tại để làm phương án rollback DNS nếu cần.

### Bước 4: Xác minh DNS & TLS sau khi trỏ
```bash
dig +short A <API_DOMAIN>
dig +short A <WEB_DOMAIN>
curl -I https://<WEB_DOMAIN>/
curl -fsS https://<API_DOMAIN>/health/ready
```

### Rollback Frontend trên Vercel
- Trong **Vercel Dashboard -> Deployments**, chọn bản deployment ổn định gần nhất (Last Known Good) -> **Instant Rollback** / **Promote to Production**.
