import { Button, Drawer, Pagination, Select } from 'antd'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { PRICE_RANGES, ProductFilterPanel } from '../components/ProductFilterPanel'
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

/** Lưới sản phẩm kiểu Fahasa: 2 cột mobile, 4 cột desktop. */
const LIST_GRID_CLASS = 'grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4'

interface ListQuery {
  q: string
  danhMucId?: number
  loaiSp?: LoaiSanPham
  minPrice?: number
  maxPrice?: number
  sort: SapXepTheo
  order: ThuTuSapXep
  page: number
  pageSize: number
}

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

function nonNegativeNumber(raw: string | null): number | undefined {
  if (!raw) return undefined
  const value = Number(raw)
  return Number.isFinite(value) && value >= 0 ? value : undefined
}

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

  const minPrice = nonNegativeNumber(params.get('minPrice'))
  const maxPrice = nonNegativeNumber(params.get('maxPrice'))

  return {
    q: params.get('q')?.trim() ?? '',
    danhMucId: positiveInt(params.get('danhMucId')),
    loaiSp,
    minPrice,
    maxPrice,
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

  const updateQuery = (patch: Partial<ListQuery>, options: { resetPage?: boolean } = {}) => {
    const next: ListQuery = { ...query, ...patch }
    if (options.resetPage !== false) next.page = 1

    const params = new URLSearchParams()
    if (next.q) params.set('q', next.q)
    if (next.danhMucId !== undefined) params.set('danhMucId', String(next.danhMucId))
    if (next.loaiSp) params.set('loaiSp', next.loaiSp)
    if (next.minPrice !== undefined) params.set('minPrice', String(next.minPrice))
    if (next.maxPrice !== undefined) params.set('maxPrice', String(next.maxPrice))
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

  const hasPriceFilter = query.minPrice !== undefined || query.maxPrice !== undefined
  const activeFilterCount =
    (query.q ? 1 : 0) +
    (query.danhMucId !== undefined ? 1 : 0) +
    (query.loaiSp ? 1 : 0) +
    (hasPriceFilter ? 1 : 0)
  const hasFilters = activeFilterCount > 0

  const filteredProducts = useMemo(() => {
    if (!hasPriceFilter) return products
    return products.filter((product) => {
      const price = Number(product.giaBan)
      if (!Number.isFinite(price)) return true
      if (query.minPrice !== undefined && price < query.minPrice) return false
      if (query.maxPrice !== undefined && price > query.maxPrice) return false
      return true
    })
  }, [products, hasPriceFilter, query.minPrice, query.maxPrice])

  const rangeStart = pagination.total === 0 ? 0 : (query.page - 1) * query.pageSize + 1
  const rangeEnd = Math.min(query.page * query.pageSize, pagination.total)
  const rangeLabel =
    loading || error
      ? 'Đang tải sản phẩm...'
      : pagination.total === 0
        ? 'Không có sản phẩm'
        : hasPriceFilter
          ? `Hiển thị ${filteredProducts.length} sản phẩm (lọc giá trên trang này) trong ${pagination.total} sản phẩm`
          : `Hiển thị ${rangeStart}–${rangeEnd} trong ${pagination.total} sản phẩm`

  const outOfRange = !loading && !error && products.length === 0 && pagination.total > 0
  const emptyText = outOfRange
    ? 'Trang này không còn sản phẩm. Vui lòng quay lại trang đầu.'
    : hasFilters
      ? 'Không tìm thấy sản phẩm phù hợp với bộ lọc hiện tại.'
      : 'Chưa có sản phẩm để hiển thị.'
  const emptyAction = outOfRange ? (
    <Button onClick={() => updateQuery({ page: 1 }, { resetPage: false })}>Về trang đầu</Button>
  ) : hasFilters ? (
    <Button onClick={clearAll}>Xóa bộ lọc</Button>
  ) : undefined

  const currentSortValue = `${query.sort}:${query.order}`
  const sortSelectOptions = SORT_OPTIONS.map(({ value, label }) => ({ value, label }))
  const priceLabel = PRICE_RANGES.find((r) => r.min === query.minPrice && r.max === query.maxPrice)?.label

  const filterPanel = (
    <ProductFilterPanel
      categories={categories}
      categoriesLoading={categoriesLoading}
      categoriesError={categoriesError}
      onRetryCategories={() => setCategoriesReloadKey((value) => value + 1)}
      danhMucId={query.danhMucId}
      loaiSp={query.loaiSp}
      minPrice={query.minPrice}
      maxPrice={query.maxPrice}
      onCategoryChange={(id) => updateQuery({ danhMucId: id })}
      onLoaiChange={(loai) => updateQuery({ loaiSp: loai })}
      onPriceChange={(range) => updateQuery({ minPrice: range.minPrice, maxPrice: range.maxPrice })}
      onClearAll={clearAll}
      hasFilters={hasFilters}
    />
  )

  return (
    <div className="-mx-4 bg-[#f5f5f5] px-4 py-4 sm:-mx-6 sm:px-6">
      <div className="mx-auto max-w-7xl">
        <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1.5 text-xs uppercase tracking-wide text-slate-500">
          <Link to="/" className="transition hover:text-[#183bff]">
            TRANG CHỦ
          </Link>
          <span aria-hidden="true">&gt;</span>
          <Link
            to="/san-pham"
            className={`transition hover:text-[#183bff] ${currentCategory ? '' : 'font-semibold text-slate-700'}`}
          >
            SẢN PHẨM
          </Link>
          {currentCategory && (
            <>
              <span aria-hidden="true">&gt;</span>
              <span className="font-semibold text-slate-700">{currentCategory.tenDanhMuc}</span>
            </>
          )}
        </nav>

        <div className="flex flex-col gap-4 lg:flex-row">
          <aside className="hidden w-full shrink-0 lg:block lg:w-64">
            <div className="rounded-xl border border-slate-200/70 bg-white p-4 lg:sticky lg:top-32">
              {filterPanel}
            </div>
          </aside>

          <div className="min-w-0 flex-1">
            <div className="rounded-xl border border-slate-200/70 bg-white p-4 sm:p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
                <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                  <span className="text-sm text-slate-700">Sắp xếp theo :</span>
                  <Select
                    aria-label="Sắp xếp sản phẩm"
                    value={currentSortValue}
                    options={sortSelectOptions}
                    onChange={(value: string) => {
                      const option = SORT_OPTIONS.find((item) => item.value === value)
                      if (option) updateQuery({ sort: option.sort, order: option.order })
                    }}
                    className="!w-[170px]"
                    size="middle"
                  />
                  <Select<number>
                    aria-label="Số sản phẩm mỗi trang"
                    value={query.pageSize}
                    options={PAGE_SIZE_OPTIONS.map((size) => ({
                      value: size,
                      label: `${size} sản phẩm`,
                    }))}
                    onChange={(size) => updateQuery({ pageSize: size })}
                    className="!w-[130px]"
                    size="middle"
                  />
                </div>

                <p className="text-sm text-slate-500">{rangeLabel}</p>
              </div>

              <div className="mb-4 flex items-center gap-2 lg:hidden">
                <Button icon={<Icon name="menu" size={16} />} onClick={() => setFilterOpen(true)}>
                  Bộ lọc
                  {activeFilterCount > 0 && (
                    <span className="ml-1 rounded-full bg-[#183bff] px-1.5 text-xs font-semibold text-white">
                      {activeFilterCount}
                    </span>
                  )}
                </Button>
                {hasFilters && (
                  <button type="button" onClick={clearAll} className="ml-auto text-sm font-medium text-[#183bff] hover:underline">
                    Xóa bộ lọc
                  </button>
                )}
              </div>

              {hasFilters && (query.q || loaiLabel || priceLabel) && (
                <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  {query.q && <span className="rounded bg-slate-100 px-2 py-1">Từ khóa: {query.q}</span>}
                  {loaiLabel && <span className="rounded bg-slate-100 px-2 py-1">Loại: {loaiLabel}</span>}
                  {priceLabel && <span className="rounded bg-slate-100 px-2 py-1">Giá: {priceLabel}</span>}
                </div>
              )}

              <StoreProductGrid
                products={filteredProducts}
                loading={loading}
                error={error}
                onRetry={() => setReloadKey((value) => value + 1)}
                emptyText={emptyText}
                emptyAction={emptyAction}
                skeletonCount={Math.min(query.pageSize, 12)}
                gridClassName={LIST_GRID_CLASS}
              />

              {pagination.total > 0 && !error && !outOfRange && (
                <div className="mt-5 flex flex-col items-center justify-between gap-2 border-t border-slate-100 pt-4 sm:flex-row">
                  <p className="text-sm text-slate-500">
                    Trang {pagination.page} / {Math.max(pagination.totalPages, 1)}
                  </p>
                  <Pagination
                    current={query.page}
                    pageSize={query.pageSize}
                    total={pagination.total}
                    showSizeChanger={false}
                    showLessItems
                    responsive
                    onChange={(nextPage) => updateQuery({ page: nextPage }, { resetPage: false })}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <Drawer
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        placement="left"
        width={340}
        title="Bộ lọc sản phẩm"
        footer={
          <div className="flex items-center justify-between gap-2">
            <Button onClick={clearAll} disabled={!hasFilters}>
              Xóa bộ lọc
            </Button>
            <Button type="primary" onClick={() => setFilterOpen(false)}>
              Xem kết quả
            </Button>
          </div>
        }
      >
        {filterPanel}
      </Drawer>
    </div>
  )
}
