import { randomUUID } from 'node:crypto'
import { Prisma } from '../../generated/prisma/client.ts'
import { prisma } from '../config/prisma'
import { AppError, NotFoundError } from '../errors/app-error'
import { formatMoney, toDecimal } from '../utils/money'
import type { CapNhatChiTietInput, ThemChiTietInput } from '../validators/gio-hang.validator'

type SanPhamVoiDanhMuc = Prisma.SanPhamGetPayload<{ include: { danhMuc: true } }>

async function requireKhachHangId(tx: Prisma.TransactionClient, taiKhoanId: string): Promise<string> {
  const khachHang = await tx.khachHang.findUnique({
    where: { taiKhoanId },
    select: { id: true },
  })
  if (!khachHang) {
    throw new AppError(404, 'Không tìm thấy hồ sơ khách hàng cho tài khoản này', 'KHACH_HANG_PROFILE_NOT_FOUND')
  }
  return khachHang.id
}

/** INSERT ... ON CONFLICT DO NOTHING rồi khóa đúng dòng GioHang trong transaction. */
async function ensureCartLocked(tx: Prisma.TransactionClient, khachHangId: string): Promise<string> {
  await tx.$executeRaw(Prisma.sql`
    INSERT INTO "GioHang" ("id", "khach_hang_id", "ngay_tao", "ngay_cap_nhat")
    VALUES (${randomUUID()}, ${khachHangId}, NOW(), NOW())
    ON CONFLICT ("khach_hang_id") DO NOTHING
  `)
  const rows = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`
    SELECT "id" FROM "GioHang" WHERE "khach_hang_id" = ${khachHangId} FOR UPDATE
  `)
  if (rows.length === 0) throw new NotFoundError('Không tìm thấy giỏ hàng')
  return rows[0].id
}

async function findCartId(tx: Prisma.TransactionClient, khachHangId: string): Promise<string | null> {
  const row = await tx.gioHang.findUnique({
    where: { khachHangId },
    select: { id: true },
  })
  return row?.id ?? null
}

function assertSellable(product: SanPhamVoiDanhMuc | null): asserts product is SanPhamVoiDanhMuc {
  if (!product || product.trangThai !== 'DANG_BAN' || product.danhMuc.trangThai !== 'HOAT_DONG') {
    throw new AppError(400, 'Sản phẩm hiện không bán được', 'PRODUCT_NOT_SELLABLE')
  }
}

function assertStock(product: SanPhamVoiDanhMuc, soLuong: number): void {
  if (soLuong > product.soLuongTon) {
    throw new AppError(
      409,
      `Số lượng vượt tồn kho. Tồn hiện có: ${product.soLuongTon}`,
      'INSUFFICIENT_STOCK',
      { soLuongTon: product.soLuongTon, soLuongYeuCau: soLuong },
    )
  }
}

type CartRow = Prisma.ChiTietGioHangGetPayload<{
  include: { sanPham: { include: { danhMuc: true } } }
}>

function toLineDto(row: CartRow) {
  const donGia = toDecimal(row.sanPham.giaBan)
  return {
    sanPhamId: row.sanPhamId,
    maSp: row.sanPham.maSp,
    tenSp: row.sanPham.tenSp,
    soLuong: row.soLuong,
    donGia: formatMoney(donGia),
    thanhTien: formatMoney(donGia.mul(row.soLuong)),
    duTon: row.sanPham.soLuongTon >= row.soLuong,
    khongConBan:
      row.sanPham.trangThai !== 'DANG_BAN' || row.sanPham.danhMuc.trangThai !== 'HOAT_DONG',
  }
}

async function buildCart(khachHangId: string) {
  const cart = await prisma.gioHang.findUnique({
    where: { khachHangId },
    include: {
      chiTietGioHangs: {
        include: { sanPham: { include: { danhMuc: true } } },
        orderBy: { sanPhamId: 'asc' },
      },
    },
  })
  const data = (cart?.chiTietGioHangs ?? []).map(toLineDto)
  const tongTien = data.reduce((sum, line) => sum.add(toDecimal(line.thanhTien)), toDecimal(0))
  return {
    data,
    tongTien: formatMoney(tongTien),
    tongSoLuong: data.reduce((sum, line) => sum + line.soLuong, 0),
  }
}

export const gioHangService = {
  list: async (taiKhoanId: string) => {
    const khachHangId = await requireKhachHangId(prisma, taiKhoanId)
    return buildCart(khachHangId)
  },

  add: async (taiKhoanId: string, input: ThemChiTietInput) => {
    const khachHangId = await prisma.$transaction(async (tx) => {
      const id = await requireKhachHangId(tx, taiKhoanId)
      const gioHangId = await ensureCartLocked(tx, id)
      const product = await tx.sanPham.findUnique({
        where: { id: input.sanPhamId },
        include: { danhMuc: true },
      })
      assertSellable(product)

      const existing = await tx.chiTietGioHang.findUnique({
        where: { gioHangId_sanPhamId: { gioHangId, sanPhamId: input.sanPhamId } },
      })
      const nextSoLuong = (existing?.soLuong ?? 0) + input.soLuong
      assertStock(product, nextSoLuong)

      await tx.chiTietGioHang.upsert({
        where: { gioHangId_sanPhamId: { gioHangId, sanPhamId: input.sanPhamId } },
        create: { gioHangId, sanPhamId: input.sanPhamId, soLuong: nextSoLuong },
        update: { soLuong: nextSoLuong },
      })
      return id
    })
    return buildCart(khachHangId)
  },

  update: async (taiKhoanId: string, sanPhamId: string, input: CapNhatChiTietInput) => {
    const khachHangId = await prisma.$transaction(async (tx) => {
      const id = await requireKhachHangId(tx, taiKhoanId)
      const gioHangId = await findCartId(tx, id)
      if (!gioHangId) throw new NotFoundError('Không tìm thấy dòng giỏ hàng')
      const line = await tx.chiTietGioHang.findUnique({
        where: { gioHangId_sanPhamId: { gioHangId, sanPhamId } },
      })
      if (!line) throw new NotFoundError('Không tìm thấy dòng giỏ hàng')

      const product = await tx.sanPham.findUnique({
        where: { id: sanPhamId },
        include: { danhMuc: true },
      })
      assertSellable(product)
      assertStock(product, input.soLuong)

      await tx.chiTietGioHang.update({
        where: { gioHangId_sanPhamId: { gioHangId, sanPhamId } },
        data: { soLuong: input.soLuong },
      })
      return id
    })
    return buildCart(khachHangId)
  },

  remove: async (taiKhoanId: string, sanPhamId: string) => {
    const khachHangId = await prisma.$transaction(async (tx) => {
      const id = await requireKhachHangId(tx, taiKhoanId)
      const gioHangId = await findCartId(tx, id)
      if (!gioHangId) throw new NotFoundError('Không tìm thấy dòng giỏ hàng')
      const result = await tx.chiTietGioHang.deleteMany({
        where: { gioHangId, sanPhamId },
      })
      if (result.count === 0) throw new NotFoundError('Không tìm thấy dòng giỏ hàng')
      return id
    })
    return buildCart(khachHangId)
  },

  clear: async (taiKhoanId: string) => {
    const khachHangId = await prisma.$transaction(async (tx) => {
      const id = await requireKhachHangId(tx, taiKhoanId)
      const gioHangId = await findCartId(tx, id)
      if (gioHangId) await tx.chiTietGioHang.deleteMany({ where: { gioHangId } })
      return id
    })
    return buildCart(khachHangId)
  },
}
