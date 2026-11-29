import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import { createApp } from '../src/app'
import { prisma } from '../src/config/prisma'
import { createStaffAccount } from './support/db'

const app = createApp()
const PASSWORD = 'MatKhau@123'
const suffix = randomUUID().slice(0, 8)

let adminHeaders: Record<string, string> = {}
let cashierHeaders: Record<string, string> = {}
let customerHeaders: Record<string, string> = {}
let nhanVienId = ''
let accountId = ''
const staffAccountIds: string[] = []
let categoryAId = 0
let categoryBId = 0
let productAId = ''
let productBId = ''
const orderIds: string[] = []

const money = (value: number) => value.toFixed(2)

async function createOrder(options: {
  tongTien: number
  lines: Array<{ sanPhamId: string; gia: number; soLuong: number }>
  ngayThanhToan: Date
  trangThai: 'DA_THANH_TOAN' | 'DA_HOAN_TIEN' | 'DA_HUY'
  thanhToanThanhCong: boolean
}) {
  const row = await prisma.donHang.create({
    data: {
      maDh: `DH-BC-${suffix}-${randomUUID().slice(0, 6)}`,
      kenhBan: 'POS',
      trangThai: options.trangThai,
      nhanVienId,
      tienHang: money(options.tongTien),
      tongTien: money(options.tongTien),
      ngayThanhToan: options.ngayThanhToan,
      chiTietDonHangs: {
        create: options.lines.map((line) => ({
          sanPhamId: line.sanPhamId,
          soLuong: line.soLuong,
          donGia: money(line.gia),
          thanhTien: money(line.gia * line.soLuong),
        })),
      },
      thanhToans: {
        create: {
          phuongThuc: 'TIEN_MAT',
          soTien: money(options.tongTien),
          trangThai: options.thanhToanThanhCong ? 'THANH_CONG' : 'CHO_XU_LY',
        },
      },
    },
  })
  orderIds.push(row.id)
  return row
}

beforeAll(async () => {
  const admin = await createStaffAccount({ role: 'ADMIN', username: `bc_admin_${suffix}`, password: PASSWORD })
  accountId = admin.id
  staffAccountIds.push(admin.id)
  nhanVienId = (await prisma.nhanVien.findUniqueOrThrow({ where: { taiKhoanId: admin.id } })).id
  const login = async (role: 'ADMIN' | 'THU_NGAN', username: string) => {
    const res = await request(app).post('/api/auth/dang-nhap').send({ dinhDanh: username, matKhau: PASSWORD })
    expect(res.status).toBe(200)
    return { Authorization: `Bearer ${res.body.token as string}` }
  }
  adminHeaders = await login('ADMIN', admin.username)

  const cashier = await createStaffAccount({ role: 'THU_NGAN', username: `bc_tn_${suffix}`, password: PASSWORD })
  staffAccountIds.push(cashier.id)
  cashierHeaders = await login('THU_NGAN', cashier.username)
  const customer = await request(app).post('/api/auth/dang-ky').send({
    username: `bc_kh_${suffix}`,
    password: PASSWORD,
    hoTen: 'Khách BC',
    email: `bc_kh_${suffix}@example.com`,
  })
  customerHeaders = { Authorization: `Bearer ${customer.body.token as string}` }

  categoryAId = (await prisma.danhMuc.create({
    data: { slug: `bc-a-${suffix}`, tenDanhMuc: 'Nhóm A', trangThai: 'HOAT_DONG' },
  })).danhMucId
  categoryBId = (await prisma.danhMuc.create({
    data: { slug: `bc-b-${suffix}`, tenDanhMuc: 'Nhóm B', trangThai: 'HOAT_DONG' },
  })).danhMucId
  productAId = (await prisma.sanPham.create({
    data: {
      danhMucId: categoryAId,
      maSp: `BCA-${suffix}`,
      tenSp: 'SP nhóm A',
      loaiSp: 'SACH',
      giaBan: 100000,
    },
  })).id
  productBId = (await prisma.sanPham.create({
    data: {
      danhMucId: categoryBId,
      maSp: `BCB-${suffix}`,
      tenSp: 'SP nhóm B',
      loaiSp: 'SACH',
      giaBan: 80000,
    },
  })).id

  const day = (iso: string) => new Date(iso)
  await createOrder({
    tongTien: 200000,
    lines: [{ sanPhamId: productAId, gia: 120000, soLuong: 1 }, { sanPhamId: productBId, gia: 80000, soLuong: 1 }],
    ngayThanhToan: day('2026-11-10T03:00:00.000Z'),
    trangThai: 'DA_THANH_TOAN',
    thanhToanThanhCong: true,
  })
  await createOrder({
    tongTien: 100000,
    lines: [{ sanPhamId: productAId, gia: 100000, soLuong: 1 }],
    ngayThanhToan: day('2026-11-15T03:00:00.000Z'),
    trangThai: 'DA_THANH_TOAN',
    thanhToanThanhCong: true,
  })
  await createOrder({
    tongTien: 500000,
    lines: [{ sanPhamId: productAId, gia: 500000, soLuong: 1 }],
    ngayThanhToan: day('2026-11-12T03:00:00.000Z'),
    trangThai: 'DA_HOAN_TIEN',
    thanhToanThanhCong: true,
  })
  await createOrder({
    tongTien: 500000,
    lines: [{ sanPhamId: productAId, gia: 500000, soLuong: 1 }],
    ngayThanhToan: day('2026-11-12T03:00:00.000Z'),
    trangThai: 'DA_HUY',
    thanhToanThanhCong: true,
  })
  await createOrder({
    tongTien: 400000,
    lines: [{ sanPhamId: productAId, gia: 400000, soLuong: 1 }],
    ngayThanhToan: day('2026-10-01T03:00:00.000Z'),
    trangThai: 'DA_THANH_TOAN',
    thanhToanThanhCong: true,
  })
})

