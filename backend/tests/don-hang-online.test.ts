import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/app'
import { ONLINE_CONFIG } from '../src/config/online'
import { prisma } from '../src/config/prisma'
import { formatMoney, toDecimal } from '../src/utils/money'
import { assertTestDatabase, cleanDb, createStaffAccount } from './support/db'

const app = createApp()
const PASSWORD = 'MatKhau@123'
const tracks: Array<() => Promise<unknown>> = []
const productIds: string[] = []
const suffix = () => randomUUID().slice(0, 8)
const auth = (token: string) => ({ Authorization: `Bearer ${token}` })
const track = (fn: () => Promise<unknown>) => tracks.push(fn)

beforeAll(async () => {
  await assertTestDatabase()
})

beforeEach(async () => {
  await cleanDb()
})

afterEach(async () => {
  // Bất biến: tồn hiện tại bằng tổng biến động trong sổ kho sau mỗi test.
  for (const productId of productIds) {
    const product = await prisma.sanPham.findUniqueOrThrow({ where: { id: productId } })
    const sum = await prisma.lichSuTonKho.aggregate({
      where: { sanPhamId: productId },
      _sum: { soLuongThayDoi: true },
    })
    expect(product.soLuongTon).toBe(sum._sum.soLuongThayDoi ?? 0)
  }
  productIds.length = 0

  await cleanDb()
  for (const fn of [...tracks].reverse()) await fn()
  tracks.length = 0
})

afterAll(async () => {
  await prisma.$disconnect()
})

// ---------------------------------------------------------------- helpers

async function makeCustomer() {
  const id = suffix()
  const res = await request(app)
    .post('/api/auth/dang-ky')
    .send({
      username: `dh_${id}`,
      password: PASSWORD,
      hoTen: 'Khách đơn online test',
      email: `dh_${id}@example.com`,
    })
  expect(res.status).toBe(201)
  return {
    taiKhoanId: res.body.taiKhoan.id as string,
    khachHangId: res.body.khachHang.id as string,
    token: res.body.token as string,
  }
}

async function makeStaffToken(role: 'ADMIN' | 'THU_NGAN' | 'NHAN_VIEN_KHO') {
  const account = await createStaffAccount({
    role,
    username: `dh_staff_${suffix()}`,
    password: PASSWORD,
  })
  const res = await request(app)
    .post('/api/auth/dang-nhap')
    .send({ dinhDanh: account.username, matKhau: PASSWORD })
  expect(res.status).toBe(200)
  return res.body.token as string
}

async function makeCategory(trangThai: 'HOAT_DONG' | 'TAM_AN' = 'HOAT_DONG') {
  const row = await prisma.danhMuc.create({
    data: { slug: `dh-${suffix()}`, tenDanhMuc: 'Danh mục đơn online test', trangThai },
  })
  track(() => prisma.danhMuc.deleteMany({ where: { danhMucId: row.danhMucId } }))
  return row
}

async function makeProduct(options: {
  danhMucId: number
  giaBan?: string | number
  soLuongTon?: number
  trangThai?: 'DANG_BAN' | 'NGUNG_BAN'
}) {
  const soLuongTon = options.soLuongTon ?? 0
  const row = await prisma.sanPham.create({
    data: {
      danhMucId: options.danhMucId,
      maSp: `DHSP-${suffix()}`,
      tenSp: 'Sách test đơn online',
      loaiSp: 'SACH',
      giaBan: options.giaBan ?? 10000,
      soLuongTon,
      trangThai: options.trangThai ?? 'DANG_BAN',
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
      },
    })
  }
  productIds.push(row.id)
  track(() => prisma.sanPham.deleteMany({ where: { id: row.id } }))
  return row
}

async function themVaoGio(token: string, sanPhamId: string, soLuong: number) {
  const res = await request(app)
    .post('/api/gio-hang/chi-tiet')
    .set(auth(token))
    .send({ sanPhamId, soLuong })
  expect(res.status).toBe(200)
}

function receiver(overrides: Record<string, unknown> = {}) {
  return {
    tenNguoiNhan: 'Nguyen Van A',
    sdtNguoiNhan: '0912345678',
    diaChiGiaoHang: '12 Duong ABC, Quan 1',
    ...overrides,
  }
}

