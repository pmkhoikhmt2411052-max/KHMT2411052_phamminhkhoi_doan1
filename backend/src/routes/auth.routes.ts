import { Router } from 'express'
import { authController } from '../controllers/auth.controller'
import { authenticate } from '../middlewares/authenticate.middleware'

export const authRouter = Router()

authRouter.post('/dang-ky', authController.dangKy)
authRouter.post('/dang-nhap', authController.dangNhap)
// Quên/đặt lại mật khẩu — public, không tiết lộ email có tồn tại hay không.
authRouter.post('/quen-mat-khau', authController.quenMatKhau)
authRouter.post('/dat-lai-mat-khau', authController.datLaiMatKhau)
authRouter.get('/toi', authenticate, authController.toi)
