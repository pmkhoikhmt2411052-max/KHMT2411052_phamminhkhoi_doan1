import { createHash, randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { env } from '../config/env'
import { isPasswordResetEmailEnabled } from '../config/features'
import { prisma } from '../config/prisma'
import { ROLE } from '../constants/roles'
import { AppError } from '../errors/app-error'
import { consumeResetAttempt, consumeResetRequest } from '../utils/reset-rate-limiter'
import { mailService } from './mail.service'

/** Một câu chung cho mọi kết quả của API yêu cầu đặt lại: không lộ email có tồn tại hay không. */
export const RESET_REQUEST_MESSAGE =
  'Nếu email tồn tại và đủ điều kiện, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu. Vui lòng kiểm tra hộp thư.'
export const RESET_SUCCESS_MESSAGE = 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.'
export const INVALID_RESET_TOKEN_MESSAGE = 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.'

export const RESET_TOKEN_TTL_MINUTES = 15
const BCRYPT_ROUNDS = 12
const MAX_TOKENS_PER_HOUR = 3
const ACCOUNT_COOLDOWN_MS = 60_000
const HOUR_MS = 60 * 60 * 1000
/** Luôn phản hồi sau một khoảng tối thiểu để giảm rò rỉ thời gian giữa các nhánh. */
const MIN_RESPONSE_MS = 150

type MessageResult = { message: string }

export interface RequestResetInput {
  email: string
  ip?: string
}

export interface ResetPasswordInput {
  token: string
  matKhauMoi: string
  xacNhatMatKhauMoi?: string
  ip?: string
}

function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex')
}

function normalizeIp(raw?: string): string {
  return (raw ?? 'unknown').trim().slice(0, 100) || 'unknown'
}

function invalidTokenError(): AppError {
  return new AppError(400, INVALID_RESET_TOKEN_MESSAGE, 'INVALID_RESET_TOKEN')
}

function resetEmailText(token: string): string {
  const base = env.FRONTEND_URL.replace(/\/+$/, '')
  const link = `${base}/dat-lai-mat-khau?token=${encodeURIComponent(token)}`
  return [
    'Xin chào,',
    '',
    'Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản BookMark của bạn.',
    '',
    `Vui lòng mở liên kết sau trong vòng ${RESET_TOKEN_TTL_MINUTES} phút để đặt lại mật khẩu:`,
    link,
    '',
    'Nếu bạn không yêu cầu đặt lại, hãy bỏ qua email này. Mật khẩu hiện tại vẫn không thay đổi.',
    '',
    'Trân trọng,',
    'Đội ngũ BookMark',
  ].join('\n')
}

/** Chỉ ghi tên/code lỗi, không ghi email hay token. */
function logMailFailure(error: unknown): void {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? (error as { code?: unknown }).code
      : undefined
  console.warn('[mail-send-failed]', {
    name: error instanceof Error ? error.name : 'UnknownError',
    code: typeof code === 'string' ? code : undefined,
  })
}

async function sendResetEmail(email: string, token: string): Promise<void> {
  try {
    await mailService.sendMail({
      to: email,
      subject: 'BookMark — Hướng dẫn đặt lại mật khẩu',
      text: resetEmailText(token),
    })
  } catch (error) {
    logMailFailure(error)
  }
}

async function maskTiming(startedAt: number): Promise<void> {
  const remaining = MIN_RESPONSE_MS - (Date.now() - startedAt)
  if (remaining > 0) {
    await new Promise<void>((resolve) => setTimeout(resolve, remaining))
  }
}

/**
 * Yêu cầu đặt lại: luôn trả cùng một thông báo 200.
 * Token chỉ tồn tại trong bộ nhớ và nội dung thư; DB chỉ lưu SHA-256 của token.
 */
