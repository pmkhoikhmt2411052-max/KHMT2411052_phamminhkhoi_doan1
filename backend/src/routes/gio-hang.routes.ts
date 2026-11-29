import { Router } from 'express'
import { gioHangController } from '../controllers/gio-hang.controller'
import { ROLE } from '../constants/roles'
import { authenticate } from '../middlewares/authenticate.middleware'
import { requireRole } from '../middlewares/require-role.middleware'

/** UC12 — giỏ hàng online; chỉ KHACH_HANG đã đăng nhập. */
export const gioHangRouter = Router()

gioHangRouter.use(authenticate, requireRole(ROLE.KHACH_HANG))

gioHangRouter.get('/', gioHangController.layGio)
gioHangRouter.post('/chi-tiet', gioHangController.them)
gioHangRouter.patch('/chi-tiet/:sanPhamId', gioHangController.capNhat)
gioHangRouter.delete('/chi-tiet/:sanPhamId', gioHangController.xoa)
gioHangRouter.delete('/', gioHangController.lamTrong)
