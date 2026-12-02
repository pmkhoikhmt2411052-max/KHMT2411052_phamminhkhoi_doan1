import { createHash } from 'node:crypto'
import bcrypt from 'bcryptjs'
import request from 'supertest'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/app'
import { prisma } from '../src/config/prisma'
import { mailService } from '../src/services/mail.service'
import {
  INVALID_RESET_TOKEN_MESSAGE,
  RESET_REQUEST_MESSAGE,
  RESET_SUCCESS_MESSAGE,
} from '../src/services/password-reset.service'
import { consumeResetRequest, resetRateLimiterForTests } from '../src/utils/reset-rate-limiter'
import { cleanDb, createStaffAccount, lockAccount } from './support/db'

const { captured, mailFailure } = vi.hoisted(() => ({
  captured: [] as Array<{ to: string; subject: string; text: string }>,
  mailFailure: { enabled: false },
}))

// Mailer giả lập, in-memory: test không gửi thư thật và không ghi token vào mail.log.
vi.mock('../src/services/mail.service', async () => {
  const actual = await vi.importActual<typeof import('../src/services/mail.service')>(
    '../src/services/mail.service',
  )
  return {
    ...actual,
    mailService: {
      sendMail: vi.fn(async (message: { to: string; subject: string; text: string }) => {
        if (mailFailure.enabled) throw new Error('smtp-down')
        captured.push({ to: message.to, subject: message.subject, text: message.text })
      }),
    },
  }
})

const app = createApp()
const PASSWORD = 'MatKhau@123'
const NEW_PASSWORD = 'MatKhauMoi@456'
const EMAIL = 'khach01@example.com'

function sha256(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex')
}

function tokenFromMail(text: string): string {
  return text.match(/[?&]token=([^\s&]+)/)?.[1] ?? ''
}

async function registerCustomer(overrides: Record<string, unknown> = {}) {
  const body = {
    username: 'khach01',
    password: PASSWORD,
    xacNhatMatKhau: PASSWORD,
    hoTen: 'Nguyễn Văn A',
    email: EMAIL,
    sdt: '0912345678',
    ...overrides,
  }
  await request(app).post('/api/auth/dang-ky').send(body).expect(201)
  return prisma.taiKhoan.findUniqueOrThrow({
    where: { username: String(body.username) },
    include: { khachHang: true },
  })
}

function postReset(token: string, matKhauMoi = NEW_PASSWORD) {
  return request(app)
    .post('/api/auth/dat-lai-mat-khau')
    .send({ token, matKhauMoi, xacNhatMatKhauMoi: matKhauMoi })
}

async function waitForMail() {
  await vi.waitFor(() => expect(captured.length).toBeGreaterThan(0))
  return captured[captured.length - 1]
}

beforeEach(async () => {
  await cleanDb()
  resetRateLimiterForTests()
  captured.length = 0
  mailFailure.enabled = false
  vi.mocked(mailService.sendMail).mockClear()
})

