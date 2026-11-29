import { z } from 'zod'

const normalizePhone = (value: string) => value.replace(/[\s().-]/g, '')

/** Thông tin người nhận — bắt buộc theo CHECK kênh ONLINE; không nhận tiền/voucher/điểm từ client. */
export const datHangSchema = z
  .object({
    tenNguoiNhan: z.string().trim().min(1, 'Nhập tên người nhận').max(100),
    sdtNguoiNhan: z
      .string()
      .trim()
      .refine((value) => /^\+?\d{9,15}$/.test(normalizePhone(value)), 'Số điện thoại nhận hàng không hợp lệ')
      .transform(normalizePhone),
    diaChiGiaoHang: z.string().trim().min(1, 'Nhập địa chỉ nhận hàng').max(255),
    ghiChu: z.string().trim().max(1000).optional(),
  })
  .strict()

export const listDonHangOnlineSchema = z
  .object({
    page: z.coerce.number().int().positive().default(1),
    pageSize: z.coerce.number().int().positive().max(60).default(12),
  })
  .strict()

export const donHangOnlineIdSchema = z.object({
  id: z.string().uuid('id phải là UUID'),
})

export type DatHangInput = z.infer<typeof datHangSchema>
export type ListDonHangOnlineInput = z.infer<typeof listDonHangOnlineSchema>
