import jwt from 'jsonwebtoken'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import { createApp } from '../src/app'
import { prisma } from '../src/config/prisma'
import { createStaffAccount } from './support/db'

const app = createApp()
const PASSWORD = 'MatKhau@123'
let accountId = ''
let validToken = ''
let expiredToken = ''

beforeAll(async () => {
  const account = await createStaffAccount({
    role: 'THU_NGAN',
    username: `token_expired_${Date.now()}`,
    password: PASSWORD,
  })
  accountId = account.id

  const login = await request(app)
    .post('/api/auth/dang-nhap')
    .send({ dinhDanh: account.username, matKhau: PASSWORD })
  expect(login.status).toBe(200)
  validToken = login.body.token as string

  const payload = jwt.decode(validToken) as jwt.JwtPayload
  // Secret chỉ có trong tiến trình test (tests/setup-env.ts); không đọc file .env.
  const secret = process.env.JWT_SECRET
  if (!secret) throw new Error('Thiếu JWT_SECRET trong môi trường test')
  expiredToken = jwt.sign(
    { id: payload.id, username: payload.username, vaiTro: payload.vaiTro },
    secret,
    { algorithm: 'HS256', expiresIn: '-1h' },
  )
})

afterAll(async () => {
  await prisma.nhanVien.deleteMany({ where: { taiKhoanId: accountId } })
  await prisma.taiKhoan.deleteMany({ where: { id: accountId } })
  await prisma.$disconnect()
})

describe('Token — hết hạn / sai / hợp lệ', () => {
  it('token hợp lệ → 200', async () => {
    const res = await request(app)
      .get('/api/auth/toi')
      .set('Authorization', `Bearer ${validToken}`)
    expect(res.status).toBe(200)
    expect(res.body.taiKhoan.vaiTro).toBe('THU_NGAN')
  })

  it('token sai → 401 UNAUTHORIZED', async () => {
    const res = await request(app)
      .get('/api/auth/toi')
      .set('Authorization', 'Bearer wrong.token.value')
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('UNAUTHORIZED')
  })

  it('token hết hạn → 401 UNAUTHORIZED (cả route POS)', async () => {
    const me = await request(app)
      .get('/api/auth/toi')
      .set('Authorization', `Bearer ${expiredToken}`)
    expect(me.status).toBe(401)
    expect(me.body.error.code).toBe('UNAUTHORIZED')

    const pos = await request(app)
      .get('/api/pos/don-hang')
      .set('Authorization', `Bearer ${expiredToken}`)
    expect(pos.status).toBe(401)
    expect(pos.body.error.code).toBe('UNAUTHORIZED')
  })
})
