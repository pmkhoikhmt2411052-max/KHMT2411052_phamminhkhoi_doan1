import { Prisma } from '../../generated/prisma/client.ts'
import { prisma } from '../config/prisma'
import { formatMoney, toSanPhamAdminDto, toSanPhamAdminListDto } from '../dtos/catalog.dto'
import { AppError, ConflictError, NotFoundError } from '../errors/app-error'
import { normalizeVietnamese, VIETNAMESE_FROM, VIETNAMESE_TO } from '../utils/text'
import type {
  CreateSanPhamInput,
  ListAdminSanPhamInput,
  ThanhPhanInput,
  UpdateSanPhamInput,
} from '../validators/admin-catalog.validator'

type Db = Pick<typeof prisma, 'sanPham' | 'danhMuc' | 'thanhPhanCombo'>

const SORT_COLUMNS = {
  gia: Prisma.sql`sp."gia_ban"`,
  ten: Prisma.sql`sp."ten_sp"`,
  ngayCapNhat: Prisma.sql`sp."ngay_cap_nhat"`,
} as const

type SanPhamAdminRow = {
  id: string
  ma_sp: string
  isbn: string | null
  ten_sp: string
  loai_sp: string
  tac_gia: string | null
  nguoi_dich: string | null
  ten_nha_cung_cap: string | null
  nha_xuat_ban: string | null
  nam_xuat_ban: number | null
  ngon_ngu: string | null
  trong_luong_gr: number | null
  kich_thuoc_bao_bi: string | null
  so_trang: number | null
  hinh_thuc_bia: string | null
  mo_ta: string | null
  hinh_anh: string | null
  gia_ban: unknown
  so_luong_ton: number
  nguong_ton_toi_thieu: number
  trang_thai: string
  ngay_tao: Date
  ngay_cap_nhat: Date
  danh_muc_id: number
  danh_muc_ten: string
  danh_muc_slug: string
  danh_muc_trang_thai: string
  nha_cung_cap_id: number | null
  nha_cung_cap_ten: string | null
}

/** Lấy nhóm hàng được yêu cầu + toàn bộ nhóm con, kể cả nhóm đang ẩn (ADMIN). */
async function categoryIdsWithDescendants(rootId: number): Promise<number[]> {
  const categories = await prisma.danhMuc.findMany({
    select: { danhMucId: true, danhMucChaId: true },
  })
  if (!categories.some((category) => category.danhMucId === rootId)) return []

  const childrenByParent = new Map<number, number[]>()
  for (const category of categories) {
    if (category.danhMucChaId === null) continue
    const list = childrenByParent.get(category.danhMucChaId) ?? []
    list.push(category.danhMucId)
    childrenByParent.set(category.danhMucChaId, list)
  }

  const found = new Set<number>([rootId])
  const stack = [rootId]
  while (stack.length > 0) {
    const current = stack.pop()!
    for (const child of childrenByParent.get(current) ?? []) {
      if (!found.has(child)) {
        found.add(child)
        stack.push(child)
      }
    }
  }
  return [...found]
}

async function assertDanhMucExists(db: Db, danhMucId: number): Promise<void> {
  const danhMuc = await db.danhMuc.findUnique({ where: { danhMucId } })
  if (!danhMuc) throw new NotFoundError('Danh mục không tồn tại')
}

async function assertUnique(
  db: Db,
  input: { maSp?: string; isbn?: string | null },
  excludeId?: string,
): Promise<void> {
  const notId = excludeId ? { id: { not: excludeId } } : {}
  if (input.maSp !== undefined) {
    const other = await db.sanPham.findFirst({ where: { maSp: input.maSp, ...notId } })
    if (other) throw new ConflictError('Mã sản phẩm đã tồn tại')
  }
  if (input.isbn) {
    const other = await db.sanPham.findFirst({ where: { isbn: input.isbn, ...notId } })
    if (other) throw new ConflictError('ISBN đã tồn tại')
  }
}