function datHang(body: object, token?: string) {
  const req = request(app).post('/api/don-hang/dat-hang').send(body)
  return token ? req.set(auth(token)) : req
}

async function makeOrder(token: string, overrides: Record<string, unknown> = {}) {
  const res = await datHang(receiver(overrides), token)
  expect(res.status).toBe(201)
  return res.body
}

// ================================================================ quyền

describe('UC14 bước 1 — phân quyền', () => {
  it('từ chối khi chưa đăng nhập hoặc sai vai trò', async () => {
    const id = randomUUID()
    expect((await datHang(receiver())).status).toBe(401)
    expect((await request(app).get('/api/don-hang')).status).toBe(401)
    expect((await request(app).get(`/api/don-hang/${id}`)).status).toBe(401)
    expect((await request(app).patch(`/api/don-hang/${id}/huy`)).status).toBe(401)

    for (const role of ['ADMIN', 'THU_NGAN', 'NHAN_VIEN_KHO'] as const) {
      const token = await makeStaffToken(role)
      expect((await datHang(receiver(), token)).status).toBe(403)
      expect((await request(app).get('/api/don-hang').set(auth(token))).status).toBe(403)
      expect((await request(app).get(`/api/don-hang/${id}`).set(auth(token))).status).toBe(403)
      expect((await request(app).patch(`/api/don-hang/${id}/huy`).set(auth(token))).status).toBe(403)
    }
  })
})

// ================================================================ đặt hàng

