import { env } from './env'
import { toDecimal } from '../utils/money'

/** Cấu hình nghiệp vụ UC14 — tất cả tiền do server đọc từ env, không nhận từ client. */
export const ONLINE_CONFIG = {
  phiVanChuyen: toDecimal(env.ONLINE_PHI_VAN_CHUYEN),
  timeoutMinutes: env.ONLINE_PAYMENT_TIMEOUT_MINUTES,
  tmnCode: env.VNPAY_TMN_CODE,
  hashSecret: env.VNPAY_HASH_SECRET,
  returnUrl: env.VNPAY_RETURN_URL,
  frontendUrl: env.FRONTEND_URL,
} as const

export const VNPAY_SANDBOX_URL = 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html'
