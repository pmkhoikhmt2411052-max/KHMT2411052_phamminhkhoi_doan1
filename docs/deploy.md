# Hướng dẫn deploy BookMark (Vercel + Render + Neon)

Tài liệu này mô tả cấu hình deploy **miễn phí** cho đồ án demo:

- **Frontend:** Vercel (React + Vite, thư mục `frontend/`)
- **Backend:** Render (Node.js + Express, thư mục `backend/`)
- **CSDL:** Neon PostgreSQL

> Giai đoạn này chỉ chuẩn bị cấu hình. Chưa deploy, chưa tạo tài khoản/dịch vụ cloud,
> chưa tạo database cloud, chưa chạy migration/seed và chưa commit/push.

---

## 1. Kiến trúc

```
Trình duyệt
   │  https://<vercel>.vercel.app
   ▼
Vercel (SPA + rewrite /api/*)
   │  https://<render>.onrender.com/api/*
   ▼
Render (Express API, Node 22)
   │  postgresql://... (SSL)
   ▼
Neon PostgreSQL
```

- Frontend gọi API bằng đường dẫn tương đối `/api/...` (không hardcode localhost,
  không dùng `VITE_API_BASE_URL`).
- Vercel rewrite `/api/*` sang Render nên trình duyệt coi API là cùng origin;
  backend không cần cấu hình CORS.
- Render Free có thể ngủ khi không có traffic; lần gọi đầu tiên sẽ chậm.

---

## 2. Backend trên Render

### 2.1. Thông số service

| Mục | Giá trị |
|---|---|
| Repository | repo BookMark hiện tại |
| Root Directory | `backend` |
| Runtime | Node 22 (đọc `backend/.nvmrc`) |
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/api/health` |

Giải thích:

- `npm ci --include=dev`: cần devDependencies để có `prisma` CLI và `tsc` khi build.
- `npm run build`: chạy `prisma generate` rồi biên dịch TypeScript sang `dist/`
  bằng `tsconfig.build.json`.
- `npm start`: chạy `node dist/src/server.js` (không phụ thuộc `tsx` khi production).
- `dotenv` đã nằm trong `dependencies` vì `src/config/env.ts` import `dotenv/config`
  lúc runtime. `prisma`, `tsx`, `typescript`, `vitest`, `supertest` chỉ dùng khi
  build/test nên nằm trong `devDependencies`.
- Render Free **không hỗ trợ Pre-Deploy Command**. Không điền `npx prisma migrate deploy`
  vào cấu hình Render; migration được chạy thủ công từ máy local trước khi deploy
  backend (xem mục 4.3).

### 2.2. Biến môi trường (chỉ tên, không ghi giá trị bí mật)

Bắt buộc:

| Biến | Ghi chú |
|---|---|
| `NODE_ENV` | Đặt `production` |
| `DATABASE_URL` | Chuỗi kết nối Neon **direct/unpooled**, có SSL |
| `JWT_SECRET` | Chuỗi ngẫu nhiên dài, chỉ lưu trên Render |
| `FRONTEND_URL` | Domain Vercel, dùng cho link đặt lại mật khẩu/redirect |
| `PASSWORD_RESET_EMAIL_ENABLED` | `false` trên bản demo Render Free |

Tùy chọn (có giá trị mặc định trong code):

`PORT` (Render tự cấp), `JWT_EXPIRES_IN`, `POS_DIEM_MOI_TIEN`, `POS_GIA_TRI_DIEM`,
`POS_TIMEZONE`, `ONLINE_PHI_VAN_CHUYEN`, `ONLINE_PAYMENT_TIMEOUT_MINUTES`,
`MAIL_TRANSPORT`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`.

Chỉ dùng khi bật email thật:

`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` (và
`MAIL_TRANSPORT=smtp`).

Quy tắc validation:

- `MAIL_TRANSPORT=log` bị **từ chối** khi `NODE_ENV=production`.
- Khi `PASSWORD_RESET_EMAIL_ENABLED=false`, backend **không bắt buộc** SMTP_HOST/PORT
  và vẫn khởi động bình thường.
- Khi bật email trên production, bắt buộc `MAIL_TRANSPORT=smtp` + `SMTP_HOST` thật.
- Không điền SMTP giả/placeholder để lách validation.

### 2.3. Prisma 7