describe('UC14 bước 1 — đặt hàng từ giỏ', () => {
  it('chốt giá/tiền ở server, tạo đơn ONLINE chờ thanh toán, chưa trừ tồn và chưa xóa giỏ', async () => {
    const customer = await makeCustomer()
    const category = await makeCategory()
    const p1 = await makeProduct({ danhMucId: category.danhMucId, giaBan: '12345.67', soLuongTon: 10 })
    const p2 = await makeProduct({ danhMucId: category.danhMucId, giaBan: '2000', soLuongTon: 5 })
    await themVaoGio(customer.token, p1.id, 2)
    await themVaoGio(customer.token, p2.id, 3)

    // Giá thay đổi sau khi thêm vào giỏ: đơn phải chốt giá hiện tại, không tin giỏ cũ.
    await prisma.sanPham.update({ where: { id: p1.id }, data: { giaBan: '15000.50' } })

    const res = await datHang(receiver({ ghiChu: 'Giao trong giờ hành chính' }), customer.token)
    expect(res.status).toBe(201)
    const body = res.body
    const expectedTienHang = toDecimal('15000.50').mul(2).add(toDecimal('2000').mul(3))

    expect(body.kenhBan).toBe('ONLINE')
    expect(body.trangThai).toBe('CHO_THANH_TOAN')
    expect(body.tienHang).toBe(formatMoney(expectedTienHang))
    expect(body.tienGiamVoucher).toBe('0.00')
    expect(body.tienGiamDiem).toBe('0.00')
    expect(body.phiVanChuyen).toBe(formatMoney(ONLINE_CONFIG.phiVanChuyen))
    expect(body.tongTien).toBe(formatMoney(expectedTienHang.add(ONLINE_CONFIG.phiVanChuyen)))
    expect(body.diemSuDung).toBe(0)
    expect(body.diemCong).toBe(Math.floor(Number(body.tongTien) / 10000))
    expect(body.tenNguoiNhan).toBe('Nguyen Van A')
    expect(body.sdtNguoiNhan).toBe('0912345678')
    expect(body.diaChiGiaoHang).toBe('12 Duong ABC, Quan 1')
    expect(body.chiTiet).toHaveLength(2)
    const dongP1 = (body.chiTiet as Array<{ sanPhamId: string }>).find((row) => row.sanPhamId === p1.id)
    expect(dongP1).toMatchObject({
      sanPhamId: p1.id,
      donGia: '15000.50',
      soLuong: 2,
      thanhTien: '30001.00',
    })
    expect(body.thanhToan).toMatchObject({
      phuongThuc: 'VNPAY',
      trangThai: 'CHO_XU_LY',
      soTien: body.tongTien,
    })
    expect(body.thanhToan.maGiaoDich).toMatch(/^[A-Z0-9]{1,34}$/)

    const order = await prisma.donHang.findUniqueOrThrow({
      where: { id: body.id },
      include: { chiTietDonHangs: true, thanhToans: true },
    })
    expect(order.khachHangId).toBe(customer.khachHangId)
    expect(order.nhanVienId).toBeNull()
    expect(order.maDh).toMatch(/^DH-\d{8}-[A-Z0-9]{6}$/)
    expect(order.chiTietDonHangs).toHaveLength(2)

    const sp1 = await prisma.sanPham.findUniqueOrThrow({ where: { id: p1.id } })
    expect(sp1.soLuongTon).toBe(10)
    // Chỉ có 2 dòng điều chỉnh lúc tạo sản phẩm; chưa có BAN_HANG.
    expect(await prisma.lichSuTonKho.count()).toBe(2)
    expect(await prisma.lichSuDiem.count()).toBe(0)
    expect(
      await prisma.khachHang.findUniqueOrThrow({ where: { id: customer.khachHangId } }),
    ).toMatchObject({ diemTichLuy: 0 })

    const cart = await request(app).get('/api/gio-hang').set(auth(customer.token))
    expect(cart.body.tongSoLuong).toBe(5)
  })

  it('từ chối mọi trường tiền/voucher/điểm do client gửi lên', async () => {
    const customer = await makeCustomer()
    const category = await makeCategory()
    const product = await makeProduct({ danhMucId: category.danhMucId, giaBan: 10000, soLuongTon: 5 })
    await themVaoGio(customer.token, product.id, 1)

    for (const extra of [
      { maVoucher: 'VOUCHER-01' },
      { tongTien: '1.00' },
      { tienHang: '1.00' },
      { phiVanChuyen: '0' },
      { diemSuDung: 5 },
    ]) {
      const res = await datHang({ ...receiver(), ...extra }, customer.token)
      expect(res.status).toBe(400)
      expect(res.body.error.code).toBe('VALIDATION_ERROR')
    }
    expect(await prisma.donHang.count()).toBe(0)
  })

  it('từ chối nếu tồn không đủ hoặc sản phẩm không còn bán được', async () => {
    const customer = await makeCustomer()
    const category = await makeCategory()
    const product = await makeProduct({ danhMucId: category.danhMucId, giaBan: 10000, soLuongTon: 10 })
    await themVaoGio(customer.token, product.id, 5)

    await prisma.sanPham.update({ where: { id: product.id }, data: { soLuongTon: 2 } })
    await prisma.lichSuTonKho.create({
      data: {
        sanPhamId: product.id,
        loaiBienDong: 'DIEU_CHINH',
        soLuongThayDoi: -8,
        soLuongTruoc: 10,
        soLuongSau: 2,
      },
    })
    const lack = await datHang(receiver(), customer.token)
    expect(lack.status).toBe(409)
    expect(lack.body.error.code).toBe('INSUFFICIENT_STOCK')
    expect(lack.body.error.details.soLuongTon).toBe(2)
    expect(await prisma.donHang.count()).toBe(0)

    await prisma.sanPham.update({ where: { id: product.id }, data: { soLuongTon: 5, trangThai: 'NGUNG_BAN' } })
    await prisma.lichSuTonKho.create({
      data: {
        sanPhamId: product.id,
        loaiBienDong: 'DIEU_CHINH',
        soLuongThayDoi: 3,
        soLuongTruoc: 2,
        soLuongSau: 5,
      },
    })
    const stopped = await datHang(receiver(), customer.token)
    expect(stopped.status).toBe(400)
    expect(stopped.body.error.code).toBe('PRODUCT_NOT_SELLABLE')
    expect(await prisma.donHang.count()).toBe(0)
  })

  it('từ chối giỏ rỗng và thông tin người nhận không hợp lệ', async () => {
    const customer = await makeCustomer()
    const empty = await datHang(receiver(), customer.token)
    expect(empty.status).toBe(400)
    expect(empty.body.error.code).toBe('GIO_HANG_RONG')

    const category = await makeCategory()
    const product = await makeProduct({ danhMucId: category.danhMucId, soLuongTon: 5 })
    await themVaoGio(customer.token, product.id, 1)

    for (const invalid of [
      { ...receiver(), tenNguoiNhan: '' },
      { ...receiver(), sdtNguoiNhan: 'abc' },
      { ...receiver(), diaChiGiaoHang: undefined },
    ]) {
      const res = await datHang(invalid, customer.token)
      expect(res.status).toBe(400)
      expect(res.body.error.code).toBe('VALIDATION_ERROR')
    }
    expect(await prisma.donHang.count()).toBe(0)
  })
})

