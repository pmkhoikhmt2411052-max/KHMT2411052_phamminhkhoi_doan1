import { apiFetch } from './api'

/** UC14 bước 2 — response của POST /api/thanh-toan/vnpay/url. */
export interface TaoUrlResponse {
  paymentUrl: string
  donHangId: string
  maGiaoDich: string
  soTien: string
  thoiGianHetHan: string
  /** true = backend đang dùng lại attempt cũ, không sinh giao dịch mới. */
  dangChoXacNhan: boolean
  thongBao: string | null
}

export const thanhToanService = {
  /** Tiền/tỷ giá/txnRef do server chốt; frontend chỉ gửi donHangId. */
  taoUrl: (donHangId: string) =>
    apiFetch<TaoUrlResponse>('/api/thanh-toan/vnpay/url', {
      method: 'POST',
      body: JSON.stringify({ donHangId }),
    }),
}

/** Chỉ redirect khi backend trả về URL http(s) hợp lệ — không redirect URL rỗng. */
export function isPaymentUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.trim() === '') return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}
