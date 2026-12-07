import { Button, Card, Drawer, Pagination, Select, Tag } from 'antd'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { ProductFilterPanel } from '../components/ProductFilterPanel'
import { StoreProductGrid } from '../components/StoreProductGrid'
import { ApiError } from '../services/api'
import {
  catalogService,
  LOAI_SAN_PHAM,
  tenLoaiSanPham,
  type DanhMucNode,
  type LoaiSanPham,
  type PaginationDto,
  type SanPhamPublicDto,
  type SapXepTheo,
  type ThuTuSapXep,
} from '../services/catalog.service'

const DEFAULT_PAGE_SIZE = 12
const PAGE_SIZE_OPTIONS = [12, 24, 36, 60]

/** Giữ đúng palette Royal Blue thay vì preset blue mặc định của Ant Design. */
const FILTER_TAG_STYLE = {
  background: '#EAF0FF',
  color: '#183BFF',
  borderColor: '#D9E4FF',
} as const

/** Lưới 2 cột mobile, 3 cột desktop cạnh sidebar lọc. */
const LIST_GRID_CLASS = 'grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3'

interface ListQuery {
  q: string
  danhMucId?: number
  loaiSp?: LoaiSanPham
  sort: SapXepTheo
  order: ThuTuSapXep
  page: number
  pageSize: number
}

/** Giá trị sort/order gửi Backend đúng hợp đồng: gia|ten|ngayTao và asc|desc. */
const SORT_OPTIONS: Array<{
  value: string
  label: string
  sort: SapXepTheo
  order: ThuTuSapXep
}> = [
  { value: 'ngayTao:desc', label: 'Mới nhất', sort: 'ngayTao', order: 'desc' },
  { value: 'gia:asc', label: 'Giá thấp đến cao', sort: 'gia', order: 'asc' },
  { value: 'gia:desc', label: 'Giá cao đến thấp', sort: 'gia', order: 'desc' },
  { value: 'ten:asc', label: 'Tên A → Z', sort: 'ten', order: 'asc' },
  { value: 'ten:desc', label: 'Tên Z → A', sort: 'ten', order: 'desc' },
  { value: 'ngayTao:asc', label: 'Cũ nhất', sort: 'ngayTao', order: 'asc' },
]

function positiveInt(raw: string | null): number | undefined {
  if (!raw) return undefined
  const value = Number(raw)
  return Number.isInteger(value) && value > 0 ? value : undefined
}

/** Đọc URL thành bộ lọc hợp lệ; giá trị lạ quay về mặc định, không gửi tham số lạ xuống API. */
function parseQuery(params: URLSearchParams): ListQuery {
  const rawSort = params.get('sort')
  const sort: SapXepTheo =
    rawSort === 'gia' || rawSort === 'ten' || rawSort === 'ngayTao' ? rawSort : 'ngayTao'

  const rawLoai = params.get('loaiSp')
  const loaiSp =
    rawLoai && LOAI_SAN_PHAM.some((item) => item.value === rawLoai)
      ? (rawLoai as LoaiSanPham)
      : undefined

  const rawPageSize = positiveInt(params.get('pageSize'))
  const pageSize =
    rawPageSize && PAGE_SIZE_OPTIONS.includes(rawPageSize) ? rawPageSize : DEFAULT_PAGE_SIZE

  return {
    q: params.get('q')?.trim() ?? '',
    danhMucId: positiveInt(params.get('danhMucId')),
    loaiSp,
    sort,
    order: params.get('order') === 'asc' ? 'asc' : 'desc',
    page: positiveInt(params.get('page')) ?? 1,
    pageSize,
  }
}

function findCategory(nodes: DanhMucNode[], id?: number): DanhMucNode | null {
  if (id === undefined) return null
  for (const node of nodes) {
    if (node.id === id) return node
    const found = findCategory(node.con, id)
    if (found) return found
  }
  return null
}

/**
 * UC11 — trang khám phá sản phẩm công khai.
 * URL là nguồn dữ liệu duy nhất cho bộ lọc/sắp xếp/phân trang để refresh và Back/Forward luôn đúng.
 */