afterAll(async () => {
  if (orderIds.length) {
    await prisma.thanhToan.deleteMany({ where: { donHangId: { in: orderIds } } })
    await prisma.chiTietDonHang.deleteMany({ where: { donHangId: { in: orderIds } } })
    await prisma.donHang.deleteMany({ where: { id: { in: orderIds } } })
  }
  await prisma.sanPham.deleteMany({ where: { id: { in: [productAId, productBId] } } })
  await prisma.danhMuc.deleteMany({ where: { danhMucId: { in: [categoryAId, categoryBId] } } })
  const staffIds = await prisma.nhanVien.findMany({ where: { taiKhoanId: { in: staffAccountIds } }, select: { id: true } })
  await prisma.lichSuTonKho.deleteMany({ where: { nguoiThucHienId: { in: staffIds.map((s) => s.id) } } })
  await prisma.lichSuDiem.deleteMany({ where: { nguoiThucHienId: { in: staffIds.map((s) => s.id) } } })
  await prisma.donHang.deleteMany({ where: { nhanVienId: { in: staffIds.map((s) => s.id) } } })
  await prisma.nhanVien.deleteMany({ where: { taiKhoanId: { in: staffAccountIds } } })
  const kh = await prisma.khachHang.findFirst({ where: { email: `bc_kh_${suffix}@example.com` } })
  if (kh) await prisma.khachHang.delete({ where: { id: kh.id } })
  // Dọn cả dữ liệu sót từ các lần chạy trước nếu có.
  await prisma.nhanVien.deleteMany({ where: { taiKhoan: { username: { startsWith: 'bc_' } } } })
  const accounts = await prisma.taiKhoan.findMany({ where: { username: { startsWith: `bc_` } } })
  await prisma.taiKhoan.deleteMany({ where: { id: { in: accounts.map((a) => a.id) } } })
  await prisma.$disconnect()
})

const query = (extra: Record<string, string> = {}) => ({
  tuNgay: '2026-11-01T00:00:00.000+07:00',
  denNgay: '2026-11-30T23:59:59.999+07:00',
  nhomTheo: 'DAY',
  ...extra,
})

