import { apiFetch } from './api'

export interface GioHangLine {
  sanPhamId: string
  maSp: string
  tenSp: string
  soLuong: number
  /** Đơn giá hiện tại lấy từ SanPham.giaBan, không lưu trong giỏ. */
  donGia: string
  thanhTien: string
  duTon: boolean
  khongConBan: boolean
}

export interface GioHangResponse {
  data: GioHangLine[]
  tongTien: string
  tongSoLuong: number
}

function json(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown) {
  return apiFetch<GioHangResponse>(path, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
}

/** UC12 — giỏ hàng online; chỉ KHACH_HANG (backend kiểm tra quyền thật). */
export const gioHangService = {
  lay: () => apiFetch<GioHangResponse>('/api/gio-hang'),

  them: (sanPhamId: string, soLuong = 1) =>
    json('POST', '/api/gio-hang/chi-tiet', { sanPhamId, soLuong }),

  capNhat: (sanPhamId: string, soLuong: number) =>
    json('PATCH', `/api/gio-hang/chi-tiet/${encodeURIComponent(sanPhamId)}`, { soLuong }),

  xoa: (sanPhamId: string) =>
    json('DELETE', `/api/gio-hang/chi-tiet/${encodeURIComponent(sanPhamId)}`),

  lamTrong: () => json('DELETE', '/api/gio-hang'),
}
