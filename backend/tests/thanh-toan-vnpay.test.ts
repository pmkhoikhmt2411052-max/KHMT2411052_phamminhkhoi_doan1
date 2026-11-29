import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/app'
import { prisma } from '../src/config/prisma'
import { phanLoaiIpn } from '../src/services/thanh-toan.service'
import { signParams, verifySignature } from '../src/utils/vnpay'
import { assertTestDatabase, cleanDb } from './support/db'

const app = createApp()
const PASSWORD = 'MatKhau@123'
const SECRET = process.env.VNPAY_HASH_SECRET!
const TMN = process.env.VNPAY_TMN_CODE!
const RETURN_URL = process.env.VNPAY_RETURN_URL!
const FRONTEND_URL = process.env.FRONTEND_URL!
const productIds: string[] = []
const suffix = () => randomUUID().slice(0, 8)
const auth = (token: string) => ({ Authorization: `Bearer ${token}` })

beforeAll(async () => {
  await assertTestDatabase()
})

beforeEach(async () => {
  await cleanDb()
})

afterEach(async () => {
  vi.restoreAllMocks()
  // Bất biến: tồn hiện tại bằng tổng biến động trong sổ kho.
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
})

afterAll(async () => {
  await prisma.$disconnect()
})

// ---------------------------------------------------------------- helpers

async function makeCustomer(prefix = 'tt') {
  const id = suffix()
  const res = await request(app).post('/api/auth/dang-ky').send({
    username: `${prefix}_${id}`,
    password: PASSWORD,
    hoTen: 'Khach thanh toan test',
    email: `${prefix}_${id}@example.com`,
  })
  expect(res.status).toBe(201)
  return {
    taiKhoanId: res.body.taiKhoan.id as string,
    khachHangId: res.body.khachHang.id as string,
    token: res.body.token as string,
  }
}

async function makeCategory() {
  return prisma.danhMuc.create({
    data: { slug: `tt-${suffix()}`, tenDanhMuc: 'Danh muc thanh toan test', trangThai: 'HOAT_DONG' },
  })
}

