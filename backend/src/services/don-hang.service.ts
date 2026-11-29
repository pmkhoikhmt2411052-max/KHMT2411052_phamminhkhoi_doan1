import { randomUUID } from 'node:crypto'
import { Prisma } from '../../generated/prisma/client.ts'
import { ONLINE_CONFIG } from '../config/online'
import { POS_CONFIG } from '../config/pos'
import { prisma } from '../config/prisma'
import { AppError, NotFoundError } from '../errors/app-error'
import { formatDateInTimezone, formatMoney, toDecimal } from '../utils/money'
import type { DatHangInput, ListDonHangOnlineInput } from '../validators/don-hang-online.validator'

type Tx = Prisma.TransactionClient

const MAX_MA_ATTEMPTS = 5

const ORDER_INCLUDE = {
  chiTietDonHangs: {
    include: { sanPham: { select: { maSp: true, tenSp: true } } },
    orderBy: { sanPhamId: 'asc' as const },
  },
  // DTO cần attempt mới nhất khi chưa có attempt thành công; id là tiêu chí phụ
  // để kết quả ổn định nếu hai bản ghi cùng mốc thời gian.
  thanhToans: { orderBy: [{ thoiGian: 'desc' as const }, { id: 'desc' as const }] },
} as const satisfies Prisma.DonHangInclude

type OrderWithRelations = Prisma.DonHangGetPayload<{ include: typeof ORDER_INCLUDE }>

function generateMaDh(): string {
  return `DH-${formatDateInTimezone(new Date(), POS_CONFIG.timezone)}-${randomUUID().slice(0, 6).toUpperCase()}`
}

/** vnp_TxnRef: chỉ chữ/số, tối đa 34 ký tự (VN + 32 hex). */
export function generateMaGiaoDich(): string {
  return `VN${randomUUID().replaceAll('-', '').slice(0, 32).toUpperCase()}`
}

export function isCodeCollision(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false
  const e = error as {
    code?: string
    meta?: { originalCode?: string; target?: unknown }
    message?: string
  }
  if (e.code !== 'P2002' && e.meta?.originalCode !== '23505') return false
  const text = `${JSON.stringify(e.meta?.target ?? '')} ${e.message ?? ''}`
  return /ma_dh|ma_giao_dich/.test(text)
}

async function requireKhachHang(tx: Tx, taiKhoanId: string) {
  const khachHang = await tx.khachHang.findUnique({
    where: { taiKhoanId },
    select: { id: true, trangThai: true },
  })
  if (!khachHang) {
    throw new AppError(404, 'Không tìm thấy hồ sơ khách hàng cho tài khoản này', 'KHACH_HANG_PROFILE_NOT_FOUND')
  }
  if (khachHang.trangThai === 'BI_KHOA') {
    throw new AppError(403, 'Hồ sơ khách hàng bị khóa', 'CUSTOMER_LOCKED')
  }
  return khachHang
}

async function currentKhachHangId(taiKhoanId: string): Promise<string> {
  const khachHang = await prisma.khachHang.findUnique({
    where: { taiKhoanId },
    select: { id: true },
  })
  if (!khachHang) {
    throw new AppError(404, 'Không tìm thấy hồ sơ khách hàng cho tài khoản này', 'KHACH_HANG_PROFILE_NOT_FOUND')
  }
  return khachHang.id
}

