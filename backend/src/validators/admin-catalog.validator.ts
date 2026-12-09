import { z } from 'zod'
import { LOAI_SAN_PHAM_VALUES } from './catalog.validator'

const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value === '' ? null : value))

/** Tiền: chấp nhận số hoặc chuỗi thập phân, luôn chuẩn hóa về chuỗi 2 chữ số. */
export const moneySchema = z
  .union([
    z
      .number()
      .finite()
      .nonnegative()
      .refine((value) => Number.isInteger(value * 100), 'Giá tối đa 2 chữ số thập phân'),
    z.string().trim().regex(/^\d+(\.\d{1,2})?$/, 'Giá phải là số không âm, tối đa 2 chữ số thập phân'),
  ])
  .transform((value) => (typeof value === 'number' ? value.toFixed(2) : value))

const adminListObject = z
  .object({
    page: z.coerce.number().int().positive().default(1),
    pageSize: z.coerce.number().int().positive().max(60).default(12),
    q: z.string().trim().max(200).optional(),
    danhMucId: z.coerce.number().int().positive().optional(),
    loaiSp: z.enum(LOAI_SAN_PHAM_VALUES).optional(),
    trangThai: z.enum(['DANG_BAN', 'NGUNG_BAN']).optional(),
    sortBy: z.enum(['gia', 'ten', 'ngayCapNhat']).default('ngayCapNhat'),
    order: z.enum(['asc', 'desc']).default('desc'),
  })
  // Tham số lạ bị từ chối, không được bỏ qua im lặng.
  .strict()

/** `sort` là alias của `sortBy`, giữ tương thích với API công khai. */
export const listAdminSanPhamSchema = z.preprocess((value) => {
  if (typeof value !== 'object' || value === null) return value
  const input = value as Record<string, unknown>
  const result = { ...input }
  if (result.sort !== undefined) {
    result.sortBy = result.sort
    delete result.sort
  }
  return result
}, adminListObject)

export const createSanPhamSchema = z
  .object({
    danhMucId: z.number().int().positive('Nhóm hàng là bắt buộc'),
    nhaCungCapId: z.number().int().positive().nullish(),
    maSp: z.string().trim().min(1, 'Mã sản phẩm là bắt buộc').max(50, 'Mã sản phẩm tối đa 50 ký tự'),
    isbn: nullableText(20),
    tenSp: z.string().trim().min(1, 'Tên sản phẩm là bắt buộc').max(200, 'Tên sản phẩm tối đa 200 ký tự'),
    loaiSp: z.enum(LOAI_SAN_PHAM_VALUES),
    tacGia: nullableText(200),
    nguoiDich: nullableText(200),
    tenNhaCungCap: nullableText(200),
    nhaXuatBan: nullableText(200),
    namXuatBan: z.number().int().nullish(),
    ngonNgu: nullableText(100),
    trongLuongGr: z.number().int().nonnegative().nullish(),
    kichThuocBaoBi: nullableText(100),
    soTrang: z.number().int().nonnegative().nullish(),
    hinhThucBia: nullableText(100),
    moTa: z.string().max(2000).nullish(),
    hinhAnh: nullableText(500),
    giaBan: moneySchema,
    nguongTonToiThieu: z.number().int().nonnegative().default(0),
    trangThai: z.enum(['DANG_BAN', 'NGUNG_BAN']).default('DANG_BAN'),
  })
  // Không có so_luong_ton: field lạ (kể cả soLuongTon) bị từ chối.
  .strict()

export const updateSanPhamSchema = createSanPhamSchema.partial().strict()

export const createDanhMucSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .regex(/^[a-z0-9-]+$/, 'slug chỉ gồm chữ thường, số và dấu gạch ngang'),
    tenDanhMuc: z.string().trim().min(1, 'Tên danh mục là bắt buộc').max(100, 'Tên danh mục tối đa 100 ký tự'),
    moTa: nullableText(500),
    thuTu: z.number().int().default(0),
    danhMucChaId: z.number().int().positive().nullish(),
    trangThai: z.enum(['HOAT_DONG', 'TAM_AN']).default('HOAT_DONG'),
  })
  .strict()

export const updateDanhMucSchema = createDanhMucSchema.partial().strict()

export const thanhPhanSchema = z
  .object({
    thanhPhan: z
      .array(
        z
          .object({
            sanPhamId: z.string().uuid(),
            soLuong: z.number().int().positive(),
          })
          .strict(),
      )
      .max(100),
  })
  .strict()

export const danhMucIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
})

export type ListAdminSanPhamInput = z.infer<typeof listAdminSanPhamSchema>
export type CreateSanPhamInput = z.infer<typeof createSanPhamSchema>
export type UpdateSanPhamInput = z.infer<typeof updateSanPhamSchema>
export type CreateDanhMucInput = z.infer<typeof createDanhMucSchema>
export type UpdateDanhMucInput = z.infer<typeof updateDanhMucSchema>
export type ThanhPhanInput = z.infer<typeof thanhPhanSchema>
