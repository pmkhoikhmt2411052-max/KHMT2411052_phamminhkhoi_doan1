import { Prisma } from '../../generated/prisma/client.ts'
import { prisma } from '../config/prisma'
import type { DoanhThuQuery } from '../validators/bao-cao.validator'

const Decimal = Prisma.Decimal
type Decimal = Prisma.Decimal
const VN_OFFSET_MS = 7 * 3_600_000
const pad = (value: number) => String(value).padStart(2, '0')

/**
 * Các ngày được tính theo UTC+7. DonHang.ngayThanhToan là mốc chốt doanh thu;
 * đơn chưa có mốc này (dữ liệu cũ) dùng ngayTao.
 */
function localParts(date: Date) {
  const shifted = new Date(date.getTime() + VN_OFFSET_MS)
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  }
}

function bucketKey(date: Date, group: DoanhThuQuery['nhomTheo']): string {
  const { year, month, day } = localParts(date)
  if (group === 'DAY') return `${year}-${pad(month)}-${pad(day)}`
  if (group === 'MONTH') return `${year}-${pad(month)}`

  const local = new Date(Date.UTC(year, month - 1, day))
  const weekday = local.getUTCDay() || 7
  local.setUTCDate(local.getUTCDate() + 4 - weekday) // Thứ 5 của tuần ISO
  const yearStart = new Date(Date.UTC(local.getUTCFullYear(), 0, 1))
  const week = Math.ceil(((local.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7)
  return `${local.getUTCFullYear()}-W${pad(week)}`
}

/** Lấy danh mục được chọn và toàn bộ con (chỉ danh mục hoạt động). */
async function categoryIdsWithDescendants(rootId: number): Promise<Set<number>> {
  const categories = await prisma.danhMuc.findMany({
    where: { trangThai: 'HOAT_DONG' },
    select: { danhMucId: true, danhMucChaId: true },
  })
  const children = new Map<number, number[]>()
  for (const item of categories) {
    if (item.danhMucChaId === null) continue
    const list = children.get(item.danhMucChaId) ?? []
    list.push(item.danhMucId)
    children.set(item.danhMucChaId, list)
  }
  const result = new Set<number>([rootId])
  const stack = [rootId]
  while (stack.length) {
    const current = stack.pop()!
    for (const child of children.get(current) ?? []) {
      if (!result.has(child)) {
        result.add(child)
        stack.push(child)
      }
    }
  }
  return result
}

interface Bucket {
  tongDoanhThu: Decimal
  doanhThuPos: Decimal
  doanhThuOnline: Decimal
  soDonHang: number
}

function newBucket(): Bucket {
  return {
    tongDoanhThu: new Decimal(0),
    doanhThuPos: new Decimal(0),
    doanhThuOnline: new Decimal(0),
    soDonHang: 0,
  }
}

interface CategoryAgg {
  tenDanhMuc: string
  doanhThu: Decimal
  soLuongBan: number
  sanPham: Set<string>
}

/**
 * Doanh thu = DonHang.tongTien (đã trừ voucher/điểm, cộng phí vận chuyển),
 * chỉ tính đơn DA_THANH_TOAN có ThanhToan THANH_CONG. Đơn hủy/hoàn tiền bị loại.
 * Khi lọc danh mục, tiền của đơn được phân bổ theo tỷ lệ thanhTien của từng dòng.
 */
export async function baoCaoDoanhThu(input: DoanhThuQuery) {
  const allowedCategoryIds = input.danhMucId
    ? await categoryIdsWithDescendants(input.danhMucId)
    : null

  const orders = await prisma.donHang.findMany({
    where: {
      trangThai: 'DA_THANH_TOAN',
      ...(input.kenhBan !== 'ALL' ? { kenhBan: input.kenhBan } : {}),
      OR: [
        { ngayThanhToan: { gte: input.tuNgay, lte: input.denNgay } },
        { ngayThanhToan: null, ngayTao: { gte: input.tuNgay, lte: input.denNgay } },
      ],
      thanhToans: { some: { trangThai: 'THANH_CONG' } },
    },
    include: {
      chiTietDonHangs: {
        include: { sanPham: { include: { danhMuc: { select: { tenDanhMuc: true } } } } },
      },
    },
  })

  let tongDoanhThu = new Decimal(0)
  let doanhThuPos = new Decimal(0)
  let doanhThuOnline = new Decimal(0)
  let soDonHang = 0
  let soDonPos = 0
  let soDonOnline = 0

  const timeBuckets = new Map<string, Bucket>()
  const categories = new Map<number, CategoryAgg>()

  for (const order of orders) {
    const allLines = order.chiTietDonHangs
    // Mẫu số luôn là TỔNG toàn đơn, không phải tổng sau khi lọc danh mục.
    const tongLine = allLines.reduce((sum, line) => sum.add(toDecimal(line.thanhTien)), new Decimal(0))
    const lines = allLines.filter(
      (line) => !allowedCategoryIds || allowedCategoryIds.has(line.sanPham.danhMucId),
    )
    if (allowedCategoryIds && lines.length === 0) continue

    const tongTien = toDecimal(order.tongTien)
    const orderRevenue = tongLine.greaterThan(0)
      ? lines.reduce(
          (sum, line) => sum.add(tongTien.mul(toDecimal(line.thanhTien)).div(tongLine)),
          new Decimal(0),
        )
      : new Decimal(0)

    tongDoanhThu = tongDoanhThu.add(orderRevenue)
    soDonHang += 1
    const isPos = order.kenhBan === 'POS'
    if (isPos) {
      doanhThuPos = doanhThuPos.add(orderRevenue)
      soDonPos += 1
    } else {
      doanhThuOnline = doanhThuOnline.add(orderRevenue)
      soDonOnline += 1
    }

    const moment = order.ngayThanhToan ?? order.ngayTao
    const key = bucketKey(moment, input.nhomTheo)
    const bucket = timeBuckets.get(key) ?? newBucket()
    bucket.tongDoanhThu = bucket.tongDoanhThu.add(orderRevenue)
    if (isPos) bucket.doanhThuPos = bucket.doanhThuPos.add(orderRevenue)
    else bucket.doanhThuOnline = bucket.doanhThuOnline.add(orderRevenue)
    bucket.soDonHang += 1
    timeBuckets.set(key, bucket)

    for (const line of lines) {
      const allocated = tongLine.greaterThan(0)
        ? tongTien.mul(toDecimal(line.thanhTien)).div(tongLine)
        : new Decimal(0)
      const category = categories.get(line.sanPham.danhMucId) ?? {
        tenDanhMuc: line.sanPham.danhMuc.tenDanhMuc,
        doanhThu: new Decimal(0),
        soLuongBan: 0,
        sanPham: new Set<string>(),
      }
      category.doanhThu = category.doanhThu.add(allocated)
      category.soLuongBan += line.soLuong
      category.sanPham.add(line.sanPhamId)
      categories.set(line.sanPham.danhMucId, category)
    }
  }

  const categoryRows = [...categories.entries()]
    .map(([danhMucId, value]) => ({
      danhMucId,
      tenDanhMuc: value.tenDanhMuc,
      soSanPham: value.sanPham.size,
      soLuongBan: value.soLuongBan,
      doanhThu: money(value.doanhThu),
      tyTrong: tongDoanhThu.greaterThan(0)
        ? percent(value.doanhThu.mul(100).div(tongDoanhThu))
        : '0.00',
    }))
    .sort((a, b) => Number(b.doanhThu) - Number(a.doanhThu))

  const timeSeries = [...timeBuckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([thoiGian, value]) => ({
      thoiGian,
      tongDoanhThu: money(value.tongDoanhThu),
      doanhThuPos: money(value.doanhThuPos),
      doanhThuOnline: money(value.doanhThuOnline),
      soDonHang: value.soDonHang,
    }))

  const channels: Array<{ kenh: string; doanhThu: string; soDonHang: number }> = []
  if (soDonPos > 0) channels.push({ kenh: 'POS', doanhThu: money(doanhThuPos), soDonHang: soDonPos })
  if (soDonOnline > 0) {
    channels.push({ kenh: 'ONLINE', doanhThu: money(doanhThuOnline), soDonHang: soDonOnline })
  }

  return {
    summary: {
      tongDoanhThu: money(tongDoanhThu),
      tongSoDonHang: soDonHang,
      doanhThuPos: money(doanhThuPos),
      doanhThuOnline: money(doanhThuOnline),
      coDuLieuOnline: soDonOnline > 0,
    },
    timeSeries,
    channels,
    categories: categoryRows,
    filters: {
      tuNgay: input.tuNgay.toISOString(),
      denNgay: input.denNgay.toISOString(),
      kenhBan: input.kenhBan,
      danhMucId: input.danhMucId ?? null,
      nhomTheo: input.nhomTheo,
    },
  }
}

function toDecimal(value: Prisma.Decimal): Decimal {
  return new Decimal(value)
}

function money(value: Decimal): string {
  return value.toFixed(2)
}

function percent(value: Decimal): string {
  return value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2)
}
