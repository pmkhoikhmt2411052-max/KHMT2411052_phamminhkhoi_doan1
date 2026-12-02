import { Router } from 'express'
import { isPasswordResetEmailEnabled } from '../config/features'
import { asyncHandler } from '../utils/async-handler'

export const healthRouter = Router()

healthRouter.get(
  '/health',
  asyncHandler(async (_req, res) => {
    res.status(200).json({
      status: 'ok',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
      // Cờ công khai, không chứa bí mật: frontend dùng để báo chức năng tạm tắt trên demo.
      features: {
        passwordResetEmail: isPasswordResetEmailEnabled(),
      },
    })
  }),
)