async function create(input: CreateSanPhamInput) {
  const created = await prisma.$transaction(async (tx) => {
    await assertDanhMucExists(tx, input.danhMucId)
    await assertUnique(tx, input)

    // Không truyền soLuongTon: CSDL mặc định 0.
    return tx.sanPham.create({
      data: {
        danhMucId: input.danhMucId,
        nhaCungCapId: input.nhaCungCapId ?? null,
        maSp: input.maSp,
        isbn: input.isbn ?? null,
        tenSp: input.tenSp,
        loaiSp: input.loaiSp,
        tacGia: input.tacGia ?? null,
        nguoiDich: input.nguoiDich ?? null,
        tenNhaCungCap: input.tenNhaCungCap ?? null,
        nhaXuatBan: input.nhaXuatBan ?? null,
        namXuatBan: input.namXuatBan ?? null,
        ngonNgu: input.ngonNgu ?? null,
        trongLuongGr: input.trongLuongGr ?? null,
        kichThuocBaoBi: input.kichThuocBaoBi ?? null,
        soTrang: input.soTrang ?? null,
        hinhThucBia: input.hinhThucBia ?? null,
        moTa: input.moTa ?? null,
        hinhAnh: input.hinhAnh ?? null,
        giaBan: input.giaBan,
        nguongTonToiThieu: input.nguongTonToiThieu,
        trangThai: input.trangThai,
      },
    })
  })
  return toSanPhamAdminDto(created)
}

async function update(id: string, input: UpdateSanPhamInput) {
  const existing = await prisma.sanPham.findUnique({ where: { id } })
  if (!existing) throw new NotFoundError('Không tìm thấy sản phẩm')

  const updated = await prisma.$transaction(async (tx) => {
    if (input.danhMucId !== undefined) await assertDanhMucExists(tx, input.danhMucId)
    await assertUnique(tx, input, id)
    return tx.sanPham.update({ where: { id }, data: input })
  })
  return toSanPhamAdminDto(updated)
}

/** Thay toàn bộ thành phần của combo/bộ truyện trong một transaction. */
async function setThanhPhan(id: string, input: ThanhPhanInput) {
  return prisma.$transaction(async (tx) => {
    const sanPham = await tx.sanPham.findUnique({ where: { id } })
    if (!sanPham) throw new NotFoundError('Không tìm thấy sản phẩm')
    if (sanPham.loaiSp !== 'COMBO' && sanPham.loaiSp !== 'BO_TRUYEN') {
      throw new AppError(400, 'Chỉ combo/bộ truyện mới có thành phần', 'INVALID_PRODUCT_TYPE')
    }

    const ids = input.thanhPhan.map((item) => item.sanPhamId)
    if (new Set(ids).size !== ids.length) {
      throw new AppError(400, 'Thành phần bị trùng trong một combo', 'DUPLICATE_COMPONENT')
    }

    for (const item of input.thanhPhan) {
      if (item.sanPhamId === id) {
        throw new AppError(400, 'Combo không thể chứa chính nó', 'INVALID_COMPONENT')
      }
      const component = await tx.sanPham.findUnique({ where: { id: item.sanPhamId } })
      if (!component) throw new NotFoundError('Sản phẩm thành phần không tồn tại')
      if (component.loaiSp === 'COMBO' || component.loaiSp === 'BO_TRUYEN') {
        throw new AppError(400, 'Thành phần không được là combo/bộ truyện khác', 'INVALID_COMPONENT')
      }
    }

    await tx.thanhPhanCombo.deleteMany({ where: { comboId: id } })
    if (input.thanhPhan.length > 0) {
      await tx.thanhPhanCombo.createMany({
        data: input.thanhPhan.map((item) => ({
          comboId: id,
          sanPhamId: item.sanPhamId,
          soLuong: item.soLuong,
        })),
      })
    }

    const rows = await tx.thanhPhanCombo.findMany({
      where: { comboId: id },
      include: { sanPham: { select: { maSp: true, tenSp: true } } },
    })
    return {
      comboId: id,
      thanhPhan: rows.map((row) => ({
        sanPhamId: row.sanPhamId,
        maSp: row.sanPham.maSp,
        tenSp: row.sanPham.tenSp,
        soLuong: row.soLuong,
      })),
    }
  })
}

async function list(input: ListAdminSanPhamInput) {
  const { page, pageSize, q, danhMucId, loaiSp, trangThai, sortBy, order } = input

  if (danhMucId !== undefined) {
    const ids = await categoryIdsWithDescendants(danhMucId)
    if (ids.length === 0) {
      return { data: [], pagination: { page, pageSize, total: 0, totalPages: 0 } }
    }
    return query({ page, pageSize, q, categoryIds: ids, loaiSp, trangThai, sortBy, order })
  }

  return query({ page, pageSize, q, categoryIds: undefined, loaiSp, trangThai, sortBy, order })
}

