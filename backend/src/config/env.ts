import 'dotenv/config'
import { z } from 'zod'

// Chỉ đọc tên biến và kiểm tra giá trị; không bao giờ in nội dung file .env.
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().max(65535).default(3000),
  DATABASE_URL: z.string().min(1, 'Thiếu DATABASE_URL'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET phải có ít nhất 16 ký tự'),
  JWT_EXPIRES_IN: z.string().min(1, 'Thiếu JWT_EXPIRES_IN').default('1d'),
  // Cấu hình POS/điểm — tập trung một chỗ, không rải rác trong code.
  POS_DIEM_MOI_TIEN: z.coerce.number().int().positive().default(10000),
  POS_GIA_TRI_DIEM: z.coerce.number().int().positive().default(100),
  POS_TIMEZONE: z.string().min(1).default('Asia/Ho_Chi_Minh'),
  // UC14 — phí ship cố định và thời hạn chờ thanh toán online.
  ONLINE_PHI_VAN_CHUYEN: z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/, 'ONLINE_PHI_VAN_CHUYEN phải là số tiền không âm')
    .default('30000'),
  ONLINE_PAYMENT_TIMEOUT_MINUTES: z.coerce.number().int().positive().default(15),
  // VNPay sandbox — để trống thì API tạo URL trả lỗi rõ ràng, không đọc/file .env ở đây.
  VNPAY_TMN_CODE: z.string().default(''),
  VNPAY_HASH_SECRET: z.string().default(''),
  VNPAY_RETURN_URL: z.string().default(''),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  // Dịch vụ gửi thư — mặc định ghi nội dung thư ra console và tệp tạm, không gửi thật.
  MAIL_TRANSPORT: z.enum(['log', 'smtp']).default('log'),
  SMTP_HOST: z.string().min(1).default('localhost'),
  SMTP_PORT: z.coerce.number().int().positive().max(65535).default(587),
  SMTP_USER: z.string().default(''),
  SMTP_PASS: z.string().default(''),
  MAIL_FROM: z.string().min(1).default('BookMark <no-reply@localhost>'),
}).superRefine((data, ctx) => {
  // Chế độ log chỉ để phát triển/test; production phải dùng SMTP thật.
  if (data.NODE_ENV === 'production' && data.MAIL_TRANSPORT === 'log') {
    ctx.addIssue({
      code: 'custom',
      path: ['MAIL_TRANSPORT'],
      message: 'Không cho phép MAIL_TRANSPORT=log trong production; hãy cấu hình SMTP',
    })
  }
})

const parsed = envSchema.safeParse(process.env)

if (!parsed.success) {
  const messages = parsed.error.issues.map((issue) => issue.message).join('; ')
  // Không log giá trị biến môi trường, chỉ log tên/mô tả lỗi.
  throw new Error(`Cấu hình môi trường không hợp lệ: ${messages}`)
}

export const env = parsed.data
