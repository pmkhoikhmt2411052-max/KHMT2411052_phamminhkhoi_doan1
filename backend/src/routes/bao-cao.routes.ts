import { Router } from 'express'
import { baoCaoController } from '../controllers/bao-cao.controller'
import { ROLE } from '../constants/roles'
import { authenticate } from '../middlewares/authenticate.middleware'
import { requireRole } from '../middlewares/require-role.middleware'

/** UC17 — báo cáo doanh thu; chỉ ADMIN, số liệu lấy từ đơn hàng thực tế. */
export const baoCaoRouter = Router()

baoCaoRouter.use(authenticate, requireRole(ROLE.ADMIN))

baoCaoRouter.get('/doanh-thu', baoCaoController.doanhThu)
