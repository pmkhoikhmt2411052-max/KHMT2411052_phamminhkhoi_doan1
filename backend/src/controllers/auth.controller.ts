import { passwordResetService } from '../services/password-reset.service'
import { authService } from '../services/auth.service'
import {
  datLaiMatKhauSchema,
  loginSchema,
  quenMatKhauSchema,
  registerSchema,
} from '../validators/auth.validator'
import { asyncHandler } from '../utils/async-handler'

function requestIp(req: { ip?: string; socket: { remoteAddress?: string } }): string | undefined {
  return req.ip ?? req.socket.remoteAddress
}

export const authController = {
  dangKy: asyncHandler(async (req, res) => {
    const input = registerSchema.parse(req.body)
    const result = await authService.register(input)
    res.status(201).json(result)
  }),

  dangNhap: asyncHandler(async (req, res) => {
    const input = loginSchema.parse(req.body)
    const result = await authService.login(input)
    res.status(200).json(result)
  }),

  toi: asyncHandler(async (req, res) => {
    const result = await authService.getMe(req.authUser!.id)
    res.status(200).json(result)
  }),

  quenMatKhau: asyncHandler(async (req, res) => {
    const input = quenMatKhauSchema.parse(req.body)
    const result = await passwordResetService.requestPasswordReset({
      email: input.email,
      ip: requestIp(req),
    })
    res.status(200).json(result)
  }),

  datLaiMatKhau: asyncHandler(async (req, res) => {
    const input = datLaiMatKhauSchema.parse(req.body)
    const result = await passwordResetService.resetPassword({
      token: input.token,
      matKhauMoi: input.matKhauMoi,
      ...(input.xacNhatMatKhauMoi ? { xacNhatMatKhauMoi: input.xacNhatMatKhauMoi } : {}),
      ip: requestIp(req),
    })
    res.status(200).json(result)
  }),
}
