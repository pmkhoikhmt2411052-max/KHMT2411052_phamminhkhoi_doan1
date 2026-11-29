import { Router } from 'express'
import { ROLE } from '../constants/roles'
import { thanhToanController } from '../controllers/thanh-toan.controller'
import { authenticate } from '../middlewares/authenticate.middleware'
import { requireRole } from '../middlewares/require-role.middleware'

/** UC14 bước 2 — thanh toán VNPay. Chỉ URL API cần JWT; callback là public. */
export const thanhToanRouter = Router()

thanhToanRouter.post(
  '/vnpay/url',
  authenticate,
  requireRole(ROLE.KHACH_HANG),
  thanhToanController.taoUrl,
)

// VNPay gọi IPN bằng GET (không triển khai POST), Return cũng là GET.
thanhToanRouter.get('/vnpay/return', thanhToanController.returnUrl)
thanhToanRouter.get('/vnpay/ipn', thanhToanController.ipn)
