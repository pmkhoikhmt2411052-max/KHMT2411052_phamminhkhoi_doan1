import { Router } from 'express'
import { adminNhaCungCapController } from '../controllers/admin-nha-cung-cap.controller'
import { ROLE } from '../constants/roles'
import { authenticate } from '../middlewares/authenticate.middleware'
import { requireRole } from '../middlewares/require-role.middleware'

/** UC15 — ADMIN và NHAN_VIEN_KHO (dùng cho ô chọn NCC khi lập phiếu nhập). */
export const adminNhaCungCapRouter = Router()

adminNhaCungCapRouter.use(authenticate, requireRole(ROLE.ADMIN, ROLE.NHAN_VIEN_KHO))

adminNhaCungCapRouter.get('/', adminNhaCungCapController.danhSach)