- Schema: `backend/prisma/schema.prisma`
- Config: `backend/prisma7.config.ts` (đọc `DATABASE_URL`)
- Client được generate vào `backend/generated/prisma` (đã gitignore) trong bước build.
- Build command đã gọi `prisma generate`; không cần commit thư mục `generated/`.
- Migration **không** chạy trên Render Free; chạy thủ công từ máy local vào Neon
  trước khi deploy (xem mục 4.3).

---

## 3. Frontend trên Vercel

### 3.1. Thông số project

| Mục | Giá trị |
|---|---|
| Root Directory | `frontend` |
| Framework Preset | Vite |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Install Command | `npm ci` |

Không cần biến môi trường cho API. Không thêm `VITE_API_BASE_URL`; toàn bộ client
dùng `/api/...` tương đối.

### 3.2. Cấu hình rewrite

Sao chép `frontend/vercel.json.example` thành `frontend/vercel.json`, sau đó thay
`https://REPLACE_WITH_RENDER_BACKEND.onrender.com` bằng domain Render thật:

```json
{
  "rewrites": [
    {
      "source": "/api/:path*",
      "destination": "https://<backend-render>.onrender.com/api/:path*"
    },
    {
      "source": "/(.*)",
      "destination": "/index.html"
    }
  ]
}
```

- Rewrite `/api/*` giữ nguyên đường dẫn sang backend.
- Rewrite còn lại về `/index.html` để refresh các route SPA như `/san-pham/:id`,
  `/dang-nhap`, `/dat-truoc`, `/thanh-toan`, `/thanh-toan/ket-qua` không bị 404.
- Vercel phục vụ file tĩnh đã build trước khi áp rewrite, nên `/assets/*` và
  `/images/*` vẫn được trả đúng; không cần rewrite riêng cho các đường dẫn này.
- **Chưa đưa domain giả vào `vercel.json` đang hoạt động.** File mẫu chỉ dùng để
  điền domain thật sau khi tạo Render service.

---

## 4. Database Neon

### 4.1. Tạo database

1. Tạo project Neon mới (region gần Việt Nam, ví dụ Singapore).
2. Tạo database riêng cho BookMark (không dùng chung với database local).
3. Lấy **direct/unpooled connection string** (host không có `-pooler`) để chạy migration.
4. Bật SSL: thêm `?sslmode=require` nếu chuỗi kết nối chưa có.
5. Gán chuỗi này cho `DATABASE_URL` của Render (và dùng cho lệnh migration/seed).

### 4.2. Extension và ràng buộc

Migration `20261122081115_constraints` tạo:

- `btree_gist` — cho exclusion constraint.
- `pg_trgm` — cho tìm kiếm tên sản phẩm.

Neon hỗ trợ cả hai extension. Nếu gặp lỗi quyền, chạy `CREATE EXTENSION` bằng user
sở hữu database.

### 4.3. Chạy migration thủ công từ máy local

Render Free **không hỗ trợ Pre-Deploy Command**, nên migration không chạy tự động
trên Render. Quy trình đúng:

1. Tạo database Neon mới.
2. Lấy **direct/unpooled connection string** (host không có `-pooler`) và bật SSL
   (`?sslmode=require` nếu chuỗi chưa có).
3. Trên máy local, mở terminal tại thư mục `backend`.
4. Đặt `DATABASE_URL` cho riêng phiên terminal đó, trỏ đến database Neon mới.
   Không in, không dán connection string vào chat/log/tài liệu.
5. Chạy migration:

   ```bash
   npx prisma migrate deploy
   ```

6. Chỉ sau khi migration báo thành công mới deploy backend lên Render.

Prisma áp dụng theo thứ tự tên thư mục:

1. `20261122080711_init`
2. `20261122081115_constraints`
3. `20261122082142_lich_su_ton_kho_mot_nguon`
4. `20261124000000_voucher_ma_voucher_uppercase`
5. `20261129120000_mat_khau_dat_lai`

Những lần sau, nếu có migration mới trong `backend/prisma/migrations`:

- Chạy `npx prisma migrate deploy` thủ công vào Neon **trước** khi deploy phiên bản
  code cần migration đó.
- Không dựa vào Render tự chạy migration.

Không dùng:

- `npx prisma migrate reset` — xóa dữ liệu.
- `npx prisma db push` — bỏ qua lịch sử migration.
- Seed tự động trong build/deploy.

Không chạy migration trên database `bookmark` hoặc `bookmark_test` hiện tại.

