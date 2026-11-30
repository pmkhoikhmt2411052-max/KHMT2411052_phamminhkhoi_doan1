# Thiết kế API — BookMark

> Trạng thái: đã xong khung app, xác thực, phân quyền, API công khai UC11 và API quản trị
> UC15 cho danh mục/sản phẩm (gồm API LIỆT KÊ ADMIN: sản phẩm NGUNG_BAN, nhóm TAM_AN,
> tìm theo tên/mã/ISBN, lọc nhóm hàng và phân trang); đã cài đặt nhập kho UC06/UC07, kiểm kê UC08/UC09 và toàn bộ
> POS UC02/UC04/UC05 (tra cứu, báo giá, chốt đơn, hóa đơn, danh sách đơn); UC14 bước 1 (đơn online)
> và bước 2 (VNPay sandbox: tạo URL, Return chỉ xác minh, IPN xác nhận).
> Nguồn: `docs/spec.md` mục 1.3.2, 2.8.3, 3.1.1, 3.10 và `docs/database-design.md` phần 1.

## 1. Quy ước chung

- Base URL: `/api`. Định dạng trao đổi: JSON.
- Luồng middleware: **route → authenticate (JWT) → requireRole (RBAC) → validate (Zod) → controller → service → Prisma**.
- Mã lỗi: `200` thành công, `201` tạo mới, `400` dữ liệu không hợp lệ, `401` chưa xác thực,
  `403` sai quyền/tài khoản bị khóa, `404` không tìm thấy, `409` trùng dữ liệu, `500` lỗi máy chủ.
- Định dạng lỗi: `{ "error": { "code": "...", "message": "...", "issues?: [...] } }`.
- Vai trò được lưu trong bảng `VaiTro` (`ma_vai_tro`), không phải enum PostgreSQL. Giá trị:
  `ADMIN`, `THU_NGAN`, `NHAN_VIEN_KHO`, `KHACH_HANG`.

## 2. Ma trận vai trò — Use case (UC01–UC17)

Trích từ bảng phân công use case (spec 1.3.2) và RBAC (spec 2.8.3).
`✓` = vai trò được phép; `—` = không được phép.

| UC | Use case | Khách hàng | Thu ngân | NV kho | Quản trị viên | Ghi chú |
|---|---|:---:|:---:|:---:|:---:|---|
| UC01 | Đăng nhập POS | — | ✓ | — | — | Cấp JWT; chỉ `THU_NGAN` vào POS |
| UC02 | Tra cứu sản phẩm | — | ✓ | — | — | `GET /products` thiết kế là public (spec 3.10) |
| UC03 | Thêm vào giỏ hàng POS | — | ✓ | — | — | Kiểm tra tồn kho |
| UC04 | Áp dụng voucher / Tích điểm | — | ✓ | — | — | — |
| UC05 | Thanh toán và In hóa đơn | — | ✓ | — | — | Giao dịch transaction |
| UC06 | Lập phiếu nhập kho | — | — | ✓ | ✓* | Chưa đổi tồn; *ADMIN được phép theo yêu cầu dự án |
| UC07 | Cập nhật tồn kho | — | — | ✓ | ✓* | Xác nhận phiếu mới cộng tồn; *ADMIN được phép theo yêu cầu dự án |
| UC08 | Lập phiếu kiểm kê | — | — | ✓ | — | Gửi chờ Admin duyệt |
| UC09 | Duyệt phiếu kiểm kê | — | — | — | ✓ | Duyệt mới điều chỉnh tồn |
| UC10 | Đăng ký / Đăng nhập | ✓ | — | — | — | Public: không cần token để lấy token |
| UC11 | Tìm kiếm bộ truyện / combo | ✓ | — | — | — | `GET /products` public (spec 3.10) |
| UC12 | Thêm vào giỏ hàng online | ✓ | — | — | — | `GET/POST /api/gio-hang` (xong) |
| UC13 | Đặt trước (Pre-order) | ✓ | — | — | — | `GET/POST /api/dat-truoc` (xong); không trừ tồn |
| UC14 | Thanh toán đơn online | ✓ | — | — | — | VNPay sandbox |
| UC15 | Quản lý danh mục hàng hóa | — | — | — | ✓ | — |
| UC16 | Quản lý tài khoản và phân quyền | — | — | — | ✓ | Gán/gỡ vai trò, khóa tài khoản |
| UC17 | Xem báo cáo doanh thu | — | — | — | ✓ | — |

**Nguyên tắc khi triển khai API sau này:**

- Mỗi endpoint của UC ở bảng trên phải khai báo rõ danh sách `ma_vai_tro` cho phép.
- Endpoint nhiều vai trò dùng `requireRole(A, B, ...)`; ví dụ UC02 có thể mở cho
  `THU_NGAN`, `NHAN_VIEN_KHO`, `ADMIN` khi cần tra cứu chéo.
- Kiểm tra quyền bắt buộc ở **server**, không chỉ ẩn nút ở giao diện (spec 2.8.3).
- "Public" chỉ áp dụng cho việc cấp token (UC10) và đọc danh mục/sản phẩm (UC11);
  mọi thao tác ghi vẫn cần token và đúng vai trò.

## 3. Endpoint đã cài đặt

