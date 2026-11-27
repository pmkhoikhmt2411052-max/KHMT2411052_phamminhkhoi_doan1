import { apiFetch, toQuery } from './api'

export type VaiTroNhanVien = 'ADMIN' | 'THU_NGAN' | 'NHAN_VIEN_KHO'
export type TrangThaiTaiKhoan = 'HOAT_DONG' | 'BI_KHOA'

export interface TaiKhoanDto {
  id: string
  username: string
  vaiTro: VaiTroNhanVien
  trangThai: TrangThaiTaiKhoan
  hoTen: string
  email: string | null
  sdt: string | null
  maNv: string | null
  ngayTao: string
}

export interface TaiKhoanListResponse {
  data: TaiKhoanDto[]
  pagination: { page: number; pageSize: number; total: number; totalPages: number }
}

export interface CreateTaiKhoanInput {
  username: string
  hoTen: string
  email: string
  vaiTro: VaiTroNhanVien
}

export interface UpdateTaiKhoanInput {
  hoTen?: string
  email?: string
  vaiTro?: VaiTroNhanVien
}

export interface TaiKhoanVoiMatKhau {
  taiKhoan: TaiKhoanDto
  matKhauTam: string
}

export const VAI_TRO_NHAN_VIEN: Array<{ value: VaiTroNhanVien; label: string }> = [
  { value: 'ADMIN', label: 'Quản trị viên' },
  { value: 'THU_NGAN', label: 'Thu ngân' },
  { value: 'NHAN_VIEN_KHO', label: 'Nhân viên kho' },
]

function post<T>(path: string): Promise<T> {
  return apiFetch<T>(path, { method: 'POST' })
}

export const taiKhoanService = {
  list: (params: { page?: number; pageSize?: number; q?: string }) =>
    apiFetch<TaiKhoanListResponse>(`/api/admin/tai-khoan${toQuery({ ...params })}`),

  create: (input: CreateTaiKhoanInput) =>
    apiFetch<TaiKhoanVoiMatKhau>('/api/admin/tai-khoan', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  update: (id: string, input: UpdateTaiKhoanInput) =>
    apiFetch<TaiKhoanDto>(`/api/admin/tai-khoan/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),

  khoa: (id: string) => post<TaiKhoanDto>(`/api/admin/tai-khoan/${encodeURIComponent(id)}/khoa`),
  moKhoa: (id: string) => post<TaiKhoanDto>(`/api/admin/tai-khoan/${encodeURIComponent(id)}/mo-khoa`),
  resetMatKhau: (id: string) =>
    post<{ maDh: string; matKhauTam: string }>(
      `/api/admin/tai-khoan/${encodeURIComponent(id)}/reset-mat-khau`,
    ),
}
