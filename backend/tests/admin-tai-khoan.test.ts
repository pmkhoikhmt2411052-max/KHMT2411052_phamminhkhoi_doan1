import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import { createApp } from '../src/app'
import { prisma } from '../src/config/prisma'
import { ROLE, type Role } from '../src/constants/roles'
import { createStaffAccount } from './support/db'

const app = createApp()
const PASSWORD = 'MatKhau@123'
const createdStaffIds: string[] = []
const createdCustomerIds: string[] = []

let adminAHeaders: Record<string, string> = {}
let adminAId = ''
let adminBId = ''

async function makeStaff(role: Exclude<Role, 'KHACH_HANG'>) {
  const account = await createStaffAccount({
    role,
    username: `uc16_${role.toLowerCase()}_${randomUUID().slice(0, 8)}`,
    password: PASSWORD,
  })
  createdStaffIds.push(account.id)
  const res = await request(app)
    .post('/api/auth/dang-nhap')
    .send({ dinhDanh: account.username, matKhau: PASSWORD })
  expect(res.status).toBe(200)
  return { id: account.id, username: account.username, token: res.body.token as string }
}

async function makeCustomer() {
  const username = `uc16_kh_${randomUUID().slice(0, 8)}`
  const res = await request(app)
    .post('/api/auth/dang-ky')
    .send({
      username,
      password: PASSWORD,
      hoTen: 'Khách UC16',
      email: `${username}@example.com`,
    })
  expect(res.status).toBe(201)
  createdCustomerIds.push(res.body.taiKhoan.id as string)
  return res.body.token as string
}

const headers = (token: string) => ({ Authorization: `Bearer ${token}` })

beforeAll(async () => {
  const a = await makeStaff(ROLE.ADMIN)
  const b = await makeStaff(ROLE.ADMIN)
  adminAId = a.id
  adminBId = b.id
  adminAHeaders = headers(a.token)
})

afterAll(async () => {
  for (const id of createdStaffIds) {
    await prisma.nhanVien.deleteMany({ where: { taiKhoanId: id } })
  }
  for (const id of createdCustomerIds) {
    const kh = await prisma.khachHang.findUnique({ where: { taiKhoanId: id } })
    if (kh) await prisma.gioHang.deleteMany({ where: { khachHangId: kh.id } })
    await prisma.khachHang.deleteMany({ where: { taiKhoanId: id } })
  }
  for (const id of createdStaffIds) {
    await prisma.taiKhoan.deleteMany({ where: { id } })
  }
  await prisma.$disconnect()
})

const newBody = (suffix = randomUUID().slice(0, 8)) => ({
  username: `uc16_new_${suffix}`,
  hoTen: 'Nhân viên mới',
  email: `uc16_new_${suffix}@example.com`,
  vaiTro: 'THU_NGAN',
})