| Method | Path | Quyền | Trạng thái |
|---|---|---|---|
| GET | `/api/health` | Public | ✓ xong |
| POST | `/api/auth/dang-ky` | Public (luôn tạo `KHACH_HANG`) | ✓ xong |
| POST | `/api/auth/dang-nhap` | Public | ✓ xong |
| GET | `/api/auth/toi` | Bất kỳ vai trò (cần token) | ✓ xong |
| GET | `/api/thu-nghiem/admin` | `ADMIN` | ✓ xong — **route tạm** |
| GET | `/api/thu-nghiem/thu-ngan` | `THU_NGAN` | ✓ xong — **route tạm** |
| GET | `/api/thu-nghiem/nhan-vien-kho` | `NHAN_VIEN_KHO` | ✓ xong — **route tạm** |
| GET | `/api/thu-nghiem/khach-hang` | `KHACH_HANG` | ✓ xong — **route tạm** |
| GET | `/api/thu-nghiem/nhieu-vai-tro` | `ADMIN`, `THU_NGAN`, `NHAN_VIEN_KHO` | ✓ xong — **route tạm** |
| GET | `/api/san-pham` | Public | ✓ xong (UC11) |
| GET | `/api/san-pham/:id` | Public | ✓ xong (UC11) |
| GET | `/api/danh-muc` | Public | ✓ xong (UC11) |
| GET | `/api/admin/danh-muc` | `ADMIN` | ✓ xong (UC15) — cây đầy đủ, gồm `TAM_AN` |
| GET | `/api/admin/san-pham` | `ADMIN` | ✓ xong (UC15) — liệt kê, gồm `NGUNG_BAN` |
| GET | `/api/admin/san-pham/:id` | `ADMIN` | ✓ xong (UC15) — chi tiết + thành phần combo |
| GET | `/api/admin/nha-cung-cap` | `ADMIN`, `NHAN_VIEN_KHO` | ✓ xong (UC15) — ô chọn NCC khi lập phiếu nhập |
| POST | `/api/admin/danh-muc` | `ADMIN` | ✓ xong (UC15) |
| PATCH | `/api/admin/danh-muc/:id` | `ADMIN` | ✓ xong (UC15) |
| POST | `/api/admin/san-pham` | `ADMIN` | ✓ xong (UC15) |
| GET | `/api/admin/tai-khoan` | `ADMIN` | ✓ xong (UC16) |
| POST | `/api/admin/tai-khoan` | `ADMIN` | ✓ xong (UC16) |
| PATCH | `/api/admin/tai-khoan/:id` | `ADMIN` | ✓ xong (UC16) |
| POST | `/api/admin/tai-khoan/:id/khoa` | `ADMIN` | ✓ xong (UC16) |
| POST | `/api/admin/tai-khoan/:id/mo-khoa` | `ADMIN` | ✓ xong (UC16) |
| POST | `/api/admin/tai-khoan/:id/reset-mat-khau` | `ADMIN` | ✓ xong (UC16) |
| GET | `/api/admin/bao-cao/doanh-thu` | `ADMIN` | ✓ xong (UC17) |
| GET | `/api/gio-hang` | `KHACH_HANG` | ✓ xong (UC12) |
| POST | `/api/gio-hang/chi-tiet` | `KHACH_HANG` | ✓ xong (UC12) |
| PATCH | `/api/gio-hang/chi-tiet/:sanPhamId` | `KHACH_HANG` | ✓ xong (UC12) |
| DELETE | `/api/gio-hang/chi-tiet/:sanPhamId` | `KHACH_HANG` | ✓ xong (UC12) |
| DELETE | `/api/gio-hang` | `KHACH_HANG` | ✓ xong (UC12) |
| GET | `/api/dat-truoc` | `KHACH_HANG`, `NHAN_VIEN_KHO`, `ADMIN` | ✓ xong (UC13) |
| POST | `/api/dat-truoc` | `KHACH_HANG` | ✓ xong (UC13) |
| PATCH | `/api/dat-truoc/:id/huy` | `KHACH_HANG` | ✓ xong (UC13) |
| PATCH | `/api/dat-truoc/:id/co-hang` | `NHAN_VIEN_KHO`, `ADMIN` | ✓ xong (UC13) |
| PATCH | `/api/admin/san-pham/:id` | `ADMIN` | ✓ xong (UC15) |
| PUT | `/api/admin/san-pham/:id/thanh-phan` | `ADMIN` | ✓ xong (UC15) |
| GET | `/api/nhap-kho` | `NHAN_VIEN_KHO`, `ADMIN` | ✓ xong (UC06) |
| POST | `/api/nhap-kho` | `NHAN_VIEN_KHO`, `ADMIN` | ✓ xong (UC06) |
| GET | `/api/nhap-kho/:id` | `NHAN_VIEN_KHO`, `ADMIN` | ✓ xong (UC06) |
| POST | `/api/nhap-kho/:id/chi-tiet` | `NHAN_VIEN_KHO`, `ADMIN` | ✓ xong (UC06) |
| PATCH | `/api/nhap-kho/:id/chi-tiet/:sanPhamId` | `NHAN_VIEN_KHO`, `ADMIN` | ✓ xong (UC06) |
| DELETE | `/api/nhap-kho/:id/chi-tiet/:sanPhamId` | `NHAN_VIEN_KHO`, `ADMIN` | ✓ xong (UC06) |
| POST | `/api/nhap-kho/:id/gui` | `NHAN_VIEN_KHO`, `ADMIN` | ✓ xong (UC06) |
| POST | `/api/nhap-kho/:id/huy` | `NHAN_VIEN_KHO`, `ADMIN` | ✓ xong (UC07) |
| POST | `/api/nhap-kho/:id/xac-nhan` | `NHAN_VIEN_KHO`, `ADMIN` | ✓ xong (UC07) |
| GET | `/api/nhap-kho/lich-su-ton-kho/:sanPhamId` | `NHAN_VIEN_KHO`, `ADMIN` | ✓ xong (UC07) |
| POST | `/api/nhap-kho/dieu-chinh-ton-kho` | `NHAN_VIEN_KHO`, `ADMIN` | ✓ xong (UC07) |
| GET | `/api/nhap-kho/ton-kho/:sanPhamId` | `NHAN_VIEN_KHO`, `ADMIN` | ✓ xong (UC07) |
| GET | `/api/kiem-ke` | `NHAN_VIEN_KHO`, `ADMIN` | ✓ xong (UC08) |
| POST | `/api/kiem-ke` | `NHAN_VIEN_KHO`, `ADMIN` | ✓ xong (UC08) |
| GET | `/api/kiem-ke/:id` | `NHAN_VIEN_KHO`, `ADMIN` | ✓ xong (UC08) |
| PATCH | `/api/kiem-ke/:id/chi-tiet/:sanPhamId` | `NHAN_VIEN_KHO`, `ADMIN` | ✓ xong (UC08) |
| POST | `/api/kiem-ke/:id/gui` | `NHAN_VIEN_KHO`, `ADMIN` | ✓ xong (UC08) |
| POST | `/api/kiem-ke/:id/huy` | `NHAN_VIEN_KHO`, `ADMIN` | ✓ xong (UC08) |
| POST | `/api/kiem-ke/:id/sua-lai` | `NHAN_VIEN_KHO`, `ADMIN` | ✓ xong (UC09) |
| POST | `/api/kiem-ke/:id/duyet` | `ADMIN` | ✓ xong (UC09) |
| POST | `/api/kiem-ke/:id/tu-choi` | `ADMIN` | ✓ xong (UC09) |
| GET | `/api/pos/san-pham` | `THU_NGAN`, `ADMIN` | ✓ xong (UC02) |
| POST | `/api/pos/bao-gia` | `THU_NGAN`, `ADMIN` | ✓ xong (UC04) |
| POST | `/api/pos/chot-don` | `THU_NGAN`, `ADMIN` | ✓ xong (UC05) |
| GET | `/api/pos/don-hang` | `THU_NGAN`, `ADMIN` | ✓ xong (UC05) |
| GET | `/api/pos/don-hang/:id` | `THU_NGAN`, `ADMIN` | ✓ xong (UC05) |

> Mọi route `/api/admin/*` đều có `authenticate` + `requireRole('ADMIN')`:
> không token → `401`, sai vai trò → `403`.

> Các route `/api/thu-nghiem/*` chỉ để kiểm thử RBAC. **Sẽ gỡ bỏ** khi các API nghiệp vụ
> thật (UC01–UC17) được cài đặt (ghi chú ngay trong `src/routes/thu-nghiem.routes.ts`).

### 3.1. Đăng ký / đăng nhập

- `POST /api/auth/dang-ky`
  Body: `{ "username": "khach01", "password": "...", "xacNhatMatKhau": "...", "hoTen": "Nguyễn Văn A", "email": "a@example.com", "sdt": "09xxxxxxxx" }`
  (`email` hoặc `sdt` bắt buộc ít nhất một; `xacNhatMatKhau` là tùy chọn nhưng nếu có phải khớp).
  → `201 { token, taiKhoan, khachHang }`. Tạo `TaiKhoan` + `KhachHang` trong một transaction.
- `POST /api/auth/dang-nhap`
  Body: `{ "dinhDanh": "khach01 | email | sdt", "matKhau": "..." }`.
  Khách: username/email/sdt; nhân viên: username. → `200 { token, taiKhoan, khachHang? | nhanVien? }`.
- `GET /api/auth/toi` — Header `Authorization: Bearer <token>` → `200 { taiKhoan, khachHang? | nhanVien? }`.
- `POST /api/auth/quen-mat-khau` — Body `{ "email": "a@example.com" }` (strict).
  Luôn `200 { "message": "..." }` với **một thông báo chung** cho mọi email, dù tài khoản có tồn tại,
  đang bị khóa hay là nhân viên/admin. Chỉ tài khoản `KHACH_HANG` đang `HOAT_DONG` và có email
  mới được cấp token; token gửi qua `MailService`, liên kết `{FRONTEND_URL}/dat-lai-mat-khau?token=...`,
  hết hạn sau 15 phút. DB chỉ lưu băm SHA-256 của token (bảng `MatKhauDatLai`).
- `POST /api/auth/dat-lai-mat-khau` — Body
  `{ "token": "...", "matKhauMoi": "...", "xacNhatMatKhauMoi": "..." }` (strict; xác nhận là tùy chọn
  nhưng nếu có phải khớp). Mật khẩu mới 8–72 ký tự, bcrypt cost 12. → `200 { "message": "..." }`.
  Token sai/hết hạn/đã dùng/tài khoản bị khóa → `400 { error: { code: "INVALID_RESET_TOKEN",
  message: "Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn." } }` (cùng một thông báo).
  Dùng token và đổi mật khẩu trong **một** transaction; token cũ bị vô hiệu hóa. Không tự mở khóa tài khoản.

**Bảo mật xác thực:**

- JWT ký HS256; khi xác minh chỉ chấp nhận đúng `algorithms: ['HS256']`.
- Sai tài khoản và sai mật khẩu dùng **một** thông báo: `Tên đăng nhập hoặc mật khẩu không đúng` (`401`).
- Tài khoản `BI_KHOA` → `403` **chỉ sau khi mật khẩu đã đúng**; nếu mật khẩu sai thì vẫn trả `401` chung.
- Không endpoint nào trả `password_hash`, token đặt lại hoặc liên kết chứa token.
- Quên/đặt lại mật khẩu: giới hạn theo IP/email đã chuẩn hóa và tối đa 3 token/giờ/tài khoản
  (đếm trong CSDL). Phản hồi luôn là thông báo chung để không dò được email/tài khoản.
- `MAIL_TRANSPORT=log` chỉ cho phát triển/test; production phải dùng SMTP. Lỗi gửi thư không làm
  thay đổi mật khẩu và không trả chi tiết SMTP trong API/log.

### 3.2. Danh mục & sản phẩm công khai (UC11)

- `GET /api/danh-muc` → `200 [ { id, slug, tenDanhMuc, moTa, thuTu, danhMucChaId, con: [...] } ]`.
  Chỉ trả danh mục `HOAT_DONG`, xếp theo `thuTu` rồi `id`; `con` là cây cha–con.
