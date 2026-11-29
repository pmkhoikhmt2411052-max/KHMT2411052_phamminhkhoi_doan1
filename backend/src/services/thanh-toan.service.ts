import type { Request } from 'express'
import { Prisma } from '../../generated/prisma/client.ts'
import { ONLINE_CONFIG, VNPAY_SANDBOX_URL } from '../config/online'
import { POS_CONFIG } from '../config/pos'
import { prisma } from '../config/prisma'
import { AppError, NotFoundError } from '../errors/app-error'
import { formatDateTimeInTimezone, formatMoney, toDecimal } from '../utils/money'
import { buildPaymentUrl, verifySignature, type VnpayParams } from '../utils/vnpay'
import { generateMaGiaoDich, isCodeCollision, xuatHetHan } from './don-hang.service'

type Tx = Prisma.TransactionClient

const MAX_MA_ATTEMPTS = 5
const VNP_VERSION = '2.1.0'
const VNP_COMMAND = 'pay'
const VNP_CURRENCY = 'VND'
const VNP_LOCALE = 'vn'
const VNP_ORDER_TYPE = 'other'
const SUCCESS_CODE = '00'
/** ResponseCode 07: đã trừ tiền nhưng nghi ngờ (chỉ xử lý khi status = 00). */
const SUSPICIOUS_CODE = '07'
/**
 * vnp_TransactionStatus LÀ TRƯỜNG KHÁC vnp_ResponseCode (bảng VNPay 2.1.0):
 * 00 thành công, 01 chưa hoàn tất, 02 giao dịch bị lỗi, 04 đảo (đã trừ tiền),
 * 05 đang xử lý hoàn tiền, 06 đã gửi yêu cầu hoàn tiền, 07 nghi ngờ gian lận,
 * 09 hoàn trả bị từ chối. Chỉ '02' mới được xét là thất bại cuối cùng.
 */
const TXN_STATUS = {
  SUCCESS: '00',
  ERROR: '02',
} as const
/** Các ResponseCode thất bại cuối cùng theo bảng lỗi VNPay (ngoài 00 và 07). */
const FINAL_FAILURE_CODES = new Set(['09', '10', '11', '12', '13', '24', '51', '65', '75', '79', '99'])

type KetQuaIpn = 'THANH_CONG' | 'NGHI_NGOR' | 'THAT_BAI_CUOI' | 'CHO_DOI_SOAT'

/**
 * Phân loại theo CẶP ResponseCode + TransactionStatus. Mọi tổ hợp không chắc
 * chắn (kể cả status lạ) đều giữ chờ đối soát: không retry, không hiệu ứng.
 */
export function phanLoaiIpn(responseCode: string, transactionStatus: string): KetQuaIpn {
  if (responseCode === SUCCESS_CODE && transactionStatus === TXN_STATUS.SUCCESS) return 'THANH_CONG'
  if (responseCode === SUSPICIOUS_CODE && transactionStatus === TXN_STATUS.SUCCESS) return 'NGHI_NGOR'
  if (transactionStatus === TXN_STATUS.ERROR && FINAL_FAILURE_CODES.has(responseCode)) {
    return 'THAT_BAI_CUOI'
  }
  return 'CHO_DOI_SOAT'
}

/** Log đối soát an toàn: chỉ mã giao dịch nội bộ + 2 mã; không log secret/chữ ký/callback thô. */
function ghiLogDoiSoat(maGiaoDich: string, responseCode: string, transactionStatus: string): void {
  console.warn(
    '[VNPAY][DOI_SOAT] ' +
      JSON.stringify({
        maGiaoDich,
        vnp_ResponseCode: responseCode,
        vnp_TransactionStatus: transactionStatus,
      }),
  )
}

const RSP = {
  SUCCESS: '00',
  NOT_FOUND: '01',
  ALREADY_CONFIRMED: '02',
  INVALID_AMOUNT: '04',
  INVALID_SIGNATURE: '97',
  ERROR: '99',
} as const

