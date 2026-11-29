import { createHmac, timingSafeEqual } from 'node:crypto'

/** Tất cả tham số VNPay đều là chuỗi; không bao giờ nhận tiền/trạng thái từ client. */
export type VnpayParams = Record<string, string>

const EXCLUDED_KEYS = new Set(['vnp_SecureHash', 'vnp_SecureHashType'])

/**
 * `urlencode` theo code mẫu chính thức của VNPay (PHP/Java): encodeURIComponent
 * nhưng space -> "+" và các ký tự !'()*~ cũng được mã hóa.
 * Xem: https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html
 */
export function vnpEncode(value: string): string {
  return encodeURIComponent(value)
    .replace(/[!'()*~]/g, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`)
    .replace(/%20/g, '+')
}

/**
 * Chuỗi ký: chỉ lấy vnp_*, bỏ SecureHash/SecureHashType và giá trị rỗng,
 * sắp xếp tăng dần theo tên tham số rồi nối "key=value" đã encode bằng "&".
 */
export function buildSignData(params: VnpayParams): string {
  return Object.keys(params)
    .filter((key) => key.startsWith('vnp_') && !EXCLUDED_KEYS.has(key))
    .filter((key) => params[key] !== '' && params[key] != null)
    .sort()
    .map((key) => `${vnpEncode(key)}=${vnpEncode(params[key])}`)
    .join('&')
}

/** HMAC-SHA512, hex — đúng thuật toán VNPay 2.1.0. */
export function signParams(params: VnpayParams, secret: string): string {
  return createHmac('sha512', secret).update(buildSignData(params), 'utf8').digest('hex')
}

/** So sánh chữ ký bằng timingSafeEqual; sai định dạng -> false, không ném lỗi. */
export function verifySignature(params: VnpayParams, secret: string): boolean {
  const provided = params.vnp_SecureHash
  if (!secret || !provided || !/^[0-9a-fA-F]{128}$/.test(provided)) return false
  const expected = signParams(params, secret)
  return timingSafeEqual(
    Buffer.from(provided.toLowerCase(), 'utf8'),
    Buffer.from(expected, 'utf8'),
  )
}

/** Tạo URL thanh toán: query cũng dùng vnpEncode để khớp chữ ký. */
export function buildPaymentUrl(baseUrl: string, params: VnpayParams, secret: string): string {
  const query = Object.keys(params)
    .filter((key) => key.startsWith('vnp_') && !EXCLUDED_KEYS.has(key))
    .filter((key) => params[key] !== '' && params[key] != null)
    .sort()
    .map((key) => `${vnpEncode(key)}=${vnpEncode(params[key])}`)
    .join('&')
  return `${baseUrl}?${query}&vnp_SecureHash=${signParams(params, secret)}`
}
