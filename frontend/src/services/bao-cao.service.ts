import { apiFetch, toQuery } from './api'

export type KenhBaoCao = 'ALL' | 'POS' | 'ONLINE'
export type NhomTheo = 'DAY' | 'WEEK' | 'MONTH'

export interface BaoCaoDoanhThuResponse {
  summary: {
    tongDoanhThu: string
    tongSoDonHang: number
    doanhThuPos: string
    doanhThuOnline: string
    coDuLieuOnline: boolean
  }
  timeSeries: Array<{
    thoiGian: string
    tongDoanhThu: string
    doanhThuPos: string
    doanhThuOnline: string
    soDonHang: number
  }>
  channels: Array<{ kenh: string; doanhThu: string; soDonHang: number }>
  categories: Array<{
    danhMucId: number
    tenDanhMuc: string
    soSanPham: number
    soLuongBan: number
    doanhThu: string
    tyTrong: string
  }>
  filters: {
    tuNgay: string
    denNgay: string
    kenhBan: KenhBaoCao
    danhMucId: number | null
    nhomTheo: NhomTheo
  }
}

export const baoCaoService = {
  doanhThu: (params: {
    tuNgay: string
    denNgay: string
    kenhBan?: KenhBaoCao
    danhMucId?: number
    nhomTheo?: NhomTheo
  }) => apiFetch<BaoCaoDoanhThuResponse>(`/api/admin/bao-cao/doanh-thu${toQuery({ ...params })}`),
}