- `GET /api/san-pham` → `200 { data: [...], pagination: { page, pageSize, total, totalPages } }`.

  | Query | Mặc định | Mô tả |
  |---|---|---|
  | `page`, `pageSize` | `1`, `12` (tối đa 60) | Phân trang |
  | `q` | — | Tìm theo tên (có/không dấu), tác giả, `ma_sp` hoặc `isbn` |
  | `danhMucId` | — | Lọc theo danh mục **và toàn bộ danh mục con** |
  | `loaiSp` | — | `SACH`, `TRUYEN_TRANH`, `DO_DUNG_HOC_TAP`, `BO_TRUYEN`, `COMBO` |
  | `sort` (alias `sortBy`) | `ngayTao` | `gia`, `ten`, `ngayTao` |
  | `order` | `desc` | `asc` / `desc` |

  **Sắp xếp:** `?sort=gia&order=asc` sắp theo `gia_ban` tăng, `?sort=ten&order=desc` sắp theo
  `ten_sp` giảm, `?sort=ngayTao&order=desc` là mặc định. Luôn có thêm `id ASC` để ổn định
  phân trang. Giá trị `sort` ngoài danh sách trên, `order` sai, hoặc **bất kỳ tham số lạ nào**
  (ví dụ `?foo=bar`) → `400 VALIDATION_ERROR` thay vì bị bỏ qua.

  Chỉ trả sản phẩm `DANG_BAN` thuộc danh mục `HOAT_DONG` (ẩn danh mục → ẩn cả sản phẩm). Tìm kiếm tên dùng `translate(lower(...))` ở CSDL nên khớp cả
  "Bộ truyện" và "bo truyen"; chuỗi tìm kiếm cũng được bỏ dấu trước khi tạo pattern.
- `GET /api/san-pham/:id` → `200` chi tiết, gồm `thanhPhan` (dành cho combo/bộ truyện).
  Sản phẩm `NGUNG_BAN` hoặc id không tồn tại → `404`.

**DTO công khai** chỉ gồm: `id`, `maSp`, `isbn`, `tenSp`, `loaiSp`, `tacGia`, `nhaXuatBan`,
`namXuatBan`, `moTa`, `hinhAnh`, `giaBan`, `conHang`, `ngayTao`, `danhMuc`.
Không trả `nhaCungCapId`, `nguongTonToiThieu`, `soLuongTon` chính xác, `ngayCapNhat`.
`giaBan` và giá thành phần luôn là **chuỗi** (NUMERIC → string nhất quán).

### 3.3. Quản trị danh mục & sản phẩm (UC15)

Tất cả cần `Authorization: Bearer <token>` của tài khoản `ADMIN`; riêng
`GET /api/admin/nha-cung-cap` cho phép thêm `NHAN_VIEN_KHO` để lập phiếu nhập.

- `GET /api/admin/danh-muc` → `200 [ { id, slug, tenDanhMuc, moTa, thuTu, danhMucChaId, trangThai, con: [...] } ]`.
  Trả **toàn bộ** danh mục `HOAT_DONG` và `TAM_AN` dạng cây cha–con, xếp theo `thuTu` rồi `id`.
  Khác với `GET /api/danh-muc` (chỉ `HOAT_DONG` cho khách), endpoint này dùng để dựng cây chọn nhóm hàng và nhóm cha trong quản trị.
- `GET /api/admin/san-pham?page=&pageSize=&q=&danhMucId=&loaiSp=&trangThai=&sortBy=&order=` → `200 { data, pagination }`.

  | Query | Mặc định | Mô tả |
  |---|---|---|
  | `page`, `pageSize` | `1`, `12` (tối đa 60) | Phân trang |
  | `q` | — | Tìm theo tên, `ma_sp` hoặc `isbn` (khớp cả có/không dấu ở tên) |
  | `danhMucId` | — | Lọc theo nhóm hàng **và toàn bộ nhóm con**; vẫn trả sản phẩm thuộc nhóm `TAM_AN` |
  | `loaiSp` | — | `SACH`, `TRUYEN_TRANH`, `DO_DUNG_HOC_TAP`, `BO_TRUYEN`, `COMBO` |
  | `trangThai` | — | `DANG_BAN`, `NGUNG_BAN`; không lọc nghĩa là lấy cả hai |
  | `sortBy` (alias `sort`) | `ngayCapNhat` | `gia`, `ten`, `ngayCapNhat` |
  | `order` | `desc` | `asc` / `desc` |

  Tham số lạ hoặc giá trị không hợp lệ → `400 VALIDATION_ERROR`. Luôn có thêm `id ASC` để phân trang ổn định.
- `GET /api/admin/san-pham/:id` → `200` Admin DTO + `thanhPhan` (với `COMBO`/`BO_TRUYEN`):
  `{ sanPhamId, maSp, tenSp, loaiSp, soLuong, giaBan, trangThai, hinhAnh }`. Dùng để nạp lại biểu mẫu sửa, chặn chọn combo khác và tính tổng giá lẻ; thành phần ngừng bán vẫn được trả cho ADMIN.
- `GET /api/admin/nha-cung-cap` → `200 [ { id, maNcc, tenNhaCungCap, trangThai } ]`, xếp theo tên.
  Dùng cho ô chọn nhà cung cấp trong biểu mẫu sản phẩm và màn lập phiếu nhập.
  `ADMIN` và `NHAN_VIEN_KHO` đều được gọi; `KHACH_HANG`/`THU_NGAN` → `403`.

- `POST /api/admin/danh-muc`: `{ slug, tenDanhMuc, moTa?, thuTu?, danhMucChaId?, trangThai? }` → `201`.
- `PATCH /api/admin/danh-muc/:id`: các field trên (tùy chọn) → `200`.
  Trùng `slug` → `409`; `danhMucChaId` trỏ tới chính nó hoặc một danh mục con → `400 INVALID_PARENT`.
- `POST /api/admin/san-pham`: `{ danhMucId, maSp, tenSp, loaiSp, giaBan, ... }` → `201`.
  `giaBan >= 0` (nhận số hoặc chuỗi thập phân, trả về chuỗi 2 chữ số). `so_luong_ton` luôn
  khởi tạo `0`. **Không có field `soLuongTon`**: gửi field này (hoặc field lạ) → `400`.
  Trùng `maSp` hoặc `isbn` → `409`.
- `PATCH /api/admin/san-pham/:id`: cập nhật các field trên, kể cả `trangThai: NGUNG_BAN`
  (ngừng bán, **không xóa cứng**). Vẫn từ chối mọi nỗ lực sửa `soLuongTon`.
- `PUT /api/admin/san-pham/:id/thanh-phan`: `{ thanhPhan: [{ sanPhamId, soLuong }] }` → `200`.
  Chỉ áp cho `loaiSp = COMBO | BO_TRUYEN`; thành phần phải tồn tại, `soLuong > 0`, không trùng,
  không phải chính combo và không phải combo/bộ truyện khác. Toàn bộ thay thế nằm trong một
  transaction. Gửi mảng rỗng để xóa sạch thành phần.

DTO admin (khác DTO công khai) có thêm `soLuongTon`, `nguongTonToiThieu`, `nhaCungCapId`,
`trangThai`, `ngayCapNhat`. Riêng `GET /api/admin/san-pham` và `/:id` bổ sung `danhMuc`
(`id`, `tenDanhMuc`, `slug`, `trangThai`) và `nhaCungCapTen` để hiển thị bảng/form. Tồn kho
**không** sửa được qua các API này; chỉ thay đổi qua nghiệp vụ nhập kho / kiểm kê / bán hàng
(UC05–UC09).

### 3.4. Phiếu nhập kho — lập phiếu (UC06, bước 1)

Chỉ `NHAN_VIEN_KHO` hoặc `ADMIN`. **Bước này chưa cộng tồn kho.**

- `POST /api/nhap-kho`:
  ```json
  {
    "nhaCungCapId": 1,
    "ngayNhap": "2026-11-23T00:00:00.000Z",
    "ghiChu": "string?",
    "trangThai": "CHO_XAC_NHAN",
    "chiTiet": [{ "sanPhamId": "uuid", "soLuong": 2, "giaNhap": 10.5 }]
  }
  ```
  `trangThai` mặc định `CHO_XAC_NHAN`; có thể chọn `NHAP` để lưu nháp. `soLuong > 0`,
  `giaNhap >= 0`, phiếu phải có ít nhất 1 dòng, không trùng sản phẩm.
  `maPn` tự sinh `PN-yyyyMMdd-XXXXXX`. `thanhTien = soLuong * giaNhap`,
  `tongTien = SUM(thanhTien)` được tính lại trong cùng transaction sau mỗi thay đổi dòng.
- `POST /api/nhap-kho/:id/chi-tiet` — thêm/cập nhật (upsert) một dòng.
- `PATCH /api/nhap-kho/:id/chi-tiet/:sanPhamId` — sửa một dòng (404 nếu chưa có).
- `GET /api/nhap-kho?trangThai=&page=&pageSize=` — danh sách + phân trang.
- `GET /api/nhap-kho/:id` — chi tiết: nhà cung cấp, người lập, trạng thái, `tongTien`, các dòng.