type RspCode = (typeof RSP)[keyof typeof RSP]
type IpnResult = { RspCode: RspCode; Message: string }
type TxRow = { id: string }

function rsp(code: RspCode, message: string): IpnResult {
  return { RspCode: code, Message: message }
}

const RSP_SUCCESS = () => rsp(RSP.SUCCESS, 'Confirm Success')
const RSP_NOT_FOUND = () => rsp(RSP.NOT_FOUND, 'Order not found')
const RSP_ALREADY = () => rsp(RSP.ALREADY_CONFIRMED, 'Order already confirmed')
const RSP_AMOUNT = () => rsp(RSP.INVALID_AMOUNT, 'invalid amount')
const RSP_SIGNATURE = () => rsp(RSP.INVALID_SIGNATURE, 'Invalid signature')
const RSP_ERROR = () => rsp(RSP.ERROR, 'Unknown error')

/** Chỉ báo tên biến bị thiếu; không bao giờ đưa giá trị secret vào lỗi/log. */
function requireVnpayConfig(): void {
  if (!ONLINE_CONFIG.tmnCode || !ONLINE_CONFIG.hashSecret || !ONLINE_CONFIG.returnUrl) {
    throw new AppError(
      500,
      'Chưa cấu hình VNPAY_TMN_CODE, VNPAY_HASH_SECRET hoặc VNPAY_RETURN_URL',
      'VNPAY_CHUA_CAU_HINH',
    )
  }
}

/**
 * req.ip chỉ được tin khi app bật trust proxy có giới hạn; nếu không, dùng
 * địa chỉ socket. Không đọc X-Forwarded-For do client gửi trực tiếp.
 */
function resolveClientIp(req: Request): string {
  const trustProxy = req.app.get('trust proxy')
  const raw = trustProxy ? req.ip : req.socket.remoteAddress
  let ip = (raw ?? '').replace(/^::ffff:/, '')
  if (ip === '::1') ip = '127.0.0.1'
  if (!ip || ip.length < 7 || ip.length > 45) ip = '127.0.0.1'
  return ip
}

/**
 * vnp_Amount = tongTien x 100, phải là số nguyên VND dương, tối đa 12 chữ số.
 * Không làm tròn: có phần lẻ thì từ chối tạo URL.
 */
export function vnpayAmount(soTien: Prisma.Decimal | string | number): string {
  const text = toDecimal(soTien).mul(100).toFixed()
  if (!/^[1-9]\d*$/.test(text) || text.length > 12) {
    throw new AppError(
      400,
      'Số tiền không hợp lệ để tạo giao dịch VNPAY (phải là số nguyên VND dương)',
      'VNPAY_AMOUNT_KHONG_HOP_LE',
    )
  }
  return text
}

/** Khóa DonHang trước, luôn theo thứ tự thống nhất DonHang -> ThanhToan. */
async function lockDonHang(
  tx: Tx,
  where: { id: string; khachHangId?: string },
): Promise<boolean> {
  const rows = await tx.$queryRaw<TxRow[]>(Prisma.sql`
    SELECT "id" FROM "DonHang"
    WHERE "id" = ${where.id} AND "kenh_ban" = 'ONLINE'
    ${where.khachHangId ? Prisma.sql`AND "khach_hang_id" = ${where.khachHangId}` : Prisma.empty}
    FOR UPDATE
  `)
  return rows.length === 1
}

/** Khóa bản ghi ThanhToan sau DonHang. */
async function lockThanhToan(tx: Tx, id: string): Promise<boolean> {
  const rows = await tx.$queryRaw<TxRow[]>(Prisma.sql`
    SELECT "id" FROM "ThanhToan" WHERE "id" = ${id} FOR UPDATE
  `)
  return rows.length === 1
}

class StockShortageError extends Error {
  constructor(
    readonly paymentId: string,
    readonly donHangId: string,
    readonly maPhanHoi: string,
  ) {
    super('Không đủ tồn kho sau khi VNPay đã thu tiền')
    this.name = 'StockShortageError'
  }
}

