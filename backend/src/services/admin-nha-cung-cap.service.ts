import { prisma } from '../config/prisma'

/** Danh sách nhà cung cấp để ADMIN lập sản phẩm và NHAN_VIEN_KHO lập phiếu nhập. */
async function list() {
  const rows = await prisma.nhaCungCap.findMany({
    select: {
      nhaCungCapId: true,
      maNcc: true,
      tenNhaCungCap: true,
      trangThai: true,
    },
    orderBy: { tenNhaCungCap: 'asc' },
  })

  return rows.map((row) => ({
    id: row.nhaCungCapId,
    maNcc: row.maNcc,
    tenNhaCungCap: row.tenNhaCungCap,
    trangThai: row.trangThai,
  }))
}

export const adminNhaCungCapService = { list }
