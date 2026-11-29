import { describe, expect, it } from 'vitest'
import { formatDateTimeInTimezone } from '../src/utils/money'
import { buildSignData, signParams, vnpEncode, verifySignature } from '../src/utils/vnpay'
import { vnpayAmount } from '../src/services/thanh-toan.service'

const SECRET = process.env.VNPAY_HASH_SECRET!

// Vector độc lập: chuỗi ký và hash được tính bằng Python (urllib.parse.quote_plus
// + hmac.new(..., hashlib.sha512)) theo code mẫu chính thức của VNPay.
const VECTOR: Record<string, string> = {
  vnp_Version: '2.1.0',
  vnp_Command: 'pay',
  vnp_TmnCode: 'TESTVN01',
  vnp_Amount: '1000000',
  vnp_CreateDate: '20260101120000',
  vnp_CurrCode: 'VND',
  vnp_IpAddr: '127.0.0.1',
  vnp_Locale: 'vn',
  vnp_OrderInfo: 'Thanh toan don hang: DH-20260101-ABC123',
  vnp_OrderType: 'other',
  vnp_ReturnUrl: 'http://localhost:3000/api/thanh-toan/vnpay/return',
  vnp_ExpireDate: '20260101121500',
  vnp_TxnRef: 'VN0123456789ABCDEF0123456789ABCDEF',
}
const VECTOR_SIGN_DATA =
  'vnp_Amount=1000000&vnp_Command=pay&vnp_CreateDate=20260101120000&vnp_CurrCode=VND' +
  '&vnp_ExpireDate=20260101121500&vnp_IpAddr=127.0.0.1&vnp_Locale=vn' +
  '&vnp_OrderInfo=Thanh+toan+don+hang%3A+DH-20260101-ABC123&vnp_OrderType=other' +
  '&vnp_ReturnUrl=http%3A%2F%2Flocalhost%3A3000%2Fapi%2Fthanh-toan%2Fvnpay%2Freturn' +
  '&vnp_TmnCode=TESTVN01&vnp_TxnRef=VN0123456789ABCDEF0123456789ABCDEF&vnp_Version=2.1.0'
const VECTOR_HASH =
  '3b248f53f5ea7fb4c2570f5c8800118938a67e7ac470e3dd3c7f3da4516b925863276526713c79c3e5586ea0699574680350664dac1fa1b8401be6f5adb42c25'

describe('VNPay — ký và xác minh chữ ký', () => {
  it('encode đúng quy ước urlencode của VNPay', () => {
    expect(vnpEncode('Thanh toan')).toBe('Thanh+toan')
    expect(vnpEncode('a:b/c?d=e&f')).toBe('a%3Ab%2Fc%3Fd%3De%26f')
    expect(vnpEncode("!*'()~")).toBe('%21%2A%27%28%29%7E')
  })

  it('sort key tăng dần, bỏ SecureHash/SecureHashType và giá trị rỗng', () => {
    const shuffled = { ...VECTOR, vnp_Empty: '', vnp_SecureHash: 'x'.repeat(128), vnp_SecureHashType: 'SHA256' }
    expect(buildSignData(shuffled)).toBe(VECTOR_SIGN_DATA)
  })

  it('khớp test vector HMAC-SHA512 độc lập', () => {
    expect(signParams(VECTOR, SECRET)).toBe(VECTOR_HASH)
  })

  it('xác minh đúng/chữ ký bị sửa/sai secret/sai định dạng', () => {
    expect(verifySignature({ ...VECTOR, vnp_SecureHash: VECTOR_HASH }, SECRET)).toBe(true)
    expect(verifySignature({ ...VECTOR, vnp_Amount: '2000000', vnp_SecureHash: VECTOR_HASH }, SECRET)).toBe(false)
    expect(verifySignature({ ...VECTOR, vnp_SecureHash: VECTOR_HASH }, 'other-secret')).toBe(false)
    expect(verifySignature({ ...VECTOR, vnp_SecureHash: 'abc' }, SECRET)).toBe(false)
    expect(verifySignature(VECTOR, SECRET)).toBe(false)
  })
})

describe('VNPay — định dạng thời gian & số tiền', () => {
  it('định dạng yyyyMMddHHmmss theo GMT+7', () => {
    const date = new Date('2026-01-01T12:00:00.000Z')
    expect(formatDateTimeInTimezone(date, 'Asia/Ho_Chi_Minh')).toBe('20260101190000')
    expect(formatDateTimeInTimezone(new Date(date.getTime() + 15 * 60_000), 'Asia/Ho_Chi_Minh')).toBe(
      '20260101191500',
    )
  })

  it('nhân 100 nhưng từ chối phần lẻ VND và số tiền ngoài giới hạn', () => {
    expect(vnpayAmount('12345.67')).toBe('1234567')
    expect(vnpayAmount(30000)).toBe('3000000')
    expect(() => vnpayAmount('10000.001')).toThrow()
    expect(() => vnpayAmount('0')).toThrow()
    expect(() => vnpayAmount('-100')).toThrow()
    expect(() => vnpayAmount('99999999999.99')).toThrow()
  })
})