Chỉ chỉnh sửa được khi phiếu còn `NHAP` / `CHO_XAC_NHAN`; phiếu đã `DA_NHAP_KHO` / `DA_HUY`
→ `409`. Tiền (`giaNhap`, `thanhTien`, `tongTien`) trả về chuỗi 2 chữ số.

### 3.5. Xác nhận nhập kho và sổ tồn (UC07)

- `POST /api/nhap-kho/:id/gui` — `NHAP → CHO_XAC_NHAN`; phiếu phải có ít nhất 1 dòng.
- `POST /api/nhap-kho/:id/huy` — hủy phiếu `NHAP`/`CHO_XAC_NHAN` → `DA_HUY`, **không đổi tồn**.
  Phiếu `DA_NHAP_KHO` → `409` với thông báo rõ (không trả lỗi trigger của CSDL).
- `POST /api/nhap-kho/:id/xac-nhan` — xác nhận trong **một transaction ACID**:
  1. `SELECT ... FOR UPDATE` dòng phiếu, kiểm tra `CHO_XAC_NHAN`.
  2. `SELECT ... ORDER BY id ASC FOR UPDATE` các dòng sản phẩm (tránh deadlock).
  3. Cộng tồn từng dòng; ghi `LichSuTonKho` `loaiBienDong = NHAP_KHO` với
     `soLuongTruoc`, `soLuongThayDoi`, `soLuongSau = truoc + thayDoi`, `phieuNhapId`,
     `nguoiThucHienId`.
  4. `UPDATE ... WHERE trang_thai = 'CHO_XAC_NHAN'` → `DA_NHAP_KHO` kèm
     `nguoiXacNhanId`, `ngayXacNhan`. Nếu `affected rows = 0` → `409`.
  Xác nhận lặp hoặc hai yêu cầu đồng thời: chỉ một yêu cầu `200`, yêu cầu còn lại `409`,
  tồn chỉ tăng một lần. Mọi thao tác ghi khác (sửa/xóa dòng, gửi, hủy) cũng khóa phiếu
  và kiểm tra trạng thái trong cùng transaction.
- `GET /api/nhap-kho/lich-su-ton-kho/:sanPhamId?page=&pageSize=` — lịch sử biến động,
  mới nhất trước.

**Điều chỉnh tồn trực tiếp (UC07)** — chỉ `NHAN_VIEN_KHO` hoặc `ADMIN`:

- `GET /api/nhap-kho/ton-kho/:sanPhamId` → `200 { sanPhamId, maSp, tenSp, soLuongTon, trangThai,
  danhMuc: { id, tenDanhMuc, trangThai } }`. Dùng để điền tồn hiện tại chính xác vào form
  (DTO công khai `/api/san-pham` chỉ có `conHang`).
- `POST /api/nhap-kho/dieu-chinh-ton-kho` — body strict:
  `{ sanPhamId: UUID, soLuongMoi: integer >= 0, lyDo: string (1..500, tự trim) }`.
  → `200 { sanPhamId, maSp, tenSp, soLuongTruoc, soLuongSau, soLuongThayDoi, daThayDoi, lichSuId }`.
  Quy tắc: `SELECT ... FOR UPDATE` dòng `SanPham`; sản phẩm phải tồn tại, đang `DANG_BAN`
  và thuộc danh mục `HOAT_DONG`; `chenhLech = soLuongMoi - soLuongTruoc`. Nếu `chenhLech = 0`
  thì **không** cập nhật tồn và **không** ghi sổ (`daThayDoi = false`). Ngược lại, cộng tồn
  và ghi một dòng `LichSuTonKho` `loaiBienDong = DIEU_CHINH` trong **cùng transaction**, với
  `nguoiThucHienId` (hồ sơ nhân viên của tài khoản), `soLuongTruoc`, `soLuongSau`,
  `soLuongThayDoi = chenhLech`, `ghiChu = lyDo`; ba cột nguồn (`phieuNhapId`, `donHangId`,
  `phieuKiemKeId`) đều `NULL`. Không đổi giá, trạng thái sản phẩm/danh mục hay điểm khách hàng;
  không xóa lịch sử cũ. Sai quyền → `403`; thiếu sản phẩm → `404`; đầu vào sai (âm,
  không nguyên, thiếu lý do, field lạ) → `400 VALIDATION_ERROR`.

Spec UC07 không yêu cầu người xác nhận khác người lập; hệ thống ghi nhận
`nguoi_xac_nhan_id` và `ngay_xac_nhan`. Bất biến được kiểm thử: `so_luong_ton` luôn bằng
`tổng so_luong_thay_doi` trong `LichSuTonKho` của sản phẩm.

### 3.6. Kiểm kê — lập phiếu (UC08, bước 1)

Chỉ `NHAN_VIEN_KHO` hoặc `ADMIN`.

- `POST /api/kiem-ke`: `{ "danhMucId": null | 1, "ghiChu": "string?" }` → `201`.
  - `danhMucId = null` → phạm vi **toàn cửa hàng**.
  - `danhMucId = X` → phạm vi **đúng danh mục X, không gồm danh mục con**.
    Spec không nêu rõ có gồm con hay không; đây là lựa chọn đơn giản và được ghi nhận tại đây.
  - Hệ thống chụp `so_luong_he_thong` từ tồn hiện tại của mọi sản phẩm trong phạm vi;
    `so_luong_thuc_te` khởi tạo bằng số hệ thống (`chenh_lech = 0`), nhân viên kho nhập lại.
    Phạm vi không có sản phẩm → `400 EMPTY_SCOPE`. `maPkk` tự sinh `PKK-yyyyMMdd-XXXXXX`.
  - Trùng phạm vi với phiếu đang mở (`NHAP`/`CHO_DUYET`, kể cả toàn cửa hàng) → `409`
    với thông báo rõ; API bắt cả lỗi exclusion constraint `PhieuKiemKe_khong_chong_pham_vi`
    để không lộ lỗi CSDL.
- `PATCH /api/kiem-ke/:id/chi-tiet/:sanPhamId`: `{ soLuongThucTe, ghiChu? }` →
  `chenhLech = soLuongThucTe - soLuongHeThong`. Chỉ khi phiếu còn `NHAP`.
- `POST /api/kiem-ke/:id/gui`: `NHAP → CHO_DUYET`, ghi `ngayGui`.
- `POST /api/kiem-ke/:id/huy`: hủy phiếu `NHAP`/`CHO_DUYET` → `DA_HUY`, không đổi tồn.
- `GET /api/kiem-ke`, `GET /api/kiem-ke/:id`: danh sách (lọc `trangThai`, phân trang) và chi tiết.

### 3.7. Kiểm kê — duyệt / từ chối (UC09)

- `POST /api/kiem-ke/:id/duyet` — **chỉ ADMIN**. Trong một transaction ACID:
  1. `SELECT ... FOR UPDATE` dòng phiếu, kiểm tra `CHO_DUYET`.
  2. Khóa sản phẩm `ORDER BY id ASC FOR UPDATE`.
  3. Kiểm tra trước toàn bộ: `tồn hiện tại + chenh_lech < 0` → `409` nêu rõ `maSp`,
     rollback toàn bộ (không đổi tồn, không ghi sổ).
  4. `so_luong_ton += chenh_lech` (**không gán đè**, vì có thể có nhập kho/bán hàng xen giữa).
     Dòng `chenh_lech = 0` **không ghi** `LichSuTonKho`.
  5. Ghi `LichSuTonKho` `loaiBienDong = KIEM_KE`, `phieuKiemKeId`, `nguoiThucHienId`,
     `soLuongTruoc / soLuongThayDoi / soLuongSau` đúng công thức.
  6. `UPDATE ... WHERE trang_thai = 'CHO_DUYET'` → `DA_DUYET` kèm `nguoiDuyetId`, `ngayDuyet`;
     `affected rows = 0` → `409`. Duyệt lặp/đồng thời chỉ áp dụng một lần.
- `POST /api/kiem-ke/:id/tu-choi` — **chỉ ADMIN**, body `{ lyDoTuChoi }` bắt buộc không rỗng
  (`400` nếu thiếu). Không đổi tồn; phiếu → `TU_CHOI`.
- `POST /api/kiem-ke/:id/sua-lai` — `TU_CHOI → NHAP` (xóa lý do) để nhân viên kho sửa và gửi lại;
  kiểm tra lại chồng phạm vi vì phiếu mở lại có thể trùng phiếu khác.
- Phiếu `DA_DUYET` không đổi trạng thái được nữa; mọi thao tác chuyển trạng thái trả `409`
  rõ ràng, không để lộ lỗi trigger `PhieuKiemKe_chan_doi_trang_thai_sau_duyet`.
