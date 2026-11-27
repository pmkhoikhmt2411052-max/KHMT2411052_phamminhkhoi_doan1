import { Router } from 'express'
import { adminTaiKhoanController } from '../controllers/admin-tai-khoan.controller'
import { ROLE } from '../constants/roles'
import { authenticate } from '../middlewares/authenticate.middleware'
import { requireRole } from '../middlewares/require-role.middleware'

/** UC16 — quản lý tài khoản nhân viên; chỉ ADMIN, không cho tự nâng quyền. */
export const adminTaiKhoanRouter = Router()

adminTaiKhoanRouter.use(authenticate, requireRole(ROLE.ADMIN))

adminTaiKhoanRouter.get('/', adminTaiKhoanController.danhSach)
adminTaiKhoanRouter.post('/', adminTaiKhoanController.tao)
adminTaiKhoanRouter.patch('/:id', adminTaiKhoanController.sua)
adminTaiKhoanRouter.post('/:id/khoa', adminTaiKhoanController.khoa)
adminTaiKhoanRouter.post('/:id/mo-khoa', adminTaiKhoanController.moKhoa)
adminTaiKhoanRouter.post('/:id/reset-mat-khau', adminTaiKhoanController.resetMatKhau)
