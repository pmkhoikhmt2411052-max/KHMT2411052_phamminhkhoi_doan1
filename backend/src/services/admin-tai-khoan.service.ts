import { randomBytes, randomUUID } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { Prisma } from '../../generated/prisma/client.ts'
import type { Role } from '../constants/roles'
import { AppError, ConflictError, NotFoundError } from '../errors/app-error'
import type {
  CreateTaiKhoanInput,
  ListTaiKhoanInput,
  UpdateTaiKhoanInput,
} from '../validators/admin-tai-khoan.validator'
import { prisma } from '../config/prisma'

const BCRYPT_ROUNDS = 12

/**
 * Mật khẩu tạm chỉ trả về MỘT LẦN trong response của create/reset cho ADMIN
 * bàn giao ngoài hệ thống. Không log, không lưu plain text, không gửi email.
 */
function newTempPassword(): string {
  return `Bm@${randomBytes(9).toString('base64url').slice(0, 12)}`
}

function toDto(account: {
  id: string
  username: string
  trangThai: string
  ngayTao: Date
  vaiTro: { maVaiTro: string }
  nhanVien: {
    maNv: string
    hoTen: string
    email: string | null
    sdt: string | null
  } | null
}) {
  return {
    id: account.id,
    username: account.username,
    vaiTro: account.vaiTro.maVaiTro as Role,
    trangThai: account.trangThai,
    hoTen: account.nhanVien?.hoTen ?? '',
    email: account.nhanVien?.email ?? null,
    sdt: account.nhanVien?.sdt ?? null,
    maNv: account.nhanVien?.maNv ?? null,
    ngayTao: account.ngayTao,
  }
}

const INCLUDE = { vaiTro: true, nhanVien: true }

async function findById(id: string) {
  const account = await prisma.taiKhoan.findUnique({ where: { id }, include: INCLUDE })
  if (!account) throw new NotFoundError('Không tìm thấy tài khoản')
  return toDto(account)
}

async function assertEmailAvailable(tx: Prisma.TransactionClient, email: string, excludeTaiKhoanId?: string) {
  const [staff, customer] = await Promise.all([
    tx.nhanVien.findFirst({
      where: {
        email,
        ...(excludeTaiKhoanId ? { taiKhoanId: { not: excludeTaiKhoanId } } : {}),
      },
      select: { id: true },
    }),
    tx.khachHang.findFirst({ where: { email }, select: { id: true } }),
  ])
  if (staff || customer) throw new ConflictError('Email đã tồn tại')
}

/** Khóa các tài khoản ADMIN đang hoạt động để chặn thao tác cuối cùng đồng thời. */
async function lockActiveAdmins(tx: Prisma.TransactionClient) {
  await tx.$queryRaw`
    SELECT t."id"
    FROM "TaiKhoan" t
    JOIN "VaiTro" v ON v."vai_tro_id" = t."vai_tro_id"
    WHERE v."ma_vai_tro" = 'ADMIN' AND t."trang_thai" = 'HOAT_DONG'
    FOR UPDATE OF t
  `
}

/** Đếm ADMIN còn hoạt động SAU thao tác; nếu không còn thì từ chối. */
async function assertAdminRemains(
  tx: Prisma.TransactionClient,
  targetId: string,
  nextRole?: string,
  nextTrangThai?: string,
) {
  const account = await tx.taiKhoan.findUnique({
    where: { id: targetId },
    include: { vaiTro: true },
  })
  if (!account) throw new NotFoundError('Không tìm thấy tài khoản')
  const isCurrentlyActiveAdmin =
    account.vaiTro.maVaiTro === 'ADMIN' && account.trangThai === 'HOAT_DONG'
  const remainsAdmin = nextRole === undefined || nextRole === 'ADMIN'
  const remainsActive = nextTrangThai === undefined || nextTrangThai === 'HOAT_DONG'
  if (!isCurrentlyActiveAdmin || (remainsAdmin && remainsActive)) return

  const count = await tx.taiKhoan.count({
    where: {
      id: { not: targetId },
      trangThai: 'HOAT_DONG',
      vaiTro: { maVaiTro: 'ADMIN' },
    },
  })
  if (count === 0) {
    throw new ConflictError('Không thể thay đổi quản trị viên cuối cùng')
  }
}

