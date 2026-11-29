import { apiFetch } from './api'

/** UC14 bước 1 — DTO khớp DonHangService.toDto() của backend. */
export type TrangThaiDonHang =
  | 'CHO_THANH_TOAN'
  | 'DA_THANH_TOAN'
  | 'CHO_HOAN_TIEN'
  | 'DA_HOAN_TIEN'
  | 'DA_HUY'

export type TrangThaiThanhToan = 'CHO_XU_LY' | 'THANH_CONG' | 'THAT_BAI' | 'DA_HOAN_TIEN'

export interface ChiTietDonHangDto {
  sanPhamId: string
  maSp: string
  tenSp: string
  soLuong: number
  /** Backend trả chuỗi NUMERIC đã format 2 chữ số. */
  donGia: string
  thanhTien: string
}

export interface ThanhToanDto {
  id: string
  maGiaoDich: string | null
  phuongThuc: 'TIEN_MAT' | 'VNPAY'
  soTien: string
  trangThai: TrangThaiThanhToan
  thoiGian: string
}

export interface DonHangDto {
  id: string
  maDh: string
  kenhBan: 'POS' | 'ONLINE'
  trangThai: TrangThaiDonHang
  chiTiet: ChiTietDonHangDto[]
  tienHang: string
  tienGiamVoucher: string
  tienGiamDiem: string
  phiVanChuyen: string
  tongTien: string
  diemSuDung: number
  diemCong: number
  tenNguoiNhan: string
  sdtNguoiNhan: string
  diaChiGiaoHang: string
  ghiChu: string | null
  thanhToan: ThanhToanDto | null
  ngayTao: string
  ngayThanhToan: string | null
}

/** Body strict của POST /api/don-hang/dat-hang — không nhận bất kỳ trường tiền nào. */
export interface DatHangInput {
  tenNguoiNhan: string
  sdtNguoiNhan: string
  diaChiGiaoHang: string
  ghiChu?: string
}

export const donHangService = {
  datHang: (input: DatHangInput) =>
    apiFetch<DonHangDto>('/api/don-hang/dat-hang', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  /** Đọc trạng thái thật; backend tự kiểm tra quyền sở hữu (không phải chủ đơn → 404). */
  chiTiet: (donHangId: string) =>
    apiFetch<DonHangDto>(`/api/don-hang/${encodeURIComponent(donHangId)}`),
}
