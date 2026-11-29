import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import { createApp } from '../src/app'
import { prisma } from '../src/config/prisma'
import type { Role } from '../src/constants/roles'
import { createStaffAccount } from './support/db'

const app = createApp()
const PASSWORD = 'MatKhau@123'
const suffix = randomUUID().slice(0, 8)
const PREFIX = `DDT-TEST-${suffix}`

let categoryId = 0
let hiddenCategoryId = 0
let outOfStockId = ''
let inStockId = ''
let stoppedId = ''
let hiddenProductId = ''
let customerAId = ''
let customerBId = ''
let customerAToken = ''
let customerBToken = ''
let staffToken = ''
let adminToken = ''
let cashierToken = ''
const staffAccountIds: string[] = []
const ddtIds: string[] = []

async function makeCustomer(username: string) {
  const res = await request(app).post('/api/auth/dang-ky').send({
    username,
    password: PASSWORD,
    hoTen: 'Khách đặt trước',
    email: `${username}@example.com`,
  })
  expect(res.status).toBe(201)
  return { taiKhoanId: res.body.taiKhoan.id as string, token: res.body.token as string }
}

async function makeStaff(role: Exclude<Role, 'KHACH_HANG'>) {
  const account = await createStaffAccount({
    role,
    username: `ddt_${role.toLowerCase()}_${suffix}_${randomUUID().slice(0, 6)}`,
    password: PASSWORD,
  })
  staffAccountIds.push(account.id)
  const res = await request(app)
    .post('/api/auth/dang-nhap')
    .send({ dinhDanh: account.username, matKhau: PASSWORD })
  expect(res.status).toBe(200)
  return res.body.token as string
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` })
const body = (overrides: Record<string, unknown> = {}) => ({
  sanPhamId: outOfStockId,
  soLuong: 2,
  tenNguoiNhan: 'Nguyễn Văn A',
  sdtNguoiNhan: '0912345678',
  diaChi: '12 Nguyễn Huệ, Quận 1',
  ghiChu: 'Gọi khi có hàng',
  ...overrides,
})
const post = (payload: Record<string, unknown>, token = customerAToken) =>
  request(app).post('/api/dat-truoc').set(auth(token)).send(payload)
const list = (token: string, query: Record<string, unknown> = {}) =>
  request(app).get('/api/dat-truoc').set(auth(token)).query(query)
const patch = (path: string, token: string) => request(app).patch(path).set(auth(token)).send()

beforeAll(async () => {
  categoryId = (await prisma.danhMuc.create({
    data: { slug: `ddt-cat-${suffix}`, tenDanhMuc: 'Danh mục đặt trước', trangThai: 'HOAT_DONG' },
  })).danhMucId
  hiddenCategoryId = (await prisma.danhMuc.create({
    data: { slug: `ddt-hidden-${suffix}`, tenDanhMuc: 'Danh mục ẩn', trangThai: 'TAM_AN' },
  })).danhMucId
  outOfStockId = (await prisma.sanPham.create({
    data: { danhMucId: categoryId, maSp: `DDT1-${suffix}`, tenSp: 'Sách đặt trước', loaiSp: 'SACH', giaBan: 100000, soLuongTon: 0 },
  })).id
  inStockId = (await prisma.sanPham.create({
    data: { danhMucId: categoryId, maSp: `DDT2-${suffix}`, tenSp: 'Sách có sẵn', loaiSp: 'SACH', giaBan: 90000, soLuongTon: 5 },
  })).id
  stoppedId = (await prisma.sanPham.create({
    data: { danhMucId: categoryId, maSp: `DDT3-${suffix}`, tenSp: 'Sách ngừng bán', loaiSp: 'SACH', giaBan: 80000, trangThai: 'NGUNG_BAN' },
  })).id
  hiddenProductId = (await prisma.sanPham.create({
    data: { danhMucId: hiddenCategoryId, maSp: `DDT4-${suffix}`, tenSp: 'Sách danh mục ẩn', loaiSp: 'SACH', giaBan: 70000 },
  })).id

  const a = await makeCustomer(`ddt_a_${suffix}`)
  const b = await makeCustomer(`ddt_b_${suffix}`)
  customerAId = a.taiKhoanId
  customerBId = b.taiKhoanId
  customerAToken = a.token
  customerBToken = b.token
  staffToken = await makeStaff('NHAN_VIEN_KHO')
  adminToken = await makeStaff('ADMIN')
  cashierToken = await makeStaff('THU_NGAN')
})

afterAll(async () => {
  const ourProductIds = [outOfStockId, inStockId, stoppedId, hiddenProductId]
  const staleDdt = await prisma.donDatTruoc.findMany({
    where: { sanPhamId: { in: ourProductIds } },
    select: { id: true },
  })
  await prisma.donDatTruoc.deleteMany({ where: { id: { in: staleDdt.map((row) => row.id) } } })
  await prisma.sanPham.deleteMany({
    where: { id: { in: [outOfStockId, inStockId, stoppedId, hiddenProductId] } },
  })
  await prisma.danhMuc.deleteMany({ where: { danhMucId: { in: [categoryId, hiddenCategoryId] } } })
  for (const id of staffAccountIds) await prisma.nhanVien.deleteMany({ where: { taiKhoanId: id } })
  for (const kh of await prisma.khachHang.findMany({ where: { taiKhoanId: { in: [customerAId, customerBId] } } })) {
    await prisma.khachHang.delete({ where: { id: kh.id } })
  }
  for (const id of [...staffAccountIds, customerAId, customerBId]) {
    await prisma.taiKhoan.deleteMany({ where: { id } })
  }
  await prisma.$disconnect()
})

async function createOrder(token = customerAToken, overrides: Record<string, unknown> = {}) {
  // Đặt trước chỉ áp dụng cho SP hết tồn; reset để các test không ảnh hưởng nhau.
  await prisma.sanPham.update({ where: { id: outOfStockId }, data: { soLuongTon: 0 } })
  const res = await post({ ...body(), ...overrides }, token)
  expect(res.status).toBe(201)
  ddtIds.push(res.body.id)
  return res.body
}

describe('UC13 — đặt trước', () => {
  it('quyền: 401 không token; 403 sai vai trò', async () => {
    await request(app).get('/api/dat-truoc').expect(401)
    await request(app).post('/api/dat-truoc').send(body()).expect(401)
    await request(app).patch(`/api/dat-truoc/${randomUUID()}/huy`).expect(401)

    await list(cashierToken).expect(403)
    await post(body(), cashierToken).expect(403)
    await post(body(), staffToken).expect(403)
    await patch(`/api/dat-truoc/${randomUUID()}/co-hang`, customerAToken).expect(403)
    await list(staffToken).expect(200)
    await list(adminToken).expect(200)
  })

  it('tạo đơn: mã DDT-yyyyMMdd-XXXXXX, CHO_HANG, không thu tiền/trừ tồn/cộng điểm', async () => {
    const donHangBefore = await prisma.donHang.count()
    const thanhToanBefore = await prisma.thanhToan.count()
    const kh = await prisma.khachHang.findUniqueOrThrow({ where: { taiKhoanId: customerAId } })
    const diemBefore = kh.diemTichLuy

    const res = await createOrder()
    expect(res.maDdt).toMatch(/^DDT-\d{8}-[0-9A-F]{6}$/)
    expect(res).toMatchObject({ trangThai: 'CHO_HANG', soLuong: 2, tenNguoiNhan: 'Nguyễn Văn A', diaChi: '12 Nguyễn Huệ, Quận 1', ghiChu: 'Gọi khi có hàng' })
    expect(res.ngayBaoCoHang).toBeNull()
    expect(await prisma.donHang.count()).toBe(donHangBefore)
    expect(await prisma.thanhToan.count()).toBe(thanhToanBefore)
    expect((await prisma.sanPham.findUniqueOrThrow({ where: { id: outOfStockId } })).soLuongTon).toBe(0)
    expect((await prisma.khachHang.findUniqueOrThrow({ where: { id: kh.id } })).diemTichLuy).toBe(diemBefore)
  })

  it('validate: số lượng 0/10000, thiếu thông tin, SĐT sai → 400', async () => {
    await post(body({ soLuong: 0 })).expect(400)
    await post(body({ soLuong: 10000 })).expect(400)
    await post(body({ tenNguoiNhan: '' })).expect(400)
    await post(body({ sdtNguoiNhan: 'abc' })).expect(400)
    await post(body({ diaChi: '' })).expect(400)
  })

  it('chỉ đặt trước SP DANG_BAN, danh mục hoạt động, tồn = 0', async () => {
    const inStock = await post(body({ sanPhamId: inStockId }))
    expect(inStock.status).toBe(400)
    expect(inStock.body.error.code).toBe('SAN_PHAM_KHONG_HO_TRO_DAT_TRUOC')
    const stopped = await post(body({ sanPhamId: stoppedId }))
    expect(stopped.status).toBe(400)
    const hidden = await post(body({ sanPhamId: hiddenProductId }))
    expect(hidden.status).toBe(400)
  })

  it('danh sách: khách chỉ thấy đơn mình; kho/admin thấy mọi đơn', async () => {
    const bOrder = await createOrder(customerBToken)
    const mine = await list(customerAToken).expect(200)
    const other = await list(customerBToken).expect(200)
    const mineCodes = mine.body.data.map((d: { maDdt: string }) => d.maDdt)
    const otherCodes = other.body.data.map((d: { maDdt: string }) => d.maDdt)
    expect(mineCodes).not.toContain(bOrder.maDdt)
    expect(otherCodes).toContain(bOrder.maDdt)

    const staff = await list(staffToken).expect(200)
    const admin = await list(adminToken).expect(200)
    expect(staff.body.pagination.total).toBe(admin.body.pagination.total)
    expect(staff.body.data.map((d: { maDdt: string }) => d.maDdt)).toContain(bOrder.maDdt)
  })

  it('khách hủy được đơn CHO_HANG của mình; người khác không hủy được', async () => {
    const order = await createOrder()
    const denied = await patch(`/api/dat-truoc/${order.id}/huy`, customerBToken)
    expect(denied.status).toBe(404)
    const ok = await patch(`/api/dat-truoc/${order.id}/huy`, customerAToken).expect(200)
    expect(ok.body.trangThai).toBe('DA_HUY')
    const again = await patch(`/api/dat-truoc/${order.id}/huy`, customerAToken)
    expect(again.status).toBe(409)
  })

  it('đánh dấu DA_CO_HANG: bắt tồn > 0, ghi ngayBaoCoHang, không đánh dấu lại', async () => {
    const order = await createOrder()
    const noStock = await patch(`/api/dat-truoc/${order.id}/co-hang`, staffToken)
    expect(noStock.status).toBe(409)
    expect(noStock.body.error.code).toBe('HANG_CHUA_VE_KHO')

    await prisma.sanPham.update({ where: { id: outOfStockId }, data: { soLuongTon: 7 } })
    const ok = await patch(`/api/dat-truoc/${order.id}/co-hang`, adminToken).expect(200)
    expect(ok.body.trangThai).toBe('DA_CO_HANG')
    expect(ok.body.ngayBaoCoHang).not.toBeNull()
    expect((await prisma.sanPham.findUniqueOrThrow({ where: { id: outOfStockId } })).soLuongTon).toBe(7)

    const again = await patch(`/api/dat-truoc/${order.id}/co-hang`, staffToken)
    expect(again.status).toBe(409)
    const huy = await patch(`/api/dat-truoc/${order.id}/huy`, customerAToken)
    expect(huy.status).toBe(409)
  })

  it('hai yêu cầu đánh dấu đồng thời: chỉ một thành công', async () => {
    const order = await createOrder()
    await prisma.sanPham.update({ where: { id: outOfStockId }, data: { soLuongTon: 3 } })
    const [a, b] = await Promise.all([
      patch(`/api/dat-truoc/${order.id}/co-hang`, staffToken),
      patch(`/api/dat-truoc/${order.id}/co-hang`, adminToken),
    ])
    expect([a.status, b.status].sort()).toEqual([200, 409])
    const saved = await prisma.donDatTruoc.findUniqueOrThrow({ where: { id: order.id } })
    expect(saved.trangThai).toBe('DA_CO_HANG')
    expect(saved.ngayBaoCoHang).not.toBeNull()
  })

  it('trạng thái kết thúc DA_CHUYEN_DON: không hủy, không đánh dấu', async () => {
    const order = await createOrder()
    await prisma.donDatTruoc.update({ where: { id: order.id }, data: { trangThai: 'DA_CHUYEN_DON' } })
    const huy = await patch(`/api/dat-truoc/${order.id}/huy`, customerAToken)
    expect(huy.status).toBe(409)
    const co = await patch(`/api/dat-truoc/${order.id}/co-hang`, staffToken)
    expect(co.status).toBe(409)
  })
})
