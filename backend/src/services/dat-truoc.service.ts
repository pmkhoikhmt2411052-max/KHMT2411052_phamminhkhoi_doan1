import { randomUUID } from 'node:crypto'
import { Prisma } from '../../generated/prisma/client.ts'
import type { Role } from '../constants/roles'
import { prisma } from '../config/prisma'
import { AppError, NotFoundError } from '../errors/app-error'
import { formatDateInTimezone } from '../utils/money'
import type {
  ListDonDatTruocInput,
  TaoDonDatTruocInput,
} from '../validators/dat-truoc.validator'

const TIMEZONE = 'Asia/Ho_Chi_Minh'
const MAX_MA_DDT_ATTEMPTS = 5

type DdtRow = Prisma.DonDatTruocGetPayload<{
  include: { sanPham: { select: { maSp: true; tenSp: true } } }
}>

function generateMaDdt(): string {
  return `DDT-${formatDateInTimezone(new Date(), TIMEZONE)}-${randomUUID().slice(0, 6).toUpperCase()}`
}

class MaDdtCollision extends Error {
  constructor(public readonly original: unknown) {
    super('Trùng mã đơn đặt trước')
    this.name = 'MaDdtCollision'
  }
}

function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false
  const e = error as { code?: string; meta?: { originalCode?: string }; message?: string }
  return (
    e.code === 'P2002' ||
    e.meta?.originalCode === '23505' ||
    /duplicate key value|unique constraint/i.test(e.message ?? '')
  )
}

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

function toDto(row: DdtRow) {
  return {
    id: row.id,
    maDdt: row.maDdt,
    sanPhamId: row.sanPhamId,
    maSp: row.sanPham.maSp,
    tenSp: row.sanPham.tenSp,
    soLuong: row.soLuong,
    tenNguoiNhan: row.tenNguoiNhan,
    sdtNguoiNhan: row.sdtNguoiNhan,
    diaChi: row.diaChi,
    trangThai: row.trangThai,
    ngayTao: row.ngayTao,
    ngayBaoCoHang: row.ngayBaoCoHang,
    ghiChu: row.ghiChu,
  }
}

async function findById(id: string) {
  const row = await prisma.donDatTruoc.findUnique({
    where: { id },
    include: { sanPham: { select: { maSp: true, tenSp: true } } },
  })
  if (!row) throw new NotFoundError('Không tìm thấy đơn đặt trước')
  return toDto(row)
}

interface LockedDdt {
  id: string
  trangThai: string
  khachHangId: string
  sanPhamId: string
}

async function lockRow(tx: Prisma.TransactionClient, id: string): Promise<LockedDdt> {
  const rows = await tx.$queryRaw<LockedDdt[]>(Prisma.sql`
    SELECT "id",
           "trang_thai" AS "trangThai",
           "khach_hang_id" AS "khachHangId",
           "san_pham_id" AS "sanPhamId"
    FROM "DonDatTruoc"
    WHERE "id" = ${id}
    FOR UPDATE
  `)
  if (rows.length === 0) throw new NotFoundError('Không tìm thấy đơn đặt trước')
  return rows[0]
}

function assertChoHang(trangThai: string, hanhDong: string) {
  if (trangThai !== 'CHO_HANG') {
    throw new AppError(
      409,
      `Đơn đặt trước không còn ở trạng thái chờ hàng, không thể ${hanhDong}`,
      'DON_DAT_TRUOC_KHONG_THE_CHUYEN',
    )
  }
}

async function createInTransaction(taiKhoanId: string, input: TaoDonDatTruocInput) {
  return prisma.$transaction(async (tx) => {
    const khachHangId = await requireKhachHangId(tx, taiKhoanId)
    const product = await tx.sanPham.findUnique({
      where: { id: input.sanPhamId },
      include: { danhMuc: { select: { trangThai: true } } },
    })
    if (
      !product ||
      product.trangThai !== 'DANG_BAN' ||
      product.danhMuc.trangThai !== 'HOAT_DONG' ||
      product.soLuongTon !== 0
    ) {
      throw new AppError(
        400,
        'Sản phẩm này không hỗ trợ đặt trước',
        'SAN_PHAM_KHONG_HO_TRO_DAT_TRUOC',
      )
    }

    try {
      const created = await tx.donDatTruoc.create({
        data: {
          khachHangId,
          sanPhamId: input.sanPhamId,
          maDdt: generateMaDdt(),
          soLuong: input.soLuong,
          tenNguoiNhan: input.tenNguoiNhan,
          sdtNguoiNhan: input.sdtNguoiNhan,
          diaChi: input.diaChi,
          ...(input.ghiChu ? { ghiChu: input.ghiChu } : {}),
          trangThai: 'CHO_HANG',
        },
      })
      return created.id
    } catch (error) {
      if (isUniqueViolation(error)) throw new MaDdtCollision(error)
      throw error
    }
  })
}