- Spec UC09 **không cấm** ADMIN tự lập rồi tự duyệt phiếu; hệ thống cho phép và ghi nhận
  `nguoi_lap_id`, `nguoi_duyet_id` riêng biệt.

### 3.8. POS — quy tắc đã xác nhận (bước 0)

- **Tích điểm:** 1 điểm / 10.000đ trên `tong_tien`, làm tròn xuống. **Dùng điểm:** 1 điểm = 100đ.
  Hai hằng số nằm trong `src/config/pos.ts`, lấy từ env `POS_DIEM_MOI_TIEN`, `POS_GIA_TRI_DIEM`.
- **Tiền:** mọi phép tính dùng Decimal (decimal.js), không dùng số thực; voucher phần trăm
  làm tròn về đồng nguyên (half-up); phản hồi luôn là chuỗi 2 chữ số thập phân.
- **Điểm:** client gửi `diemSuDung`; server trả `400` nếu vượt số dư hoặc vượt phần tiền còn lại
  sau voucher. Báo giá trả thêm `diemToiDa`. Khách `BI_KHOA` không dùng điểm và không được cộng điểm.
- **Voucher phần trăm:** `gia_tri` phải trong 0–100 (kiểm tra khi tính; sẽ kiểm cả ở API tạo voucher khi có).
- **Idempotency (cho bước 2):** `ma_giao_dich = "POS-" + khóa client`; cùng khóa + cùng nội dung → trả đơn cũ;
  cùng khóa + nội dung khác → `409`; bắt `P2002` trong transaction.
- **Múi giờ:** `Asia/Ho_Chi_Minh` (env `POS_TIMEZONE`) cho `ma_dh` và so sánh ngày voucher.
- **Khách:** gửi cả `khachHangId` và `sdt` mà không cùng một khách → `400`.
- **Nhân viên `DA_NGHI`** bị chặn dùng POS (`requireActiveStaff` áp cho mọi route `/api/pos/*`).
- **Ngoài phạm vi bước này:** hủy / hoàn đơn POS (sẽ làm sau nếu có yêu cầu).

### 3.9. POS — tra cứu & báo giá (UC02/UC04, bước 1)

Chỉ `THU_NGAN` hoặc `ADMIN`. **Không ghi gì vào CSDL.**

- `GET /api/pos/san-pham?q=&danhMucId=&page=&pageSize=` — tra theo tên (có/không dấu),
  `ma_sp` hoặc `isbn` (coi isbn là barcode sách); chỉ `DANG_BAN`; trả cả `soLuongTon`.
- `POST /api/pos/bao-gia`:
  ```json
  {
    "chiTiet": [{ "sanPhamId": "uuid", "soLuong": 1 }],
    "maVoucher": "string?",
    "diemSuDung": 0,
    "khachHangId": "uuid?",
    "sdt": "string?"
  }
  ```
  Trả: `chiTiet` (mỗi dòng có `donGia`, `thanhTien`, `duTon`), `tienHang`, `tienGiamVoucher`,
  `tienGiamDiem`, `tongTien`, `diemSuDung`, `diemToiDa`, `diemCong`, `voucher`, `khachHang`.
  - Giá luôn lấy từ `SanPham.gia_ban` ở server; dòng trùng sản phẩm được gộp số lượng.
  - Voucher kiểm đủ 7 điều kiện (trạng thái, ngày bắt đầu/kết thúc, hạn mức, giới hạn mỗi khách,
    kênh, giá trị đơn tối thiểu, giảm tối đa). Thứ tự: **voucher trước, điểm sau**.
  - `diemToiDa = min(diemTichLuy, floor((tienHang - giamVoucher) / giaTriDiem))`.
  - `diemCong = floor(tongTien / diemMoiTien)` (0 nếu không khách hoặc khách bị khóa).

### 3.10. Chốt đơn, hóa đơn và danh sách đơn POS (UC05)

Chỉ `THU_NGAN` hoặc `ADMIN`; mọi route POS còn chặn nhân viên `DA_NGHI` (`403`).

#### `POST /api/pos/chot-don`

```json
{
  "chiTiet": [{ "sanPhamId": "uuid", "soLuong": 2 }],
  "maVoucher": "string?",
  "diemSuDung": 0,
  "khachHangId": "uuid?",
  "sdt": "string?",
  "tienKhachDua": "200000",
  "idempotencyKey": "pos-ca1-0001"
}
```

- `tienKhachDua` nhận số hoặc chuỗi thập phân tối đa 2 chữ số.
- Schema **strict** như các API khác: chỉ nhận các field liệt kê ở trên. Gửi `tongTien`,
  `donGia`, `thanhTien`, `tienGiamVoucher`, ... → `400 VALIDATION_ERROR` (không được "bỏ qua").
  Dù sao thì mọi khoản tiền vẫn do server tính lại từ CSDL trong transaction, không tin client.
- `idempotencyKey` (tùy chọn): `ma_giao_dich = "POS-" + khóa`. Vân tay nội dung gồm
  dòng (đã gộp theo sản phẩm), voucher, `diemSuDung`, khách, nhân viên. Không gồm `tienKhachDua`.

**Phản hồi:** `201` (đơn mới) hoặc `200` (trả đơn cũ). Các khoản tiền đều là chuỗi 2 chữ số:
`maDh`, `id`, `kenhBan`, `trangThai`, `chiTiet[]` (`maSp`, `tenSp`, `soLuong`, `donGia`, `thanhTien`),
`khachHang`, `nhanVien`, `voucher`, `tienHang`, `tienGiamVoucher`, `tienGiamDiem`, `phiVanChuyen`,
`tongTien`, `diemSuDung`, `diemCong`, `tienKhachDua`, `tienThua`, `thanhToan`, `ngayTao`,
`ngayThanhToan`. `tienThua = tienKhachDua - tongTien`.

**Transaction ACID — thứ tự khóa và ghi:**

1. Khóa `SanPham` theo `id ASC` (`FOR UPDATE OF sp`), kiểm tra còn `DANG_BAN` và danh mục
   `HOAT_DONG`. Khóa `Voucher` (nếu có), rồi khóa `KhachHang` (nếu có).
2. Gọi lại **cùng hàm `computeQuote`** dùng cho báo giá để tính giá/voucher/điểm sau khi khóa.
3. `tienKhachDua < tongTien` → `400 INSUFFICIENT_CASH`, không ghi gì. `tongTien = 0` → `400 INVALID_TOTAL`
   (do `ThanhToan.so_tien > 0`).
4. Trừ tồn `UPDATE ... WHERE so_luong_ton >= soLuong`; `affected = 0` → `409 INSUFFICIENT_STOCK`
   (nêu rõ `maSp`), rollback toàn bộ kể cả voucher/điểm/sổ kho.
5. Ghi `DonHang` (`kenh_ban = POS`, `trang_thai = DA_THANH_TOAN`, `phi_van_chuyen = 0`,
   `nhan_vien_id` từ token, đủ cột tiền/điểm, `ngay_thanh_toan`), `ChiTietDonHang`,
   `ThanhToan` (`TIEN_MAT`/`THANH_CONG`, `so_tien = tong_tien`, `ma_giao_dich`),
   `LichSuTonKho` (`BAN_HANG`, `so_luong_thay_doi` âm, trước/sau đúng công thức).
6. Voucher: `da_su_dung` tăng bằng `UPDATE` có điều kiện còn lượt + `VoucherLuotDung`
   (`so_tien_giam = tien_giam_voucher`); giới hạn mỗi khách kiểm lại trong transaction.
7. Điểm: `KhachHang.diem_tich_luy` không âm, ghi `LichSuDiem` `TRU`/`CONG` với `so_du_sau`
   đúng và `don_hang_id`. Khách lẻ bỏ qua; khách `BI_KHOA` không dùng/không cộng.
8. `ma_dh = DH-yyyyMMdd-XXXXXX` theo `Asia/Ho_Chi_Minh`; trùng thì thử lại tối đa 5 lần.
   Lỗi ràng buộc CSDL (CHECK/unique/FK/trigger) được dịch sang lỗi API, không lộ nội dung CSDL.

**Mã lỗi chính:** `INSUFFICIENT_CASH` (400), `INVALID_TOTAL` (400), `INSUFFICIENT_STOCK` (409),
`PRODUCT_NOT_SELLABLE` (400), `CATEGORY_HIDDEN` (400), `POINTS_REQUIRE_CUSTOMER` (400),
`INSUFFICIENT_POINTS` (400), `POINTS_EXCEED_REMAINING` (400), `CUSTOMER_LOCKED` (400),
`VOUCHER_NOT_FOUND` / `VOUCHER_INACTIVE` / `VOUCHER_NOT_STARTED` / `VOUCHER_EXPIRED` /
`VOUCHER_OUT_OF_STOCK` / `VOUCHER_WRONG_CHANNEL` / `VOUCHER_MIN_ORDER` /
`VOUCHER_PER_CUSTOMER_LIMIT` / `VOUCHER_INVALID_PERCENT` (400), `IDEMPOTENCY_CONFLICT` (409),
`CONSTRAINT_VIOLATION` / `INVALID_ORDER_AMOUNT` / `INVALID_PAYMENT_AMOUNT` / `INVALID_POINTS`
/ `INVALID_STOCK_LEDGER` / `INVALID_REFERENCE` (400/409 theo loại ràng buộc).