export async function requestPasswordReset(input: RequestResetInput): Promise<MessageResult> {
  const startedAt = Date.now()

  // Bản demo tắt email: không đọc DB, không tạo token, không gọi MailService,
  // nhưng vẫn trả đúng thông báo chung để không lộ email có tồn tại hay không.
  if (!isPasswordResetEmailEnabled()) {
    await maskTiming(startedAt)
    return { message: RESET_REQUEST_MESSAGE }
  }

  const email = input.email.trim().toLowerCase()
  const ip = normalizeIp(input.ip)
  const allowedByLimiter = consumeResetRequest(ip, email)

  // Luôn tạo một băm giả để các nhánh có cùng kiểu công việc CPU.
  void hashToken(randomBytes(32).toString('base64url'))

  try {
    const [customer, staff] = await Promise.all([
      prisma.khachHang.findUnique({
        where: { email },
        include: { taiKhoan: { include: { vaiTro: true } } },
      }),
      prisma.nhanVien.findFirst({ where: { email }, select: { id: true } }),
    ])

    const account = customer?.taiKhoan
    const eligible = Boolean(
      allowedByLimiter &&
        customer &&
        customer.trangThai === 'HOAT_DONG' &&
        account &&
        account.trangThai === 'HOAT_DONG' &&
        account.vaiTro.maVaiTro === ROLE.KHACH_HANG &&
        !staff,
    )

    if (eligible && account) {
      const token = randomBytes(32).toString('base64url')
      const tokenHash = hashToken(token)
      const now = new Date()

      const issued = await prisma.$transaction(async (tx) => {
        // Khóa tài khoản để hai yêu cầu đồng thời không vượt giới hạn/ghi đè token.
        await tx.$queryRaw`SELECT "id" FROM "TaiKhoan" WHERE "id" = ${account.id} FOR UPDATE`
        const recent = await tx.matKhauDatLai.findMany({
          where: { taiKhoanId: account.id, ngayTao: { gte: new Date(now.getTime() - HOUR_MS) } },
          orderBy: { ngayTao: 'desc' },
          select: { ngayTao: true },
        })
        if (recent.length >= MAX_TOKENS_PER_HOUR) return false
        if (recent[0] && now.getTime() - recent[0].ngayTao.getTime() < ACCOUNT_COOLDOWN_MS) {
          return false
        }

        // Token cũ (chưa dùng) bị vô hiệu hóa khi cấp token mới.
        await tx.matKhauDatLai.updateMany({
          where: { taiKhoanId: account.id, ngaySuDung: null },
          data: { ngaySuDung: now },
        })
        await tx.matKhauDatLai.create({
          data: {
            taiKhoanId: account.id,
            tokenHash,
            ngayTao: now,
            ngayHetHan: new Date(now.getTime() + RESET_TOKEN_TTL_MINUTES * 60_000),
          },
        })
        return true
      })

      if (issued) {
        // Gửi ở chế độ nền: lỗi SMTP không đổi phản hồi và không làm chậm API theo nhánh.
        void sendResetEmail(email, token).catch(logMailFailure)
      }
    }
  } catch (error) {
    // Không log email/token; lỗi DB vẫn trả thông báo chung.
    console.warn('[reset-request-failed]', {
      name: error instanceof Error ? error.name : 'UnknownError',
    })
  }

  await maskTiming(startedAt)
  return { message: RESET_REQUEST_MESSAGE }
}

/** Đặt lại mật khẩu trong một transaction; cùng token chỉ một request thành công. */
export async function resetPassword(input: ResetPasswordInput): Promise<MessageResult> {
  const ip = normalizeIp(input.ip)
  const allowed = consumeResetAttempt(ip)
  const tokenHash = hashToken(input.token)

  // Hash mật khẩu ở mọi nhánh để giảm rò rỉ thời gian theo token hợp lệ/không hợp lệ.
  const passwordHash = await bcrypt.hash(input.matKhauMoi, BCRYPT_ROUNDS)
  if (!allowed) throw invalidTokenError()

  const now = new Date()
  await prisma.$transaction(async (tx) => {
    const candidate = await tx.matKhauDatLai.findUnique({
      where: { tokenHash },
      select: { id: true, taiKhoanId: true },
    })
    if (!candidate) throw invalidTokenError()

    // Khóa tài khoản rồi khóa dòng token: chặn hai request dùng cùng token.
    await tx.$queryRaw`SELECT "id" FROM "TaiKhoan" WHERE "id" = ${candidate.taiKhoanId} FOR UPDATE`
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "MatKhauDatLai" WHERE "token_hash" = ${tokenHash} FOR UPDATE
    `
    if (locked.length === 0) throw invalidTokenError()

    const record = await tx.matKhauDatLai.findUnique({
      where: { id: candidate.id },
      include: {
        taiKhoan: { include: { vaiTro: true, nhanVien: true, khachHang: true } },
      },
    })
    const account = record?.taiKhoan
    if (
      !record ||
      record.ngaySuDung ||
      record.ngayHetHan <= now ||
      !account ||
      account.trangThai !== 'HOAT_DONG' ||
      account.vaiTro.maVaiTro !== ROLE.KHACH_HANG ||
      account.nhanVien ||
      account.khachHang?.trangThai !== 'HOAT_DONG'
    ) {
      throw invalidTokenError()
    }

    await tx.taiKhoan.update({ where: { id: account.id }, data: { passwordHash } })
    await tx.matKhauDatLai.update({ where: { id: record.id }, data: { ngaySuDung: now } })
    await tx.matKhauDatLai.updateMany({
      where: { taiKhoanId: account.id, ngaySuDung: null, id: { not: record.id } },
      data: { ngaySuDung: now },
    })
  })

  return { message: RESET_SUCCESS_MESSAGE }
}

export const passwordResetService = { requestPasswordReset, resetPassword }
