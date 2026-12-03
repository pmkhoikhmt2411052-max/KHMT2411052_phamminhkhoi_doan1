/**
 * Thêm 8 sản phẩm SP031–SP038 vào cơ sở dữ liệu hiện có.
 *
 * Nguyên tắc an toàn:
 * - Không xóa gì.
 * - Không cập nhật/ghi đè sản phẩm hay danh mục đã tồn tại.
 * - Idempotent theo `maSp` (model SanPham không có cột `slug`; `maSp` là khóa unique
 *   tương ứng với tên ảnh `/images/products/SP0xx.jpg`).
 * - Danh mục đích được tìm theo slug/tên/tên gần nhất; chỉ tạo mới khi thật sự chưa có.
 *
 * Chạy tại thư mục backend:
 *   npx tsx scripts/add-products.ts
 */
import 'dotenv/config'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../generated/prisma/client.ts'
import type { LoaiSanPham } from '../generated/prisma/enums'

/** Mức tồn ban đầu, tương tự các sản phẩm seed hiện có (10–30). */
const DEFAULT_STOCK = 20
const DEFAULT_MIN_STOCK = 5
const INITIAL_STOCK_NOTE = 'Tồn kho ban đầu (thêm sản phẩm mới)'

type CategoryKey = 'truyen-tranh' | 'van-hoc' | 'tam-ly-hoc'

type CategorySpec = {
  slug: string
  tenDanhMuc: string
  aliases: string[]
  parentSlug: string | null
}

const CATEGORY_SPECS: Record<CategoryKey, CategorySpec> = {
  'truyen-tranh': {
    slug: 'truyen-tranh',
    tenDanhMuc: 'Truyện tranh',
    aliases: ['Truyện tranh', 'Truyện tranh thiếu nhi', 'Manga'],
    parentSlug: null,
  },
  'van-hoc': {
    slug: 'sach-van-hoc',
    tenDanhMuc: 'Văn học',
    aliases: ['Văn học', 'Sách văn học'],
    parentSlug: 'sach',
  },
  'tam-ly-hoc': {
    slug: 'tam-ly-hoc',
    tenDanhMuc: 'Tâm lý học',
    aliases: ['Tâm lý học', 'Tâm lý', 'Sách tâm lý'],
    parentSlug: 'sach',
  },
}

type ProductSeed = {
  maSp: string
  tenSp: string
  tacGia: string | null
  category: CategoryKey
  loaiSp: LoaiSanPham
  giaBan: number
  moTa: string
}

const PRODUCTS: ProductSeed[] = [
  {
    maSp: 'SP031',
    tenSp: 'Dragon Ball Super',
    tacGia: 'Akira Toriyama',
    category: 'truyen-tranh',
    loaiSp: 'TRUYEN_TRANH',
    giaBan: 25000,
    moTa: 'Tập truyện tranh Dragon Ball Super tiếp nối hành trình của Goku và những trận chiến đầy kịch tính.',
  },
  {
    maSp: 'SP032',
    tenSp: 'Monster, tập 1',
    tacGia: 'Naoki Urasawa',
    category: 'truyen-tranh',
    loaiSp: 'TRUYEN_TRANH',
    giaBan: 45000,
    moTa: 'Monster tập 1 mở đầu câu chuyện trinh thám căng thẳng của bác sĩ Kenzo Tenma.',
  },
  {
    maSp: 'SP033',
    tenSp: 'Monster, tập 2',
    tacGia: 'Naoki Urasawa',
    category: 'truyen-tranh',
    loaiSp: 'TRUYEN_TRANH',
    giaBan: 45000,
    moTa: 'Monster tập 2 tiếp tục hành trình truy tìm tung tích kẻ sát nhân đầy bí ẩn.',
  },
  {
    maSp: 'SP034',
    tenSp: 'Dragon Ball Daima',
    tacGia: 'Akira Toriyama',
    category: 'truyen-tranh',
    loaiSp: 'TRUYEN_TRANH',
    giaBan: 25000,
    moTa: 'Dragon Ball Daima mang đến cuộc phiêu lưu mới với tạo hình nhí nhố của Goku và đồng đội.',
  },
  {
    maSp: 'SP035',
    tenSp: 'Số Đỏ',
    tacGia: 'Vũ Trọng Phụng',
    category: 'van-hoc',
    loaiSp: 'SACH',
    giaBan: 60000,
    moTa: 'Tiểu thuyết trào phúng nổi tiếng của Vũ Trọng Phụng về xã hội Việt Nam thời Pháp thuộc.',
  },
  {
    maSp: 'SP036',
    tenSp: 'Dế Mèn Phiêu Lưu Ký',
    tacGia: 'Tô Hoài',
    category: 'van-hoc',
    loaiSp: 'SACH',
    giaBan: 55000,
    moTa: 'Tác phẩm thiếu nhi kinh điển kể về hành trình phiêu lưu của Dế Mèn.',
  },
  {
    maSp: 'SP037',
    tenSp: 'Tâm lý học tội phạm: Phác họa chân dung kẻ phạm tội',
    tacGia: null,
    category: 'tam-ly-hoc',
    loaiSp: 'SACH',
    giaBan: 110000,
    moTa: 'Cuốn sách tìm hiểu cách các nhà tâm lý học tội phạm phân tích hành vi và phác họa chân dung tội phạm.',
  },
  {
    maSp: 'SP038',
    tenSp: 'Tâm lý học 101',
    tacGia: 'Paul Kleinman',
    category: 'tam-ly-hoc',
    loaiSp: 'SACH',
    giaBan: 150000,
    moTa: 'Tổng quan dễ hiểu về các khái niệm, học thuyết và hiện tượng tâm lý học cơ bản.',
  },
]