/** Trừ tồn + sổ kho + điểm + giỏ: mọi thao tác nằm trong cùng transaction. */
async function apDungHieuUng(tx: Tx, order: { id: string; khachHangId: string | null; diemCong: number }): Promise<void> {
  const lines = await tx.chiTietDonHang.findMany({
    where: { donHangId: order.id },
    orderBy: { sanPhamId: 'asc' },
  })
  if (lines.length === 0) return

  const ids = lines.map((line) => line.sanPhamId)
  const locked = await tx.$queryRaw<{ id: string; soLuongTon: number }[]>(Prisma.sql`
    SELECT "id", "so_luong_ton" AS "soLuongTon" FROM "SanPham"
    WHERE "id" IN (${Prisma.join(ids)}) ORDER BY "id" ASC FOR UPDATE
  `)
  const stockById = new Map(locked.map((row) => [row.id, row.soLuongTon]))
  for (const line of lines) {
    const before = stockById.get(line.sanPhamId)
    if (before === undefined || before < line.soLuong) throw new Error('INSUFFICIENT_STOCK')
  }

  for (const line of lines) {
    const before = stockById.get(line.sanPhamId)!
    const affected = await tx.$executeRaw(Prisma.sql`
      UPDATE "SanPham" SET "so_luong_ton" = "so_luong_ton" - ${line.soLuong}
      WHERE "id" = ${line.sanPhamId}
    `)
    if (affected !== 1) throw new Error('INSUFFICIENT_STOCK')
    await tx.lichSuTonKho.create({
      data: {
        sanPhamId: line.sanPhamId,
        donHangId: order.id,
        loaiBienDong: 'BAN_HANG',
        soLuongThayDoi: -line.soLuong,
        soLuongTruoc: before,
        soLuongSau: before - line.soLuong,
      },
    })
  }

  if (order.khachHangId && order.diemCong > 0) {
    const rows = await tx.$queryRaw<{ id: string; diemTichLuy: number; trangThai: string }[]>(Prisma.sql`
      SELECT "id", "diem_tich_luy" AS "diemTichLuy", "trang_thai" AS "trangThai"
      FROM "KhachHang" WHERE "id" = ${order.khachHangId} FOR UPDATE
    `)
    const khachHang = rows[0]
    // Khách BI_KHOA vẫn được ghi nhận thanh toán nhưng không được cộng điểm.
    if (khachHang && khachHang.trangThai !== 'BI_KHOA') {
      const soDuSau = khachHang.diemTichLuy + order.diemCong
      await tx.$executeRaw(Prisma.sql`
        UPDATE "KhachHang" SET "diem_tich_luy" = ${soDuSau} WHERE "id" = ${order.khachHangId}
      `)
      await tx.lichSuDiem.create({
        data: {
          khachHangId: order.khachHangId,
          donHangId: order.id,
          loai: 'CONG',
          soDiem: order.diemCong,
          soDuSau,
          ghiChu: 'Cong diem don hang online',
        },
      })
    }
  }

  if (order.khachHangId) {
    const carts = await tx.$queryRaw<TxRow[]>(Prisma.sql`
      SELECT "id" FROM "GioHang" WHERE "khach_hang_id" = ${order.khachHangId} FOR UPDATE
    `)
    for (const cart of carts) {
      await tx.$executeRaw(Prisma.sql`
        DELETE FROM "ChiTietGioHang" WHERE "gio_hang_id" = ${cart.id}
      `)
    }
  }
}