// ================================================================ xem / hủy / hết hạn

describe('UC14 bước 1 — xem đơn, hủy đơn, hết hạn', () => {
  it('chỉ chủ đơn xem/hủy được; hủy lần hai trả 409', async () => {
    const a = await makeCustomer()
    const b = await makeCustomer()
    const category = await makeCategory()
    const product = await makeProduct({ danhMucId: category.danhMucId, soLuongTon: 5 })
    await themVaoGio(a.token, product.id, 1)
    const order = await makeOrder(a.token)

    const listB = await request(app).get('/api/don-hang').set(auth(b.token))
    expect(listB.status).toBe(200)
    expect(listB.body.data).toEqual([])
    expect((await request(app).get(`/api/don-hang/${order.id}`).set(auth(b.token))).status).toBe(404)

    const detail = await request(app).get(`/api/don-hang/${order.id}`).set(auth(a.token))
    expect(detail.status).toBe(200)
    expect(detail.body.tongTien).toBe(order.tongTien)
    expect(detail.body.trangThai).toBe('CHO_THANH_TOAN')

    expect((await request(app).patch(`/api/don-hang/${order.id}/huy`).set(auth(b.token))).status).toBe(404)
    const canceled = await request(app).patch(`/api/don-hang/${order.id}/huy`).set(auth(a.token))
    expect(canceled.status).toBe(200)
    expect(canceled.body.trangThai).toBe('DA_HUY')
    const again = await request(app).patch(`/api/don-hang/${order.id}/huy`).set(auth(a.token))
    expect(again.status).toBe(409)
    expect(again.body.error.code).toBe('DON_HANG_KHONG_THE_HUY')

    expect(await prisma.sanPham.findUniqueOrThrow({ where: { id: product.id } })).toMatchObject({
      soLuongTon: 5,
    })
    expect(await prisma.lichSuTonKho.count()).toBe(1)
    expect(await prisma.lichSuDiem.count()).toBe(0)
  })

  it('đơn quá hạn tự DA_HUY khi truy cập, đơn còn hạn giữ nguyên', async () => {
    const customer = await makeCustomer()
    const category = await makeCategory()
    const product = await makeProduct({ danhMucId: category.danhMucId, soLuongTon: 5 })
    await themVaoGio(customer.token, product.id, 1)
    const expired = await makeOrder(customer.token)
    const fresh = await makeOrder(customer.token)

    await prisma.$executeRaw`
      UPDATE "DonHang" SET "ngay_tao" = (NOW() AT TIME ZONE 'UTC') - (${ONLINE_CONFIG.timeoutMinutes + 1} * INTERVAL '1 minute')
      WHERE "id" = ${expired.id}
    `

    const list = await request(app).get('/api/don-hang').set(auth(customer.token))
    expect(list.status).toBe(200)
    const byId = new Map<string, { trangThai: string }>(
      (list.body.data as Array<{ id: string; trangThai: string }>).map((row) => [row.id, row]),
    )
    expect(byId.get(expired.id)?.trangThai).toBe('DA_HUY')
    expect(byId.get(fresh.id)?.trangThai).toBe('CHO_THANH_TOAN')

    const detail = await request(app).get(`/api/don-hang/${expired.id}`).set(auth(customer.token))
    expect(detail.body.trangThai).toBe('DA_HUY')
    const huyExpired = await request(app)
      .patch(`/api/don-hang/${expired.id}/huy`)
      .set(auth(customer.token))
    expect(huyExpired.status).toBe(409)

    expect(await prisma.sanPham.findUniqueOrThrow({ where: { id: product.id } })).toMatchObject({
      soLuongTon: 5,
    })
    expect(await prisma.lichSuTonKho.count()).toBe(1)
    expect(await prisma.lichSuDiem.count()).toBe(0)
  })
})