type CategoryRow = {
  danhMucId: number
  slug: string
  tenDanhMuc: string
}

/** Bỏ dấu tiếng Việt, về chữ thường để so khớp tên danh mục. */
function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

async function findExistingCategory(
  prisma: PrismaClient,
  spec: CategorySpec,
): Promise<CategoryRow | null> {
  const select = { danhMucId: true, slug: true, tenDanhMuc: true } as const

  // 1) Khớp slug chính xác.
  const bySlug = await prisma.danhMuc.findUnique({
    where: { slug: spec.slug },
    select,
  })
  if (bySlug) return bySlug

  // 2) Khớp tên chính xác (không phân biệt hoa thường), gồm cả tên thay thế.
  for (const name of [spec.tenDanhMuc, ...spec.aliases]) {
    const byName = await prisma.danhMuc.findFirst({
      where: { tenDanhMuc: { equals: name, mode: 'insensitive' } },
      select,
      orderBy: { danhMucId: 'asc' },
    })
    if (byName) return byName
  }

  const all = await prisma.danhMuc.findMany({ select })
  const targetNames = [spec.tenDanhMuc, ...spec.aliases].map(normalizeText)

  // 3) Khớp sau khi bỏ dấu.
  const exactNormalized = all.find((category) => {
    const name = normalizeText(category.tenDanhMuc)
    const slug = normalizeText(category.slug)
    return targetNames.includes(name) || targetNames.includes(slug)
  })
  if (exactNormalized) return exactNormalized

  // 4) "Tên gần nhất": tên danh mục chứa/được chứa bởi tên đích, ưu tiên tên ngắn nhất.
  const target = normalizeText(spec.tenDanhMuc)
  const candidates = all
    .map((category) => {
      const name = normalizeText(category.tenDanhMuc)
      const slug = normalizeText(category.slug)
      const isNear =
        name.includes(target) ||
        target.includes(name) ||
        slug.includes(target) ||
        target.includes(slug)
      return isNear ? { category, distance: Math.abs(name.length - target.length) } : null
    })
    .filter((item): item is { category: CategoryRow; distance: number } => item !== null)
    .sort((a, b) => a.distance - b.distance)

  return candidates[0]?.category ?? null
}

async function ensureCategory(
  prisma: PrismaClient,
  spec: CategorySpec,
): Promise<{ row: CategoryRow; created: boolean }> {
  const existing = await findExistingCategory(prisma, spec)
  if (existing) return { row: existing, created: false }

  let parentId: number | null = null
  if (spec.parentSlug) {
    const parent = await prisma.danhMuc.findUnique({
      where: { slug: spec.parentSlug },
      select: { danhMucId: true },
    })
    parentId = parent?.danhMucId ?? null
  }

  const maxOrder = await prisma.danhMuc.aggregate({
    where: { danhMucChaId: parentId },
    _max: { thuTu: true },
  })

  const row = await prisma.danhMuc.create({
    data: {
      danhMucChaId: parentId,
      slug: spec.slug,
      tenDanhMuc: spec.tenDanhMuc,
      moTa: `Danh mục ${spec.tenDanhMuc}`,
      thuTu: (maxOrder._max.thuTu ?? 0) + 1,
      trangThai: 'HOAT_DONG',
    },
    select: { danhMucId: true, slug: true, tenDanhMuc: true },
  })

  return { row, created: true }
}