**Ràng buộc mã voucher:** migration `20261124000000_voucher_ma_voucher_uppercase` thêm CHECK
`Voucher_ma_voucher_upper_check` (`ma_voucher = upper(ma_voucher)`), nên mã lưu trong CSDL luôn
chữ hoa. `validateVoucher` cũng chuẩn hóa `upper()`, vì vậy khách gửi `sale10` vẫn khớp `SALE10`.
Seed có 2 voucher mẫu để demo: `SALE10` (giảm 10%, tối đa 50.000đ, mọi kênh) và `GIAM50K`
(giảm 50.000đ, đơn từ 300.000đ, riêng POS).

**Idempotency:** cùng khóa + cùng nội dung → `200` đơn cũ; cùng khóa + khác nội dung → `409`;
hai yêu cầu đồng thời cùng khóa → bắt `P2002` ngay khi tạo `ThanhToan`, chỉ một đơn được tạo,
yêu cầu thua trả `200` với đơn đã lưu. Khi replay, `tienKhachDua` lấy theo request hiện tại và
`tienThua` tính lại trên `tongTien` đã lưu (vẫn áp `tienKhachDua >= tongTien`).

#### `GET /api/pos/don-hang/:id` — xem / in lại hóa đơn

`200` hóa đơn đã lưu (cùng cấu trúc phản hồi chốt đơn). Thu ngân chỉ xem được đơn mình thu;
`ADMIN` xem được mọi đơn. Đơn không tồn tại hoặc không phải đơn POS → `404`. Vì `tienKhachDua`
không được lưu trong CSDL, `tienKhachDua` và `tienThua` trả `null` khi xem lại.

#### `GET /api/pos/don-hang?page=&pageSize=&trangThai=&maDh=&tuNgay=&denNgay=` — danh sách đơn POS

`200 { data: [...], pagination: { page, pageSize, total, totalPages } }`. Mỗi dòng gồm
`id`, `maDh`, `trangThai`, `tongTien`, `diemSuDung`, `diemCong`, `khachHang`, `nhanVien`,
`soDong`, `ngayTao`, `ngayThanhToan`. Thu ngân chỉ thấy đơn mình thu; `ADMIN` thấy mọi đơn.
`pageSize` tối đa 60. Không có endpoint sửa/xóa đơn (`PATCH`/`DELETE` → `404`).

### 3.11. Quản lý tài khoản & phân quyền (UC16)

Chỉ `ADMIN`; middleware `authenticate` + `requireRole('ADMIN')`. Không trả `passwordHash` ở bất kỳ response nào.

- `GET /api/admin/tai-khoan?page=&pageSize=&q=` → `200 { data, pagination }`.
  Dòng gồm `id`, `username`, `vaiTro`, `trangThai`, `hoTen`, `email`, `sdt`, `maNv`, `ngayTao`.
- `POST /api/admin/tai-khoan` — body `{ username, hoTen, email, vaiTro }` với `vaiTro` chỉ
  `ADMIN | THU_NGAN | NHAN_VIEN_KHO` (không tạo role `NHAN_VIEN`, không cho gán `KHACH_HANG`).
  Trùng username/email → `409`; email sai → `400`. Trả `201 { taiKhoan, matKhauTam }`.
- `PATCH /api/admin/tai-khoan/:id` — body gồm một hoặc nhiều trường `{ hoTen, email, vaiTro }`; trùng email → `409`.
  Đổi vai trò có hiệu lực từ lần đăng nhập tiếp theo (token cũ mang role cũ bị từ chối).
- `POST /api/admin/tai-khoan/:id/khoa` / `/mo-khoa` → `200` tài khoản cập nhật;
  có hộp thoại xác nhận ở giao diện. Tài khoản `BI_KHOA` đăng nhập bị từ chối `403 ACCOUNT_LOCKED`.
- `POST /api/admin/tai-khoan/:id/reset-mat-khau` → `200 { maDh, matKhauTam }`; mật khẩu cũ hết hạn.

**Mật khẩu tạm:** hệ thống tạo chuỗi ngẫu nhiên, hash bằng bcrypt trước khi lưu; giá trị gốc chỉ trả
**một lần** trong response của `create`/`reset-mat-khau` để ADMIN bàn giao ngoài hệ thống.
Không ghi log, không gửi email, không lưu plain text.

**Bảo vệ Admin cuối cùng:** trong transaction, các tài khoản `ADMIN` đang `HOAT_DONG` được khóa
(`SELECT ... FOR UPDATE`) trước khi đếm. Khóa hoặc hạ quyền làm không còn ADMIN hoạt động → `409`.

### 3.12. Báo cáo doanh thu (UC17)

`GET /api/admin/bao-cao/doanh-thu?tuNgay=&denNgay=&kenhBan=&danhMucId=&nhomTheo=` — chỉ `ADMIN`.

| Tham số | Bắt buộc | Giá trị |
|---|---|---|
| `tuNgay`, `denNgay` | có | ISO có offset; `tuNgay <= denNgay`; khoảng tối đa 366 ngày |
| `kenhBan` | không | `ALL` (mặc định) / `POS` / `ONLINE` |
| `danhMucId` | không | lấy danh mục đó **và toàn bộ danh mục con** |
| `nhomTheo` | không | `DAY` (mặc định) / `WEEK` / `MONTH` (theo UTC+7) |

Response gồm `summary` (`tongDoanhThu`, `tongSoDonHang`, `doanhThuPos`, `doanhThuOnline`, `coDuLieuOnline`),
`timeSeries[]` (`thoiGian`, doanh thu POS/Online, `soDonHang`), `channels[]`, `categories[]`
(`tenDanhMuc`, `soSanPham`, `soLuongBan`, `doanhThu`, `tyTrong`) và `filters` echo lại.

**Nguyên tắc số liệu:** doanh thu lấy từ `DonHang.tongTien` (đã trừ voucher/điểm, cộng phí vận chuyển),
không nhân số đơn với giá bán. Chỉ tính đơn `DA_THANH_TOAN` có `ThanhToan.trangThai = THANH_CONG`;
đơn `DA_HUY`, `CHO_HOAN_TIEN`, `DA_HOAN_TIEN` bị loại. Mốc thời gian là `ngayThanhToan` (fallback `ngayTao`).
Khi lọc danh mục, tiền của đơn được phân bổ theo tỷ lệ `ChiTietDonHang.thanhTien / SUM(thanhTien)` của đơn,
không cộng cả đơn vào từng danh mục. Số liệu nhóm theo múi giờ `Asia/Ho_Chi_Minh`.

**Khoảng trống dữ liệu:** schema đã có `DonHang.kenhBan = ONLINE`, nhưng UC12–UC14 (đặt hàng/giỏ hàng/thanh toán online)
chưa được triển khai và CSDL kiểm thử hiện không có đơn ONLINE. API vì thế trả `doanhThuOnline = "0.00"`,
`coDuLieuOnline = false` và `channels` chỉ chứa POS có dữ liệu — **không tạo doanh thu Online giả**.

### 3.13. Giỏ hàng online (UC12)

Chỉ `KHACH_HANG` đã đăng nhập (`authenticate` + `requireRole('KHACH_HANG')`). Không token → `401`,
vai trò khác → `403`.

- `GET /api/gio-hang` → `200 { data, tongTien, tongSoLuong }`. Khi chưa có giỏ trả mảng rỗng,
  `tongTien = "0.00"`, `tongSoLuong = 0` và **không tạo row** `GioHang`.
- `POST /api/gio-hang/chi-tiet` — body `{ sanPhamId, soLuong }` (strict; `soLuong` nguyên dương, tối đa 9999).
  Cộng dồn nếu sản phẩm đã có; kiểm tra tổng số lượng sau cộng dồn không vượt tồn → `409 INSUFFICIENT_STOCK`
  kèm `error.details.soLuongTon` và `soLuongYeuCau`.
- `PATCH /api/gio-hang/chi-tiet/:sanPhamId` — body `{ soLuong }`; `DELETE` cùng path xóa một dòng.
  `404` nếu không có dòng của chính khách đó.
- `DELETE /api/gio-hang` — xóa toàn bộ dòng, giữ row `GioHang`.

