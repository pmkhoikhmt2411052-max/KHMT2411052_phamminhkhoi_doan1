import { ApiError } from '../services/api'

/** Chuyển lỗi 400/409 của UC15 thành lỗi hiển thị ngay trên từng ô của form. */

export interface LoiBieuMau {
  fields: Array<{ name: string | Array<string | number>; errors: string[] }>
  message: string
}

const NHAN: Record<string, string> = {
  danhMucId: 'Nhóm hàng',
  nhaCungCapId: 'Nhà cung cấp',
  maSp: 'Mã sản phẩm',
  isbn: 'ISBN',
  tenSp: 'Tên sản phẩm',
  loaiSp: 'Loại sản phẩm',
  tacGia: 'Tác giả',
  nhaXuatBan: 'Nhà xuất bản',
  namXuatBan: 'Năm xuất bản',
  moTa: 'Mô tả',
  hinhAnh: 'Đường dẫn ảnh bìa',
  giaBan: 'Giá bán',
  nguongTonToiThieu: 'Ngưỡng tồn tối thiểu',
  trangThai: 'Trạng thái',
  slug: 'Slug',
  tenDanhMuc: 'Tên danh mục',
  danhMucChaId: 'Nhóm cha',
  thuTu: 'Thứ tự',
  thanhPhan: 'Thành phần combo',
}

const THONG_BAO_MAC_DINH: Record<string, string> = {
  danhMucId: 'Vui lòng chọn nhóm hàng',
  nhaCungCapId: 'Nhà cung cấp không hợp lệ',
  maSp: 'Mã sản phẩm không hợp lệ',
  isbn: 'ISBN không hợp lệ',
  tenSp: 'Tên sản phẩm không hợp lệ',
  loaiSp: 'Loại sản phẩm không hợp lệ',
  tacGia: 'Tác giả không hợp lệ',
  nhaXuatBan: 'Nhà xuất bản không hợp lệ',
  namXuatBan: 'Năm xuất bản không hợp lệ',
  moTa: 'Mô tả quá dài',
  hinhAnh: 'Đường dẫn ảnh bìa không hợp lệ',
  giaBan: 'Giá bán phải không âm, tối đa 2 chữ số thập phân',
  nguongTonToiThieu: 'Ngưỡng tồn phải là số không âm',
  slug: 'Slug chỉ gồm chữ thường, số và dấu gạch ngang',
  tenDanhMuc: 'Tên danh mục không hợp lệ',
  danhMucChaId: 'Nhóm cha không hợp lệ',
  thuTu: 'Thứ tự phải là số nguyên',
  thanhPhan: 'Thành phần combo không hợp lệ',
}

const coDauTiengViet = (text: string): boolean => /[à-ỹÀ-ỸđĐ]/.test(text)

function tenTruong(path: string): string {
  return path.split('.')[0] ?? ''
}

function namePath(path: string): string | Array<string | number> {
  const parts = path.split('.').map((part) => (/^\d+$/.test(part) ? Number(part) : part))
  return parts.length === 1 ? String(parts[0]) : parts
}

/** @param allowedFields các field hợp lệ của form hiện tại; field lạ chỉ báo ở thông báo chung. */
export function docLoiBieuMau(error: unknown, allowedFields: string[]): LoiBieuMau {
  if (!(error instanceof ApiError)) {
    return { fields: [], message: 'Không lưu được dữ liệu. Vui lòng thử lại.' }
  }

  const fields: LoiBieuMau['fields'] = []
  const daCo = new Set<string>()
  const them = (name: string | Array<string | number>, message: string) => {
    const key = JSON.stringify(name)
    if (daCo.has(key)) return
    daCo.add(key)
    fields.push({ name, errors: [message] })
  }

  for (const issue of error.issues) {
    const field = tenTruong(issue.path)
    if (!allowedFields.includes(field)) continue
    const message =
      coDauTiengViet(issue.message) ? issue.message : THONG_BAO_MAC_DINH[field] ?? `${NHAN[field] ?? field} không hợp lệ`
    them(namePath(issue.path), message)
  }

  const message = error.message
  if (error.status === 409 || error.code === 'CONFLICT') {
    if (/mã sản phẩm/i.test(message)) them('maSp', 'Mã sản phẩm đã tồn tại')
    else if (/isbn/i.test(message)) them('isbn', 'ISBN đã tồn tại')
    else if (/slug/i.test(message)) them('slug', 'Slug danh mục đã tồn tại')
  }
  if (error.code === 'INVALID_PARENT') them('danhMucChaId', 'Nhóm cha không được là chính nó hoặc một nhóm con của nó')
  if (error.code === 'INVALID_COMPONENT' || error.code === 'DUPLICATE_COMPONENT') {
    them('thanhPhan', 'Thành phần combo không hợp lệ hoặc bị trùng')
  }
  if (error.code === 'INVALID_PRODUCT_TYPE') {
    them('loaiSp', 'Chỉ combo/bộ truyện mới có thành phần')
  }

  return {
    fields,
    message: fields.length > 0 ? 'Vui lòng sửa các ô được đánh dấu đỏ.' : message,
  }
}