/** Trường hợp đã thu tiền nhưng không được giao hàng: ghi nhận để hoàn tay. */
async function ghiNhanChoHoanTien(
  paymentId: string,
  donHangId: string,
  maPhanHoi: string,
): Promise<IpnResult> {
  try {
    return await prisma.$transaction(async (tx) => {
      if (!(await lockDonHang(tx, { id: donHangId }))) return RSP_NOT_FOUND()
      if (!(await lockThanhToan(tx, paymentId))) return RSP_NOT_FOUND()
      const payment = await tx.thanhToan.findUniqueOrThrow({ where: { id: paymentId } })
      if (payment.trangThai !== 'CHO_XU_LY') return RSP_ALREADY()
      await tx.thanhToan.update({
        where: { id: paymentId },
        data: { trangThai: 'THANH_CONG', maPhanHoi },
      })
      await tx.donHang.update({
        where: { id: donHangId },
        data: { trangThai: 'CHO_HOAN_TIEN' },
      })
      return RSP_SUCCESS()
    })
  } catch {
    return RSP_ERROR()
  }
}

/**
 * Tạo (hoặc lấy lại) URL thanh toán. Lần đầu dùng ThanhToan có sẵn; sau khi
 * lần trước THAT_BAI thì tạo attempt mới với maGiaoDich mới. Còn CHO_XU_LY
 * thì tuyệt đối không tạo thêm attempt.
 */
async function taoUrl(taiKhoanId: string, donHangId: string, req: Request) {
  requireVnpayConfig()
  const khachHang = await prisma.khachHang.findUnique({
    where: { taiKhoanId },
    select: { id: true },
  })
  if (!khachHang) {
    throw new AppError(404, 'Không tìm thấy hồ sơ khách hàng', 'KHACH_HANG_PROFILE_NOT_FOUND')
  }

  for (let attempt = 0; attempt < MAX_MA_ATTEMPTS; attempt++) {
    try {
      return await prisma.$transaction(async (tx) => {
        await xuatHetHan(tx)
        if (!(await lockDonHang(tx, { id: donHangId, khachHangId: khachHang.id }))) {
          throw new NotFoundError('Không tìm thấy đơn hàng')
        }
        const order = await tx.donHang.findUniqueOrThrow({ where: { id: donHangId } })
        if (order.trangThai !== 'CHO_THANH_TOAN') {
          throw new AppError(
            409,
            'Đơn hàng không còn ở trạng thái chờ thanh toán',
            'DON_HANG_KHONG_CHO_THANH_TOAN',
          )
        }

        const payments = await tx.thanhToan.findMany({
          where: { donHangId },
          orderBy: { thoiGian: 'asc' },
        })
        let payment = payments.find((row) => row.trangThai === 'CHO_XU_LY') ?? null
        // Dùng lại attempt đang chờ (cùng TxnRef) thay vì mở thêm giao dịch.
        const dangChoXacNhan = payment !== null
        if (!payment) {
          const last = payments.at(-1)
          if (!last || last.trangThai === 'THAT_BAI') {
            payment = await tx.thanhToan.create({
              data: {
                donHangId,
                maGiaoDich: generateMaGiaoDich(),
                phuongThuc: 'VNPAY',
                soTien: order.tongTien,
                trangThai: 'CHO_XU_LY',
              },
            })
          } else {
            throw new AppError(
              409,
              'Giao dịch đã được xác nhận hoặc đang xử lý',
              'GIAO_DICH_DA_XU_LY',
            )
          }
        }

        const amount = vnpayAmount(payment.soTien)
        const now = new Date()
        const expire = new Date(now.getTime() + ONLINE_CONFIG.timeoutMinutes * 60_000)
        const params: VnpayParams = {
          vnp_Version: VNP_VERSION,
          vnp_Command: VNP_COMMAND,
          vnp_TmnCode: ONLINE_CONFIG.tmnCode,
          vnp_Amount: amount,
          vnp_CreateDate: formatDateTimeInTimezone(now, POS_CONFIG.timezone),
          vnp_CurrCode: VNP_CURRENCY,
          vnp_IpAddr: resolveClientIp(req),
          vnp_Locale: VNP_LOCALE,
          vnp_OrderInfo: `Thanh toan don hang ${order.maDh}`,
          vnp_OrderType: VNP_ORDER_TYPE,
          vnp_ReturnUrl: ONLINE_CONFIG.returnUrl,
          vnp_ExpireDate: formatDateTimeInTimezone(expire, POS_CONFIG.timezone),
          vnp_TxnRef: payment.maGiaoDich!,
        }
        return {
          paymentUrl: buildPaymentUrl(VNPAY_SANDBOX_URL, params, ONLINE_CONFIG.hashSecret),
          donHangId: order.id,
          maGiaoDich: payment.maGiaoDich,
          soTien: formatMoney(payment.soTien),
          thoiGianHetHan: params.vnp_ExpireDate,
          dangChoXacNhan,
          thongBao: dangChoXacNhan
            ? 'Giao dịch đang chờ VNPAY xác nhận; đang dùng lại mã giao dịch cũ'
            : null,
        }
      })
    } catch (error) {
      if (isCodeCollision(error)) continue
      throw error
    }
  }
  throw new AppError(409, 'Không thể sinh mã giao dịch duy nhất, vui lòng thử lại', 'MA_GIAO_DICH_GENERATION_FAILED')
}

