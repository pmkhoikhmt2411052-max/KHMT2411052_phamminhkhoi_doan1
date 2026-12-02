import express from 'express'
import { env } from './config/env'
import { errorHandler } from './middlewares/error-handler.middleware'
import { notFoundHandler } from './middlewares/not-found.middleware'
import { adminDanhMucRouter } from './routes/admin-danh-muc.routes'
import { adminNhaCungCapRouter } from './routes/admin-nha-cung-cap.routes'
import { adminSanPhamRouter } from './routes/admin-san-pham.routes'
import { adminTaiKhoanRouter } from './routes/admin-tai-khoan.routes'
import { baoCaoRouter } from './routes/bao-cao.routes'
import { gioHangRouter } from './routes/gio-hang.routes'
import { donHangRouter } from './routes/don-hang.routes'
import { thanhToanRouter } from './routes/thanh-toan.routes'
import { datTruocRouter } from './routes/dat-truoc.routes'
import { authRouter } from './routes/auth.routes'
import { danhMucRouter } from './routes/danh-muc.routes'
import { sanPhamRouter } from './routes/san-pham.routes'
import { healthRouter } from './routes/health.routes'
import { adminKiemKeRouter } from './routes/admin-kiem-ke.routes'
import { kiemKeRouter } from './routes/kiem-ke.routes'
import { nhapKhoRouter } from './routes/nhap-kho.routes'
import { posRouter } from './routes/pos.routes'
import { thuNghiemRouter } from './routes/thu-nghiem.routes'

export function createApp() {
  const app = express()

  // Render đứng sau proxy: tin một lớp X-Forwarded-For để rate-limit/VNPay lấy đúng IP.
  if (env.NODE_ENV === 'production') app.set('trust proxy', 1)

  app.disable('x-powered-by')
  app.use(express.json())

  app.use('/api', healthRouter)
  app.use('/api/auth', authRouter)
  // UC11 — công khai.
  app.use('/api/san-pham', sanPhamRouter)
  app.use('/api/danh-muc', danhMucRouter)
  // UC12 — giỏ hàng online, chỉ KHACH_HANG.
  app.use('/api/gio-hang', gioHangRouter)
  // UC14 — đặt hàng online từ giỏ; trừ tồn chỉ sau khi xác minh thanh toán.
  app.use('/api/don-hang', donHangRouter)
  // UC14 bước 2 — VNPay sandbox: URL (KHACH_HANG), Return/IPN (public, GET).
  app.use('/api/thanh-toan', thanhToanRouter)
  // UC13 — đặt trước, không thu tiền/không trừ tồn.
  app.use('/api/dat-truoc', datTruocRouter)
  // UC15/UC16 — quản trị, chỉ ADMIN.
  app.use('/api/admin/danh-muc', adminDanhMucRouter)
  app.use('/api/admin/san-pham', adminSanPhamRouter)
  app.use('/api/admin/nha-cung-cap', adminNhaCungCapRouter)
  app.use('/api/admin/tai-khoan', adminTaiKhoanRouter)
  // UC17 — báo cáo doanh thu, chỉ ADMIN.
  app.use('/api/admin/bao-cao', baoCaoRouter)
  // UC06/UC07 — nhập kho.
  app.use('/api/nhap-kho', nhapKhoRouter)
  // UC08 — kiểm kê.
  app.use('/api/kiem-ke', kiemKeRouter)
  app.use('/api/kiem-ke', adminKiemKeRouter)
  // UC02/UC04/UC05 — POS tra cứu, báo giá & chốt đơn.
  app.use('/api/pos', posRouter)
  // ⚠️ Route RBAC tạm, sẽ gỡ khi có API nghiệp vụ thật.
  app.use('/api/thu-nghiem', thuNghiemRouter)

  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}

export const app = createApp()