export const donDatTruocService = {
  create: async (taiKhoanId: string, input: TaoDonDatTruocInput) => {
    let lastError: unknown
    for (let attempt = 0; attempt < MAX_MA_DDT_ATTEMPTS; attempt++) {
      try {
        const id = await createInTransaction(taiKhoanId, input)
        return await findById(id)
      } catch (error) {
        if (error instanceof MaDdtCollision) {
          lastError = error.original
          continue
        }
        throw error
      }
    }
    throw new AppError(409, 'Không thể sinh mã đơn đặt trước duy nhất', 'MA_DDT_GENERATION_FAILED', {
      cause: lastError instanceof Error ? lastError.message : undefined,
    })
  },

  list: async (taiKhoanId: string, vaiTro: Role, input: ListDonDatTruocInput) => {
    const khachHangId =
      vaiTro === 'KHACH_HANG' ? await requireKhachHangId(prisma, taiKhoanId) : undefined
    const where: Prisma.DonDatTruocWhereInput = {
      ...(khachHangId ? { khachHangId } : {}),
      ...(input.trangThai ? { trangThai: input.trangThai } : {}),
    }
    const [rows, total] = await Promise.all([
      prisma.donDatTruoc.findMany({
        where,
        include: { sanPham: { select: { maSp: true, tenSp: true } } },
        orderBy: { ngayTao: 'desc' },
        skip: (input.page - 1) * input.pageSize,
        take: input.pageSize,
      }),
      prisma.donDatTruoc.count({ where }),
    ])
    return {
      data: rows.map(toDto),
      pagination: {
        page: input.page,
        pageSize: input.pageSize,
        total,
        totalPages: Math.ceil(total / input.pageSize),
      },
    }
  },

  huy: async (id: string, taiKhoanId: string) => {
    const khachHangId = await prisma.$transaction(async (tx) => {
      const me = await requireKhachHangId(tx, taiKhoanId)
      const row = await lockRow(tx, id)
      if (row.khachHangId !== me) throw new NotFoundError('Không tìm thấy đơn đặt trước')
      assertChoHang(row.trangThai, 'hủy')

      const result = await tx.donDatTruoc.updateMany({
        where: { id, trangThai: 'CHO_HANG' },
        data: { trangThai: 'DA_HUY' },
      })
      if (result.count === 0) {
        throw new AppError(409, 'Đơn đặt trước đã được xử lý bởi yêu cầu khác', 'DON_DAT_TRUOC_KHONG_THE_CHUYEN')
      }
      return me
    })
    void khachHangId
    return findById(id)
  },

  danhDauCoHang: async (id: string) => {
    await prisma.$transaction(async (tx) => {
      const row = await lockRow(tx, id)
      assertChoHang(row.trangThai, 'đánh dấu đã có hàng')

      const stock = await tx.$queryRaw<{ soLuongTon: number }[]>(Prisma.sql`
        SELECT "so_luong_ton" AS "soLuongTon"
        FROM "SanPham"
        WHERE "id" = ${row.sanPhamId}
        FOR UPDATE
      `)
      if (stock.length === 0 || stock[0].soLuongTon <= 0) {
        throw new AppError(409, 'Hàng chưa về kho', 'HANG_CHUA_VE_KHO')
      }

      const result = await tx.donDatTruoc.updateMany({
        where: { id, trangThai: 'CHO_HANG' },
        data: { trangThai: 'DA_CO_HANG', ngayBaoCoHang: new Date() },
      })
      if (result.count === 0) {
        throw new AppError(409, 'Đơn đặt trước đã được xử lý bởi yêu cầu khác', 'DON_DAT_TRUOC_KHONG_THE_CHUYEN')
      }
    })
    return findById(id)
  },
}