const get = (q: Record<string, string>, headers = adminHeaders) =>
  request(app).get('/api/admin/bao-cao/doanh-thu').set(headers).query(q)

describe('UC17 — báo cáo doanh thu', () => {
  it('ADMIN xem tổng quan: chỉ đơn đã thanh toán, không cộng hoàn/hủy', async () => {
    const res = await get(query()).expect(200)
    expect(res.body.summary).toMatchObject({
      tongDoanhThu: '300000.00',
      tongSoDonHang: 2,
      doanhThuPos: '300000.00',
      doanhThuOnline: '0.00',
      coDuLieuOnline: false,
    })
  })

  it('nhóm theo DAY / WEEK / MONTH không trùng số liệu', async () => {
    const day = await get(query({ nhomTheo: 'DAY' })).expect(200)
    expect(day.body.timeSeries).toHaveLength(2)
    expect(day.body.timeSeries.reduce((s: number, b: { soDonHang: number }) => s + b.soDonHang, 0)).toBe(2)

    const week = await get(query({ nhomTheo: 'WEEK' })).expect(200)
    expect(week.body.timeSeries.reduce((s: number, b: { soDonHang: number }) => s + b.soDonHang, 0)).toBe(2)

    const month = await get(query({ nhomTheo: 'MONTH' })).expect(200)
    expect(month.body.timeSeries).toHaveLength(1)
    expect(month.body.timeSeries[0]).toMatchObject({ thoiGian: '2026-11', tongDoanhThu: '300000.00' })
  })

  it('lọc kênh: ONLINE không có dữ liệu thật thì không tạo doanh thu', async () => {
    const pos = await get(query({ kenhBan: 'POS' })).expect(200)
    expect(pos.body.summary.tongDoanhThu).toBe('300000.00')
    expect(pos.body.channels.map((c: { kenh: string }) => c.kenh)).toEqual(['POS'])

    const online = await get(query({ kenhBan: 'ONLINE' })).expect(200)
    expect(online.body.summary).toMatchObject({ tongDoanhThu: '0.00', tongSoDonHang: 0, coDuLieuOnline: false })
    expect(online.body.channels).toHaveLength(0)
  })

  it('lọc danh mục: phân bổ theo dòng, không cộng cả đơn vào mỗi nhóm', async () => {
    const res = await get(query({ danhMucId: String(categoryAId) })).expect(200)
    expect(res.body.summary.tongDoanhThu).toBe('220000.00')
    expect(res.body.categories).toHaveLength(1)
    expect(res.body.categories[0]).toMatchObject({ danhMucId: categoryAId, soLuongBan: 2, doanhThu: '220000.00' })
  })

  it('thống kê nhóm hàng: tỷ trọng khớp doanh thu thực tế', async () => {
    const res = await get(query()).expect(200)
    const byId = new Map(res.body.categories.map((c: { danhMucId: number }) => [c.danhMucId, c]))
    expect(byId.get(categoryAId)).toMatchObject({ doanhThu: '220000.00', tyTrong: '73.33' })
    expect(byId.get(categoryBId)).toMatchObject({ doanhThu: '80000.00', tyTrong: '26.67' })
    expect(res.body.summary.tongSoDonHang).toBe(2)
  })

  it('validate: từ ngày > đến ngày, ngày sai, khoảng quá 366 ngày → 400', async () => {
    await get({ ...query(), tuNgay: '2026-11-30T00:00:00.000+07:00', denNgay: '2026-11-01T00:00:00.000+07:00' }).expect(400)
    await get({ ...query(), tuNgay: 'khong-phai-ngay' }).expect(400)
    await get({ tuNgay: '2025-01-01T00:00:00.000Z', denNgay: '2027-01-01T00:00:00.000Z' }).expect(400)
  })

  it('phân quyền: 401 khi không token, 403 với các vai trò khác', async () => {
    await request(app).get('/api/admin/bao-cao/doanh-thu').query(query()).expect(401)
    await get(query(), cashierHeaders).expect(403)
    await get(query(), customerHeaders).expect(403)
  })
})
