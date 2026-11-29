import { Router } from 'express'
import { ROLE } from '../constants/roles'
import { donHangController } from '../controllers/don-hang.controller'
import { authenticate } from '../middlewares/authenticate.middleware'
import { requireRole } from '../middlewares/require-role.middleware'

/** UC14 (bước 1) — đơn hàng online; chỉ KHACH_HANG đã đăng nhập. */
export const donHangRouter = Router()

donHangRouter.use(authenticate, requireRole(ROLE.KHACH_HANG))

donHangRouter.post('/dat-hang', donHangController.datHang)
donHangRouter.get('/', donHangController.danhSachCuaToi)
donHangRouter.get('/:id', donHangController.chiTiet)
donHangRouter.patch('/:id/huy', donHangController.huy)
