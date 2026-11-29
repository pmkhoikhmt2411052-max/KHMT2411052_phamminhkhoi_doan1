import { z } from 'zod'

const normalizePhone = (value: string) => value.replace(/[\s().-]/g, '')
const phoneSchema = z
  .string()
  .trim()
  .refine((value) => /^\+?\d{9,15}$/.test(normalizePhone(value)), 'Số điện thoại nhận hàng không hợp lệ')
  .transform(normalizePhone)

export const taoDonDatTruocSchema = z
  .object({
    sanPhamId: z.string().uuid('sanPhamId phải là UUID'),
    soLuong: z
      .number()
      .int('Số lượng phải là số nguyên')
      .positive('Số lượng phải lớn hơn 0')
      .max(9999, 'Số lượng tối đa là 9999'),
    tenNguoiNhan: z.string().trim().min(1, 'Nhập tên người nhận').max(100),
    sdtNguoiNhan: phoneSchema,
    diaChi: z.string().trim().min(1, 'Nhập địa chỉ nhận hàng').max(255),
    ghiChu: z.string().trim().max(1000).optional(),
  })
  .strict()

export const listDonDatTruocSchema = z
  .object({
    page: z.coerce.number().int().positive().default(1),
    pageSize: z.coerce.number().int().positive().max(60).default(12),
    trangThai: z.enum(['CHO_HANG', 'DA_CO_HANG', 'DA_HUY', 'DA_CHUYEN_DON']).optional(),
  })
  .strict()

export const donDatTruocIdSchema = z.object({ id: z.string().uuid('id phải là UUID') })

export type TaoDonDatTruocInput = z.infer<typeof taoDonDatTruocSchema>
export type ListDonDatTruocInput = z.infer<typeof listDonDatTruocSchema>