/**
 * Return URL: CHỈ xác minh chữ ký và trả donHangId để redirect.
 * Không update DB, không trừ tồn, không cộng điểm, không xóa giỏ.
 */
async function xacMinhReturn(params: VnpayParams): Promise<{ hopLe: boolean; donHangId: string | null }> {
  if (!ONLINE_CONFIG.hashSecret || !params.vnp_SecureHash) return { hopLe: false, donHangId: null }
  if (!verifySignature(params, ONLINE_CONFIG.hashSecret)) return { hopLe: false, donHangId: null }
  if (!params.vnp_TxnRef) return { hopLe: false, donHangId: null }
  const payment = await prisma.thanhToan.findUnique({
    where: { maGiaoDich: params.vnp_TxnRef },
    select: { donHangId: true },
  })
  return { hopLe: true, donHangId: payment?.donHangId ?? null }
}

/** IPN: xác minh chữ ký -> tìm giao dịch -> đối chiếu -> khóa -> cập nhật. */
async function xuLyIpn(params: VnpayParams): Promise<IpnResult> {
  // 1) Chữ ký trước mọi thao tác khác.
  if (!ONLINE_CONFIG.hashSecret || !verifySignature(params, ONLINE_CONFIG.hashSecret)) {
    return RSP_SIGNATURE()
  }
  if (
    !params.vnp_TxnRef ||
    !/^\d{1,12}$/.test(params.vnp_Amount ?? '') ||
    !/^\d{2}$/.test(params.vnp_ResponseCode ?? '') ||
    !/^\d{2}$/.test(params.vnp_TransactionStatus ?? '')
  ) {
    return RSP_ERROR()
  }

  // 2) Tìm giao dịch theo vnp_TxnRef (chưa khóa để trả mã 01 nhanh).
  const found = await prisma.thanhToan.findUnique({
    where: { maGiaoDich: params.vnp_TxnRef },
    include: { donHang: true },
  })
  if (!found || found.donHang.kenhBan !== 'ONLINE') return RSP_NOT_FOUND()

  // 3) Đối chiếu TmnCode, tiền tệ, số tiền — chạy cả khi đã xác nhận.
  if (params.vnp_TmnCode !== ONLINE_CONFIG.tmnCode) return RSP_ERROR()
  if (params.vnp_CurrCode && params.vnp_CurrCode !== VNP_CURRENCY) return RSP_ERROR()
  const expectedAmount = toDecimal(found.soTien).mul(100).toFixed()
  if (params.vnp_Amount !== expectedAmount) return RSP_AMOUNT()

  const responseCode = params.vnp_ResponseCode
  const transactionStatus = params.vnp_TransactionStatus

  // 4/5) Khóa DonHang -> ThanhToan rồi mới xét trạng thái/cập nhật.
  try {
    return await prisma.$transaction(async (tx) => {
      if (!(await lockDonHang(tx, { id: found.donHangId }))) return RSP_NOT_FOUND()
      if (!(await lockThanhToan(tx, found.id))) return RSP_NOT_FOUND()
      const payment = await tx.thanhToan.findUniqueOrThrow({ where: { id: found.id } })
      const order = await tx.donHang.findUniqueOrThrow({ where: { id: found.donHangId } })

      if (toDecimal(payment.soTien).mul(100).toFixed() !== params.vnp_Amount) return RSP_AMOUNT()
      if (payment.trangThai !== 'CHO_XU_LY') return RSP_ALREADY()

      const phanLoai = phanLoaiIpn(responseCode, transactionStatus)

      // D: chưa hoàn tất / đảo / hoàn tiền / lạ / tổ hợp mâu thuẫn.
      // Không đổi DB, không hiệu ứng, không mở attempt mới; chỉ log để đối soát.
      if (phanLoai === 'CHO_DOI_SOAT') {
        ghiLogDoiSoat(found.maGiaoDich ?? found.id, responseCode, transactionStatus)
        return RSP_SUCCESS()
      }

      // B: 07 + 00 — đã thu tiền nhưng nghi ngờ; ghi nhận, chờ hoàn tay.
      if (phanLoai === 'NGHI_NGOR') {
        await tx.thanhToan.update({
          where: { id: found.id },
          data: { trangThai: 'THANH_CONG', maPhanHoi: responseCode },
        })
        await tx.donHang.update({
          where: { id: found.donHangId },
          data: { trangThai: 'CHO_HOAN_TIEN' },
        })
        return RSP_SUCCESS()
      }

      // A: 00 + 00 — thành công bình thường, chạy bộ hiệu ứng đúng một lần.
      if (phanLoai === 'THANH_CONG') {
        const daHetHan =
          order.trangThai === 'DA_HUY' ||
          order.ngayTao.getTime() < Date.now() - ONLINE_CONFIG.timeoutMinutes * 60_000
        if (
          daHetHan ||
          order.trangThai === 'CHO_HOAN_TIEN' ||
          order.trangThai === 'DA_HOAN_TIEN'
        ) {
          await tx.thanhToan.update({
            where: { id: found.id },
            data: { trangThai: 'THANH_CONG', maPhanHoi: responseCode },
          })
          await tx.donHang.update({
            where: { id: found.donHangId },
            data: { trangThai: 'CHO_HOAN_TIEN' },
          })
          return RSP_SUCCESS()
        }

        try {
          await apDungHieuUng(tx, {
            id: order.id,
            khachHangId: order.khachHangId,
            diemCong: order.diemCong,
          })
        } catch (error) {
          if (!(error instanceof Error && error.message === 'INSUFFICIENT_STOCK')) throw error
          // Đánh dấu để transaction riêng ghi nhận thanh toán + CHO_HOAN_TIEN.
          throw new StockShortageError(found.id, found.donHangId, responseCode)
        }
        await tx.thanhToan.update({
          where: { id: found.id },
          data: { trangThai: 'THANH_CONG', maPhanHoi: responseCode },
        })
        await tx.donHang.update({
          where: { id: found.donHangId },
          data: { trangThai: 'DA_THANH_TOAN', ngayThanhToan: new Date() },
        })
        return RSP_SUCCESS()
      }

      // C: status 02 + ResponseCode thất bại cuối cùng → THAT_BAI, cho retry.
      await tx.thanhToan.update({
        where: { id: found.id },
        data: { trangThai: 'THAT_BAI', maPhanHoi: responseCode },
      })
      return RSP_SUCCESS()
    })
  } catch (error) {
    if (error instanceof StockShortageError) {
      return ghiNhanChoHoanTien(error.paymentId, error.donHangId, error.maPhanHoi)
    }
    // Mọi lỗi khác: transaction đã rollback, không đổi trạng thái nghiệp vụ.
    return RSP_ERROR()
  }
}

export const thanhToanService = { taoUrl, xacMinhReturn, xuLyIpn, vnpayAmount, phanLoaiIpn }