export function SanPhamListPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const query = useMemo(() => parseQuery(searchParams), [searchParams])

  const [categories, setCategories] = useState<DanhMucNode[]>([])
  const [categoriesLoading, setCategoriesLoading] = useState(true)
  const [categoriesError, setCategoriesError] = useState('')
  const [categoriesReloadKey, setCategoriesReloadKey] = useState(0)

  const [products, setProducts] = useState<SanPhamPublicDto[]>([])
  const [pagination, setPagination] = useState<PaginationDto>({
    page: 1,
    pageSize: DEFAULT_PAGE_SIZE,
    total: 0,
    totalPages: 0,
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [filterOpen, setFilterOpen] = useState(false)

  useEffect(() => {
    let active = true
    setCategoriesLoading(true)
    setCategoriesError('')
    catalogService
      .danhMuc()
      .then((rows) => {
        if (active) setCategories(rows)
      })
      .catch((caught: unknown) => {
        if (!active) return
        setCategories([])
        setCategoriesError(
          caught instanceof ApiError ? caught.message : 'Không tải được danh mục sản phẩm',
        )
      })
      .finally(() => {
        if (active) setCategoriesLoading(false)
      })
    return () => {
      active = false
    }
  }, [categoriesReloadKey])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    catalogService
      .danhSach({
        page: query.page,
        pageSize: query.pageSize,
        q: query.q || undefined,
        danhMucId: query.danhMucId,
        loaiSp: query.loaiSp,
        sort: query.sort,
        order: query.order,
      })
      .then((result) => {
        if (!active) return
        setProducts(result.data)
        setPagination(result.pagination)
      })
      .catch((caught: unknown) => {
        if (!active) return
        setProducts([])
        setPagination({ page: 1, pageSize: query.pageSize, total: 0, totalPages: 0 })
        setError(caught instanceof ApiError ? caught.message : 'Không tải được danh sách sản phẩm')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
    // Chỉ các trường ảnh hưởng request mới được đưa vào deps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    query.q,
    query.danhMucId,
    query.loaiSp,
    query.sort,
    query.order,
    query.page,
    query.pageSize,
    reloadKey,
  ])

  /** Ghi bộ lọc mới lên URL (push history để Back/Forward hoạt động). */
  const updateQuery = (patch: Partial<ListQuery>, options: { resetPage?: boolean } = {}) => {
    const next: ListQuery = { ...query, ...patch }
    if (options.resetPage !== false) next.page = 1

    const params = new URLSearchParams()
    if (next.q) params.set('q', next.q)
    if (next.danhMucId !== undefined) params.set('danhMucId', String(next.danhMucId))
    if (next.loaiSp) params.set('loaiSp', next.loaiSp)
    // Mặc định Backend là ngayTao/desc nên chỉ ghi khi khác mặc định.
    if (next.sort !== 'ngayTao' || next.order !== 'desc') {
      params.set('sort', next.sort)
      params.set('order', next.order)
    }
    if (next.page > 1) params.set('page', String(next.page))
    if (next.pageSize !== DEFAULT_PAGE_SIZE) params.set('pageSize', String(next.pageSize))

    setSearchParams(params)
  }

  const clearAll = () => setSearchParams(new URLSearchParams())

  const currentCategory = useMemo(
    () => findCategory(categories, query.danhMucId),
    [categories, query.danhMucId],
  )
  const loaiLabel = query.loaiSp ? tenLoaiSanPham(query.loaiSp) : undefined
  const activeFilterCount =
    (query.q ? 1 : 0) + (query.danhMucId !== undefined ? 1 : 0) + (query.loaiSp ? 1 : 0)
  const hasFilters = activeFilterCount > 0

  const pageTitle = query.q
    ? `Kết quả cho “${query.q}”`
    : (currentCategory?.tenDanhMuc ?? loaiLabel ?? 'Tất cả sản phẩm')
  const pageDescription =
    currentCategory?.moTa ??
    (query.q
      ? 'Tìm theo tên sách, tác giả, mã sản phẩm hoặc ISBN.'
      : 'Khám phá sách, truyện tranh và đồ dùng học tập tại BookMark.')

  const countLabel = loading ? 'Đang tải…' : error ? '—' : `${pagination.total} sản phẩm`
  const outOfRange =
    !loading && !error && products.length === 0 && pagination.total > 0
  const rangeLabel =
    loading || error
      ? 'Đang tải sản phẩm…'
      : outOfRange
        ? 'Trang hiện tại không có sản phẩm'
        : pagination.total === 0
          ? 'Không có sản phẩm'
          : `Hiển thị ${(query.page - 1) * query.pageSize + 1}–${Math.min(
              query.page * query.pageSize,
              pagination.total,
            )} trong ${pagination.total} sản phẩm`
  const emptyText = outOfRange
    ? 'Trang này không còn sản phẩm. Vui lòng quay lại trang đầu.'
    : hasFilters
      ? 'Không tìm thấy sản phẩm phù hợp với bộ lọc hiện tại.'
      : 'Chưa có sản phẩm để hiển thị.'
  const emptyAction = outOfRange ? (
    <Button onClick={() => updateQuery({ page: 1 }, { resetPage: false })}>Về trang đầu</Button>
  ) : hasFilters ? (
    <Button onClick={clearAll}>Xóa tất cả bộ lọc</Button>
  ) : undefined

  const currentSortValue = `${query.sort}:${query.order}`
  const sortSelectOptions = SORT_OPTIONS.map(({ value, label }) => ({ value, label }))

  const filterPanel = (
    <ProductFilterPanel
      categories={categories}
      categoriesLoading={categoriesLoading}
      categoriesError={categoriesError}
      onRetryCategories={() => setCategoriesReloadKey((value) => value + 1)}
      danhMucId={query.danhMucId}
      loaiSp={query.loaiSp}
      onCategoryChange={(id) => updateQuery({ danhMucId: id })}
      onLoaiChange={(loai) => updateQuery({ loaiSp: loai })}
    />
  )

  return (
    <div className="space-y-5">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-sm">
        <Link to="/" className="text-muted transition hover:text-primary">
          Trang chủ
        </Link>
        <Icon name="chevron" size={12} className="text-muted/60" />
        <Link
          to="/san-pham"
          className={
            currentCategory
              ? 'text-muted transition hover:text-primary'
              : 'font-semibold text-ink'
          }
        >
          Sản phẩm
        </Link>
        {currentCategory && (
          <>
            <Icon name="chevron" size={12} className="text-muted/60" />
            <span className="font-semibold text-ink">{currentCategory.tenDanhMuc}</span>
          </>
        )}
      </nav>

      {/* Tiêu đề + tổng kết quả */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold leading-tight text-ink sm:text-3xl">{pageTitle}</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted">{pageDescription}</p>
        </div>
        <span className="inline-flex shrink-0 items-center rounded-full bg-surface px-3 py-1 text-sm font-semibold text-primary">
          {countLabel}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Sidebar lọc desktop */}
        <aside className="hidden lg:col-span-3 lg:block">
          <div className="lg:sticky lg:top-32">
            <Card className="!border-line" styles={{ body: { padding: 16 } }}>
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-ink">Bộ lọc</h2>
                {hasFilters && (
                  <Button type="link" size="small" className="!px-0" onClick={clearAll}>
                    Xóa tất cả
                  </Button>
                )}
              </div>
              {filterPanel}
            </Card>
          </div>
        </aside>

        <div className="min-w-0 space-y-4 lg:col-span-9">
          {/* Nút lọc mobile + tổng kết */}
          <div className="flex items-center gap-2 lg:hidden">
            <Button icon={<Icon name="menu" size={16} />} onClick={() => setFilterOpen(true)}>
              Bộ lọc
              {activeFilterCount > 0 && (
                <span className="ml-1 rounded-full bg-primary px-1.5 text-xs font-semibold text-white">
                  {activeFilterCount}
                </span>
              )}
            </Button>
            <span className="ml-auto text-sm text-muted">
              {loading ? 'Đang tải…' : `${pagination.total} sản phẩm`}
            </span>
          </div>

          {/* Thanh công cụ: sắp xếp + số sản phẩm mỗi trang */}
          <div className="flex flex-col gap-2 rounded-xl border border-line bg-white px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
            <p className="hidden text-sm text-muted lg:block">{rangeLabel}</p>
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1 sm:flex-none">
                <Select
                  aria-label="Sắp xếp sản phẩm"
                  value={currentSortValue}
                  options={sortSelectOptions}
                  onChange={(value: string) => {
                    const option = SORT_OPTIONS.find((item) => item.value === value)
                    if (option) updateQuery({ sort: option.sort, order: option.order })
                  }}
                  className="w-full sm:!w-52"
                />
              </div>
              <Select<number>
                aria-label="Số sản phẩm mỗi trang"
                value={query.pageSize}
                options={PAGE_SIZE_OPTIONS.map((size) => ({
                  value: size,
                  label: `${size} / trang`,
                }))}
                onChange={(size) => updateQuery({ pageSize: size })}
                className="!w-[112px] shrink-0"
              />
            </div>
          </div>

          {/* Chip bộ lọc đang chọn */}
          {hasFilters && (
            <div className="flex flex-wrap items-center gap-2">
              {query.q && (
                <Tag
                  closable
                  style={FILTER_TAG_STYLE}
                  onClose={(event) => {
                    event.preventDefault()
                    updateQuery({ q: '' })
                  }}
                >
                  Từ khóa: {query.q}
                </Tag>
              )}
              {query.danhMucId !== undefined && (
                <Tag
                  closable
                  style={FILTER_TAG_STYLE}
                  onClose={(event) => {
                    event.preventDefault()
                    updateQuery({ danhMucId: undefined })
                  }}
                >
                  {currentCategory?.tenDanhMuc ?? `Danh mục #${query.danhMucId}`}
                </Tag>
              )}
              {loaiLabel && (
                <Tag
                  closable
                  style={FILTER_TAG_STYLE}
                  onClose={(event) => {
                    event.preventDefault()
                    updateQuery({ loaiSp: undefined })
                  }}
                >
                  Loại: {loaiLabel}
                </Tag>
              )}
              <button
                type="button"
                onClick={clearAll}
                className="text-sm font-semibold text-primary transition hover:text-primary-hover"
              >
                Xóa tất cả
              </button>
            </div>
          )}

          <StoreProductGrid
            products={products}
            loading={loading}
            error={error}
            onRetry={() => setReloadKey((value) => value + 1)}
            emptyText={emptyText}
            emptyAction={emptyAction}
            skeletonCount={Math.min(query.pageSize, 12)}
            gridClassName={LIST_GRID_CLASS}
          />

          {pagination.total > 0 && !error && !outOfRange && (
            <div className="flex flex-col items-center justify-between gap-2 border-t border-line pt-4 sm:flex-row">
              <p className="text-sm text-muted">
                Trang {pagination.page} / {Math.max(pagination.totalPages, 1)}
              </p>
              <Pagination
                current={query.page}
                pageSize={query.pageSize}
                total={pagination.total}
                showSizeChanger={false}
                showLessItems
                responsive
                onChange={(nextPage) =>
                  updateQuery({ page: nextPage }, { resetPage: false })
                }
              />
            </div>
          )}
        </div>
      </div>

      {/* Drawer lọc mobile */}
      <Drawer
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        placement="right"
        width={340}
        title="Bộ lọc sản phẩm"
        footer={
          <div className="flex items-center justify-between gap-2">
            <Button onClick={clearAll} disabled={!hasFilters}>
              Xóa tất cả
            </Button>
            <Button type="primary" onClick={() => setFilterOpen(false)}>
              {loading ? 'Xem kết quả' : `Xem ${pagination.total} sản phẩm`}
            </Button>
          </div>
        }
      >
        {filterPanel}
      </Drawer>
    </div>
  )
}
