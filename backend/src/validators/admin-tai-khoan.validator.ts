import { z } from 'zod'

/** UC16 — chỉ ADMIN; KHACH_HANG không phải vai trò có thể gán cho nhân viên. */
export const STAFF_ROLES = ['ADMIN', 'THU_NGAN', 'NHAN_VIEN_KHO'] as const

export const listTaiKhoanSchema = z
  .object({
    page: z.coerce.number().int().positive().default(1),
    pageSize: z.coerce.number().int().positive().max(60).default(12),
    q: z.string().trim().max(200).optional(),
  })
  .strict()

export const createTaiKhoanSchema = z
  .object({
    username: z
      .string()
      .trim()
      .min(3, 'Tên đăng nhập phải có ít nhất 3 ký tự')
      .max(50)
      .regex(/^[a-zA-Z0-9._-]+$/, 'Tên đăng nhập chỉ gồm chữ, số, dấu chấm, gạch dưới và gạch ngang')
      .transform((value) => value.toLowerCase()),
    hoTen: z.string().trim().min(1, 'Họ tên không được để trống').max(100),
    email: z.string().trim().email('Email không hợp lệ').max(255).transform((value) => value.toLowerCase()),
    vaiTro: z.enum(STAFF_ROLES),
  })
  .strict()

export const updateTaiKhoanSchema = z
  .object({
    hoTen: z.string().trim().min(1).max(100).optional(),
    email: z.string().trim().email('Email không hợp lệ').max(255).transform((value) => value.toLowerCase()).optional(),
    vaiTro: z.enum(STAFF_ROLES).optional(),
  })
  .strict()
  .refine((data) => data.hoTen !== undefined || data.email !== undefined || data.vaiTro !== undefined, {
    message: 'Cần ít nhất một trường để cập nhật',
  })

export const taiKhoanIdSchema = z.object({ id: z.string().uuid('id phải là UUID hợp lệ') })

export type ListTaiKhoanInput = z.infer<typeof listTaiKhoanSchema>
export type CreateTaiKhoanInput = z.infer<typeof createTaiKhoanSchema>
export type UpdateTaiKhoanInput = z.infer<typeof updateTaiKhoanSchema>