describe('UC16 — quản lý tài khoản và phân quyền', () => {
  it('ADMIN xem danh sách, không trả passwordHash', async () => {
    const res = await request(app).get('/api/admin/tai-khoan').set(adminAHeaders).expect(200)
    expect(res.body.pagination).toHaveProperty('total')
    expect(res.body.data.some((item: { id: string }) => item.id === adminBId)).toBe(true)
    expect(JSON.stringify(res.body)).not.toContain('passwordHash')
    expect(JSON.stringify(res.body)).not.toContain('password_hash')
  })

  it('ADMIN tạo tài khoản: 201, mật khẩu tạm, hash không lộ, đăng nhập được', async () => {
    const res = await request(app)
      .post('/api/admin/tai-khoan')
      .set(adminAHeaders)
      .send(newBody())
      .expect(201)
    expect(typeof res.body.matKhauTam).toBe('string')
    expect(res.body.matKhauTam.length).toBeGreaterThan(8)
    expect(JSON.stringify(res.body)).not.toContain('passwordHash')
    createdStaffIds.push(res.body.taiKhoan.id)

    const login = await request(app)
      .post('/api/auth/dang-nhap')
      .send({ dinhDanh: res.body.taiKhoan.username, matKhau: res.body.matKhauTam })
    expect(login.status).toBe(200)
  })

  it('trùng username → 409', async () => {
    const existing = await prisma.taiKhoan.findUniqueOrThrow({ where: { id: adminBId } })
    const body = { ...newBody(), username: existing.username }
    await request(app).post('/api/admin/tai-khoan').set(adminAHeaders).send(body).expect(409)
  })

  it('trùng email → 409', async () => {
    const first = await request(app)
      .post('/api/admin/tai-khoan')
      .set(adminAHeaders)
      .send(newBody())
      .expect(201)
    createdStaffIds.push(first.body.taiKhoan.id)

    const body = { ...newBody(), email: first.body.taiKhoan.email }
    const res = await request(app)
      .post('/api/admin/tai-khoan')
      .set(adminAHeaders)
      .send(body)
    expect(res.status).toBe(409)
    expect(res.body.error.message).toContain('Email')
  })

  it('email sai định dạng → 400', async () => {
    const body = { ...newBody(), email: 'not-an-email' }
    await request(app).post('/api/admin/tai-khoan').set(adminAHeaders).send(body).expect(400)
  })

  it('sửa họ tên và email → 200', async () => {
    const staff = await makeStaff(ROLE.THU_NGAN)
    const email = `edited_${randomUUID().slice(0, 8)}@example.com`
    const res = await request(app)
      .patch(`/api/admin/tai-khoan/${staff.id}`)
      .set(adminAHeaders)
      .send({ hoTen: 'Đã sửa tên', email })
      .expect(200)
    expect(res.body).toMatchObject({ hoTen: 'Đã sửa tên', email })
    expect(JSON.stringify(res.body)).not.toContain('passwordHash')
  })

  it('đổi vai trò có hiệu lực từ lần đăng nhập tiếp theo', async () => {
    const staff = await makeStaff(ROLE.THU_NGAN)
    const res = await request(app)
      .patch(`/api/admin/tai-khoan/${staff.id}`)
      .set(adminAHeaders)
      .send({ vaiTro: 'NHAN_VIEN_KHO' })
      .expect(200)
    expect(res.body.vaiTro).toBe('NHAN_VIEN_KHO')

    // Token cũ mang vai Tro THU_NGAN -> authenticate từ chối.
    await request(app).get('/api/auth/toi').set(headers(staff.token)).expect(401)
  })

  it('khóa tài khoản → đăng nhập bị 403; mở khóa → đăng nhập được', async () => {
    const staff = await makeStaff(ROLE.THU_NGAN)
    const locked = await request(app)
      .post(`/api/admin/tai-khoan/${staff.id}/khoa`)
      .set(adminAHeaders)
      .expect(200)
    expect(locked.body.trangThai).toBe('BI_KHOA')

    const denied = await request(app)
      .post('/api/auth/dang-nhap')
      .send({ dinhDanh: staff.username, matKhau: PASSWORD })
    expect(denied.status).toBe(403)
    expect(denied.body.error.code).toBe('ACCOUNT_LOCKED')

    await request(app)
      .post(`/api/admin/tai-khoan/${staff.id}/mo-khoa`)
      .set(adminAHeaders)
      .expect(200)
    await request(app)
      .post('/api/auth/dang-nhap')
      .send({ dinhDanh: staff.username, matKhau: PASSWORD })
      .expect(200)
  })

  it('reset mật khẩu: mật khẩu cũ hết hạn, mật khẩu tạm mới dùng được', async () => {
    const staff = await makeStaff(ROLE.THU_NGAN)
    await request(app)
      .post('/api/auth/dang-nhap')
      .send({ dinhDanh: staff.username, matKhau: PASSWORD })
      .expect(200)

    const res = await request(app)
      .post(`/api/admin/tai-khoan/${staff.id}/reset-mat-khau`)
      .set(adminAHeaders)
      .expect(200)
    expect(typeof res.body.matKhauTam).toBe('string')
    expect(JSON.stringify(res.body)).not.toContain('passwordHash')

    await request(app)
      .post('/api/auth/dang-nhap')
      .send({ dinhDanh: staff.username, matKhau: PASSWORD })
      .expect(401)
    await request(app)
      .post('/api/auth/dang-nhap')
      .send({ dinhDanh: staff.username, matKhau: res.body.matKhauTam })
      .expect(200)
  })

  it('không khóa được ADMIN cuối cùng', async () => {
    await request(app).post(`/api/admin/tai-khoan/${adminBId}/khoa`).set(adminAHeaders).expect(200)
    const res = await request(app).post(`/api/admin/tai-khoan/${adminAId}/khoa`).set(adminAHeaders)
    expect(res.status).toBe(409)
    expect(res.body.error.message).toContain('quản trị viên cuối cùng')
    await request(app).post(`/api/admin/tai-khoan/${adminBId}/mo-khoa`).set(adminAHeaders).expect(200)
  })

  it('không hạ quyền ADMIN cuối cùng', async () => {
    await request(app).post(`/api/admin/tai-khoan/${adminBId}/khoa`).set(adminAHeaders).expect(200)
    const res = await request(app)
      .patch(`/api/admin/tai-khoan/${adminAId}`)
      .set(adminAHeaders)
      .send({ vaiTro: 'THU_NGAN' })
    expect(res.status).toBe(409)
    expect(res.body.error.message).toContain('quản trị viên cuối cùng')
    await request(app).post(`/api/admin/tai-khoan/${adminBId}/mo-khoa`).set(adminAHeaders).expect(200)
  })

  it('các vai trò khác bị 403 khi gọi API quản lý tài khoản', async () => {
    const tokens = [
      (await makeStaff(ROLE.THU_NGAN)).token,
      (await makeStaff(ROLE.NHAN_VIEN_KHO)).token,
      await makeCustomer(),
    ]
    for (const token of tokens) {
      const res = await request(app).get('/api/admin/tai-khoan').set(headers(token))
      expect(res.status).toBe(403)
      expect(res.body.error.code).toBe('FORBIDDEN')
    }
    await request(app).get('/api/admin/tai-khoan').expect(401)
  })
})