### 4.4. Seed thủ công một lần

Seed tạo tài khoản admin và dữ liệu mẫu. Seed **không chạy tự động** trong build/deploy
và chỉ chạy sau khi migration đã thành công. Bắt buộc có `SEED_ADMIN_PASSWORD`; không
có mật khẩu mặc định trong code.

Cách an toàn: chạy từ máy local, trỏ tạm `DATABASE_URL` về Neon direct và đặt
`SEED_ADMIN_PASSWORD` trong phiên terminal (không ghi vào file, không commit):

```bash
npx prisma db seed
```

Chỉ chạy khi cần dữ liệu demo. Không chạy seed lặp lại nếu không hiểu rõ dữ liệu sẽ
được upsert.

---

## 5. Email đặt lại mật khẩu trên bản demo

- Local development/test: mặc định **bật** (`PASSWORD_RESET_EMAIL_ENABLED` bỏ trống
  hoặc `true`), dùng `MAIL_TRANSPORT=log` như hiện tại.
- Render Free demo: đặt `PASSWORD_RESET_EMAIL_ENABLED=false`.
  - API `/api/auth/quen-mat-khau` vẫn trả thông báo chung.
  - Không tạo token trong bảng `MatKhauDatLai`.
  - Không gọi `MailService`, không ghi email/token vào log.
  - Frontend đọc cờ qua `GET /api/health` và hiển thị thông báo chức năng tạm tắt.
- Không đặt SMTP credentials giả trên Render.
- Không vô hiệu hóa toàn bộ `MailService`; chỉ tắt luồng gửi email đặt lại mật khẩu.
- Luồng UC16 (admin tạo/reset mật khẩu tạm) không thay đổi.

Render Free chặn cổng SMTP 25/465/587. Vì vậy ngay cả khi bật email, việc gửi thư
thật có thể thất bại; API được thiết kế để không sập khi gửi thư lỗi.

---

## 6. VNPAY (chưa cấu hình cho demo)

Chỉ cấu hình sau khi có Merchant Sandbox và domain public:

| Biến | Ghi chú |
|---|---|
| `VNPAY_TMN_CODE` | Mã merchant sandbox |
| `VNPAY_HASH_SECRET` | Chỉ lưu ở backend, không đưa xuống frontend |
| `VNPAY_RETURN_URL` | `https://<backend-render>.onrender.com/api/thanh-toan/vnpay/return` |
| `FRONTEND_URL` | Domain Vercel |

- Return URL phải trỏ về **backend** để backend xác minh chữ ký rồi mới redirect sang
  frontend.
- IPN URL khai báo trên cổng VNPAY:
  `https://<backend-render>.onrender.com/api/thanh-toan/vnpay/ipn`
- Endpoint IPN là `GET /api/thanh-toan/vnpay/ipn`.
- Không gọi VNPAY, không gửi secret ở giai đoạn chuẩn bị này.

---

## 7. Kiểm tra sau deploy

1. `GET https://<backend>.onrender.com/api/health` trả `status: ok` và
   `features.passwordResetEmail` đúng với cấu hình.
2. Mở trang Vercel, kiểm tra danh sách sản phẩm và ảnh sản phẩm/logo.
3. Refresh trực tiếp các route `/san-pham/<id>`, `/dang-nhap`, `/dat-truoc`,
   `/thanh-toan`, `/thanh-toan/ket-qua` — không được 404.
4. Kiểm tra gọi API qua `/api/...` trên domain Vercel (Network tab) trả dữ liệu,
   không bị CORS.
5. Đăng ký/đăng nhập khách hàng; đăng nhập admin bằng tài khoản seed.
6. Vào `/quen-mat-khau`: với demo `PASSWORD_RESET_EMAIL_ENABLED=false`, phải thấy
   thông báo chức năng tạm tắt và không có email/token nào được tạo.
7. Kiểm tra giỏ hàng, đặt trước; chỉ kiểm tra thanh toán VNPAY khi đã cấu hình đủ.

---

## 8. Lỗi thường gặp