async function query(options: {
  page: number
  pageSize: number
  q?: string
  categoryIds?: number[]
  loaiSp?: ListAdminSanPhamInput['loaiSp']
  trangThai?: ListAdminSanPhamInput['trangThai']
  sortBy: ListAdminSanPhamInput['sortBy']
  order: ListAdminSanPhamInput['order']
}) {
  const conditions: Prisma.Sql[] = []

  if (options.q) {
    const pattern = `%${normalizeVietnamese(options.q)}%`
    conditions.push(Prisma.sql`(
      translate(lower(sp."ten_sp"), ${VIETNAMESE_FROM}, ${VIETNAMESE_TO}) LIKE ${pattern}
      OR lower(sp."ma_sp") LIKE ${pattern}
      OR lower(coalesce(sp."isbn", '')) LIKE ${pattern}
    )`)
  }
  if (options.categoryIds) {
    conditions.push(Prisma.sql`sp."danh_muc_id" IN (${Prisma.join(options.categoryIds)})`)
  }
  if (options.loaiSp) {
    conditions.push(Prisma.sql`sp."loai_sp" = ${options.loaiSp}`)
  }
  if (options.trangThai) {
    conditions.push(Prisma.sql`sp."trang_thai" = ${options.trangThai}`)
  }

  const where = conditions.length > 0 ? Prisma.join(conditions, ' AND ') : Prisma.sql`TRUE`
  const direction = options.order === 'asc' ? Prisma.sql`ASC` : Prisma.sql`DESC`
  const orderBy = Prisma.sql`ORDER BY ${SORT_COLUMNS[options.sortBy]} ${direction}, sp."id" ASC`
  const offset = (options.page - 1) * options.pageSize

  const rows = await prisma.$queryRaw<SanPhamAdminRow[]>(Prisma.sql`
    SELECT sp."id", sp."ma_sp", sp."isbn", sp."ten_sp", sp."loai_sp",
           sp."tac_gia", sp."nguoi_dich", sp."ten_nha_cung_cap", sp."nha_xuat_ban", sp."nam_xuat_ban",
           sp."ngon_ngu", sp."trong_luong_gr", sp."kich_thuoc_bao_bi", sp."so_trang", sp."hinh_thuc_bia",
           sp."mo_ta", sp."hinh_anh", sp."gia_ban", sp."so_luong_ton", sp."nguong_ton_toi_thieu",
           sp."trang_thai", sp."ngay_tao", sp."ngay_cap_nhat", sp."danh_muc_id",
           sp."nha_cung_cap_id", dm."ten_danh_muc" AS "danh_muc_ten",
           dm."slug" AS "danh_muc_slug", dm."trang_thai" AS "danh_muc_trang_thai",
           ncc."ten_nha_cung_cap" AS "nha_cung_cap_ten"
    FROM "SanPham" sp
    JOIN "DanhMuc" dm ON dm."danh_muc_id" = sp."danh_muc_id"
    LEFT JOIN "NhaCungCap" ncc ON ncc."nha_cung_cap_id" = sp."nha_cung_cap_id"
    WHERE ${where}
    ${orderBy}
    LIMIT ${options.pageSize} OFFSET ${offset}
  `)

  const countRows = await prisma.$queryRaw<{ count: number }[]>(Prisma.sql`
    SELECT COUNT(*)::int AS count
    FROM "SanPham" sp
    JOIN "DanhMuc" dm ON dm."danh_muc_id" = sp."danh_muc_id"
    WHERE ${where}
  `)
  const total = countRows[0]?.count ?? 0

  return {
    data: rows.map((row) =>
      toSanPhamAdminListDto({
        id: row.id,
        danhMucId: row.danh_muc_id,
        nhaCungCapId: row.nha_cung_cap_id,
        maSp: row.ma_sp,
        isbn: row.isbn,
        tenSp: row.ten_sp,
        loaiSp: row.loai_sp,
        tacGia: row.tac_gia,
        nguoiDich: row.nguoi_dich,
        tenNhaCungCap: row.ten_nha_cung_cap,
        nhaXuatBan: row.nha_xuat_ban,
        namXuatBan: row.nam_xuat_ban,
        ngonNgu: row.ngon_ngu,
        trongLuongGr: row.trong_luong_gr,
        kichThuocBaoBi: row.kich_thuoc_bao_bi,
        soTrang: row.so_trang,
        hinhThucBia: row.hinh_thuc_bia,
        moTa: row.mo_ta,
        hinhAnh: row.hinh_anh,
        giaBan: row.gia_ban,
        soLuongTon: row.so_luong_ton,
        nguongTonToiThieu: row.nguong_ton_toi_thieu,
        trangThai: row.trang_thai,
        ngayTao: row.ngay_tao,
        ngayCapNhat: row.ngay_cap_nhat,
        danhMuc: {
          id: row.danh_muc_id,
          tenDanhMuc: row.danh_muc_ten,
          slug: row.danh_muc_slug,
          trangThai: row.danh_muc_trang_thai,
        },
        nhaCungCapTen: row.nha_cung_cap_ten,
      }),
    ),
    pagination: {
      page: options.page,
      pageSize: options.pageSize,
      total,
      totalPages: Math.ceil(total / options.pageSize),
    },
  }
}

