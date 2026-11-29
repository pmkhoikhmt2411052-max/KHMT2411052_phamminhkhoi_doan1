import { Router } from 'express'
import { datTruocController } from '../controllers/dat-truoc.controller'
import { ROLE } from '../constants/roles'
import { authenticate } from '../middlewares/authenticate.middleware'
import { requireRole } from '../middlewares/require-role.middleware'

/** UC13 — đặt trước: khách tạo/xem/hủy đơn mình; kho & admin xem mọi đơn, báo đã có hàng. */
export const datTruocRouter = Router()

datTruocRouter.use(authenticate)

datTruocRouter.get(
  '/',
  requireRole(ROLE.KHACH_HANG, ROLE.NHAN_VIEN_KHO, ROLE.ADMIN),
  datTruocController.danhSach,
)
datTruocRouter.post('/', requireRole(ROLE.KHACH_HANG), datTruocController.tao)
datTruocRouter.patch('/:id/huy', requireRole(ROLE.KHACH_HANG), datTruocController.huy)
datTruocRouter.patch(
  '/:id/co-hang',
  requireRole(ROLE.NHAN_VIEN_KHO, ROLE.ADMIN),
  datTruocController.coHang,
)
