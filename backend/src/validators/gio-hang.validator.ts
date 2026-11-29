import { z } from 'zod'

const soLuongSchema = z
  .number()
  .int('Số lượng phải là số nguyên')
  .positive('Số lượng phải lớn hơn 0')
  .max(9999, 'Số lượng tối đa là 9999')

export const themChiTietSchema = z
  .object({
    sanPhamId: z.string().uuid('sanPhamId phải là UUID'),
    soLuong: soLuongSchema,
  })
  .strict()

export const capNhatChiTietSchema = z
  .object({
    soLuong: soLuongSchema,
  })
  .strict()

export const sanPhamIdParamSchema = z.object({
  sanPhamId: z.string().uuid('sanPhamId phải là UUID'),
})

export type ThemChiTietInput = z.infer<typeof themChiTietSchema>
export type CapNhatChiTietInput = z.infer<typeof capNhatChiTietSchema>