/** INSERT ... ON CONFLICT DO NOTHING rồi khóa đúng dòng giỏ trong transaction. */
async function ensureCartLocked(tx: Tx, khachHangId: string): Promise<string> {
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

type LockedSanPham = {
  id: string
  maSp: string
  tenSp: string
  giaBan: Prisma.Decimal | string | number
  soLuongTon: number
  trangThai: string
  danhMucTrangThai: string
}

/** Khóa sản phẩm theo id tăng dần để tránh deadlock; chưa trừ tồn ở bước đặt hàng. */
async function lockSanPhams(tx: Tx, ids: string[]): Promise<Map<string, LockedSanPham>> {
  const rows = await tx.$queryRaw<LockedSanPham[]>(Prisma.sql`
    SELECT sp."id", sp."ma_sp" AS "maSp", sp."ten_sp" AS "tenSp", sp."gia_ban" AS "giaBan",
           sp."so_luong_ton" AS "soLuongTon", sp."trang_thai" AS "trangThai",
           dm."trang_thai" AS "danhMucTrangThai"
    FROM "SanPham" sp
    JOIN "DanhMuc" dm ON dm."danh_muc_id" = sp."danh_muc_id"
    WHERE sp."id" IN (${Prisma.join(ids)})
    ORDER BY sp."id" ASC
    FOR UPDATE OF sp
  `)
  return new Map(rows.map((row) => [row.id, row]))
}

function toDto(order: OrderWithRelations) {
  // Ưu tiên kết quả thành công (không làm lùi kết quả sau retry); nếu chưa có
  // thì lấy attempt mới nhất — ORDER_INCLUDE đã sắp thoiGian giảm dần.
  const thanhToan = order.thanhToans.find((row) => row.trangThai === 'THANH_CONG') ?? order.thanhToans[0] ?? null
  return {
    id: order.id,
    maDh: order.maDh,
    kenhBan: order.kenhBan,
    trangThai: order.trangThai,
    chiTiet: order.chiTietDonHangs.map((line) => ({
      sanPhamId: line.sanPhamId,
      maSp: line.sanPham.maSp,
      tenSp: line.sanPham.tenSp,
      soLuong: line.soLuong,
      donGia: formatMoney(toDecimal(line.donGia)),
      thanhTien: formatMoney(toDecimal(line.thanhTien)),
    })),
    tienHang: formatMoney(toDecimal(order.tienHang)),
    tienGiamVoucher: formatMoney(toDecimal(order.tienGiamVoucher)),
    tienGiamDiem: formatMoney(toDecimal(order.tienGiamDiem)),
    phiVanChuyen: formatMoney(toDecimal(order.phiVanChuyen)),
    tongTien: formatMoney(toDecimal(order.tongTien)),
    diemSuDung: order.diemSuDung,
    diemCong: order.diemCong,
    tenNguoiNhan: order.tenNguoiNhan,
    sdtNguoiNhan: order.sdtNguoiNhan,
    diaChiGiaoHang: order.diaChiGiaoHang,
    ghiChu: order.ghiChu,
    thanhToan: thanhToan
      ? {
          id: thanhToan.id,
          maGiaoDich: thanhToan.maGiaoDich,
          phuongThuc: thanhToan.phuongThuc,
          soTien: formatMoney(toDecimal(thanhToan.soTien)),
          trangThai: thanhToan.trangThai,
          thoiGian: thanhToan.thoiGian,
        }
      : null,
    ngayTao: order.ngayTao,
    ngayThanhToan: order.ngayThanhToan,
  }
}

/**
 * Lazy expiry — gọi khi truy cập đơn; không cần tác vụ nền.
 * Chỉ đổi đơn ONLINE còn CHO_THANH_TOAN quá hạn; không đụng tồn/điểm/voucher.
 */
export async function xuatHetHan(db: Pick<Tx, '$executeRaw'> = prisma): Promise<number> {
  return db.$executeRaw(Prisma.sql`
    UPDATE "DonHang"
    SET "trang_thai" = 'DA_HUY'
    WHERE "kenh_ban" = 'ONLINE'
      AND "trang_thai" = 'CHO_THANH_TOAN'
      -- Prisma ghi timestamp UTC (không tz); NOW() theo tz session (+07) nên phải chuẩn về UTC.
      AND "ngay_tao" < (NOW() AT TIME ZONE 'UTC') - (${ONLINE_CONFIG.timeoutMinutes} * INTERVAL '1 minute')
  `)
}

async function datHang(taiKhoanId: string, input: DatHangInput) {
  for (let attempt = 0; attempt < MAX_MA_ATTEMPTS; attempt++) {
    try {
      return await prisma.$transaction(async (tx) => {
        const khachHang = await requireKhachHang(tx, taiKhoanId)
        const gioHangId = await ensureCartLocked(tx, khachHang.id)
        const cartRows = await tx.chiTietGioHang.findMany({
          where: { gioHangId },
          orderBy: { sanPhamId: 'asc' },
        })
        if (cartRows.length === 0) {
          throw new AppError(400, 'Giỏ hàng đang trống', 'GIO_HANG_RONG')
        }

        const products = await lockSanPhams(
          tx,
          cartRows.map((row) => row.sanPhamId),
        )
        let tienHang = toDecimal(0)
        const chiTiet = cartRows.map((row) => {
          const product = products.get(row.sanPhamId)
          if (
            !product ||
            product.trangThai !== 'DANG_BAN' ||
            product.danhMucTrangThai !== 'HOAT_DONG'
          ) {
            throw new AppError(
              400,
              `Sản phẩm ${product?.maSp ?? row.sanPhamId} hiện không bán được`,
              'PRODUCT_NOT_SELLABLE',
            )
          }
          if (row.soLuong > product.soLuongTon) {
            throw new AppError(
              409,
              `Không đủ tồn kho cho sản phẩm ${product.maSp}`,
              'INSUFFICIENT_STOCK',
              { soLuongTon: product.soLuongTon, soLuongYeuCau: row.soLuong },
            )
          }
          const donGia = toDecimal(product.giaBan)
          const thanhTien = donGia.mul(row.soLuong)
          tienHang = tienHang.add(thanhTien)
          return {
            sanPhamId: row.sanPhamId,
            donGia,
            soLuong: row.soLuong,
            thanhTien,
          }
        })

        // Mọi số tiền được chốt lại ở server theo cùng quy tắc POS; không nhận voucher/điểm.
        const phiVanChuyen = ONLINE_CONFIG.phiVanChuyen
        const tongTien = tienHang.add(phiVanChuyen)
        if (tongTien.lessThanOrEqualTo(0)) {
          throw new AppError(400, 'Tổng thanh toán phải lớn hơn 0', 'INVALID_TOTAL')
        }
        const diemCong = tongTien.div(POS_CONFIG.diemMoiTien).floor().toNumber()

        const order = await tx.donHang.create({
          data: {
            maDh: generateMaDh(),
            khachHangId: khachHang.id,
            kenhBan: 'ONLINE',
            trangThai: 'CHO_THANH_TOAN',
            tienHang,
            tienGiamVoucher: 0,
            tienGiamDiem: 0,
            phiVanChuyen,
            tongTien,
            diemSuDung: 0,
            diemCong,
            tenNguoiNhan: input.tenNguoiNhan,
            sdtNguoiNhan: input.sdtNguoiNhan,
            diaChiGiaoHang: input.diaChiGiaoHang,
            ghiChu: input.ghiChu ?? null,
            chiTietDonHangs: {
              create: chiTiet.map((line) => ({
                sanPhamId: line.sanPhamId,
                soLuong: line.soLuong,
                donGia: line.donGia,
                thanhTien: line.thanhTien,
              })),
            },
            thanhToans: {
              create: {
                maGiaoDich: generateMaGiaoDich(),
                phuongThuc: 'VNPAY',
                soTien: tongTien,
                trangThai: 'CHO_XU_LY',
              },
            },
          },
        })

        // Chưa trừ tồn, chưa cộng điểm, chưa xóa giỏ — chỉ làm sau khi xác minh thanh toán.
        return toDto(
          await tx.donHang.findUniqueOrThrow({ where: { id: order.id }, include: ORDER_INCLUDE }),
        )
      })
    } catch (error) {
      if (isCodeCollision(error)) continue
      throw error
    }
  }
  throw new AppError(409, 'Không thể sinh mã đơn/giao dịch duy nhất, vui lòng thử lại', 'MA_DH_GENERATION_FAILED')
}

async function danhSachCuaToi(input: ListDonHangOnlineInput, taiKhoanId: string) {
  await xuatHetHan()
  const khachHangId = await currentKhachHangId(taiKhoanId)
  const where: Prisma.DonHangWhereInput = { khachHangId, kenhBan: 'ONLINE' }
  const [rows, total] = await Promise.all([
    prisma.donHang.findMany({
      where,
      include: ORDER_INCLUDE,
      orderBy: { ngayTao: 'desc' },
      skip: (input.page - 1) * input.pageSize,
      take: input.pageSize,
    }),
    prisma.donHang.count({ where }),
  ])
  return {
    data: rows.map(toDto),
    pagination: { page: input.page, pageSize: input.pageSize, total },
  }
}

async function chiTiet(id: string, taiKhoanId: string) {
  await xuatHetHan()
  const khachHangId = await currentKhachHangId(taiKhoanId)
  const order = await prisma.donHang.findFirst({
    where: { id, khachHangId, kenhBan: 'ONLINE' },
    include: ORDER_INCLUDE,
  })
  if (!order) throw new NotFoundError('Không tìm thấy đơn hàng')
  return toDto(order)
}

async function huy(id: string, taiKhoanId: string) {
  return prisma.$transaction(async (tx) => {
    await xuatHetHan(tx)
    const khachHang = await requireKhachHang(tx, taiKhoanId)
    const rows = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`
      SELECT "id" FROM "DonHang"
      WHERE "id" = ${id} AND "khach_hang_id" = ${khachHang.id} AND "kenh_ban" = 'ONLINE'
      FOR UPDATE
    `)
    if (rows.length === 0) throw new NotFoundError('Không tìm thấy đơn hàng')
    const order = await tx.donHang.findUniqueOrThrow({ where: { id } })
    if (order.trangThai !== 'CHO_THANH_TOAN') {
      throw new AppError(409, 'Chỉ có thể hủy đơn đang chờ thanh toán', 'DON_HANG_KHONG_THE_HUY')
    }
    await tx.donHang.update({ where: { id }, data: { trangThai: 'DA_HUY' } })
    // Không hoàn tiền, không đổi tồn, không cộng/trừ điểm.
    return toDto(
      await tx.donHang.findUniqueOrThrow({ where: { id }, include: ORDER_INCLUDE }),
    )
  })
}

export const donHangService = { datHang, danhSachCuaToi, chiTiet, huy, xuatHetHan }