/** Chi tiết cho form sửa ADMIN; combo/bộ truyện kèm thành phần và giá lẻ. */
async function findById(id: string) {
  const sp = await prisma.sanPham.findUnique({
    where: { id },
    include: {
      danhMuc: {
        select: {
          danhMucId: true,
          tenDanhMuc: true,
          slug: true,
          trangThai: true,
        },
      },
      nhaCungCap: { select: { tenNhaCungCap: true } },
      thanhPhanComboCombo: {
        include: {
          sanPham: {
            select: {
              id: true,
              maSp: true,
              tenSp: true,
              loaiSp: true,
              giaBan: true,
              trangThai: true,
              hinhAnh: true,
            },
          },
        },
      },
    },
  })
  if (!sp) throw new NotFoundError('Không tìm thấy sản phẩm')

  return {
    ...toSanPhamAdminListDto({
      id: sp.id,
      danhMucId: sp.danhMucId,
      nhaCungCapId: sp.nhaCungCapId,
      maSp: sp.maSp,
      isbn: sp.isbn,
      tenSp: sp.tenSp,
      loaiSp: sp.loaiSp,
      tacGia: sp.tacGia,
      nguoiDich: (sp as any).nguoiDich ?? null,
      tenNhaCungCap: (sp as any).tenNhaCungCap ?? null,
      nhaXuatBan: sp.nhaXuatBan,
      namXuatBan: sp.namXuatBan,
      ngonNgu: (sp as any).ngonNgu ?? null,
      trongLuongGr: (sp as any).trongLuongGr ?? null,
      kichThuocBaoBi: (sp as any).kichThuocBaoBi ?? null,
      soTrang: (sp as any).soTrang ?? null,
      hinhThucBia: (sp as any).hinhThucBia ?? null,
      moTa: sp.moTa,
      hinhAnh: sp.hinhAnh,
      giaBan: sp.giaBan,
      soLuongTon: sp.soLuongTon,
      nguongTonToiThieu: sp.nguongTonToiThieu,
      trangThai: sp.trangThai,
      ngayTao: sp.ngayTao,
      ngayCapNhat: sp.ngayCapNhat,
      danhMuc: {
        id: sp.danhMuc.danhMucId,
        tenDanhMuc: sp.danhMuc.tenDanhMuc,
        slug: sp.danhMuc.slug,
        trangThai: sp.danhMuc.trangThai,
      },
      nhaCungCapTen: sp.nhaCungCap?.tenNhaCungCap ?? null,
    }),
    thanhPhan: sp.thanhPhanComboCombo
      .map((row) => ({
        sanPhamId: row.sanPham.id,
        maSp: row.sanPham.maSp,
        tenSp: row.sanPham.tenSp,
        loaiSp: row.sanPham.loaiSp,
        soLuong: row.soLuong,
        giaBan: formatMoney(row.sanPham.giaBan),
        trangThai: row.sanPham.trangThai,
        hinhAnh: row.sanPham.hinhAnh,
      }))
      .sort((a, b) => a.tenSp.localeCompare(b.tenSp, 'vi')),
  }
}

export const adminSanPhamService = { list, findById, create, update, setThanhPhan }