describe('POST /api/auth/quen-mat-khau', () => {
  it('email có tồn tại và không tồn tại → cùng 200, cùng thông báo', async () => {
    await registerCustomer()

    const existing = await request(app).post('/api/auth/quen-mat-khau').send({ email: EMAIL }).expect(200)
    const unknown = await request(app)
      .post('/api/auth/quen-mat-khau')
      .send({ email: 'khong-ton-tai@example.com' })
      .expect(200)

    expect(existing.body).toEqual({ message: RESET_REQUEST_MESSAGE })
    expect(unknown.body).toEqual(existing.body)

    const mail = await waitForMail()
    expect(mail.to).toBe(EMAIL)
    expect(JSON.stringify(existing.body)).not.toContain(tokenFromMail(mail.text))
  })

  it('tài khoản bị khóa hoặc nhân viên không được cấp token', async () => {
    const account = await registerCustomer()
    await lockAccount(account.id)

    const locked = await request(app).post('/api/auth/quen-mat-khau').send({ email: EMAIL }).expect(200)
    expect(locked.body).toEqual({ message: RESET_REQUEST_MESSAGE })
    expect(captured).toHaveLength(0)
    expect(await prisma.matKhauDatLai.count()).toBe(0)

    await cleanDb()
    resetRateLimiterForTests()
    const staff = await createStaffAccount({
      role: 'NHAN_VIEN_KHO',
      username: 'nvkho01',
      password: PASSWORD,
      hoTen: 'Nhân viên kho',
    })
    await prisma.nhanVien.update({
      where: { taiKhoanId: staff.id },
      data: { email: 'nhanvien@example.com' },
    })

    const staffRes = await request(app)
      .post('/api/auth/quen-mat-khau')
      .send({ email: 'nhanvien@example.com' })
      .expect(200)
    expect(staffRes.body).toEqual({ message: RESET_REQUEST_MESSAGE })
    expect(captured).toHaveLength(0)
    expect(await prisma.matKhauDatLai.count()).toBe(0)
  })

  it('token chỉ nằm trong thư; CSDL lưu băm SHA-256', async () => {
    await registerCustomer()
    await request(app).post('/api/auth/quen-mat-khau').send({ email: EMAIL }).expect(200)

    const mail = await waitForMail()
    const token = tokenFromMail(mail.text)
    expect(token).toHaveLength(43)
    expect(mail.subject).toContain('đặt lại mật khẩu')
    expect(mail.text).toContain('15 phút')

    const row = await prisma.matKhauDatLai.findFirstOrThrow()
    expect(row.tokenHash).toBe(sha256(token))
    expect(row.tokenHash).not.toBe(token)
    const raw = await prisma.$queryRaw<{ n: bigint }[]>`
      SELECT COUNT(*)::bigint AS n FROM "MatKhauDatLai" WHERE "token_hash" = ${token}
    `
    expect(Number(raw[0].n)).toBe(0)
  })

  it('giới hạn 3 token trong 1 giờ cho mỗi tài khoản', async () => {
    await registerCustomer()
    for (let i = 0; i < 3; i += 1) {
      await request(app).post('/api/auth/quen-mat-khau').send({ email: EMAIL }).expect(200)
      await vi.waitFor(() => expect(captured.length).toBe(i + 1))
      // Đẩy ngayTao ra 2 phút trước để vượt cooldown ngắn nhưng vẫn nằm trong 1 giờ.
      await prisma.matKhauDatLai.updateMany({
        data: { ngayTao: new Date(Date.now() - 2 * 60_000) },
      })
      resetRateLimiterForTests()
    }

    const before = await prisma.matKhauDatLai.count()
    const res = await request(app).post('/api/auth/quen-mat-khau').send({ email: EMAIL }).expect(200)
    expect(res.body).toEqual({ message: RESET_REQUEST_MESSAGE })
    expect(await prisma.matKhauDatLai.count()).toBe(before)
    expect(captured).toHaveLength(3)
  })

  it('lỗi SMTP vẫn trả thông báo chung, không đổi mật khẩu', async () => {
    const account = await registerCustomer()
    const before = await prisma.taiKhoan.findUniqueOrThrow({ where: { id: account.id } })
    mailFailure.enabled = true

    const res = await request(app).post('/api/auth/quen-mat-khau').send({ email: EMAIL }).expect(200)
    expect(res.body).toEqual({ message: RESET_REQUEST_MESSAGE })
    expect(captured).toHaveLength(0)
    const after = await prisma.taiKhoan.findUniqueOrThrow({ where: { id: account.id } })
    expect(after.passwordHash).toBe(before.passwordHash)
    expect(await prisma.matKhauDatLai.count()).toBe(1)
  })

  it('cooldown theo email chặn gửi liên tiếp', () => {
    resetRateLimiterForTests()
    expect(consumeResetRequest('ip-a', 'a@example.com')).toBe(true)
    expect(consumeResetRequest('ip-b', 'a@example.com')).toBe(false)
    resetRateLimiterForTests()
    expect(consumeResetRequest('ip-a', 'a@example.com')).toBe(true)
  })

  it('PASSWORD_RESET_EMAIL_ENABLED=false: vẫn 200, không tạo token, không gửi mail', async () => {
    await registerCustomer()
    vi.stubEnv('PASSWORD_RESET_EMAIL_ENABLED', 'false')
    try {
      const res = await request(app)
        .post('/api/auth/quen-mat-khau')
        .send({ email: EMAIL })
        .expect(200)

      expect(res.body).toEqual({ message: RESET_REQUEST_MESSAGE })
      expect(await prisma.matKhauDatLai.count()).toBe(0)
      expect(mailService.sendMail).not.toHaveBeenCalled()
      expect(captured).toHaveLength(0)
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('GET /api/health công bố cờ email reset và không lộ bí mật', async () => {
    vi.stubEnv('PASSWORD_RESET_EMAIL_ENABLED', 'false')
    try {
      const res = await request(app).get('/api/health').expect(200)
      expect(res.body.status).toBe('ok')
      expect(res.body.features).toEqual({ passwordResetEmail: false })
    } finally {
      vi.unstubAllEnvs()
    }
  })
})

describe('POST /api/auth/dat-lai-mat-khau', () => {
  it('token hợp lệ: mật khẩu mới dùng được, mật khẩu cũ không còn dùng được', async () => {
    await registerCustomer()
    await request(app).post('/api/auth/quen-mat-khau').send({ email: EMAIL }).expect(200)
    const token = tokenFromMail((await waitForMail()).text)

    const res = await postReset(token).expect(200)
    expect(res.body).toEqual({ message: RESET_SUCCESS_MESSAGE })

    await request(app)
      .post('/api/auth/dang-nhap')
      .send({ dinhDanh: 'khach01', matKhau: NEW_PASSWORD })
      .expect(200)
    await request(app)
      .post('/api/auth/dang-nhap')
      .send({ dinhDanh: 'khach01', matKhau: PASSWORD })
      .expect(401)
  })

  it('token hết hạn / sai / đã dùng → cùng một thông báo 400', async () => {
    await registerCustomer()
    await request(app).post('/api/auth/quen-mat-khau').send({ email: EMAIL }).expect(200)
    const token = tokenFromMail((await waitForMail()).text)

    await prisma.matKhauDatLai.updateMany({ data: { ngayHetHan: new Date(Date.now() - 1000) } })
    const expired = await postReset(token).expect(400)
    await prisma.matKhauDatLai.updateMany({
      data: { ngayHetHan: new Date(Date.now() + 15 * 60_000) },
    })

    const wrong = await postReset('token-khong-ton-tai').expect(400)
    const usedFirst = await postReset(token).expect(200)
    const used = await postReset(token).expect(400)

    expect(usedFirst.body).toEqual({ message: RESET_SUCCESS_MESSAGE })
    for (const res of [expired, wrong, used]) {
      expect(res.body.error.code).toBe('INVALID_RESET_TOKEN')
      expect(res.body.error.message).toBe(INVALID_RESET_TOKEN_MESSAGE)
    }
  })

  it('hai request đồng thời dùng cùng token → chỉ một thành công', async () => {
    await registerCustomer()
    await request(app).post('/api/auth/quen-mat-khau').send({ email: EMAIL }).expect(200)
    const token = tokenFromMail((await waitForMail()).text)

    const [first, second] = await Promise.all([postReset(token), postReset(token)])
    const statuses = [first.status, second.status].sort()
    expect(statuses).toEqual([200, 400])
    const failed = first.status === 400 ? first : second
    expect(failed.body.error.message).toBe(INVALID_RESET_TOKEN_MESSAGE)

    const account = await prisma.taiKhoan.findUniqueOrThrow({ where: { username: 'khach01' } })
    expect(await bcrypt.compare(NEW_PASSWORD, account.passwordHash)).toBe(true)
  })

  it('token cũ bị vô hiệu hóa khi tạo token mới', async () => {
    await registerCustomer()
    await request(app).post('/api/auth/quen-mat-khau').send({ email: EMAIL }).expect(200)
    const firstToken = tokenFromMail((await waitForMail()).text)
    await prisma.matKhauDatLai.updateMany({ data: { ngayTao: new Date(Date.now() - 2 * 60_000) } })

    resetRateLimiterForTests()
    captured.length = 0
    await request(app).post('/api/auth/quen-mat-khau').send({ email: EMAIL }).expect(200)
    const secondToken = tokenFromMail((await waitForMail()).text)
    expect(secondToken).not.toBe(firstToken)

    const rows = await prisma.matKhauDatLai.findMany({ orderBy: { ngayTao: 'desc' } })
    expect(rows[0].ngaySuDung).toBeNull()
    expect(rows[1].ngaySuDung).not.toBeNull()

    await postReset(firstToken).expect(400)
    await postReset(secondToken).expect(200)
  })

  it('không ghi token, reset URL hay mật khẩu vào log', async () => {
    await registerCustomer()
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    try {
      await request(app).post('/api/auth/quen-mat-khau').send({ email: EMAIL }).expect(200)
      const token = tokenFromMail((await waitForMail()).text)
      await postReset(token).expect(200)

      const logs = [logSpy, warnSpy, errorSpy]
        .flatMap((spy) => spy.mock.calls)
        .map((args) => args.map(String).join(' '))
        .join('\n')
      expect(logs).not.toContain(token)
      expect(logs).not.toContain(`token=${token}`)
      expect(logs).not.toContain('/dat-lai-mat-khau?token=')
      expect(logs).not.toContain(NEW_PASSWORD)
      expect(logs).not.toContain(PASSWORD)
    } finally {
      logSpy.mockRestore()
      warnSpy.mockRestore()
      errorSpy.mockRestore()
    }
  })
})