| Hiện tượng | Nguyên nhân thường gặp | Xử lý |
|---|---|---|
| Refresh route bị 404 | Thiếu SPA fallback | Thêm rewrite `/(.*) → /index.html` |
| Gọi `/api/...` bị 404 | Thiếu/sai rewrite `/api/:path*` | Kiểm tra `vercel.json` và domain Render |
| Lỗi CORS | Frontend gọi thẳng domain Render | Dùng rewrite để cùng origin |
| `Cannot find module dist/src/server.js` | Chưa build hoặc build lỗi | Chạy `npm run build`, xem log `prisma generate`/`tsc` |
| `tsx: not found` khi chạy production | Còn phụ thuộc devDependency | Dùng `npm start` (chạy JS đã build) |
| `MAIL_TRANSPORT=log` bị từ chối | Validation production | Đặt `MAIL_TRANSPORT=smtp` hoặc bỏ trống |
| Thiếu `SMTP_HOST` khi bật email | Bật email nhưng chưa cấu hình SMTP | Tắt email demo hoặc điền SMTP thật |
| Lỗi kết nối Neon (`P1001`, SSL) | Sai chuỗi kết nối/thiếu SSL | Dùng direct URL + `sslmode=require` |
| Không thấy mục Pre-Deploy Command | Render Free không hỗ trợ | Bỏ qua; chạy migration thủ công từ local trước khi deploy (mục 4.3) |
| Backend báo thiếu bảng/cột sau deploy | Chưa chạy migration vào Neon | Chạy `npx prisma migrate deploy` từ local rồi deploy/khởi động lại backend |
| Migration lỗi trên Neon pooled | Chạy migration qua pooler | Dùng direct/unpooled URL |
| Extension không tạo được | User không đủ quyền | Dùng owner database hoặc bật extension trước |
| Render Free chậm lần đầu | Service đang ngủ | Chờ cold start |

---

## 9. Dependency audit (ghi nhận, chưa sửa)

Không chạy `npm audit fix` và không nâng version breaking trong giai đoạn này.

### Backend — 4 cảnh báo (3 High, 1 Critical)

| Package | Mức | Loại | Ghi chú |
|---|---|---|---|
| `cross-spawn` | Critical | Dev (gián tiếp qua tooling Prisma) | Command injection trên Windows; có bản vá |
| `effect` | High | Dev (qua `@prisma/config`) | ReDoS |
| `@prisma/config` | High | Dev (qua `effect`) | Kéo theo cảnh báo trên |
| `prisma` | High | Dev (direct) | Qua `@prisma/config` |

Ảnh hưởng deploy: các cảnh báo nằm trong **devDependency/tooling build**, không nằm
trong runtime production (`@prisma/client`, `@prisma/adapter-pg`, `express`,
`jsonwebtoken`, `bcryptjs`, `nodemailer`, `pg`, `zod`, `dotenv`). Đề xuất: theo dõi
bản Prisma 7 mới; chỉ nâng khi có bản vá không breaking. Không hạ về Prisma 6.12.

### Frontend — 2 cảnh báo (1 High, 1 Moderate)

| Package | Mức | Loại | Ghi chú |
|---|---|---|---|
| `react-router` | High | Production (gián tiếp) | ReDoS `matchPath`/`matchRoutes`, open redirect |
| `react-router-dom` | Moderate | Production (direct) | Phụ thuộc `react-router` 6.x |

Ảnh hưởng deploy: có thể dùng cho demo, nhưng nên lên kế hoạch nâng
`react-router-dom` lên 7.x (breaking) và chạy lại test/regression. Không nâng tự động
trong giai đoạn chuẩn bị.

---

## 10. Việc còn lại khi có domain thật

1. Tạo database Neon mới; lấy **direct/unpooled** `DATABASE_URL`.
2. Từ máy local, tại thư mục `backend`, chạy `npx prisma migrate deploy` trỏ đến Neon
   mới. Chỉ tiếp tục khi migration thành công.
3. (Khi cần) Seed thủ công một lần với `SEED_ADMIN_PASSWORD`.
4. Tạo Render service, gán biến môi trường, build và deploy backend. Không cấu hình
   Pre-Deploy Command.
5. Tạo Vercel project, sao chép `vercel.json.example` → `vercel.json` và thay domain
   Render thật.
6. Cập nhật `FRONTEND_URL` trên Render bằng domain Vercel.
7. (Sau này) Đăng ký VNPAY Sandbox, điền `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`,
   `VNPAY_RETURN_URL`, khai báo IPN.
8. (Sau này) Nếu muốn email thật: dùng dịch vụ SMTP không bị Render Free chặn cổng,
   đặt `PASSWORD_RESET_EMAIL_ENABLED=true`, `MAIL_TRANSPORT=smtp` và SMTP thật.
