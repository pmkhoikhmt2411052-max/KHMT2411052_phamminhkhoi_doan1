import { randomUUID } from 'node:crypto'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import { createApp } from '../src/app'
import { prisma } from '../src/config/prisma'
import { assertTestDatabase, createStaffAccount } from './support/db'

const app = createApp()
const PASSWORD = 'MatKhau@123'

const cleanups: Array<() => Promise<unknown>> = []
const stockProductIds: string[] = []
const track = (cleanup: () => Promise<unknown>) => cleanups.push(cleanup)
const suffix = () => randomUUID().slice(0, 8)

const REASON = 'Điều chỉnh tồn kho để kiểm tra sản phẩm hết hàng và chức năng đặt trước UC13.'
const endpoint = '/api/nhap-kho/dieu-chinh-ton-kho'

beforeAll(async () => {
  await assertTestDatabase()
})

afterEach(async () => {
  // Bất biến: tồn hiện tại luôn bằng tổng biến động trong sổ kho.
  for (const productId of stockProductIds) {
    const product = await prisma.sanPham.findUnique({ where: { id: productId } })
    if (!product) continue
    const sum = await prisma.lichSuTonKho.aggregate({
      where: { sanPhamId: productId },
      _sum: { soLuongThayDoi: true },
    })
    expect(product.soLuongTon).toBe(sum._sum.soLuongThayDoi ?? 0)
  }
  stockProductIds.length = 0

  for (const cleanup of [...cleanups].reverse()) await cleanup()
  cleanups.length = 0
})

afterAll(async () => {
  await prisma.$disconnect()
})

async function makeCategory() {
  const row = await prisma.danhMuc.create({
    data: { slug: `dc-${suffix()}`, tenDanhMuc: 'Danh mục điều chỉnh test' },
  })
  track(async () => prisma.danhMuc.deleteMany({ where: { danhMucId: row.danhMucId } }))
  return row
}

async function makeProduct(options: { danhMucId: number; soLuongTon?: number; maSp?: string }) {
  const soLuongTon = options.soLuongTon ?? 0
  const row = await prisma.sanPham.create({
    data: {
      danhMucId: options.danhMucId,
      maSp: options.maSp ?? `SP-${suffix()}`,
      tenSp: 'Sản phẩm điều chỉnh test',
      loaiSp: 'SACH',
      giaBan: 1000,
      soLuongTon,
    },
  })
  if (soLuongTon > 0) {
    await prisma.lichSuTonKho.create({
      data: {
        sanPhamId: row.id,
        loaiBienDong: 'DIEU_CHINH',
        soLuongThayDoi: soLuongTon,
        soLuongTruoc: 0,
        soLuongSau: soLuongTon,
        ghiChu: 'Tồn khởi tạo cho test',
      },
    })
  }
  stockProductIds.push(row.id)
  track(async () => {
    await prisma.lichSuTonKho.deleteMany({ where: { sanPhamId: row.id } })
    await prisma.sanPham.deleteMany({ where: { id: row.id } })
  })
  return row
}

async function makeStaff(role: 'ADMIN' | 'NHAN_VIEN_KHO' | 'THU_NGAN') {
  const account = await createStaffAccount({
    role,
    username: `dc_${suffix()}`,
    password: PASSWORD,
  })
  const nhanVien = await prisma.nhanVien.findUniqueOrThrow({ where: { taiKhoanId: account.id } })
  track(async () => {
    await prisma.lichSuTonKho.deleteMany({ where: { nguoiThucHienId: nhanVien.id } })
    await prisma.nhanVien.deleteMany({ where: { taiKhoanId: account.id } })
    await prisma.taiKhoan.deleteMany({ where: { id: account.id } })
  })
  const res = await request(app)
    .post('/api/auth/dang-nhap')
    .send({ dinhDanh: account.username, matKhau: PASSWORD })
  expect(res.status).toBe(200)
  return { token: res.body.token as string, nhanVienId: nhanVien.id }
}

