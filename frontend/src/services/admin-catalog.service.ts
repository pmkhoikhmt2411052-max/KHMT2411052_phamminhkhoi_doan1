import { apiFetch, toQuery } from './api'
import type { LoaiSanPham, PaginationDto } from './catalog.service'

/** UC15 — endpoint /api/admin/* chủ yếu dành cho ADMIN; riêng danh sách nhà cung cấp
 * cho phép NHAN_VIEN_KHO để lập phiếu nhập (backend tự kiểm tra quyền). */

export interface AdminDanhMucNode {
  id: number
  slug: string
  tenDanhMuc: string
  moTa: string | null
  thuTu: number
  danhMucChaId: number | null
  trangThai: 'HOAT_DONG' | 'TAM_AN'
  con: AdminDanhMucNode[]
}

export type AdminDanhMucDto = Omit<AdminDanhMucNode, 'con'>

export interface AdminThanhPhan {
  sanPhamId: string
  maSp: string
  tenSp: string
  loaiSp: LoaiSanPham
  soLuong: number
  giaBan: string
  trangThai: string
  hinhAnh: string | null
}

export interface AdminSanPhamDto {
  id: string
  danhMucId: number
  nhaCungCapId: number | null
  maSp: string
  isbn: string | null
  tenSp: string
  loaiSp: LoaiSanPham
  tacGia: string | null
  nguoiDich: string | null
  tenNhaCungCap: string | null
  nhaXuatBan: string | null
  namXuatBan: number | null
  ngonNgu: string | null
  trongLuongGr: number | null
  kichThuocBaoBi: string | null
  soTrang: number | null
  hinhThucBia: string | null
  moTa: string | null
  hinhAnh: string | null
  giaBan: string
  soLuongTon: number
  nguongTonToiThieu: number
  trangThai: 'DANG_BAN' | 'NGUNG_BAN'
  ngayTao: string
  ngayCapNhat: string
  danhMuc: {
    id: number
    tenDanhMuc: string
    slug: string
    trangThai: 'HOAT_DONG' | 'TAM_AN'
  }
  nhaCungCapTen: string | null
  thanhPhan?: AdminThanhPhan[]
}

export interface AdminNhaCungCapDto {
  id: number
  maNcc: string
  tenNhaCungCap: string
  trangThai: string
}

export interface ListAdminSanPhamParams {
  page?: number
  pageSize?: number
  q?: string
  danhMucId?: number
  loaiSp?: LoaiSanPham
  trangThai?: 'DANG_BAN' | 'NGUNG_BAN'
}

export interface AdminSanPhamListResponse {
  data: AdminSanPhamDto[]
  pagination: PaginationDto
}

export interface CreateSanPhamInput {
  danhMucId: number
  maSp: string
  tenSp: string
  loaiSp: LoaiSanPham
  giaBan: string
  isbn?: string | null
  nhaCungCapId?: number | null
  tacGia?: string | null
  nguoiDich?: string | null
  tenNhaCungCap?: string | null
  nhaXuatBan?: string | null
  namXuatBan?: number | null
  ngonNgu?: string | null
  trongLuongGr?: number | null
  kichThuocBaoBi?: string | null
  soTrang?: number | null
  hinhThucBia?: string | null
  moTa?: string | null
  hinhAnh?: string | null
  nguongTonToiThieu?: number
  trangThai?: 'DANG_BAN' | 'NGUNG_BAN'
}

export type UpdateSanPhamInput = Partial<CreateSanPhamInput>

export interface DatThanhPhanInput {
  thanhPhan: Array<{ sanPhamId: string; soLuong: number }>
}

export interface CreateDanhMucInput {
  slug: string
  tenDanhMuc: string
  moTa?: string | null
  thuTu?: number
  danhMucChaId?: number | null
  trangThai?: 'HOAT_DONG' | 'TAM_AN'
}

export type UpdateDanhMucInput = Partial<CreateDanhMucInput>

function json(body: unknown): RequestInit {
  return { method: 'POST', body: JSON.stringify(body) }
}

export const adminCatalogService = {
  danhMucCay: () => apiFetch<AdminDanhMucNode[]>('/api/admin/danh-muc'),

  danhSachSanPham: (params: ListAdminSanPhamParams) =>
    apiFetch<AdminSanPhamListResponse>(`/api/admin/san-pham${toQuery({ ...params })}`),

  chiTietSanPham: (id: string) =>
    apiFetch<AdminSanPhamDto>(`/api/admin/san-pham/${encodeURIComponent(id)}`),

  taoSanPham: (input: CreateSanPhamInput) =>
    apiFetch<AdminSanPhamDto>('/api/admin/san-pham', json(input)),

  capNhatSanPham: (id: string, input: UpdateSanPhamInput) =>
    apiFetch<AdminSanPhamDto>(`/api/admin/san-pham/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),

  datThanhPhan: (id: string, input: DatThanhPhanInput) =>
    apiFetch<{ comboId: string; thanhPhan: AdminThanhPhan[] }>(
      `/api/admin/san-pham/${encodeURIComponent(id)}/thanh-phan`,
      { method: 'PUT', body: JSON.stringify(input) },
    ),

  danhSachNhaCungCap: () => apiFetch<AdminNhaCungCapDto[]>('/api/admin/nha-cung-cap'),

  taoDanhMuc: (input: CreateDanhMucInput) =>
    apiFetch<AdminDanhMucDto>('/api/admin/danh-muc', json(input)),

  capNhatDanhMuc: (id: number, input: UpdateDanhMucInput) =>
    apiFetch<AdminDanhMucDto>(`/api/admin/danh-muc/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),
}