async function makeProduct(danhMucId: number, soLuongTon = 10) {
  const row = await prisma.sanPham.create({
    data: {
      danhMucId,
      maSp: `TTSP-${suffix()}`,
      tenSp: 'Sach test thanh toan',
      loaiSp: 'SACH',
      giaBan: '10000',
      soLuongTon,
      trangThai: 'DANG_BAN',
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
  return row
}

async function makeOrder(token: string, sanPhamId: string, soLuong = 1) {
  const add = await request(app)
    .post('/api/gio-hang/chi-tiet')
    .set(auth(token))
    .send({ sanPhamId, soLuong })
  expect(add.status).toBe(200)
  const res = await request(app)
    .post('/api/don-hang/dat-hang')
    .set(auth(token))
    .send({
      tenNguoiNhan: 'Nguyen Van A',
      sdtNguoiNhan: '0912345678',
      diaChiGiaoHang: '12 Duong ABC, Quan 1',
    })
  expect(res.status).toBe(201)
  return res.body as {
    id: string
    maDh: string
    tongTien: string
    diemCong: number
    thanhToan: { id: string; maGiaoDich: string; trangThai: string }
  }
}

function ipnParams(order: { thanhToan: { maGiaoDich: string } }, overrides: Record<string, string> = {}) {
  const params: Record<string, string> = {
    vnp_TmnCode: TMN,
    vnp_CurrCode: 'VND',
    vnp_Amount: '4000000',
    vnp_BankCode: 'NCB',
    vnp_OrderInfo: 'Thanh toan don hang test',
    vnp_PayDate: '20260101120000',
    vnp_ResponseCode: '00',
    vnp_TransactionNo: '14226112',
    vnp_TransactionStatus: '00',
    vnp_TxnRef: order.thanhToan.maGiaoDich,
    ...overrides,
  }
  params.vnp_SecureHash = signParams(params, SECRET)
  return params
}

function sendIpn(params: Record<string, string>) {
  return request(app).get('/api/thanh-toan/vnpay/ipn').query(params)
}

function sendReturn(params: Record<string, string>) {
  return request(app).get('/api/thanh-toan/vnpay/return').query(params)
}

function taoUrl(token: string, donHangId: string) {
  return request(app).post('/api/thanh-toan/vnpay/url').set(auth(token)).send({ donHangId })
}

async function setupOrder() {
  const customer = await makeCustomer()
  const category = await makeCategory()
  const product = await makeProduct(category.danhMucId)
  const order = await makeOrder(customer.token, product.id)
  const before = await snapshot(order.id, customer.khachHangId, product.id)
  return { customer, product, order, before }
}

/** Chứng minh không sinh attempt mới: vẫn một bản ghi, cùng TxnRef, đang chờ xác nhận. */
async function expectKhongRetry(
  customer: { token: string; khachHangId: string },
  productId: string,
  order: { id: string; thanhToan: { maGiaoDich: string } },
  before: Snapshot,
): Promise<void> {
  const res = await taoUrl(customer.token, order.id)
  expect(res.status).toBe(200)
  expect(res.body.maGiaoDich).toBe(order.thanhToan.maGiaoDich)
  expect(res.body.dangChoXacNhan).toBe(true)
  const after = await snapshot(order.id, customer.khachHangId, productId)
  expect(after).toEqual(before)
  expect(after.payments).toHaveLength(1)
}

async function snapshot(orderId: string, khachHangId: string, sanPhamId: string) {
  const [order, payments, product, customer, stockLogs, pointLogs, cartLines] = await Promise.all([
    prisma.donHang.findUniqueOrThrow({ where: { id: orderId } }),
    prisma.thanhToan.findMany({ where: { donHangId: orderId }, orderBy: { thoiGian: 'asc' } }),
    prisma.sanPham.findUniqueOrThrow({ where: { id: sanPhamId } }),
    prisma.khachHang.findUniqueOrThrow({ where: { id: khachHangId } }),
    prisma.lichSuTonKho.count({ where: { donHangId: orderId } }),
    prisma.lichSuDiem.count({ where: { donHangId: orderId } }),
    prisma.chiTietGioHang.findMany({
      where: { gioHang: { khachHangId } },
      select: { sanPhamId: true, soLuong: true },
    }),
  ])
  return {
    order: order.trangThai,
    payments: payments.map((row) => ({ trangThai: row.trangThai, maPhanHoi: row.maPhanHoi })),
    choXuLy: payments.filter((row) => row.trangThai === 'CHO_XU_LY').length,
    thanhCong: payments.filter((row) => row.trangThai === 'THANH_CONG').length,
    thatBai: payments.filter((row) => row.trangThai === 'THAT_BAI').length,
    soLuongTon: product.soLuongTon,
    diem: customer.diemTichLuy,
    stockLogs,
    pointLogs,
    cartLines,
  }
}

type Snapshot = Awaited<ReturnType<typeof snapshot>>

/** Kiểm tra đủ 8 nhóm dữ liệu: đơn, thanh toán, tồn, sổ kho, điểm, sổ điểm, giỏ, số attempt. */
function expectKhongCoHieuUng(before: Snapshot, after: Snapshot): void {
  expect(after.order).toBe(before.order)
  expect(after.payments).toEqual(before.payments)
  expect(after.choXuLy).toBe(1)
  expect(after.thanhCong).toBe(0)
  expect(after.thatBai).toBe(0)
  expect(after.soLuongTon).toBe(before.soLuongTon)
  expect(after.stockLogs).toBe(before.stockLogs)
  expect(after.diem).toBe(before.diem)
  expect(after.pointLogs).toBe(before.pointLogs)
  expect(after.cartLines).toEqual(before.cartLines)
}

async function expectChoDoiSoat(
  customer: { token: string; khachHangId: string },
  productId: string,
  order: { id: string; thanhToan: { maGiaoDich: string } },
  before: Snapshot,
): Promise<void> {
  expectKhongCoHieuUng(before, await snapshot(order.id, customer.khachHangId, productId))
  await expectKhongRetry(customer, productId, order, before)
}

// ================================================================ tạo URL

describe('UC14 bước 2 — tạo URL thanh toán', () => {
  it('từ chối khi chưa đăng nhập / sai vai trò / gửi amount từ client', async () => {
    const customer = await makeCustomer()
    const category = await makeCategory()
    const product = await makeProduct(category.danhMucId)
    const order = await makeOrder(customer.token, product.id)
    expect((await request(app).post('/api/thanh-toan/vnpay/url').send({ donHangId: order.id })).status).toBe(401)
    expect((await taoUrl(customer.token, order.id)).status).toBe(200)
    expect(
      (await request(app)
        .post('/api/thanh-toan/vnpay/url')
        .set(auth(customer.token))
        .send({ donHangId: order.id, tongTien: '1' })).status,
    ).toBe(400)
  })

  it('trả URL sandbox với tham số đúng và chữ ký hợp lệ', async () => {
    const customer = await makeCustomer()
    const category = await makeCategory()
    const product = await makeProduct(category.danhMucId)
    const order = await makeOrder(customer.token, product.id)
    const res = await taoUrl(customer.token, order.id)
    expect(res.status).toBe(200)
    const url = new URL(res.body.paymentUrl as string)
    expect(`${url.origin}${url.pathname}`).toBe('https://sandbox.vnpayment.vn/paymentv2/vpcpay.html')
    const q = Object.fromEntries(url.searchParams)
    expect(q.vnp_Version).toBe('2.1.0')
    expect(q.vnp_Command).toBe('pay')
    expect(q.vnp_TmnCode).toBe(TMN)
    expect(q.vnp_Amount).toBe('4000000')
    expect(q.vnp_CurrCode).toBe('VND')
    expect(q.vnp_ReturnUrl).toBe(RETURN_URL)
    expect(q.vnp_TxnRef).toBe(order.thanhToan.maGiaoDich)
    expect(q.vnp_OrderInfo).toBe(`Thanh toan don hang ${order.maDh}`)
    expect(q.vnp_OrderInfo).toMatch(/^[A-Za-z0-9 :._-]+$/)
    expect(q.vnp_CreateDate).toMatch(/^\d{14}$/)
    expect(q.vnp_ExpireDate).toMatch(/^\d{14}$/)
    const { vnp_SecureHash, vnp_SecureHashType: _ignored, ...signed } = q
    expect(verifySignature(signed, SECRET)).toBe(false) // đã thiếu hash
    expect(verifySignature({ ...signed, vnp_SecureHash }, SECRET)).toBe(true)
  })

  it('gọi đồng thời vẫn dùng chung một attempt đang chờ, không tạo thêm giao dịch', async () => {
    const customer = await makeCustomer()
    const category = await makeCategory()
    const product = await makeProduct(category.danhMucId)
    const order = await makeOrder(customer.token, product.id)
    const [a, b] = await Promise.all([taoUrl(customer.token, order.id), taoUrl(customer.token, order.id)])
    expect([a.status, b.status].sort()).toEqual([200, 200])
    expect(a.body.maGiaoDich).toBe(order.thanhToan.maGiaoDich)
    expect(b.body.maGiaoDich).toBe(order.thanhToan.maGiaoDich)
    const count = await prisma.thanhToan.count({ where: { donHangId: order.id } })
    expect(count).toBe(1)
  })

  it('không cho khách khác tạo URL cho đơn của người khác', async () => {
    const owner = await makeCustomer('owner')
    const other = await makeCustomer('other')
    const category = await makeCategory()
    const product = await makeProduct(category.danhMucId)
    const order = await makeOrder(owner.token, product.id)
    expect((await taoUrl(other.token, order.id)).status).toBe(404)
    expect((await request(app).get(`/api/don-hang/${order.id}`).set(auth(other.token))).status).toBe(404)
    const own = await request(app).get(`/api/don-hang/${order.id}`).set(auth(owner.token))
    expect(own.status).toBe(200)
    expect(own.body.thanhToan.trangThai).toBe('CHO_XU_LY')
  })
})

// ================================================================ return

describe('UC14 bước 2 — Return URL chỉ xác minh, không xác nhận', () => {
  it('kể cả response code 00 cũng không đổi DB', async () => {
    const customer = await makeCustomer()
    const category = await makeCategory()
    const product = await makeProduct(category.danhMucId)
    const order = await makeOrder(customer.token, product.id)
    const before = await snapshot(order.id, customer.khachHangId, product.id)
    const res = await sendReturn(ipnParams(order))
    expect(res.status).toBe(302)
    expect(new URL(res.headers.location).origin).toBe(new URL(FRONTEND_URL).origin)
    expect(new URL(res.headers.location).searchParams.get('donHangId')).toBe(order.id)
    expect(new URL(res.headers.location).searchParams.get('ketQua')).toBeNull()
    expect(await snapshot(order.id, customer.khachHangId, product.id)).toEqual(before)
  })

  it('payload Return thực tế (không có vnp_CurrCode) vẫn được xác minh', async () => {
    const customer = await makeCustomer()
    const category = await makeCategory()
    const product = await makeProduct(category.danhMucId)
    const order = await makeOrder(customer.token, product.id)
    const params = ipnParams(order)
    delete params.vnp_CurrCode
    params.vnp_SecureHash = signParams(params, SECRET)
    const res = await sendReturn(params)
    expect(res.status).toBe(302)
    expect(new URL(res.headers.location).searchParams.get('donHangId')).toBe(order.id)
  })

  it('sai chữ ký thì redirect lỗi và không đổi DB', async () => {
    const customer = await makeCustomer()
    const category = await makeCategory()
    const product = await makeProduct(category.danhMucId)
    const order = await makeOrder(customer.token, product.id)
    const before = await snapshot(order.id, customer.khachHangId, product.id)
    const params = ipnParams(order)
    params.vnp_SecureHash = 'a'.repeat(128)
    const res = await sendReturn(params)
    expect(res.status).toBe(302)
    expect(new URL(res.headers.location).searchParams.get('loi')).toBe('chu-ky-khong-hop-le')
    expect(await snapshot(order.id, customer.khachHangId, product.id)).toEqual(before)
  })
})

// ================================================================ IPN

describe('UC14 bước 2 — IPN xác minh và idempotency', () => {
  it('IPN hợp lệ: cập nhật thanh toán, trừ tồn, ghi sổ, cộng điểm, xóa giỏ đúng một lần', async () => {
    const customer = await makeCustomer()
    const category = await makeCategory()
    const product = await makeProduct(category.danhMucId)
    const order = await makeOrder(customer.token, product.id)
    const before = await snapshot(order.id, customer.khachHangId, product.id)
    expect(before.payments[0].trangThai).toBe('CHO_XU_LY')
    expect(before.cartLines).toHaveLength(1)

    const res = await sendIpn(ipnParams(order))
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ RspCode: '00', Message: 'Confirm Success' })
    const after = await snapshot(order.id, customer.khachHangId, product.id)
    expect(after.order).toBe('DA_THANH_TOAN')
    expect(after.payments).toEqual([{ trangThai: 'THANH_CONG', maPhanHoi: '00' }])
    expect(after.soLuongTon).toBe(before.soLuongTon - 1)
    expect(after.stockLogs).toBe(1)
    expect(after.diem).toBe(before.diem + order.diemCong)
    expect(after.pointLogs).toBe(1)
    expect(after.cartLines).toHaveLength(0)

    const again = await sendIpn(ipnParams(order))
    expect(again.body.RspCode).toBe('02')
    expect(await snapshot(order.id, customer.khachHangId, product.id)).toEqual(after)
  })

  it('IPN không có vnp_CurrCode vẫn xác nhận (VNPay chỉ hỗ trợ VND)', async () => {
    const customer = await makeCustomer()
    const category = await makeCategory()
    const product = await makeProduct(category.danhMucId)
    const order = await makeOrder(customer.token, product.id)
    const params = ipnParams(order)
    delete params.vnp_CurrCode
    params.vnp_SecureHash = signParams(params, SECRET)
    expect((await sendIpn(params)).body.RspCode).toBe('00')
    expect((await prisma.donHang.findUniqueOrThrow({ where: { id: order.id } })).trangThai).toBe(
      'DA_THANH_TOAN',
    )
  })

  it('Return sau IPN không chạy lại hiệu ứng', async () => {
    const customer = await makeCustomer()
    const category = await makeCategory()
    const product = await makeProduct(category.danhMucId)
    const order = await makeOrder(customer.token, product.id)
    expect((await sendIpn(ipnParams(order))).body.RspCode).toBe('00')
    const after = await snapshot(order.id, customer.khachHangId, product.id)
    expect((await sendReturn(ipnParams(order))).status).toBe(302)
    expect(await snapshot(order.id, customer.khachHangId, product.id)).toEqual(after)
  })

  it('IPN/Return đồng thời: một lần hiệu ứng, không deadlock', async () => {
    const customer = await makeCustomer()
    const category = await makeCategory()
    const product = await makeProduct(category.danhMucId)
    const order = await makeOrder(customer.token, product.id)
    const params = ipnParams(order)
    const [ipn, ret] = await Promise.all([sendIpn(params), sendReturn(params)])
    expect(ipn.body.RspCode).toBe('00')
    expect(ret.status).toBe(302)
    const after = await snapshot(order.id, customer.khachHangId, product.id)
    expect(after.order).toBe('DA_THANH_TOAN')
    expect(after.stockLogs).toBe(1)
    expect(after.pointLogs).toBe(1)
    expect(after.payments.filter((p) => p.trangThai === 'THANH_CONG')).toHaveLength(1)
  })

  it('sai chữ ký / sai tiền / sai TmnCode / sai tiền tệ không đổi trạng thái', async () => {
    const customer = await makeCustomer()
    const category = await makeCategory()
    const product = await makeProduct(category.danhMucId)
    const order = await makeOrder(customer.token, product.id)
    const before = await snapshot(order.id, customer.khachHangId, product.id)

    const badSignature = ipnParams(order)
    badSignature.vnp_SecureHash = 'b'.repeat(128)
    expect((await sendIpn(badSignature)).body.RspCode).toBe('97')

    expect((await sendIpn(ipnParams(order, { vnp_Amount: '4000001' }))).body.RspCode).toBe('04')
    expect((await sendIpn(ipnParams(order, { vnp_TmnCode: 'WRONG01' }))).body.RspCode).toBe('99')
    expect((await sendIpn(ipnParams(order, { vnp_CurrCode: 'USD' }))).body.RspCode).toBe('99')
    expect((await sendIpn({})).body.RspCode).toBe('99')
    expect(await snapshot(order.id, customer.khachHangId, product.id)).toEqual(before)
  })

  it('sau khi đã xác nhận, amount sai vẫn trả 04 (không bỏ qua kiểm tra)', async () => {
    const customer = await makeCustomer()
    const category = await makeCategory()
    const product = await makeProduct(category.danhMucId)
    const order = await makeOrder(customer.token, product.id)
    expect((await sendIpn(ipnParams(order))).body.RspCode).toBe('00')
    expect((await sendIpn(ipnParams(order, { vnp_Amount: '5000000' }))).body.RspCode).toBe('04')
  })

  it('TxnRef không tồn tại trả 01', async () => {
    const params = ipnParams({ thanhToan: { maGiaoDich: 'VN' + '0'.repeat(32) } })
    expect((await sendIpn(params)).body.RspCode).toBe('01')
  })

  it('responseCode 07: ghi nhận thanh toán, chuyển CHO_HOAN_TIEN, không trừ tồn/điểm/giỏ', async () => {
    const customer = await makeCustomer()
    const category = await makeCategory()
    const product = await makeProduct(category.danhMucId)
    const order = await makeOrder(customer.token, product.id)
    const before = await snapshot(order.id, customer.khachHangId, product.id)
    const params = ipnParams(order, { vnp_ResponseCode: '07' })
    expect((await sendIpn(params)).body.RspCode).toBe('00')
    const after = await snapshot(order.id, customer.khachHangId, product.id)
    expect(after.order).toBe('CHO_HOAN_TIEN')
    expect(after.payments[0].trangThai).toBe('THANH_CONG')
    expect(after.soLuongTon).toBe(before.soLuongTon)
    expect(after.diem).toBe(before.diem)
    expect(after.stockLogs).toBe(0)
    expect(after.pointLogs).toBe(0)
    expect(after.cartLines).toHaveLength(1)
    expect((await sendIpn(params)).body.RspCode).toBe('02')
  })

  it('TransactionStatus 01: giữ CHO_XU_LY và không mở attempt mới', async () => {
    const customer = await makeCustomer()
    const category = await makeCategory()
    const product = await makeProduct(category.danhMucId)
    const order = await makeOrder(customer.token, product.id)
    const before = await snapshot(order.id, customer.khachHangId, product.id)
    expect((await sendIpn(ipnParams(order, { vnp_TransactionStatus: '01' }))).body.RspCode).toBe('00')
    expect(await snapshot(order.id, customer.khachHangId, product.id)).toEqual(before)
    const retry = await taoUrl(customer.token, order.id)
    expect(retry.status).toBe(200)
    expect(retry.body.dangChoXacNhan).toBe(true)
    expect(retry.body.thongBao).toContain('đang chờ VNPAY xác nhận')
    expect(retry.body.maGiaoDich).toBe(order.thanhToan.maGiaoDich)
    expect(await prisma.thanhToan.count({ where: { donHangId: order.id } })).toBe(1)
  })

  it('24 + 02: thất bại cuối cùng THEN THAT_BAI, retry dùng TxnRef mới', async () => {
    const customer = await makeCustomer()
    const category = await makeCategory()
    const product = await makeProduct(category.danhMucId)
    const order = await makeOrder(customer.token, product.id)
    const failedTxnRef = order.thanhToan.maGiaoDich
    expect(
      (await sendIpn(ipnParams(order, { vnp_ResponseCode: '24', vnp_TransactionStatus: '02' }))).body
        .RspCode,
    ).toBe('00')
    const afterFail = await snapshot(order.id, customer.khachHangId, product.id)
    expect(afterFail.order).toBe('CHO_THANH_TOAN')
    expect(afterFail.payments[0].trangThai).toBe('THAT_BAI')
    expect(afterFail.soLuongTon).toBe(10)

    const retry = await taoUrl(customer.token, order.id)
    expect(retry.status).toBe(200)
    expect(retry.body.maGiaoDich).not.toBe(failedTxnRef)
    expect(await prisma.thanhToan.count({ where: { donHangId: order.id } })).toBe(2)

    const retried = { ...order, thanhToan: { ...order.thanhToan, maGiaoDich: retry.body.maGiaoDich } }
    expect((await sendIpn(ipnParams(retried))).body.RspCode).toBe('00')
    const afterSuccess = await snapshot(order.id, customer.khachHangId, product.id)
    expect(afterSuccess.order).toBe('DA_THANH_TOAN')
    expect(afterSuccess.soLuongTon).toBe(9)
    expect(afterSuccess.stockLogs).toBe(1)
  })

  // ============================================ DTO chọn attempt đúng sau retry

  function chiTiet(token: string, donHangId: string) {
    return request(app).get(`/api/don-hang/${donHangId}`).set(auth(token))
  }

  /** Tạo attempt cũ THAT_BAI rồi retry sang attempt CHO_XU_LY mới. */
  async function thatBaiRoiRetry() {
    const customer = await makeCustomer()
    const category = await makeCategory()
    const product = await makeProduct(category.danhMucId)
    const order = await makeOrder(customer.token, product.id)
    const maCu = order.thanhToan.maGiaoDich
    expect(
      (await sendIpn(ipnParams(order, { vnp_ResponseCode: '24', vnp_TransactionStatus: '02' }))).body
        .RspCode,
    ).toBe('00')
    // Cố định mốc thời gian để phép so sánh "mới hơn" không phụ thuộc vào độ trễ giữa 2 request.
    await prisma.thanhToan.update({
      where: { maGiaoDich: maCu },
      data: { thoiGian: new Date(Date.now() - 60_000) },
    })
    const retry = await taoUrl(customer.token, order.id)
    expect(retry.status).toBe(200)
    expect(retry.body.maGiaoDich).not.toBe(maCu)
    return { customer, product, order, maCu, retry }
  }

  describe('UC14 — DTO chọn đúng lần thanh toán trong chi tiết đơn', () => {
    it('THAT_BAI cũ + CHO_XU_LY mới: GET trả attempt mới và không tạo thêm attempt', async () => {
      const { customer, order, maCu, retry } = await thatBaiRoiRetry()
      const soLuongTruoc = await prisma.thanhToan.count({ where: { donHangId: order.id } })

      const detail = await chiTiet(customer.token, order.id)
      expect(detail.status).toBe(200)
      expect(detail.body.thanhToan).toMatchObject({
        maGiaoDich: retry.body.maGiaoDich,
        trangThai: 'CHO_XU_LY',
      })
      expect(detail.body.thanhToan.maGiaoDich).not.toBe(maCu)
      expect(await prisma.thanhToan.count({ where: { donHangId: order.id } })).toBe(soLuongTruoc)
    })

    it('THAT_BAI cũ + THAT_BAI mới: GET trả đúng attempt mới nhất', async () => {
      const { customer, order, maCu, retry } = await thatBaiRoiRetry()
      const moi = { ...order, thanhToan: { ...order.thanhToan, maGiaoDich: retry.body.maGiaoDich } }
      expect(
        (await sendIpn(ipnParams(moi, { vnp_ResponseCode: '24', vnp_TransactionStatus: '02' }))).body
          .RspCode,
      ).toBe('00')

      const detail = await chiTiet(customer.token, order.id)
      expect(detail.body.thanhToan).toMatchObject({
        maGiaoDich: retry.body.maGiaoDich,
        trangThai: 'THAT_BAI',
      })
      expect(detail.body.thanhToan.maGiaoDich).not.toBe(maCu)
    })

    it('đã có THANH_CONG sau retry: DTO vẫn ưu tiên kết quả thành công', async () => {
      const { customer, order, retry } = await thatBaiRoiRetry()
      const moi = { ...order, thanhToan: { ...order.thanhToan, maGiaoDich: retry.body.maGiaoDich } }
      expect((await sendIpn(ipnParams(moi))).body.RspCode).toBe('00')

      const rows = await prisma.thanhToan.findMany({
        where: { donHangId: order.id },
        orderBy: { thoiGian: 'asc' },
      })
      expect(rows.map((row) => row.trangThai)).toEqual(['THAT_BAI', 'THANH_CONG'])
      const detail = await chiTiet(customer.token, order.id)
      expect(detail.body.thanhToan).toMatchObject({
        maGiaoDich: retry.body.maGiaoDich,
        trangThai: 'THANH_CONG',
      })
    })

    it('IPN thành công sau retry: GET đọc được DA_THANH_TOAN và attempt THANH_CONG', async () => {
      const { customer, order, retry } = await thatBaiRoiRetry()
      const moi = { ...order, thanhToan: { ...order.thanhToan, maGiaoDich: retry.body.maGiaoDich } }
      expect((await sendIpn(ipnParams(moi))).body.RspCode).toBe('00')

      const doc = await chiTiet(customer.token, order.id)
      expect(doc.status).toBe(200)
      expect(doc.body.trangThai).toBe('DA_THANH_TOAN')
      expect(doc.body.thanhToan.trangThai).toBe('THANH_CONG')
      // GET lặp lại (như trang kết quả tự poll) vẫn trả cùng một kết quả.
      expect((await chiTiet(customer.token, order.id)).body.thanhToan).toEqual(doc.body.thanhToan)
    })

    it('callback của attempt cũ không làm đổi trạng thái attempt mới đang chờ', async () => {
      const { customer, order, maCu, retry } = await thatBaiRoiRetry()
      const cu = { ...order, thanhToan: { ...order.thanhToan, maGiaoDich: maCu } }
      expect((await sendIpn(ipnParams(cu))).body.RspCode).toBe('02')

      const detail = await chiTiet(customer.token, order.id)
      expect(detail.body.thanhToan).toMatchObject({
        maGiaoDich: retry.body.maGiaoDich,
        trangThai: 'CHO_XU_LY',
      })
      expect(await prisma.thanhToan.count({ where: { donHangId: order.id } })).toBe(2)
    })
  })

  it('đơn đã hủy/hết hạn mà VNPAY báo thu tiền: CHO_HOAN_TIEN, không hiệu ứng', async () => {
    const customer = await makeCustomer()
    const category = await makeCategory()
    const product = await makeProduct(category.danhMucId)
    const order = await makeOrder(customer.token, product.id)
    const cancelled = await request(app)
      .patch(`/api/don-hang/${order.id}/huy`)
      .set(auth(customer.token))
    expect(cancelled.status).toBe(200)
    const before = await snapshot(order.id, customer.khachHangId, product.id)
    expect((await sendIpn(ipnParams(order))).body.RspCode).toBe('00')
    const after = await snapshot(order.id, customer.khachHangId, product.id)
    expect(after.order).toBe('CHO_HOAN_TIEN')
    expect(after.payments[0].trangThai).toBe('THANH_CONG')
    expect(after.soLuongTon).toBe(before.soLuongTon)
    expect(after.diem).toBe(before.diem)
    expect(after.stockLogs).toBe(0)
    expect(after.pointLogs).toBe(0)
    expect(after.cartLines).toHaveLength(1)
  })

  it('thiếu tồn sau khi thu tiền: rollback bán hàng, ghi CHO_HOAN_TIEN riêng', async () => {
    const customer = await makeCustomer()
    const category = await makeCategory()
    const product = await makeProduct(category.danhMucId, 1)
    const order = await makeOrder(customer.token, product.id, 1)
    // Giảm tồn xuống 0 bằng một biến động hợp lệ trong sổ kho.
    await prisma.sanPham.update({ where: { id: product.id }, data: { soLuongTon: 0 } })
    await prisma.lichSuTonKho.create({
      data: {
        sanPhamId: product.id,
        loaiBienDong: 'DIEU_CHINH',
        soLuongThayDoi: -1,
        soLuongTruoc: 1,
        soLuongSau: 0,
      },
    })
    const before = await snapshot(order.id, customer.khachHangId, product.id)
    expect((await sendIpn(ipnParams(order))).body.RspCode).toBe('00')
    const after = await snapshot(order.id, customer.khachHangId, product.id)
    expect(after.order).toBe('CHO_HOAN_TIEN')
    expect(after.payments[0].trangThai).toBe('THANH_CONG')
    expect(after.soLuongTon).toBe(0)
    expect(after.diem).toBe(before.diem)
    // Không có LichSuTonKho(BAN_HANG) gắn với đơn; chỉ còn dòng điều chỉnh của test.
    expect(after.stockLogs).toBe(0)
    expect(
      await prisma.lichSuTonKho.count({
        where: { sanPhamId: product.id, loaiBienDong: 'BAN_HANG' },
      }),
    ).toBe(0)
    expect(after.pointLogs).toBe(0)
    expect(after.cartLines).toHaveLength(1)
  })

  it('khách BI_KHOA tại thời điểm callback: vẫn ghi nhận, không cộng điểm', async () => {
    const customer = await makeCustomer()
    const category = await makeCategory()
    const product = await makeProduct(category.danhMucId)
    const order = await makeOrder(customer.token, product.id)
    await prisma.khachHang.update({
      where: { id: customer.khachHangId },
      data: { trangThai: 'BI_KHOA' },
    })
    const before = await snapshot(order.id, customer.khachHangId, product.id)
    expect((await sendIpn(ipnParams(order))).body.RspCode).toBe('00')
    const after = await snapshot(order.id, customer.khachHangId, product.id)
    expect(after.order).toBe('DA_THANH_TOAN')
    expect(after.payments[0].trangThai).toBe('THANH_CONG')
    expect(after.soLuongTon).toBe(before.soLuongTon - 1)
    expect(after.stockLogs).toBe(1)
    expect(after.diem).toBe(before.diem)
    expect(after.pointLogs).toBe(0)
    expect(after.cartLines).toHaveLength(0)
  })

  it('IPN lặp đồng thời chỉ tạo một bộ hiệu ứng', async () => {
    const customer = await makeCustomer()
    const category = await makeCategory()
    const product = await makeProduct(category.danhMucId)
    const order = await makeOrder(customer.token, product.id)
    const params = ipnParams(order)
    const results = await Promise.all([sendIpn(params), sendIpn(params), sendIpn(params)])
    expect(results.map((r) => r.body.RspCode).sort()).toEqual(['00', '02', '02'])
    const after = await snapshot(order.id, customer.khachHangId, product.id)
    expect(after.order).toBe('DA_THANH_TOAN')
    expect(after.stockLogs).toBe(1)
    expect(after.pointLogs).toBe(1)
    expect(after.payments.filter((p) => p.trangThai === 'THANH_CONG')).toHaveLength(1)
  })
})

// ================================================== bảng phân loại theo cặp mã

describe('UC14 IPN — phanLoaiIpn theo cặp ResponseCode + TransactionStatus', () => {
  it('chỉ 00+00 là THANH_CONG, chỉ 07+00 là NGHI_NGOR', () => {
    expect(phanLoaiIpn('00', '00')).toBe('THANH_CONG')
    expect(phanLoaiIpn('07', '00')).toBe('NGHI_NGOR')
    expect(phanLoaiIpn('00', '02')).not.toBe('THANH_CONG')
    expect(phanLoaiIpn('07', '02')).not.toBe('NGHI_NGOR')
    expect(phanLoaiIpn('24', '00')).not.toBe('THANH_CONG')
  })

  it('chỉ status 02 + mã lỗi cuối đã tài liệu hóa là THAT_BAI_CUOI', () => {
    for (const code of ['09', '10', '11', '12', '13', '24', '51', '65', '75', '79', '99']) {
      expect(phanLoaiIpn(code, '02')).toBe('THAT_BAI_CUOI')
      expect(phanLoaiIpn(code, '04')).toBe('CHO_DOI_SOAT')
      expect(phanLoaiIpn(code, '00')).toBe('CHO_DOI_SOAT')
    }
    expect(phanLoaiIpn('00', '02')).toBe('CHO_DOI_SOAT')
    expect(phanLoaiIpn('07', '02')).toBe('CHO_DOI_SOAT')
    expect(phanLoaiIpn('01', '02')).toBe('CHO_DOI_SOAT')
  })

  it('mọi status chờ/hoàn tiền/lạ đều là CHO_DOI_SOAT', () => {
    for (const status of ['01', '04', '05', '06', '07', '09', '42']) {
      expect(phanLoaiIpn('24', status)).toBe('CHO_DOI_SOAT')
      expect(phanLoaiIpn('00', status)).toBe('CHO_DOI_SOAT')
      expect(phanLoaiIpn('07', status)).toBe('CHO_DOI_SOAT')
    }
  })
})

// ========================================== 17 trường hợp phân loại IPN thực tế

describe('UC14 IPN — chính sách cặp mã: 17 trường hợp bắt buộc', () => {
  it('1. 00+00: thành công đúng một lần, đủ bộ hiệu ứng', async () => {
    const { customer, product, order, before } = await setupOrder()
    expect((await sendIpn(ipnParams(order))).body.RspCode).toBe('00')
    const after = await snapshot(order.id, customer.khachHangId, product.id)
    expect(after.order).toBe('DA_THANH_TOAN')
    expect(after.payments).toEqual([{ trangThai: 'THANH_CONG', maPhanHoi: '00' }])
    expect(after.choXuLy).toBe(0)
    expect(after.thanhCong).toBe(1)
    expect(after.soLuongTon).toBe(before.soLuongTon - 1)
    expect(after.stockLogs).toBe(1)
    expect(after.diem).toBe(before.diem + order.diemCong)
    expect(after.pointLogs).toBe(1)
    expect(after.cartLines).toHaveLength(0)
    expect((await sendIpn(ipnParams(order))).body.RspCode).toBe('02')
    expect(await snapshot(order.id, customer.khachHangId, product.id)).toEqual(after)
    expect((await taoUrl(customer.token, order.id)).status).toBe(409)
    expect(await prisma.thanhToan.count({ where: { donHangId: order.id } })).toBe(1)
    expect(product.id).toBeTruthy()
  })

  it('2. 07+00: CHO_HOAN_TIEN, không có hiệu ứng bán hàng, không retry', async () => {
    const { customer, product, order, before } = await setupOrder()
    const params = ipnParams(order, { vnp_ResponseCode: '07', vnp_TransactionStatus: '00' })
    expect((await sendIpn(params)).body.RspCode).toBe('00')
    const after = await snapshot(order.id, customer.khachHangId, product.id)
    expect(after.order).toBe('CHO_HOAN_TIEN')
    expect(after.payments).toEqual([{ trangThai: 'THANH_CONG', maPhanHoi: '07' }])
    expect(after.choXuLy).toBe(0)
    expect(after.thanhCong).toBe(1)
    expect(after.soLuongTon).toBe(before.soLuongTon)
    expect(after.stockLogs).toBe(0)
    expect(after.diem).toBe(before.diem)
    expect(after.pointLogs).toBe(0)
    expect(after.cartLines).toEqual(before.cartLines)
    expect((await taoUrl(customer.token, order.id)).status).toBe(409)
    expect(await prisma.thanhToan.count({ where: { donHangId: order.id } })).toBe(1)
    expect(product.id).toBeTruthy()
  })

  it('3. 24+02: thất bại cuối cùng, retry với TxnRef mới, callback cũ không đổi attempt mới', async () => {
    const { customer, product, order, before } = await setupOrder()
    const cu = order.thanhToan.maGiaoDich
    const fail = ipnParams(order, { vnp_ResponseCode: '24', vnp_TransactionStatus: '02' })
    expect((await sendIpn(fail)).body.RspCode).toBe('00')
    const afterFail = await snapshot(order.id, customer.khachHangId, product.id)
    expect(afterFail.order).toBe('CHO_THANH_TOAN')
    expect(afterFail.payments).toEqual([{ trangThai: 'THAT_BAI', maPhanHoi: '24' }])
    expect(afterFail.choXuLy).toBe(0)
    expect(afterFail.thanhCong).toBe(0)
    expect(afterFail.thatBai).toBe(1)
    expect(afterFail.soLuongTon).toBe(before.soLuongTon)
    expect(afterFail.stockLogs).toBe(0)
    expect(afterFail.diem).toBe(before.diem)
    expect(afterFail.pointLogs).toBe(0)
    expect(afterFail.cartLines).toEqual(before.cartLines)

    const retry = await taoUrl(customer.token, order.id)
    expect(retry.status).toBe(200)
    expect(retry.body.maGiaoDich).not.toBe(cu)
    const newRef = retry.body.maGiaoDich as string
    expect(await prisma.thanhToan.count({ where: { donHangId: order.id } })).toBe(2)
    const beforeOld = await snapshot(order.id, customer.khachHangId, product.id)

    expect((await sendIpn(fail)).body.RspCode).toBe('02')
    expect((await sendIpn(ipnParams(order))).body.RspCode).toBe('02')
    expect(await snapshot(order.id, customer.khachHangId, product.id)).toEqual(beforeOld)

    const retried = { ...order, thanhToan: { ...order.thanhToan, maGiaoDich: newRef } }
    expect((await sendIpn(ipnParams(retried))).body.RspCode).toBe('00')
    const afterSuccess = await snapshot(order.id, customer.khachHangId, product.id)
    expect(afterSuccess.order).toBe('DA_THANH_TOAN')
    expect(afterSuccess.payments).toEqual([
      { trangThai: 'THAT_BAI', maPhanHoi: '24' },
      { trangThai: 'THANH_CONG', maPhanHoi: '00' },
    ])
    expect(afterSuccess.choXuLy).toBe(0)
    expect(afterSuccess.thanhCong).toBe(1)
    expect(afterSuccess.soLuongTon).toBe(before.soLuongTon - 1)
    expect(afterSuccess.stockLogs).toBe(1)
    expect(afterSuccess.diem).toBe(before.diem + order.diemCong)
    expect(afterSuccess.pointLogs).toBe(1)
    expect(afterSuccess.cartLines).toHaveLength(0)
    expect(product.id).toBeTruthy()
  })

  it('4. 09+02: thất bại cuối cùng theo chính sách, được retry', async () => {
    const { customer, product, order, before } = await setupOrder()
    expect(
      (await sendIpn(ipnParams(order, { vnp_ResponseCode: '09', vnp_TransactionStatus: '02' }))).body
        .RspCode,
    ).toBe('00')
    const after = await snapshot(order.id, customer.khachHangId, product.id)
    expect(after.order).toBe('CHO_THANH_TOAN')
    expect(after.payments).toEqual([{ trangThai: 'THAT_BAI', maPhanHoi: '09' }])
    expect(after.choXuLy).toBe(0)
    expect(after.thanhCong).toBe(0)
    expect(after.thatBai).toBe(1)
    expect(after.soLuongTon).toBe(before.soLuongTon)
    expect(after.stockLogs).toBe(0)
    expect(after.diem).toBe(before.diem)
    expect(after.pointLogs).toBe(0)
    expect(after.cartLines).toEqual(before.cartLines)
    const retry = await taoUrl(customer.token, order.id)
    expect(retry.status).toBe(200)
    expect(retry.body.maGiaoDich).not.toBe(order.thanhToan.maGiaoDich)
    expect(await prisma.thanhToan.count({ where: { donHangId: order.id } })).toBe(2)
    expect(product.id).toBeTruthy()
  })

  it.each([
    { so: 5, responseCode: '24', status: '04' },
    { so: 6, responseCode: '24', status: '05' },
    { so: 7, responseCode: '24', status: '06' },
    { so: 8, responseCode: '24', status: '07' },
    { so: 9, responseCode: '24', status: '09' },
  ])('$so. $responseCode + $status: không mở retry', async ({ responseCode, status }) => {
    const { customer, product, order, before } = await setupOrder()
    expect((await sendIpn(ipnParams(order, { vnp_ResponseCode: responseCode, vnp_TransactionStatus: status }))).body.RspCode).toBe('00')
    await expectChoDoiSoat(customer, product.id, order, before)
    expect(product.id).toBeTruthy()
  })

  it('10. 00+04: không xác nhận bán hàng', async () => {
    const { customer, product, order, before } = await setupOrder()
    expect((await sendIpn(ipnParams(order, { vnp_ResponseCode: '00', vnp_TransactionStatus: '04' }))).body.RspCode).toBe('00')
    await expectChoDoiSoat(customer, product.id, order, before)
    expect(product.id).toBeTruthy()
  })

  it('11. 00 + 05/06/07/09: không xác nhận bán hàng', async () => {
    for (const status of ['05', '06', '07', '09']) {
      const { customer, product, order, before } = await setupOrder()
      expect((await sendIpn(ipnParams(order, { vnp_ResponseCode: '00', vnp_TransactionStatus: status }))).body.RspCode).toBe('00')
      await expectChoDoiSoat(customer, product.id, order, before)
    }
  })

  it('12. 07 + 04/05/06: không chạy hiệu ứng bán hàng và không mở retry', async () => {
    for (const status of ['04', '05', '06']) {
      const { customer, product, order, before } = await setupOrder()
      expect((await sendIpn(ipnParams(order, { vnp_ResponseCode: '07', vnp_TransactionStatus: status }))).body.RspCode).toBe('00')
      await expectChoDoiSoat(customer, product.id, order, before)
    }
  })

  it('13. 24+00: tổ hợp không nhất quán, đối soát và log an toàn', async () => {
    const { customer, product, order, before } = await setupOrder()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const params = ipnParams(order, { vnp_ResponseCode: '24', vnp_TransactionStatus: '00' })
    expect((await sendIpn(params)).body.RspCode).toBe('00')
    expect(warn).toHaveBeenCalledTimes(1)
    const message = String(warn.mock.calls[0][0])
    expect(message.startsWith('[VNPAY][DOI_SOAT] ')).toBe(true)
    const payload = JSON.parse(message.slice('[VNPAY][DOI_SOAT] '.length)) as Record<string, string>
    expect(Object.keys(payload).sort()).toEqual(
      ['maGiaoDich', 'vnp_ResponseCode', 'vnp_TransactionStatus'].sort(),
    )
    expect(payload).toEqual({
      maGiaoDich: order.thanhToan.maGiaoDich,
      vnp_ResponseCode: '24',
      vnp_TransactionStatus: '00',
    })
    expect(message).not.toContain(params.vnp_SecureHash)
    expect(message).not.toContain(params.vnp_TransactionNo)
    expect(message).not.toContain('vnp_OrderInfo')
    await expectChoDoiSoat(customer, product.id, order, before)
    expect(product.id).toBeTruthy()
  })

  it('14. 00+02: tổ hợp không nhất quán, cần đối soát', async () => {
    const { customer, product, order, before } = await setupOrder()
    expect((await sendIpn(ipnParams(order, { vnp_ResponseCode: '00', vnp_TransactionStatus: '02' }))).body.RspCode).toBe('00')
    await expectChoDoiSoat(customer, product.id, order, before)
    expect(product.id).toBeTruthy()
  })

  it('15. TransactionStatus lạ: không tự kết luận thất bại', async () => {
    for (const responseCode of ['00', '07', '24']) {
      const { customer, product, order, before } = await setupOrder()
      expect((await sendIpn(ipnParams(order, { vnp_ResponseCode: responseCode, vnp_TransactionStatus: '42' }))).body.RspCode).toBe('00')
      await expectChoDoiSoat(customer, product.id, order, before)
    }
  })

  it('16. IPN lặp và đồng thời: không có hiệu ứng trùng', async () => {
    const { customer, product, order, before } = await setupOrder()
    const params = ipnParams(order)
    const results = await Promise.all([sendIpn(params), sendIpn(params), sendIpn(params)])
    expect(results.map((r) => r.body.RspCode).sort()).toEqual(['00', '02', '02'])
    const after = await snapshot(order.id, customer.khachHangId, product.id)
    expect(after.order).toBe('DA_THANH_TOAN')
    expect(after.payments).toEqual([{ trangThai: 'THANH_CONG', maPhanHoi: '00' }])
    expect(after.choXuLy).toBe(0)
    expect(after.thanhCong).toBe(1)
    expect(after.soLuongTon).toBe(before.soLuongTon - 1)
    expect(after.stockLogs).toBe(1)
    expect(after.diem).toBe(before.diem + order.diemCong)
    expect(after.pointLogs).toBe(1)
    expect(after.cartLines).toHaveLength(0)
    expect(product.id).toBeTruthy()

    const pending = await setupOrder()
    const pendingParams = ipnParams(pending.order, { vnp_TransactionStatus: '01' })
    const pendingResults = await Promise.all([sendIpn(pendingParams), sendIpn(pendingParams)])
    expect(pendingResults.map((r) => r.body.RspCode).sort()).toEqual(['00', '00'])
    await expectChoDoiSoat(pending.customer, pending.product.id, pending.order, pending.before)
  })

  it('17. các trường hợp cấm retry: tạo URL lần tiếp theo không sinh attempt mới', async () => {
    for (const [responseCode, status] of [
      ['24', '04'],
      ['00', '02'],
      ['24', '00'],
    ]) {
      const { customer, product, order, before } = await setupOrder()
      expect((await sendIpn(ipnParams(order, { vnp_ResponseCode: responseCode, vnp_TransactionStatus: status }))).body.RspCode).toBe('00')
      await expectChoDoiSoat(customer, product.id, order, before)
    }

    const suspicious = await setupOrder()
    expect(
      (await sendIpn(ipnParams(suspicious.order, { vnp_ResponseCode: '07', vnp_TransactionStatus: '00' })))
        .body.RspCode,
    ).toBe('00')
    expect((await taoUrl(suspicious.customer.token, suspicious.order.id)).status).toBe(409)
    const after = await snapshot(
      suspicious.order.id,
      suspicious.customer.khachHangId,
      suspicious.product.id,
    )
    expect(after.order).toBe('CHO_HOAN_TIEN')
    expect(after.choXuLy).toBe(0)
    expect(after.thanhCong).toBe(1)
    expect(after.soLuongTon).toBe(suspicious.before.soLuongTon)
    expect(after.stockLogs).toBe(0)
    expect(after.diem).toBe(suspicious.before.diem)
    expect(after.pointLogs).toBe(0)
    expect(after.cartLines).toEqual(suspicious.before.cartLines)
    expect(await prisma.thanhToan.count({ where: { donHangId: suspicious.order.id } })).toBe(1)
  })
})
