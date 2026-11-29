import { apiFetch, toQuery } from './api'

export type TrangThaiDatTruoc = 'CHO_HANG' | 'DA_CO_HANG' | 'DA_HUY' | 'DA_CHUYEN_DON'

/** DTO đúng theo API UC13 / docs/api.md 3.14. */
export interface DonDatTruocDto {
  id: string
  maDdt: string
  sanPhamId: string
  maSp: string
  tenSp: string
  soLuong: number
  tenNguoiNhan: string
  sdtNguoiNhan: string
  diaChi: string
  trangThai: TrangThaiDatTruoc
  ngayTao: string
  ngayBaoCoHang: string | null
  ghiChu: string | null
}

export interface DatTruocListResponse {
  data: DonDatTruocDto[]
  pagination: { page: number; pageSize: number; total: number; totalPages: number }
}

export interface TaoDatTruocInput {
  sanPhamId: string
  soLuong: number
  tenNguoiNhan: string
  sdtNguoiNhan: string
  diaChi: string
  ghiChu?: string
}

export const TRANG_THAI_DAT_TRUOC: Array<{ value: TrangThaiDatTruoc; label: string; color: string }> = [
  { value: 'CHO_HANG', label: 'Chờ hàng', color: 'processing' },
  { value: 'DA_CO_HANG', label: 'Đã có hàng', color: 'success' },
  { value: 'DA_HUY', label: 'Đã hủy', color: 'error' },
  { value: 'DA_CHUYEN_DON', label: 'Đã chuyển thành đơn hàng', color: 'default' },
]

function trangThaiLabel(code: string): string {
  return TRANG_THAI_DAT_TRUOC.find((item) => item.value === code)?.label ?? code
}

function trangThaiColor(code: string): string {
  return TRANG_THAI_DAT_TRUOC.find((item) => item.value === code)?.color ?? 'default'
}

export { trangThaiLabel, trangThaiColor }

function patch(path: string) {
  return apiFetch<DonDatTruocDto>(path, { method: 'PATCH' })
}

export const datTruocService = {
  list: (params: { page?: number; pageSize?: number; trangThai?: TrangThaiDatTruoc }) =>
    apiFetch<DatTruocListResponse>(`/api/dat-truoc${toQuery({ ...params })}`),

  create: (input: TaoDatTruocInput) =>
    apiFetch<DonDatTruocDto>('/api/dat-truoc', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  huy: (id: string) => patch(`/api/dat-truoc/${encodeURIComponent(id)}/huy`),

  coHang: (id: string) => patch(`/api/dat-truoc/${encodeURIComponent(id)}/co-hang`),
}