type AddProductResult =
  | { status: 'created'; product: { id: string; maSp: string; tenSp: string } }
  | { status: 'skipped'; product: { id: string; maSp: string; tenSp: string } }

async function addProductIfMissing(
  prisma: PrismaClient,
  seed: ProductSeed,
  danhMucId: number,
): Promise<AddProductResult> {
  const existing = await prisma.sanPham.findUnique({
    where: { maSp: seed.maSp },
    select: { id: true, maSp: true, tenSp: true },
  })
  if (existing) return { status: 'skipped', product: existing }

  try {
    const product = await prisma.$transaction(async (tx) => {
      const created = await tx.sanPham.create({
        data: {
          danhMucId,
          maSp: seed.maSp,
          isbn: null,
          tenSp: seed.tenSp,
          loaiSp: seed.loaiSp,
          tacGia: seed.tacGia,
          nhaXuatBan: null,
          namXuatBan: null,
          moTa: seed.moTa,
          hinhAnh: `/images/products/${seed.maSp}.jpg`,
          giaBan: seed.giaBan,
          soLuongTon: DEFAULT_STOCK,
          nguongTonToiThieu: DEFAULT_MIN_STOCK,
          trangThai: 'DANG_BAN',
        },
        select: { id: true, maSp: true, tenSp: true },
      })

      // Ghi sổ kho ban đầu giống cách seed đang làm, để tồn kho có nguồn rõ ràng.
      await tx.lichSuTonKho.create({
        data: {
          sanPhamId: created.id,
          nguoiThucHienId: null,
          loaiBienDong: 'DIEU_CHINH',
          soLuongThayDoi: DEFAULT_STOCK,
          soLuongTruoc: 0,
          soLuongSau: DEFAULT_STOCK,
          ghiChu: INITIAL_STOCK_NOTE,
        },
      })

      return created
    })

    return { status: 'created', product }
  } catch (error) {
    // Nếu một tiến trình khác vừa tạo đúng maSp này, coi như bỏ qua thay vì ghi đè.
    if ((error as { code?: string }).code === 'P2002') {
      const concurrent = await prisma.sanPham.findUnique({
        where: { maSp: seed.maSp },
        select: { id: true, maSp: true, tenSp: true },
      })
      if (concurrent) return { status: 'skipped', product: concurrent }
    }
    throw error
  }
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) {
    throw new Error('Thiếu biến môi trường DATABASE_URL. Hãy kiểm tra backend/.env trước khi chạy.')
  }

  const adapter = new PrismaPg({ connectionString: databaseUrl })
  const prisma = new PrismaClient({ adapter })

  try {
    console.log('Bắt đầu thêm 8 sản phẩm SP031–SP038 (không xóa/không ghi đè dữ liệu cũ)...\n')

    const categoryRows = new Map<CategoryKey, CategoryRow>()
    for (const key of Object.keys(CATEGORY_SPECS) as CategoryKey[]) {
      const { row, created } = await ensureCategory(prisma, CATEGORY_SPECS[key])
      categoryRows.set(key, row)
      console.log(
        `${created ? 'Tạo mới' : 'Dùng lại'} danh mục: ${row.tenDanhMuc} ` +
          `(slug=${row.slug}, id=${row.danhMucId})`,
      )
    }

    console.log('')

    let createdCount = 0
    let skippedCount = 0

    for (const seed of PRODUCTS) {
      const category = categoryRows.get(seed.category)
      if (!category) {
        throw new Error(`Không xác định được danh mục cho ${seed.maSp}`)
      }

      const result = await addProductIfMissing(prisma, seed, category.danhMucId)
      if (result.status === 'created') {
        createdCount += 1
        console.log(`+ Đã thêm ${seed.maSp} — ${seed.tenSp}`)
      } else {
        skippedCount += 1
        console.log(`= Bỏ qua ${seed.maSp} — ${seed.tenSp} (đã tồn tại, không ghi đè)`)
      }
    }

    console.log(
      `\nHoàn tất: tạo mới ${createdCount} sản phẩm, bỏ qua ${skippedCount} sản phẩm. ` +
        'Không xóa và không cập nhật sản phẩm cũ.',
    )
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