async function makeCustomer(options: { diemTichLuy?: number } = {}) {
  const username = `kh_dc_${suffix()}`
  const res = await request(app).post('/api/auth/dang-ky').send({
    username,
    password: PASSWORD,
    hoTen: 'Khách điều chỉnh test',
    email: `${username}@example.com`,
  })
  expect(res.status).toBe(201)
  const accountId = res.body.taiKhoan.id as string
  const customerId = res.body.khachHang.id as string
  if (options.diemTichLuy) {
    await prisma.khachHang.update({
      where: { id: customerId },
      data: { diemTichLuy: options.diemTichLuy },
    })
  }
  track(async () => {
    await prisma.donDatTruoc.deleteMany({ where: { khachHangId: customerId } })
    await prisma.donHang.deleteMany({ where: { khachHangId: customerId } })
    await prisma.khachHang.deleteMany({ where: { id: customerId } })
    await prisma.taiKhoan.deleteMany({ where: { id: accountId } })
  })
  return { token: res.body.token as string, customerId }
}

function adjust(token: string, body: object) {
  return request(app).post(endpoint).set('Authorization', `Bearer ${token}`).send(body)
}

async function soLuongTon(productId: string): Promise<number> {
  return (await prisma.sanPham.findUniqueOrThrow({ where: { id: productId } })).soLuongTon
}

async function soDongLichSu(productId: string): Promise<number> {
  return prisma.lichSuTonKho.count({ where: { sanPhamId: productId } })
}

async function tongBienDong(productId: string): Promise<number> {
  const sum = await prisma.lichSuTonKho.aggregate({
    where: { sanPhamId: productId },
    _sum: { soLuongThayDoi: true },
  })
  return sum._sum.soLuongThayDoi ?? 0
}

