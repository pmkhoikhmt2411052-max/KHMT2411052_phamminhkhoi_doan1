import { randomUUID } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import { createApp } from '../src/app'
import { prisma } from '../src/config/prisma'
import { ROLE, type Role } from '../src/constants/roles'
import { createStaffAccount } from './support/db'

const app = createApp()
const PASSWORD = 'MatKhau@123'
const suffix = randomUUID().slice(0, 8)

let customerAId = ''
let customerBId = ''
let customerAKhId = ''
let customerBKhId = ''
let customerAToken = ''
let customerBToken = ''
let categoryId = 0
let hiddenCategoryId = 0
let productId = ''
let stoppedProductId = ''
let hiddenProductId = ''
const staffAccountIds: string[] = []
const extraAccountIds: string[] = []

async function makeCustomer(username: string) {
  const res = await request(app).post('/api/auth/dang-ky').send({
    username,
    password: PASSWORD,
    hoTen: 'Khách giỏ hàng',
    email: `${username}@example.com`,
  })
  expect(res.status).toBe(201)
  return {
    taiKhoanId: res.body.taiKhoan.id as string,
    khachHangId: res.body.khachHang.id as string,
    token: res.body.token as string,
  }
}

async function deleteCart(khachHangId: string) {
  const cart = await prisma.gioHang.findUnique({ where: { khachHangId } })
  if (cart) {
    await prisma.chiTietGioHang.deleteMany({ where: { gioHangId: cart.id } })
    await prisma.gioHang.delete({ where: { id: cart.id } })
  }
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` })
const lines = (body: { data: unknown[] }) => body.data as Array<{
  sanPhamId: string
  soLuong: number
  donGia: string
  thanhTien: string
  duTon: boolean
  khongConBan: boolean
}>

beforeAll(async () => {
  const a = await makeCustomer(`gh_a_${suffix}`)
  const b = await makeCustomer(`gh_b_${suffix}`)
  customerAId = a.taiKhoanId
  customerBId = b.taiKhoanId
  customerAKhId = a.khachHangId
  customerBKhId = b.khachHangId
  customerAToken = a.token
  customerBToken = b.token

  categoryId = (await prisma.danhMuc.create({
    data: { slug: `gh-cat-${suffix}`, tenDanhMuc: 'Danh mục giỏ', trangThai: 'HOAT_DONG' },
  })).danhMucId
  hiddenCategoryId = (await prisma.danhMuc.create({
    data: { slug: `gh-hidden-${suffix}`, tenDanhMuc: 'Danh mục ẩn', trangThai: 'TAM_AN' },
  })).danhMucId
  productId = (await prisma.sanPham.create({
    data: {
      danhMucId: categoryId,
      maSp: `GH1-${suffix}`,
      tenSp: 'Sách trong giỏ',
      loaiSp: 'SACH',
      giaBan: 100000,
      soLuongTon: 6,
    },
  })).id
  stoppedProductId = (await prisma.sanPham.create({
    data: {
      danhMucId: categoryId,
      maSp: `GH2-${suffix}`,
      tenSp: 'Sách ngừng bán',
      loaiSp: 'SACH',
      giaBan: 50000,
      soLuongTon: 5,
      trangThai: 'NGUNG_BAN',
    },
  })).id
  hiddenProductId = (await prisma.sanPham.create({
    data: {
      danhMucId: hiddenCategoryId,
      maSp: `GH3-${suffix}`,
      tenSp: 'Sách danh mục ẩn',
      loaiSp: 'SACH',
      giaBan: 40000,
      soLuongTon: 5,
    },
  })).id
})

afterAll(async () => {
  await deleteCart(customerAKhId)
  await deleteCart(customerBKhId)
  const noProfile = await prisma.taiKhoan.findFirst({ where: { username: `gh_noprofile_${suffix}` } })
  if (noProfile) await deleteCart(noProfile.id)
  const ourProductIds = [productId, stoppedProductId, hiddenProductId]
  const staleLines = await prisma.chiTietGioHang.findMany({
    where: { sanPhamId: { in: ourProductIds } },
    select: { gioHangId: true },
  })
  await prisma.chiTietGioHang.deleteMany({ where: { sanPhamId: { in: ourProductIds } } })
  await prisma.gioHang.deleteMany({
    where: { id: { in: [...new Set(staleLines.map((line) => line.gioHangId))] } },
  })
  await prisma.sanPham.deleteMany({ where: { id: { in: ourProductIds } } })
  await prisma.danhMuc.deleteMany({ where: { danhMucId: { in: [categoryId, hiddenCategoryId] } } })
  for (const id of staffAccountIds) await prisma.nhanVien.deleteMany({ where: { taiKhoanId: id } })
  const allCustomerAccountIds = [...extraAccountIds, customerAId, customerBId]
  for (const kh of await prisma.khachHang.findMany({ where: { taiKhoanId: { in: allCustomerAccountIds } } })) {
    await prisma.khachHang.delete({ where: { id: kh.id } })
  }
  for (const id of [...extraAccountIds, ...staffAccountIds, customerAId, customerBId]) {
    await prisma.taiKhoan.deleteMany({ where: { id } })
  }
  await prisma.$disconnect()
})

async function staffToken(role: Exclude<Role, 'KHACH_HANG'>) {
  const account = await createStaffAccount({
    role,
    username: `gh_${role.toLowerCase()}_${suffix}_${randomUUID().slice(0, 6)}`,
    password: PASSWORD,
  })
  staffAccountIds.push(account.id)
  const res = await request(app)
    .post('/api/auth/dang-nhap')
    .send({ dinhDanh: account.username, matKhau: PASSWORD })
  expect(res.status).toBe(200)
  return res.body.token as string
}

describe('UC12 — giỏ hàng online', () => {
  it('quyền: không token 401, mọi vai trò khác khách 403', async () => {
    await request(app).get('/api/gio-hang').expect(401)
    await request(app).post('/api/gio-hang/chi-tiet').send({ sanPhamId: productId, soLuong: 1 }).expect(401)

    for (const role of ['ADMIN', 'THU_NGAN', 'NHAN_VIEN_KHO'] as const) {
      const token = await staffToken(role)
      await request(app).get('/api/gio-hang').set(auth(token)).expect(403)
      await request(app)
        .post('/api/gio-hang/chi-tiet')
        .set(auth(token))
        .send({ sanPhamId: productId, soLuong: 1 })
        .expect(403)
    }
  })

  it('khách không có hồ sơ KhachHang → lỗi rõ, không 500', async () => {
    const role = await prisma.vaiTro.findUniqueOrThrow({ where: { maVaiTro: ROLE.KHACH_HANG } })
    const username = `gh_noprofile_${suffix}`
    const account = await prisma.taiKhoan.create({
      data: {
        username,
        passwordHash: await bcrypt.hash(PASSWORD, 4),
        vaiTroId: role.vaiTroId,
      },
    })
    extraAccountIds.push(account.id)
    const login = await request(app)
      .post('/api/auth/dang-nhap')
      .send({ dinhDanh: username, matKhau: PASSWORD })
    expect(login.status).toBe(200)
    const res = await request(app).get('/api/gio-hang').set(auth(login.body.token))
    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe('KHACH_HANG_PROFILE_NOT_FOUND')
  })

  it('giỏ ban đầu rỗng, không tạo row GioHang khi GET', async () => {
    const res = await request(app).get('/api/gio-hang').set(auth(customerAToken)).expect(200)
    expect(res.body).toMatchObject({ data: [], tongTien: '0.00', tongSoLuong: 0 })
    const cart = await prisma.gioHang.findUnique({ where: { khachHangId: customerAKhId } })
    expect(cart).toBeNull()
  })

  it('thêm sản phẩm: đơn giá/tành tiền từ giá hiện tại, duTon đúng', async () => {
    const res = await request(app)
      .post('/api/gio-hang/chi-tiet')
      .set(auth(customerAToken))
      .send({ sanPhamId: productId, soLuong: 2 })
      .expect(200)
    expect(lines(res.body)).toHaveLength(1)
    expect(lines(res.body)[0]).toMatchObject({ soLuong: 2, donGia: '100000.00', thanhTien: '200000.00', duTon: true, khongConBan: false })
    expect(res.body.tongTien).toBe('200000.00')
    expect(res.body.tongSoLuong).toBe(2)
    expect(JSON.stringify(res.body)).not.toContain('passwordHash')
  })

  it('cộng dồn số lượng khi thêm cùng sản phẩm', async () => {
    const res = await request(app)
      .post('/api/gio-hang/chi-tiet')
      .set(auth(customerAToken))
      .send({ sanPhamId: productId, soLuong: 1 })
      .expect(200)
    expect(lines(res.body)).toHaveLength(1)
    expect(lines(res.body)[0].soLuong).toBe(3)
  })

  it('vượt tồn sau cộng dồn → 409 kèm tồn hiện có', async () => {
    const res = await request(app)
      .post('/api/gio-hang/chi-tiet')
      .set(auth(customerAToken))
      .send({ sanPhamId: productId, soLuong: 4 })
    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe('INSUFFICIENT_STOCK')
    expect(res.body.error.details).toMatchObject({ soLuongTon: 6, soLuongYeuCau: 7 })
    expect(lines((await request(app).get('/api/gio-hang').set(auth(customerAToken)).expect(200)).body)[0].soLuong).toBe(3)
  })

  it('số lượng không hợp lệ → 400', async () => {
    await request(app)
      .post('/api/gio-hang/chi-tiet')
      .set(auth(customerAToken))
      .send({ sanPhamId: productId, soLuong: 0 })
      .expect(400)
    await request(app)
      .post('/api/gio-hang/chi-tiet')
      .set(auth(customerAToken))
      .send({ sanPhamId: productId, soLuong: 10000 })
      .expect(400)
  })

  it('sản phẩm NGUNG_BAN / danh mục ẩn bị từ chối', async () => {
    const stopped = await request(app)
      .post('/api/gio-hang/chi-tiet')
      .set(auth(customerAToken))
      .send({ sanPhamId: stoppedProductId, soLuong: 1 })
    expect(stopped.status).toBe(400)
    expect(stopped.body.error.code).toBe('PRODUCT_NOT_SELLABLE')
    const hidden = await request(app)
      .post('/api/gio-hang/chi-tiet')
      .set(auth(customerAToken))
      .send({ sanPhamId: hiddenProductId, soLuong: 1 })
    expect(hidden.status).toBe(400)
    expect(hidden.body.error.code).toBe('PRODUCT_NOT_SELLABLE')
  })

  it('giá đổi thì giỏ phản ánh giá mới', async () => {
    await prisma.sanPham.update({ where: { id: productId }, data: { giaBan: 125000 } })
    const res = await request(app).get('/api/gio-hang').set(auth(customerAToken)).expect(200)
    expect(lines(res.body)[0]).toMatchObject({ donGia: '125000.00', thanhTien: '375000.00' })
    expect(res.body.tongTien).toBe('375000.00')
  })

  it('sửa số lượng / xóa dòng / làm trống giỏ', async () => {
    const updated = await request(app)
      .patch(`/api/gio-hang/chi-tiet/${productId}`)
      .set(auth(customerAToken))
      .send({ soLuong: 1 })
      .expect(200)
    expect(lines(updated.body)[0].thanhTien).toBe('125000.00')

    const removed = await request(app)
      .delete(`/api/gio-hang/chi-tiet/${productId}`)
      .set(auth(customerAToken))
      .expect(200)
    expect(removed.body.data).toHaveLength(0)

    await request(app)
      .post('/api/gio-hang/chi-tiet')
      .set(auth(customerAToken))
      .send({ sanPhamId: productId, soLuong: 2 })
      .expect(200)
    const cleared = await request(app).delete('/api/gio-hang').set(auth(customerAToken)).expect(200)
    expect(cleared.body).toMatchObject({ data: [], tongTien: '0.00', tongSoLuong: 0 })
    const cart = await prisma.gioHang.findUnique({ where: { khachHangId: customerAKhId } })
    expect(cart).not.toBeNull()
  })

  it('khách này không sửa/xóa được dòng của khách khác', async () => {
    await request(app)
      .post('/api/gio-hang/chi-tiet')
      .set(auth(customerAToken))
      .send({ sanPhamId: productId, soLuong: 2 })
      .expect(200)
    await request(app)
      .patch(`/api/gio-hang/chi-tiet/${productId}`)
      .set(auth(customerBToken))
      .send({ soLuong: 1 })
      .expect(404)
    await request(app)
      .delete(`/api/gio-hang/chi-tiet/${productId}`)
      .set(auth(customerBToken))
      .expect(404)
  })

  it('hai yêu cầu thêm đồng thời cùng sản phẩm → không trùng dòng, không 500', async () => {
    await request(app).delete('/api/gio-hang').set(auth(customerAToken)).expect(200)
    const [a, b] = await Promise.all([
      request(app).post('/api/gio-hang/chi-tiet').set(auth(customerAToken)).send({ sanPhamId: productId, soLuong: 1 }),
      request(app).post('/api/gio-hang/chi-tiet').set(auth(customerAToken)).send({ sanPhamId: productId, soLuong: 1 }),
    ])
    expect([a.status, b.status]).toEqual([200, 200])
    const res = await request(app).get('/api/gio-hang').set(auth(customerAToken)).expect(200)
    expect(lines(res.body)).toHaveLength(1)
    expect(lines(res.body)[0].soLuong).toBe(2)
  })
})
