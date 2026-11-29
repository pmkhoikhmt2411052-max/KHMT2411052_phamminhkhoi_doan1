import { z } from 'zod'

const normalizePhone = (value: string) => value.replace(/[\s().-]/g, '')
const isPhone = (value: string) => /^\+?\d{9,15}$/.test(normalizePhone(value))

export const registerSchema = z
  .object({
    username: z
      .string()
      .trim()
      .min(3, 'Tên đăng nhập phải có ít nhất 3 ký tự')
      .max(50, 'Tên đăng nhập tối đa 50 ký tự')
      .transform((value) => value.toLowerCase()),
    password: z
      .string()
      .min(8, 'Mật khẩu phải có ít nhất 8 ký tự')
      .max(72, 'Mật khẩu tối đa 72 ký tự'),
    xacNhatMatKhau: z.string().optional(),
    hoTen: z.string().trim().min(1, 'Họ tên không được để trống').max(100),
    email: z
      .string()
      .trim()
      .email('Email không hợp lệ')
      .max(255)
      .transform((value) => value.toLowerCase())
      .optional(),
    sdt: z
      .string()
      .trim()
      .refine(isPhone, 'Số điện thoại không hợp lệ')
      .transform(normalizePhone)
      .optional(),
  })
  .refine((data) => Boolean(data.email || data.sdt), {
    message: 'Phải cung cấp ít nhất email hoặc số điện thoại',
    path: ['email'],
  })
  .refine((data) => !data.xacNhatMatKhau || data.xacNhatMatKhau === data.password, {
    message: 'Mật khẩu xác nhận không khớp',
    path: ['xacNhatMatKhau'],
  })

/** Chấp nhận `dinhDanh` hoặc alias `username` / `email` / `sdt`. */
export const loginSchema = z.preprocess(
  (value) => {
    if (typeof value !== 'object' || value === null) return value
    const input = value as Record<string, unknown>
    if (input.dinhDanh) return input
    return { ...input, dinhDanh: input.username ?? input.email ?? input.sdt }
  },
  z.object({
    dinhDanh: z.string().trim().min(1, 'Thiếu định danh đăng nhập'),
    matKhau: z.string().min(1, 'Thiếu mật khẩu'),
  }),
)

export type RegisterInput = z.infer<typeof registerSchema>
export type LoginInput = z.infer<typeof loginSchema>

/** Quên mật khẩu: chỉ nhận email đã chuẩn hóa, không nhận định danh khác. */
export const quenMatKhauSchema = z
  .object({
    email: z
      .string()
      .trim()
      .email('Email không hợp lệ')
      .max(255, 'Email tối đa 255 ký tự')
      .transform((value) => value.toLowerCase()),
  })
  .strict()

/** Đặt lại mật khẩu: cùng chính sách 8–72 ký tự với đăng ký. */
export const datLaiMatKhauSchema = z
  .object({
    token: z.string().trim().min(1, 'Thiếu mã đặt lại mật khẩu').max(512),
    matKhauMoi: z
      .string()
      .min(8, 'Mật khẩu mới phải có ít nhất 8 ký tự')
      .max(72, 'Mật khẩu mới tối đa 72 ký tự'),
    xacNhatMatKhauMoi: z.string().optional(),
  })
  .strict()
  .refine((data) => !data.xacNhatMatKhauMoi || data.xacNhatMatKhauMoi === data.matKhauMoi, {
    message: 'Mật khẩu xác nhận không khớp',
    path: ['xacNhatMatKhauMoi'],
  })

export type QuenMatKhauInput = z.infer<typeof quenMatKhauSchema>
export type DatLaiMatKhauInput = z.infer<typeof datLaiMatKhauSchema>