Mỗi dòng trả `sanPhamId`, `maSp`, `tenSp`, `soLuong`, `donGia`, `thanhTien`, `duTon`, `khongConBan`.
`ChiTietGioHang` **không lưu giá**: `donGia` lấy từ `SanPham.giaBan` hiện tại, `thanhTien = donGia × soLuong`,
tiền trả chuỗi 2 chữ số. `duTon = soLuongTon >= soLuong`; `khongConBan = true` nếu SP ngừng bán hoặc
danh mục bị ẩn sau khi đã thêm. Chỉ thêm SP `DANG_BAN` thuộc danh mục `HOAT_DONG`.

**Tạo giỏ đồng thời:** `INSERT ... ON CONFLICT ("khach_hang_id") DO NOTHING` rồi
`SELECT ... FOR UPDATE` dòng `GioHang` trong transaction; upsert theo khóa ghép
`(gio_hang_id, san_pham_id)` → hai request cùng lúc vẫn chỉ một dòng, không lỗi 500.

**Hồ sơ khách:** nếu tài khoản `KHACH_HANG` không có bản ghi `KhachHang` (`tai_khoan_id`), API trả
`404 KHACH_HANG_PROFILE_NOT_FOUND` thay vì lỗi CSDL.

### 3.14. Đặt trước (UC13)

Không thu tiền, **không tạo `ThanhToan`, không trừ tồn, không cộng điểm**. Dùng bảng `DonDatTruoc` có sẵn; không đổi schema.

- `GET /api/dat-truoc?page=&pageSize=&trangThai=` — khách chỉ thấy đơn của mình; `NHAN_VIEN_KHO`/`ADMIN` thấy mọi đơn.
- `POST /api/dat-truoc` — body strict `{ sanPhamId, soLuong, tenNguoiNhan, sdtNguoiNhan, diaChi, ghiChu? }`.
  `soLuong` nguyên dương ≤ 9999; chỉ đặt trước được SP `DANG_BAN`, danh mục `HOAT_DONG` **và `soLuongTon = 0`**; nếu không → `400 SAN_PHAM_KHONG_HO_TRO_DAT_TRUOC`.
- `PATCH /api/dat-truoc/:id/huy` — chỉ khách **chủ đơn**, chỉ khi `CHO_HANG`; `404` nếu không phải đơn của mình.
- `PATCH /api/dat-truoc/:id/co-hang` — chỉ `NHAN_VIEN_KHO`/`ADMIN`; yêu cầu tồn hiện tại `> 0`,
  nếu không → `409 HANG_CHUA_VE_KHO`; chuyển `DA_CO_HANG` và ghi `ngayBaoCoHang = now()`.
- Chuyển trạng thái dùng transaction + `SELECT ... FOR UPDATE` dòng `DonDatTruoc` (và dòng `SanPham`
  khi báo có hàng). Trạng thái không còn `CHO_HANG` → `409 DON_DAT_TRUOC_KHONG_THE_CHUYEN`.
  `DA_HUY` và `DA_CHUYEN_DON` là trạng thái kết thúc.

`maDdt` tự sinh `DDT-yyyyMMdd-XXXXXX` theo `Asia/Ho_Chi_Minh`, thử lại nếu trùng (có giới hạn).
Response trả `maDdt`, SP (`maSp`, `tenSp`), số lượng, thông tin nhận, trạng thái, `ngayTao`, `ngayBaoCoHang`, `ghiChu`.

**Chưa triển khai:** chuyển đơn đặt trước thành `DonHang` thật (ghi `donHangId`, đổi `DA_CHUYEN_DON`)
sẽ làm cùng **UC14** nếu kịp. Hiện `DA_CHUYEN_DON` chỉ là trạng thái kết thúc trong enum.

### 3.15. Đơn hàng online — đặt hàng từ giỏ (UC14, bước 1)

Chỉ `KHACH_HANG` đã đăng nhập (`authenticate` + `requireRole('KHACH_HANG')`). Không token → `401`,
vai trò khác → `403`. Các endpoint đọc/hủy **chỉ trả đơn của chính khách đó**; không phải chủ đơn → `404`.

- `POST /api/don-hang/dat-hang` → `201`. Body strict chỉ gồm
  `{ tenNguoiNhan, sdtNguoiNhan, diaChiGiaoHang, ghiChu? }` — đúng CHECK kênh `ONLINE` của CSDL.
  **Không nhận `maVoucher`, không nhận `diemSuDung` và không nhận bất kỳ trường tiền nào**
  (`tienHang`, `tongTien`, `phiVanChuyen`… đều bị từ chối `400 VALIDATION_ERROR`).
- `GET /api/don-hang?page=&pageSize=` → `200 { data, pagination }`, mới nhất trước.
- `GET /api/don-hang/:id` → `200` chi tiết đơn của chính khách.
- `PATCH /api/don-hang/:id/huy` → `200`; chỉ khi đơn còn `CHO_THANH_TOAN`, lần sau → `409`.

**Chốt tiền ở server:** đọc giỏ đã khóa (`SELECT ... FOR UPDATE`), khóa sản phẩm theo `id` tăng dần,
lấy `gia_ban` **hiện tại** (không tin giá cũ hiển thị ở giỏ), `thanhTien = donGia × soLuong`,
`phiVanChuyen = ONLINE_CONFIG.phiVanChuyen` (env `ONLINE_PHI_VAN_CHUYEN`, mặc định `30.000đ`),
`tongTien = tienHang + phiVanChuyen`. Dùng Decimal, trả chuỗi 2 chữ số như POS.

- **Không áp voucher online ở UC14:** `tienGiamVoucher = 0` và không ghi `VoucherLuotDung`.
- **Không dùng điểm:** `diemSuDung = 0`, `tienGiamDiem = 0`.
- **Điểm được cộng sau khi thu tiền thành công**, theo quy tắc POS `1 điểm / 10.000đ` trên `tongTien`
  (làm tròn xuống), ghi `LichSuDiem` trong cùng transaction xác minh thanh toán. Giá trị `diemCong`
  được chốt sẵn trên đơn lúc đặt hàng nhưng **chưa** cộng vào `KhachHang.diem_tich_luy`.

Đơn tạo ra có `kenhBan = ONLINE`, `trangThai = CHO_THANH_TOAN`, `nhanVienId = null`, kèm một bản ghi
`ThanhToan(phuongThuc = VNPAY, trangThai = CHO_XU_LY, soTien = tongTien, maGiaoDich = vnp_TxnRef)`.
`maDh` dạng `DH-yyyyMMdd-XXXXXX` (múi giờ `Asia/Ho_Chi_Minh`); `maGiaoDich` chỉ chữ/số, tối đa 34 ký tự.

**Chưa trừ tồn lúc đặt hàng** (đúng spec: chỉ trừ sau khi máy chủ xác minh thanh toán). Tuy đã kiểm tra
tồn và trạng thái bán ngay từ đầu: thiếu tồn → `409 INSUFFICIENT_STOCK` (kèm `soLuongTon`,
`soLuongYeuCau`), SP ngừng bán hoặc danh mục ẩn → `400 PRODUCT_NOT_SELLABLE`, giỏ rỗng → `400
GIO_HANG_RONG`. Giỏ **giữ nguyên** cho đến khi thanh toán thành công mới bị làm trống.

**Hết hạn (lazy, không có cron):** `xuatHetHan()` được gọi khi truy cập danh sách/chi tiết/hủy (và sẽ
được gọi cả khi tạo URL/kết quả thanh toán ở bước sau). Đơn `ONLINE` còn `CHO_THANH_TOAN` quá
`ONLINE_PAYMENT_TIMEOUT_MINUTES` (mặc định 15 phút) chuyển `DA_HUY`; không đổi tồn, không cộng/trừ
điểm. So sánh thời gian chuẩn về UTC vì Prisma lưu `ngay_tao` dạng timestamp UTC.

### 3.16. Thanh toán VNPay sandbox (UC14, bước 2)

**Nguyên tắc:** chỉ IPN mới được xác nhận thanh toán. Return URL **chỉ xác minh chữ ký rồi redirect**,
không update DB, không trừ tồn, không cộng điểm, không xóa giỏ. Không nhận tiền/trạng thái/txnRef từ client.

- `POST /api/thanh-toan/vnpay/url` — `authenticate` + `KHACH_HANG`. Body strict `{ donHangId }`.
  Trả `200 { paymentUrl, donHangId, maGiaoDich, soTien, thoiGianHetHan, dangChoXacNhan, thongBao }`.
  Lần đầu dùng `ThanhToan` đã tạo lúc đặt hàng; sau lần thất bại cuối cùng (`THAT_BAI`) mới tạo attempt
  mới với `maGiaoDich` mới. Còn `CHO_XU_LY` thì **dùng lại chính mã giao dịch đó**, trả
  `dangChoXacNhan = true` kèm thông báo "đang chờ VNPAY xác nhận" — không mở lần thanh toán mới
  để tránh khách bị trừ tiền hai lần. Giao dịch đã `THANH_CONG` → `409`.
  Đơn không còn `CHO_THANH_TOAN` → `409`; không phải chủ đơn → `404`.
  `vnp_Amount = tongTien × 100`, phải là số nguyên VND dương (tối đa 12 chữ số); có phần lẻ → `400`,
  **không làm tròn**. Tham số: `2.1.0`, `pay`, `VND`, `vn`, `other`, `vnp_TxnRef = maGiaoDich`,
  `vnp_ReturnUrl` trỏ về backend, `vnp_CreateDate`/`vnp_ExpireDate` = `yyyyMMddHHmmss` GMT+7,
  `vnp_IpAddr` lấy `req.ip` khi bật trust proxy có giới hạn, nếu không lấy địa chỉ socket.