describe('Điều chỉnh tồn kho (UC07)', () => {
  it('điều chỉnh 15 → 0: ghi đủ sổ kho, giữ DANG_BAN/HOAT_DONG', async () => {
    const category = await makeCategory()
    const product = await makeProduct({ danhMucId: category.danhMucId, soLuongTon: 15 })
    const staff = await makeStaff('NHAN_VIEN_KHO')

    const res = await adjust(staff.token, { sanPhamId: product.id, soLuongMoi: 0, lyDo: REASON })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({
      sanPhamId: product.id,
      maSp: product.maSp,
      soLuongTruoc: 15,
      soLuongSau: 0,
      soLuongThayDoi: -15,
      daThayDoi: true,
    })
    expect(res.body.lichSuId).toBeTruthy()

    const updated = await prisma.sanPham.findUniqueOrThrow({ where: { id: product.id } })
    expect(updated.soLuongTon).toBe(0)
    expect(updated.trangThai).toBe('DANG_BAN')
    expect(updated.giaBan.toString()).toBe('1000')
    const updatedCategory = await prisma.danhMuc.findUniqueOrThrow({
      where: { danhMucId: category.danhMucId },
    })
    expect(updatedCategory.trangThai).toBe('HOAT_DONG')

    const history = await prisma.lichSuTonKho.findUniqueOrThrow({ where: { id: res.body.lichSuId } })
    expect(history).toMatchObject({
      sanPhamId: product.id,
      nguoiThucHienId: staff.nhanVienId,
      loaiBienDong: 'DIEU_CHINH',
      soLuongThayDoi: -15,
      soLuongTruoc: 15,
      soLuongSau: 0,
      ghiChu: REASON,
      phieuNhapId: null,
      donHangId: null,
      phieuKiemKeId: null,
    })
    expect(history.ngayTao).toBeInstanceOf(Date)
  })

  it('điều chỉnh 0 → 10', async () => {
    const category = await makeCategory()
    const product = await makeProduct({ danhMucId: category.danhMucId })
    const admin = await makeStaff('ADMIN')

    const res = await adjust(admin.token, { sanPhamId: product.id, soLuongMoi: 10, lyDo: REASON })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({
      soLuongTruoc: 0,
      soLuongSau: 10,
      soLuongThayDoi: 10,
      daThayDoi: true,
    })
    expect(await soLuongTon(product.id)).toBe(10)
    expect(await soDongLichSu(product.id)).toBe(1)
    expect(await tongBienDong(product.id)).toBe(10)
  })

  it('điều chỉnh 15 → 8', async () => {
    const category = await makeCategory()
    const product = await makeProduct({ danhMucId: category.danhMucId, soLuongTon: 15 })
    const staff = await makeStaff('NHAN_VIEN_KHO')

    const res = await adjust(staff.token, { sanPhamId: product.id, soLuongMoi: 8, lyDo: REASON })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ soLuongTruoc: 15, soLuongSau: 8, soLuongThayDoi: -7 })
    expect(await soLuongTon(product.id)).toBe(8)
    expect(await tongBienDong(product.id)).toBe(8)
  })

  it('từ chối tồn âm và field lạ, không ghi sổ', async () => {
    const category = await makeCategory()
    const product = await makeProduct({ danhMucId: category.danhMucId, soLuongTon: 15 })
    const staff = await makeStaff('NHAN_VIEN_KHO')

    const negative = await adjust(staff.token, { sanPhamId: product.id, soLuongMoi: -1, lyDo: REASON })
    expect(negative.status).toBe(400)
    expect(negative.body.error.code).toBe('VALIDATION_ERROR')

    const extra = await adjust(staff.token, {
      sanPhamId: product.id,
      soLuongMoi: 5,
      lyDo: REASON,
      maNguoiDung: staff.nhanVienId,
    })
    expect(extra.status).toBe(400)

    expect(await soLuongTon(product.id)).toBe(15)
    expect(await soDongLichSu(product.id)).toBe(1)
  })

  it('từ chối số lượng không nguyên', async () => {
    const category = await makeCategory()
    const product = await makeProduct({ danhMucId: category.danhMucId, soLuongTon: 15 })
    const staff = await makeStaff('NHAN_VIEN_KHO')

    const res = await adjust(staff.token, { sanPhamId: product.id, soLuongMoi: 7.5, lyDo: REASON })
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
    expect(await soLuongTon(product.id)).toBe(15)
    expect(await soDongLichSu(product.id)).toBe(1)
  })

  it.each(['KHACH_HANG', 'THU_NGAN'] as const)('từ chối quyền %s', async (role) => {
    const category = await makeCategory()
    const product = await makeProduct({ danhMucId: category.danhMucId, soLuongTon: 15 })
    const token = role === 'KHACH_HANG' ? (await makeCustomer()).token : (await makeStaff(role)).token

    const res = await adjust(token, { sanPhamId: product.id, soLuongMoi: 0, lyDo: REASON })
    expect(res.status).toBe(403)
    expect(res.body.error.code).toBe('FORBIDDEN')
    expect(await soLuongTon(product.id)).toBe(15)
    expect(await soDongLichSu(product.id)).toBe(1)
  })

  it('từ chối sản phẩm không tồn tại', async () => {
    const staff = await makeStaff('NHAN_VIEN_KHO')
    const missingId = randomUUID()

    const res = await adjust(staff.token, { sanPhamId: missingId, soLuongMoi: 10, lyDo: REASON })
    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe('NOT_FOUND')
    expect(await prisma.lichSuTonKho.count({ where: { sanPhamId: missingId } })).toBe(0)
  })

  it('hai yêu cầu đồng thời vẫn giữ tồn khớp sổ kho', async () => {
    const category = await makeCategory()
    const product = await makeProduct({ danhMucId: category.danhMucId, soLuongTon: 15 })
    const staff = await makeStaff('NHAN_VIEN_KHO')

    const [first, second] = await Promise.all([
      adjust(staff.token, { sanPhamId: product.id, soLuongMoi: 0, lyDo: `${REASON} (A)` }),
      adjust(staff.token, { sanPhamId: product.id, soLuongMoi: 10, lyDo: `${REASON} (B)` }),
    ])
    expect(first.status).toBe(200)
    expect(second.status).toBe(200)

    const final = await soLuongTon(product.id)
    expect([0, 10]).toContain(final)
    const changes = await prisma.lichSuTonKho.findMany({
      where: {
        sanPhamId: product.id,
        loaiBienDong: 'DIEU_CHINH',
        ghiChu: { in: [`${REASON} (A)`, `${REASON} (B)`] },
      },
    })
    expect(changes).toHaveLength(2)
    expect(changes.map((row) => row.soLuongSau).sort()).toEqual([0, 10])
    expect(changes.reduce((sum, row) => sum + row.soLuongThayDoi, 0)).toBe(final - 15)
    expect(await tongBienDong(product.id)).toBe(final)
    expect(await soDongLichSu(product.id)).toBe(3)
  })

  it('sổ lịch sử khớp tồn sau nhiều lần điều chỉnh', async () => {
    const category = await makeCategory()
    const product = await makeProduct({ danhMucId: category.danhMucId, soLuongTon: 15 })
    const staff = await makeStaff('NHAN_VIEN_KHO')

    for (const soLuongMoi of [0, 10, 8]) {
      const res = await adjust(staff.token, { sanPhamId: product.id, soLuongMoi, lyDo: REASON })
      expect(res.status).toBe(200)
      expect(await soLuongTon(product.id)).toBe(soLuongMoi)
      expect(await tongBienDong(product.id)).toBe(soLuongMoi)
    }

    const history = await request(app)
      .get(`/api/nhap-kho/lich-su-ton-kho/${product.id}?page=1&pageSize=60`)
      .set('Authorization', `Bearer ${staff.token}`)
    expect(history.status).toBe(200)
    expect(history.body.pagination.total).toBe(4)
    expect(history.body.data[0]).toMatchObject({ soLuongSau: 8, loaiBienDong: 'DIEU_CHINH' })
  })

  it('không đổi giá, trạng thái sản phẩm hay điểm khách hàng', async () => {
    const category = await makeCategory()
    const product = await makeProduct({ danhMucId: category.danhMucId, soLuongTon: 15 })
    const customer = await makeCustomer({ diemTichLuy: 250 })
    const staff = await makeStaff('NHAN_VIEN_KHO')

    const before = await prisma.sanPham.findUniqueOrThrow({ where: { id: product.id } })
    const beforePoints = await prisma.khachHang.findUniqueOrThrow({ where: { id: customer.customerId } })

    const res = await adjust(staff.token, { sanPhamId: product.id, soLuongMoi: 0, lyDo: REASON })
    expect(res.status).toBe(200)

    const after = await prisma.sanPham.findUniqueOrThrow({ where: { id: product.id } })
    expect(after.giaBan.toString()).toBe(before.giaBan.toString())
    expect(after.trangThai).toBe(before.trangThai)
    expect(after.tenSp).toBe(before.tenSp)
    expect(after.nguongTonToiThieu).toBe(before.nguongTonToiThieu)
    const afterPoints = await prisma.khachHang.findUniqueOrThrow({ where: { id: customer.customerId } })
    expect(afterPoints.diemTichLuy).toBe(beforePoints.diemTichLuy)
  })

  it('không ảnh hưởng đơn hàng cũ và biến động kho cũ', async () => {
    const category = await makeCategory()
    const product = await makeProduct({ danhMucId: category.danhMucId, soLuongTon: 15 })
    const customer = await makeCustomer()
    const staff = await makeStaff('NHAN_VIEN_KHO')

    const oldDonHang = await prisma.donHang.create({
      data: {
        maDh: `DH-TEST-${suffix()}`,
        kenhBan: 'ONLINE',
        khachHangId: customer.customerId,
        tenNguoiNhan: 'Khách test',
        sdtNguoiNhan: '0900000000',
        diaChiGiaoHang: 'Địa chỉ test',
        tongTien: 0,
      },
    })
    const oldHistory = await prisma.lichSuTonKho.findFirstOrThrow({
      where: { sanPhamId: product.id },
      orderBy: { ngayTao: 'asc' },
    })

    const res = await adjust(staff.token, { sanPhamId: product.id, soLuongMoi: 8, lyDo: REASON })
    expect(res.status).toBe(200)

    const donHangSau = await prisma.donHang.findUniqueOrThrow({ where: { id: oldDonHang.id } })
    expect(donHangSau).toMatchObject({ maDh: oldDonHang.maDh, trangThai: oldDonHang.trangThai })
    expect(donHangSau.tongTien.toString()).toBe(oldDonHang.tongTien.toString())
    const historySau = await prisma.lichSuTonKho.findUniqueOrThrow({ where: { id: oldHistory.id } })
    expect(historySau).toMatchObject({
      loaiBienDong: oldHistory.loaiBienDong,
      soLuongThayDoi: oldHistory.soLuongThayDoi,
      soLuongTruoc: oldHistory.soLuongTruoc,
      soLuongSau: oldHistory.soLuongSau,
      ghiChu: oldHistory.ghiChu,
    })
    expect(await prisma.lichSuTonKho.count({ where: { sanPhamId: product.id } })).toBe(2)
  })

  it('sau khi chỉnh tồn về 0, khách vẫn đặt trước được (UC13)', async () => {
    const category = await makeCategory()
    const product = await makeProduct({ danhMucId: category.danhMucId, soLuongTon: 15 })
    const staff = await makeStaff('NHAN_VIEN_KHO')
    const customer = await makeCustomer()

    const adjusted = await adjust(staff.token, { sanPhamId: product.id, soLuongMoi: 0, lyDo: REASON })
    expect(adjusted.status).toBe(200)
    const afterAdjust = await prisma.sanPham.findUniqueOrThrow({ where: { id: product.id } })
    expect(afterAdjust.soLuongTon).toBe(0)
    expect(afterAdjust.trangThai).toBe('DANG_BAN')
    expect((await prisma.danhMuc.findUniqueOrThrow({ where: { danhMucId: category.danhMucId } })).trangThai).toBe(
      'HOAT_DONG',
    )

    const datTruoc = await request(app)
      .post('/api/dat-truoc')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({
        sanPhamId: product.id,
        soLuong: 1,
        tenNguoiNhan: 'Khách đặt trước',
        sdtNguoiNhan: '0900000001',
        diaChi: 'Địa chỉ nhận hàng',
      })
    expect(datTruoc.status).toBe(201)
    expect(datTruoc.body.sanPhamId).toBe(product.id)
    expect(await soLuongTon(product.id)).toBe(0)
  })

  it('không ghi biến động giả khi tồn mới bằng tồn hiện tại', async () => {
    const category = await makeCategory()
    const product = await makeProduct({ danhMucId: category.danhMucId, soLuongTon: 15 })
    const staff = await makeStaff('NHAN_VIEN_KHO')

    const res = await adjust(staff.token, { sanPhamId: product.id, soLuongMoi: 15, lyDo: REASON })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({
      soLuongTruoc: 15,
      soLuongSau: 15,
      soLuongThayDoi: 0,
      daThayDoi: false,
      lichSuId: null,
    })
    expect(await soDongLichSu(product.id)).toBe(1)
  })

  it('GET tồn kho trả số lượng chính xác cho form', async () => {
    const category = await makeCategory()
    const product = await makeProduct({ danhMucId: category.danhMucId, soLuongTon: 15 })
    const staff = await makeStaff('NHAN_VIEN_KHO')

    const res = await request(app)
      .get(`/api/nhap-kho/ton-kho/${product.id}`)
      .set('Authorization', `Bearer ${staff.token}`)
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({
      sanPhamId: product.id,
      maSp: product.maSp,
      tenSp: product.tenSp,
      soLuongTon: 15,
      trangThai: 'DANG_BAN',
      danhMuc: { id: category.danhMucId, tenDanhMuc: category.tenDanhMuc, trangThai: 'HOAT_DONG' },
    })

    const missing = await request(app)
      .get(`/api/nhap-kho/ton-kho/${randomUUID()}`)
      .set('Authorization', `Bearer ${staff.token}`)
    expect(missing.status).toBe(404)
  })
})
