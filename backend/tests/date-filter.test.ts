import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import { createApp } from '../src/app'
import { prisma } from '../src/config/prisma'
import { createStaffAccount } from './support/db'

const app = createApp()
const PASSWORD = 'MatKhau@123'
const PREFIX = `DH-DF-${Date.now()}`
let accountId = ''
let headers: Record<string, string> = {}
const createdIds: string[] = []

/** Cùng định dạng frontend gửi sau khi sửa: offset +07:00. */
const from = (date: string) => `${date}T00:00:00.000+07:00`
const to = (date: string) => `${date}T23:59:59.999+07:00`

beforeAll(async () => {
  const account = await createStaffAccount({
    role: 'ADMIN',
    username: `date_filter_${Date.now()}`,
    password: PASSWORD,
  })
  accountId = account.id
  const nhanVien = await prisma.nhanVien.findUniqueOrThrow({ where: { taiKhoanId: account.id } })
  const login = await request(app)
    .post('/api/auth/dang-nhap')
    .send({ dinhDanh: account.username, matKhau: PASSWORD })
  expect(login.status).toBe(200)
  headers = { Authorization: `Bearer ${login.body.token as string}` }

  // Chỉ tạo dữ liệu riêng cho test này; không đụng đơn cũ.
  const samples = [
    { suffix: '1', ngayTao: new Date('2026-10-31T17:00:00.000Z') }, // 01/11 00:00 +07
    { suffix: '2', ngayTao: new Date('2026-11-15T05:00:00.000Z') }, // 15/11 12:00 +07
    { suffix: '3', ngayTao: new Date('2026-11-30T16:59:59.999Z') }, // 30/11 23:59 +07
    { suffix: '4', ngayTao: new Date('2026-10-30T17:00:00.000Z') }, // 31/10 00:00 +07
  ]
  for (const sample of samples) {
    const row = await prisma.donHang.create({
      data: {
        maDh: `${PREFIX}-${sample.suffix}`,
        kenhBan: 'POS',
        trangThai: 'DA_THANH_TOAN',
        nhanVienId: nhanVien.id,
        ngayTao: sample.ngayTao,
      },
    })
    createdIds.push(row.id)
  }
})

afterAll(async () => {
  if (createdIds.length) {
    await prisma.thanhToan.deleteMany({ where: { donHangId: { in: createdIds } } })
    await prisma.chiTietDonHang.deleteMany({ where: { donHangId: { in: createdIds } } })
    await prisma.lichSuTonKho.deleteMany({ where: { donHangId: { in: createdIds } } })
    await prisma.lichSuDiem.deleteMany({ where: { donHangId: { in: createdIds } } })
    await prisma.donHang.deleteMany({ where: { id: { in: createdIds } } })
  }
  await prisma.nhanVien.deleteMany({ where: { taiKhoanId: accountId } })
  await prisma.taiKhoan.deleteMany({ where: { id: accountId } })
  await prisma.$disconnect()
})

const list = (query: Record<string, string | number>) =>
  request(app).get('/api/pos/don-hang').set(headers).query(query)

describe('Lọc ngày đơn hàng theo UTC+7', () => {
  it('lọc một ngày: lấy đúng đơn 01/11 (mốc 00:00 +07)', async () => {
    const res = await list({ tuNgay: from('2026-11-01'), denNgay: to('2026-11-01') })
    expect(res.status).toBe(200)
    expect(res.body.pagination.total).toBe(1)
    expect(res.body.data[0].maDh).toBe(`${PREFIX}-1`)
  })

  it('mốc cũ dạng Z bị lệch: cùng ngày 01/11 trả 0 đơn', async () => {
    const res = await list({ tuNgay: '2026-11-01T00:00:00.000Z', denNgay: '2026-11-01T23:59:59.999Z' })
    expect(res.status).toBe(200)
    expect(res.body.pagination.total).toBe(0)
  })

  it('lọc nhiều ngày 01–30/11: đủ 3 đơn', async () => {
    const res = await list({ tuNgay: from('2026-11-01'), denNgay: to('2026-11-30') })
    expect(res.status).toBe(200)
    expect(res.body.pagination.total).toBe(3)
  })

  it('đầu tháng và cuối tháng: 31/10 có 1 đơn, 01/12 không có đơn', async () => {
    const oct = await list({ tuNgay: from('2026-10-31'), denNgay: to('2026-10-31') })
    expect(oct.body.pagination.total).toBe(1)
    const dec = await list({ tuNgay: from('2026-12-01'), denNgay: to('2026-12-01') })
    expect(dec.body.pagination.total).toBe(0)
  })

  it('kết hợp mã đơn + trạng thái + khoảng ngày', async () => {
    const res = await list({
      maDh: `${PREFIX}-2`,
      trangThai: 'DA_THANH_TOAN',
      tuNgay: from('2026-11-01'),
      denNgay: to('2026-11-30'),
    })
    expect(res.status).toBe(200)
    expect(res.body.pagination.total).toBe(1)
    expect(res.body.data[0].maDh).toBe(`${PREFIX}-2`)
  })

  it('phân trang sau khi lọc', async () => {
    const res = await list({ tuNgay: from('2026-11-01'), denNgay: to('2026-11-30'), page: 2, pageSize: 1 })
    expect(res.status).toBe(200)
    expect(res.body.pagination).toMatchObject({ page: 2, pageSize: 1, total: 3, totalPages: 3 })
    expect(res.body.data).toHaveLength(1)
  })
})