- `GET /api/thanh-toan/vnpay/return` — public. Xác minh chữ ký rồi `302` về
  `FRONTEND_URL/thanh-toan/ket-qua?donHangId=<uuid>`; sai chữ ký/sai dữ liệu → `?loi=...`.
  **Không có cờ thành công do Return quyết định**; frontend đọc trạng thái thật qua `GET /api/don-hang/:id`.
- `GET /api/thanh-toan/vnpay/ipn` — public, **GET theo tài liệu VNPay** (không có POST). Luôn trả
  `200 { RspCode, Message }`: `00` thành công/đã xử lý, `01` không tìm thấy giao dịch,
  `02` đã xác nhận trước đó, `04` sai số tiền, `97` sai chữ ký, `99` lỗi khác.

**Thứ tự xử lý IPN:** xác minh chữ ký → tìm theo `vnp_TxnRef` → đối chiếu `vnp_TmnCode`, `vnp_CurrCode`
(nếu VNPay gửi; sai giá trị → `99`), `vnp_Amount` với `ThanhToan.soTien × 100`
(kể cả khi đã xác nhận, amount sai vẫn trả `04`)
→ khóa `DonHang` rồi `ThanhToan` → kiểm tra trạng thái → cập nhật trong transaction.
Dùng HMAC-SHA512, sort key tăng dần, bỏ `vnp_SecureHash`/`vnp_SecureHashType` và giá trị rỗng,
encode theo `urlencode` của code mẫu VNPay, so sánh bằng `timingSafeEqual`.

**Hai mã không đánh tráo:** `vnp_ResponseCode` là mã kết quả nghiệp vụ (`00` thành công, `07` đã trừ
tiền nhưng nghi ngờ, `09/10/11/12/13/24/51/65/75/79/99` là mã lỗi cuối đã xác minh);
`vnp_TransactionStatus` là trạng thái giao dịch theo bảng VNPay 2.1.0: `00` thành công, `01` chưa
hoàn tất, `02` giao dịch bị lỗi, `04` giao dịch đảo (đã trừ tiền), `05` đang xử lý hoàn tiền,
`06` đã gửi yêu cầu hoàn tiền sang ngân hàng, `07` nghi ngờ gian lận, `09` hoàn trả bị từ chối.

**Phân loại bắt buộc theo CẶP `ResponseCode + TransactionStatus`** (không quyết định thất bại chỉ
dựa trên `ResponseCode`):

| Cặp mã | Nhánh | Hành động |
|---|---|---|
| `00 + 00` | A Thành công | `ThanhToan THANH_CONG`, `DonHang DA_THANH_TOAN`, trừ tồn + `LichSuTonKho`, cộng điểm + `LichSuDiem`, xóa giỏ đúng khách |
| `07 + 00` | B Nghi ngờ | `ThanhToan THANH_CONG`, `DonHang CHO_HOAN_TIEN`; **không** trừ tồn/cộng điểm/xóa giỏ, **không** retry; cần đối soát/hoàn tiền thủ công |
| `02` + một trong `09,10,11,12,13,24,51,65,75,79,99` | C Thất bại cuối | `ThanhToan THAT_BAI`, đơn giữ `CHO_THANH_TOAN` nếu còn hạn; cho retry với `maGiaoDich` mới |
| Mọi tổ hợp còn lại, gồm `TransactionStatus = 01/04/05/06/07/09`, status lạ, `24 + 00`, `00 + 02`, `00 + 04/05/06/07/09`, `07 + 04/05/06` | D Chờ/đối soát | Giữ nguyên `CHO_XU_LY`; **không** `THAT_BAI`, không hiệu ứng tiền/tồn/điểm/giỏ, **không** mở attempt mới; ghi log đối soát an toàn |

Ví dụ `24 + 04/05/06/07/09` là D chứ không phải C: dù `ResponseCode = 24` thuộc bảng lỗi, tiền có thể
đã bị trừ hoặc đang hoàn tiền. **Không phải mọi `ResponseCode` thất bại đều được retry** — chỉ nhánh C
mới mở attempt mới. Tổ hợp chưa có căn cứ xác định kết quả luôn xử lý bảo thủ theo nhánh D.

**Retry/idempotent:** `POST /url` chỉ tạo `ThanhToan` mới sau một `THAT_BAI` cuối cùng (nhánh C);
hai request đồng thời dùng chung một attempt đang chờ nhờ khóa `DonHang → ThanhToan`. Callback của
`TxnRef` cũ (`THAT_BAI`/`THANH_CONG`) trả `02` và không đổi trạng thái của attempt mới. IPN lặp trả
`02` sau lần xác nhận đầu, không chạy lại trừ tồn/cộng điểm/xóa giỏ. Đơn hủy/hết hạn mà VNPay báo thu
tiền chuyển `CHO_HOAN_TIEN`, không tự `DA_HOAN_TIEN`, không gọi API hoàn tiền thật.

**Log đối soát an toàn:** nhánh D chỉ ghi `console.warn('[VNPAY][DOI_SOAT] ' + JSON.stringify({ maGiaoDich,
vnp_ResponseCode, vnp_TransactionStatus }))`; tuyệt đối không ghi secret, chữ ký (`vnp_SecureHash`) hay
toàn bộ callback thô.

Thành công: `ThanhToan THANH_CONG` + `maPhanHoi = vnp_ResponseCode`, `DonHang DA_THANH_TOAN` +
`ngayThanhToan`, trừ tồn bằng `UPDATE ... WHERE so_luong_ton >= n`, 1 dòng `LichSuTonKho(BAN_HANG)`/SP
(khóa SP theo `id` tăng dần), `KhachHang.diemTichLuy += diemCong` + 1 dòng `LichSuDiem(CONG)`
(bỏ qua nếu khách `BI_KHOA`), xóa `ChiTietGioHang` của chính khách. Đơn hủy/hết hạn mà thu tiền hợp lệ
→ `CHO_HOAN_TIEN`, không hiệu ứng. Thiếu tồn sau khi thu tiền → rollback rồi transaction riêng ghi
`THANH_CONG` + `CHO_HOAN_TIEN`. Không gọi API hoàn tiền VNPay, không tự `DA_HOAN_TIEN`.
Không lưu `vnp_TransactionNo`; `maPhanHoi` chỉ lưu mã phản hồi. Không đổi schema/migration.

## 4. Endpoint theo thiết kế 3.10 — chưa cài đặt

| Module | Endpoint | Quyền theo ma trận |
|---|---|---|
| Auth | `GET /api/v1/users/me` | Any Role |
| Auth | `GET /api/v1/users` | `ADMIN` (UC16) |
| Product | ~~`GET /api/v1/products`, `GET /api/v1/products/:id`~~ | Đã cài tại `/api/san-pham` (UC11) |
| Product | ~~`POST /api/v1/products`, `PUT /api/v1/products/:id`~~ | Đã cài tại `/api/admin/san-pham` (UC15) |
| Sales | ~~`POST /api/v1/orders/pos`~~ | Đã cài tại `/api/pos/chot-don` (UC05) |
| Sales | ~~`GET /api/v1/orders/:id`~~ | Đã cài tại `/api/pos/don-hang/:id` (xem/in lại hóa đơn) |
| Sales | `POST /api/v1/orders/online` | `KHACH_HANG` (UC12/14) |
| Sales | `POST /api/v1/payment/vnpay` | `KHACH_HANG` (UC14) |
| Sales | `POST /api/v1/payment/callback` | Public (server-to-server) |
| Inventory | `GET /api/v1/inventory` | `NHAN_VIEN_KHO`, `ADMIN`, `THU_NGAN` |
| Inventory | `POST /api/v1/inventory/imports` | Đã cài tại `/api/nhap-kho` (UC06/07) |
| Inventory | `POST /api/v1/inventory/checks` | Đã cài tại `/api/kiem-ke` (UC08) |
| Inventory | `PUT /api/v1/inventory/checks/:id` | Đã cài tại `/api/kiem-ke/:id/duyet` và `/tu-choi` (UC09) |
| Report | `GET /api/v1/reports/revenue` | `ADMIN` (UC17) |

> Phần này là căn cứ để gắn `requireRole` khi cài đặt từng API thật.
