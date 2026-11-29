import { z } from 'zod'

export const doanhThuQuerySchema = z
  .object({
    tuNgay: z.coerce.date({ message: 'Từ ngày không hợp lệ' }),
    denNgay: z.coerce.date({ message: 'Đến ngày không hợp lệ' }),
    kenhBan: z.enum(['ALL', 'POS', 'ONLINE']).default('ALL'),
    danhMucId: z.coerce.number().int().positive().optional(),
    nhomTheo: z.enum(['DAY', 'WEEK', 'MONTH']).default('DAY'),
  })
  .strict()
  .refine((data) => data.tuNgay <= data.denNgay, {
    message: 'Từ ngày phải nhỏ hơn hoặc bằng đến ngày',
    path: ['tuNgay'],
  })
  .refine((data) => data.denNgay.getTime() - data.tuNgay.getTime() <= 366 * 86_400_000, {
    message: 'Khoảng thời gian tối đa là 366 ngày',
    path: ['denNgay'],
  })

export type DoanhThuQuery = z.infer<typeof doanhThuQuerySchema>