async function lockAccountRow(tx: Prisma.TransactionClient, id: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "TaiKhoan" WHERE "id" = ${id} FOR UPDATE`
  if (rows.length === 0) throw new NotFoundError('Không tìm thấy tài khoản')
}

export const adminTaiKhoanService = {
  list: async (input: ListTaiKhoanInput) => {
    const where: Prisma.TaiKhoanWhereInput = {
      nhanVien: { isNot: null },
      ...(input.q
        ? {
            OR: [
              { username: { contains: input.q, mode: 'insensitive' } },
              { nhanVien: { hoTen: { contains: input.q, mode: 'insensitive' } } },
              { nhanVien: { email: { contains: input.q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    }
    const [rows, total] = await Promise.all([
      prisma.taiKhoan.findMany({
        where,
        include: INCLUDE,
        orderBy: { ngayTao: 'desc' },
        skip: (input.page - 1) * input.pageSize,
        take: input.pageSize,
      }),
      prisma.taiKhoan.count({ where }),
    ])
    return {
      data: rows.map(toDto),
      pagination: {
        page: input.page,
        pageSize: input.pageSize,
        total,
        totalPages: Math.ceil(total / input.pageSize),
      },
    }
  },

  create: async (input: CreateTaiKhoanInput) => {
    const tempPassword = newTempPassword()
    const passwordHash = await bcrypt.hash(tempPassword, BCRYPT_ROUNDS)

    const account = await prisma.$transaction(async (tx) => {
      const role = await tx.vaiTro.findUnique({ where: { maVaiTro: input.vaiTro } })
      if (!role) throw new AppError(500, 'Chưa seed vai trò nhân viên', 'ROLE_NOT_FOUND')

      const byUsername = await tx.taiKhoan.findUnique({ where: { username: input.username } })
      if (byUsername) throw new ConflictError('Tên đăng nhập đã tồn tại')
      await assertEmailAvailable(tx, input.email)

      const created = await tx.taiKhoan.create({
        data: {
          username: input.username,
          passwordHash,
          vaiTroId: role.vaiTroId,
          nhanVien: {
            create: {
              maNv: `NV-${randomUUID().slice(0, 8).toUpperCase()}`,
              hoTen: input.hoTen,
              email: input.email,
              ngayVaoLam: new Date(),
            },
          },
        },
        include: INCLUDE,
      })
      return created
    })

    return { taiKhoan: toDto(account), matKhauTam: tempPassword }
  },

  update: async (id: string, input: UpdateTaiKhoanInput) => {
    const updated = await prisma.$transaction(async (tx) => {
      await lockAccountRow(tx, id)

      let roleId: number | undefined
      if (input.vaiTro) {
        const role = await tx.vaiTro.findUnique({ where: { maVaiTro: input.vaiTro } })
        if (!role) throw new AppError(500, 'Chưa seed vai trò nhân viên', 'ROLE_NOT_FOUND')
        roleId = role.vaiTroId
        await assertAdminRemains(tx, id, input.vaiTro)
      }
      if (input.email) await assertEmailAvailable(tx, input.email, id)

      const account = await tx.taiKhoan.update({
        where: { id },
        data: {
          ...(roleId !== undefined ? { vaiTroId: roleId } : {}),
          ...(input.hoTen !== undefined || input.email !== undefined
            ? {
                nhanVien: {
                  update: {
                    ...(input.hoTen !== undefined ? { hoTen: input.hoTen } : {}),
                    ...(input.email !== undefined ? { email: input.email } : {}),
                  },
                },
              }
            : {}),
        },
        include: INCLUDE,
      })
      return account
    })
    return toDto(updated)
  },

  khoa: async (id: string) => {
    await prisma.$transaction(async (tx) => {
      await lockActiveAdmins(tx)
      await lockAccountRow(tx, id)
      await assertAdminRemains(tx, id, undefined, 'BI_KHOA')
      await tx.taiKhoan.update({ where: { id }, data: { trangThai: 'BI_KHOA' } })
    })
    return findById(id)
  },

  moKhoa: async (id: string) => {
    await prisma.$transaction(async (tx) => {
      await lockAccountRow(tx, id)
      await tx.taiKhoan.update({ where: { id }, data: { trangThai: 'HOAT_DONG' } })
    })
    return findById(id)
  },

  resetMatKhau: async (id: string) => {
    const tempPassword = newTempPassword()
    const passwordHash = await bcrypt.hash(tempPassword, BCRYPT_ROUNDS)
    await prisma.$transaction(async (tx) => {
      await lockAccountRow(tx, id)
      const account = await tx.taiKhoan.findUnique({
        where: { id },
        include: { nhanVien: { select: { id: true } } },
      })
      if (!account?.nhanVien) throw new NotFoundError('Không tìm thấy tài khoản nhân viên')
      await tx.taiKhoan.update({ where: { id }, data: { passwordHash } })
    })
    return { maDh: id, matKhauTam: tempPassword }
  },
}
