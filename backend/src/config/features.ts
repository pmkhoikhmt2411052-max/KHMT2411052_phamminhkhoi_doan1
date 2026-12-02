import { env } from './env'

/**
 * Cờ chức năng email đặt lại mật khẩu.
 * Đọc lại `process.env` để test có thể bật/tắt trong cùng một tiến trình; giá trị đã
 * được validate khi khởi động và dùng làm mặc định.
 */
export function isPasswordResetEmailEnabled(): boolean {
  const override = process.env.PASSWORD_RESET_EMAIL_ENABLED
  if (override === 'false') return false
  if (override === 'true') return true
  return env.PASSWORD_RESET_EMAIL_ENABLED
}
