import { Alert, Button, Empty } from 'antd'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { HomeBanners } from '../components/HomeBanners'
import { Icon, type IconName } from '../components/Icon'
import { SanPhamImage } from '../components/SanPhamImage'
import { BookCard } from '../components/BookCard'
import { ThemVaoGio } from '../components/ThemVaoGio'
import { ApiError } from '../services/api'
import {
  catalogService,
  type DanhMucNode,
  type SanPhamPublicDto,
} from '../services/catalog.service'
import { formatMoneyWhole } from '../utils/money'

const CATEGORY_ICONS: IconName[] = ['bookOpen', 'layers', 'pen', 'package', 'gift', 'bookOpen']
const CATEGORY_TILE_STYLES = [
  { bg: 'bg-blue-500', ring: 'ring-blue-100' },
  { bg: 'bg-orange-500', ring: 'ring-orange-100' },
  { bg: 'bg-rose-500', ring: 'ring-rose-100' },
  { bg: 'bg-violet-500', ring: 'ring-violet-100' },
  { bg: 'bg-teal-500', ring: 'ring-teal-100' },
  { bg: 'bg-amber-500', ring: 'ring-amber-100' },
]

type TrendTab = { key: string; label: string; danhMucId?: number }

function errorMessage(caught: unknown, fallback: string): string {
  return caught instanceof ApiError ? caught.message : fallback
}

function CategorySkeleton() {
  return (
    <div className="flex flex-col items-center gap-3 px-2 py-2">
      <div className="h-12 w-12 animate-pulse motion-reduce:animate-none rounded-2xl bg-slate-100" />
      <div className="h-3 w-16 animate-pulse motion-reduce:animate-none rounded bg-slate-100" />
    </div>
  )
}

function getEndOfDay(now: Date): Date {
  const end = new Date(now)
  end.setHours(23, 59, 59, 999)
  return end
}

function useCountdown() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])
  return useMemo(() => {
    const end = getEndOfDay(now)
    const diff = Math.max(0, end.getTime() - now.getTime())
    const totalSeconds = Math.floor(diff / 1000)
    const hours = Math.floor(totalSeconds / 3600)
    const minutes = Math.floor((totalSeconds % 3600) / 60)
    const seconds = totalSeconds % 60
    const pad = (n: number) => String(n).padStart(2, '0')
    return { hours: pad(hours), minutes: pad(minutes), seconds: pad(seconds) }
  }, [now])
}

function FlashSaleCard({ product, index }: { product: SanPhamPublicDto; index: number }) {
  const label = product.conHang ? 'Đang mở bán' : 'Hết hàng'
  const fillWidth = product.conHang ? (index % 2 === 0 ? '72%' : '58%') : '100%'
  const barColor = product.conHang ? 'bg-[#ee4248]' : 'bg-slate-300'
  const trackColor = product.conHang ? 'bg-red-100' : 'bg-slate-100'
  return (
    <Link
      to={`/san-pham/${product.id}`}
      className="group flex h-full flex-col rounded-xl bg-white p-3 shadow-sm transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#183bff] focus-visible:ring-offset-2"
    >
      <div className="flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded-lg bg-white">
        <SanPhamImage src={product.hinhAnh} alt={product.tenSp} fit="contain" className="h-full w-full object-contain" />
      </div>
      <div className="mt-3 flex flex-1 flex-col">
        <p className="line-clamp-2 min-h-[2.5rem] text-[13.5px] leading-snug text-slate-800 transition-colors group-hover:text-[#183bff]">{product.tenSp}</p>
        <p className="mt-2 text-base font-bold text-[#dc2626]">{formatMoneyWhole(product.giaBan)}</p>
        <div className="mt-auto pt-2">
          <div className={`relative flex h-5 items-center justify-center overflow-hidden rounded-full ${trackColor}`}>
            <div className={`absolute inset-y-0 left-0 rounded-full ${barColor}`} style={{ width: fillWidth }} aria-hidden="true" />
            <span className={`relative z-10 px-2 text-[11px] font-semibold ${product.conHang ? 'text-white drop-shadow-sm' : 'text-slate-500'}`}>{label}</span>
          </div>
        </div>
      </div>
    </Link>
  )
}

function FlashSaleSkeleton() {
  return (
    <div className="flex h-full flex-col rounded-xl bg-white p-3 shadow-sm">
      <div className="aspect-[3/4] w-full animate-pulse motion-reduce:animate-none rounded-lg bg-slate-100" />
      <div className="mt-3 h-4 w-full animate-pulse motion-reduce:animate-none rounded bg-slate-100" />
      <div className="mt-2 h-4 w-2/3 animate-pulse motion-reduce:animate-none rounded bg-slate-100" />
      <div className="mt-3 h-5 w-24 animate-pulse motion-reduce:animate-none rounded bg-slate-100" />
      <div className="mt-auto pt-2"><div className="h-5 w-full animate-pulse motion-reduce:animate-none rounded-full bg-slate-100" /></div>
    </div>
  )
}

/**
 * Trang chủ storefront công khai. Mọi dữ liệu đến từ API công khai hiện có.
 */
export function HomePage() {
  const [categories, setCategories] = useState<DanhMucNode[]>([])
  const [categoriesLoading, setCategoriesLoading] = useState(true)
  const [categoriesError, setCategoriesError] = useState('')
  const [categoriesReloadKey, setCategoriesReloadKey] = useState(0)

  const [newBooks, setNewBooks] = useState<SanPhamPublicDto[]>([])
  const [newBooksLoading, setNewBooksLoading] = useState(true)
  const [newBooksError, setNewBooksError] = useState('')
  const [newBooksReloadKey, setNewBooksReloadKey] = useState(0)


  const [categoryImages, setCategoryImages] = useState<Record<number, string | null>>({})

  const [trendTab, setTrendTab] = useState<string>('new')
  const [trendBooks, setTrendBooks] = useState<SanPhamPublicDto[]>([])
  const [trendLoading, setTrendLoading] = useState(false)
  const [trendError, setTrendError] = useState('')
  const [trendReloadKey, setTrendReloadKey] = useState(0)

  const [bestTab, setBestTab] = useState<string>('all')
  const [bestProducts, setBestProducts] = useState<SanPhamPublicDto[]>([])
  const [bestLoading, setBestLoading] = useState(true)
  const [bestError, setBestError] = useState('')
  const [bestReloadKey, setBestReloadKey] = useState(0)
  const [bestSelectedIndex, setBestSelectedIndex] = useState(0)

  const countdown = useCountdown()

  useEffect(() => {
    let active = true
    setCategoriesLoading(true)
    setCategoriesError('')
    catalogService
      .danhMuc()
      .then((rows) => { if (active) setCategories(rows) })
      .catch((caught: unknown) => { if (active) setCategoriesError(errorMessage(caught, 'Không tải được danh mục sản phẩm')) })
      .finally(() => { if (active) setCategoriesLoading(false) })
    return () => { active = false }
  }, [categoriesReloadKey])

  useEffect(() => {
    let active = true
    setNewBooksLoading(true)
    setNewBooksError('')
    catalogService
      .danhSach({ page: 1, pageSize: 10, sort: 'ngayTao', order: 'desc' })
      .then((result) => { if (active) setNewBooks(result.data) })
      .catch((caught: unknown) => { if (active) setNewBooksError(errorMessage(caught, 'Không tải được sách mới')) })
      .finally(() => { if (active) setNewBooksLoading(false) })
    return () => { active = false }
  }, [newBooksReloadKey])

  // Representative image per category for "Danh mục sản phẩm" block
  useEffect(() => {
    if (categories.length === 0) return
    let active = true
    const targets = categories.slice(0, 10)
    Promise.allSettled(
      targets.map(async (category) => {
        const res = await catalogService.danhSach({ page: 1, pageSize: 1, danhMucId: category.id, sort: 'ngayTao', order: 'desc' })
        return { id: category.id, image: res.data[0]?.hinhAnh ?? null }
      }),
    ).then((results) => {
      if (!active) return
      const next: Record<number, string | null> = {}
      for (const r of results) {
        if (r.status === 'fulfilled') next[r.value.id] = r.value.image
      }
      setCategoryImages((prev) => ({ ...prev, ...next }))
    })
    return () => { active = false }
  }, [categories])

  const trendTabs = useMemo<TrendTab[]>(() => {
    const tabs: TrendTab[] = [{ key: 'new', label: 'Sách Mới Cập Nhật' }]
    const pickByKeyword = (keywords: string[]) =>
      categories.find((c) => keywords.some((k) => c.tenDanhMuc.toLowerCase().includes(k)))
    const picked = new Set<number>()
    const mappings: Array<{ label: string; keywords: string[] }> = [
      { label: 'Văn Học & Tiểu Thuyết', keywords: ['văn học', 'tiểu thuyết', 'sách'] },
      { label: 'Kỹ Năng & Tâm Lý', keywords: ['kỹ năng', 'tâm lý', 'học tập', 'đồ dùng'] },
      { label: 'Truyện Tranh', keywords: ['truyện', 'thiếu nhi', 'manga'] },
    ]
    for (const m of mappings) {
      const found = pickByKeyword(m.keywords)
      if (found && !picked.has(found.id)) {
        picked.add(found.id)
        tabs.push({ key: String(found.id), label: m.label, danhMucId: found.id })
      }
    }
    // fill remaining with real categories if needed
    for (const c of categories) {
      if (tabs.length >= 4) break
      if (picked.has(c.id)) continue
      picked.add(c.id)
      tabs.push({ key: String(c.id), label: c.tenDanhMuc, danhMucId: c.id })
    }
    return tabs.slice(0, 4)
  }, [categories])

  const bestTabs = useMemo(() => {
    const tabs: Array<{ key: string; label: string; danhMucId?: number }> = [{ key: 'all', label: 'Tất cả' }]
    for (const c of categories.slice(0, 4)) {
      tabs.push({ key: String(c.id), label: c.tenDanhMuc, danhMucId: c.id })
    }
    return tabs
  }, [categories])

  const activeBestTab = bestTabs.find((tab) => tab.key === bestTab) ?? bestTabs[0]

  useEffect(() => {
    if (!activeBestTab) return
    let active = true
    setBestLoading(true)
    setBestError('')
    catalogService
      .danhSach({ page: 1, pageSize: 5, danhMucId: activeBestTab.danhMucId, sort: 'ngayTao', order: 'desc' })
      .then((result) => {
        if (!active) return
        setBestProducts(result.data)
        setBestSelectedIndex(0)
      })
      .catch((caught: unknown) => {
        if (!active) return
        setBestProducts([])
        setBestError(errorMessage(caught, 'Không tải được danh sách sản phẩm nổi bật'))
      })
      .finally(() => { if (active) setBestLoading(false) })
    return () => { active = false }
  }, [activeBestTab?.key, activeBestTab?.danhMucId, bestReloadKey])

  const selectedBest = bestProducts[bestSelectedIndex] ?? bestProducts[0] ?? null

  const activeTrendTab = trendTabs.find((t) => t.key === trendTab) ?? trendTabs[0]

  useEffect(() => {
    if (!activeTrendTab) return
    if (activeTrendTab.key === 'new') {
      setTrendBooks(newBooks.slice(0, 10))
      setTrendLoading(newBooksLoading)
      setTrendError(newBooksError)
      return
    }
    if (activeTrendTab.danhMucId === undefined) return
    let active = true
    setTrendLoading(true)
    setTrendError('')
    catalogService
      .danhSach({ page: 1, pageSize: 10, danhMucId: activeTrendTab.danhMucId, sort: 'ngayTao', order: 'desc' })
      .then((result) => { if (active) setTrendBooks(result.data) })
      .catch((caught: unknown) => { if (active) setTrendError(errorMessage(caught, 'Không tải được sản phẩm theo danh mục')) })
      .finally(() => { if (active) setTrendLoading(false) })
    return () => { active = false }
  }, [activeTrendTab?.key, activeTrendTab?.danhMucId, newBooks, newBooksLoading, newBooksError, trendReloadKey])

  const quickCategories = (() => {
    const items: DanhMucNode[] = []
    for (const c of categories) {
      if (items.length >= 8) break
      items.push(c)
    }
    for (const c of categories) {
      for (const child of c.con ?? []) {
        if (items.length >= 8) break
        if (!items.some((x) => x.id === child.id)) items.push(child)
      }
      if (items.length >= 8) break
    }
    return items.slice(0, 8)
  })()
  const quickColsClass =
    quickCategories.length <= 4 ? 'lg:grid-cols-4'
    : quickCategories.length === 5 ? 'lg:grid-cols-5'
    : quickCategories.length === 6 ? 'lg:grid-cols-6'
    : quickCategories.length === 7 ? 'lg:grid-cols-7'
    : 'lg:grid-cols-8'
  const flashSaleProducts = newBooks.slice(0, 5)
  const displayCategories = categories.slice(0, 10)

  return (
    <div className="-mx-4 bg-[#f5f5f5] px-4 pb-6 sm:-mx-6 sm:px-6">
      <div className="mx-auto max-w-7xl space-y-6 pt-4">
        <HomeBanners categories={categories} />

        {/* Danh mục nhanh kiểu Fahasa */}
        <section>
          <div className="rounded-2xl border border-slate-200/70 bg-white px-4 py-3.5 shadow-sm">
            {categoriesLoading ? (
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-4 lg:grid-cols-8">
                {Array.from({ length: 8 }).map((_, index) => <CategorySkeleton key={`category-skeleton-${index}`} />)}
              </div>
            ) : categoriesError ? (
              <Alert type="error" showIcon message={categoriesError} action={<Button size="small" onClick={() => setCategoriesReloadKey((v) => v + 1)}>Thử lại</Button>} />
            ) : categories.length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có danh mục nào." />
            ) : (
              <div className={`grid grid-cols-4 gap-2 sm:grid-cols-4 ${quickColsClass}`}>
                {quickCategories.map((category, index) => {
                  const style = CATEGORY_TILE_STYLES[index % CATEGORY_TILE_STYLES.length]
                  return (
                    <Link key={category.id} to={`/san-pham?danhMucId=${category.id}`} className="group flex flex-col items-center rounded-xl px-2 py-2 text-center transition hover:bg-slate-50">
                      <span className={`grid h-12 w-12 place-items-center rounded-2xl text-white shadow-sm ring-4 ${style.bg} ${style.ring} transition-transform duration-200 group-hover:scale-[1.03]`}>
                        <Icon name={CATEGORY_ICONS[index % CATEGORY_ICONS.length]} size={22} />
                      </span>
                      <span className="mt-2.5 line-clamp-2 min-h-[2.1rem] text-xs font-medium leading-snug text-slate-700 group-hover:text-[#183bff] sm:text-sm">{category.tenDanhMuc}</span>
                    </Link>
                  )
                })}
              </div>
            )}
          </div>
        </section>

        {/* FLASH SALE */}
        <section className="relative left-1/2 w-[100dvw] -translate-x-1/2 overflow-x-clip bg-gradient-to-r from-[#ee4248] via-[#ff5858] to-[#ee4248] py-6">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 shadow-sm">
              <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                <div className="flex items-center gap-1">
                  <span className="text-2xl font-extrabold italic tracking-wide text-[#ff4d2d] sm:text-[28px]">FLASH</span>
                  <span className="relative inline-flex items-center text-2xl font-extrabold italic tracking-wide text-[#ff4d2d] sm:text-[28px]">
                    <span className="relative">
                      S
                      <svg viewBox="0 0 24 24" className="absolute -right-2 -top-1 h-4 w-4 text-amber-400 sm:h-5 sm:w-5" fill="currentColor" aria-hidden="true">
                        <path d="M13 2 4 14h7l-1 8 10-12h-7z" />
                      </svg>
                    </span>
                    <span className="ml-1">ALE</span>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-slate-600">Kết thúc trong</span>
                  <div className="flex items-center gap-1.5" aria-label={`Kết thúc trong ${countdown.hours} giờ ${countdown.minutes} phút ${countdown.seconds} giây`}>
                    <span className="min-w-[2rem] rounded-md bg-slate-900 px-2 py-1 text-center text-sm font-bold text-white">{countdown.hours}</span>
                    <span className="text-sm font-bold text-slate-700">:</span>
                    <span className="min-w-[2rem] rounded-md bg-slate-900 px-2 py-1 text-center text-sm font-bold text-white">{countdown.minutes}</span>
                    <span className="text-sm font-bold text-slate-700">:</span>
                    <span className="min-w-[2rem] rounded-md bg-slate-900 px-2 py-1 text-center text-sm font-bold text-white">{countdown.seconds}</span>
                  </div>
                </div>
              </div>
              <Link to="/san-pham" className="inline-flex items-center gap-1 text-sm font-semibold text-[#183bff] transition hover:text-primary-hover">
                Xem tất cả
                <Icon name="chevron" size={14} />
              </Link>
            </div>

            {newBooksError && !newBooksLoading ? (
              <div className="rounded-xl bg-white p-4">
                <Alert type="error" showIcon message={newBooksError} action={<Button size="small" onClick={() => setNewBooksReloadKey((v) => v + 1)}>Thử lại</Button>} />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {newBooksLoading
                  ? Array.from({ length: 5 }).map((_, index) => <FlashSaleSkeleton key={`flash-skeleton-${index}`} />)
                  : flashSaleProducts.length > 0
                    ? flashSaleProducts.map((product, index) => <FlashSaleCard key={product.id} product={product} index={index} />)
                    : <div className="col-span-full rounded-xl bg-white p-6 text-center text-sm text-slate-500">Chưa có sản phẩm để hiển thị.</div>}
              </div>
            )}
          </div>
        </section>

        {/* Block 1: Danh mục sản phẩm */}
        <section className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex items-center gap-2.5 border-b border-slate-100 pb-3.5">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-red-50 text-[#ee4248]">
              <Icon name="grid" size={18} />
            </span>
            <h2 className="text-base font-bold text-slate-800 sm:text-lg">Danh mục sản phẩm</h2>
          </div>

          {categoriesLoading ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="flex flex-col items-center gap-2">
                  <div className="h-24 w-20 animate-pulse motion-reduce:animate-none rounded-lg bg-slate-100" />
                  <div className="h-3 w-16 animate-pulse motion-reduce:animate-none rounded bg-slate-100" />
                </div>
              ))}
            </div>
          ) : categoriesError ? (
            <Alert type="error" showIcon message={categoriesError} action={<Button size="small" onClick={() => setCategoriesReloadKey((v) => v + 1)}>Thử lại</Button>} />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
              {displayCategories.map((category, index) => {
                const image = categoryImages[category.id]
                return (
                  <Link key={category.id} to={`/san-pham?danhMucId=${category.id}`} className="group flex flex-col items-center rounded-xl px-1 py-2 text-center transition hover:bg-slate-50">
                    <div className="flex h-24 w-20 items-center justify-center overflow-hidden rounded-lg bg-slate-50 p-1.5">
                      {image ? (
                        <img src={image} alt={category.tenDanhMuc} className="h-full w-full object-contain" loading="lazy" />
                      ) : (
                        <span className="grid h-10 w-10 place-items-center rounded-xl bg-white text-[#183bff] shadow-sm">
                          <Icon name={CATEGORY_ICONS[index % CATEGORY_ICONS.length]} size={20} />
                        </span>
                      )}
                    </div>
                    <span className="mt-2 line-clamp-2 min-h-[2rem] text-xs leading-snug text-slate-700 group-hover:text-[#183bff] sm:text-[13px]">{category.tenDanhMuc}</span>
                  </Link>
                )
              })}
            </div>
          )}
        </section>

        {/* Block 2: Xu Hướng Mua Sắm */}
        <section className="overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-sm">
          <div className="flex items-center gap-2.5 bg-[#fde8ea] px-4 py-3 sm:px-5">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#ee4248] text-white">
              <Icon name="chart" size={16} />
            </span>
            <h2 className="text-base font-bold text-slate-800 sm:text-lg">Xu Hướng Mua Sắm</h2>
          </div>

          <div className="flex items-center gap-6 overflow-x-auto border-b border-slate-100 px-4 pt-2 sm:px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {trendTabs.map((tab) => {
              const active = activeTrendTab?.key === tab.key
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setTrendTab(tab.key)}
                  className={`shrink-0 border-b-2 pb-2.5 text-sm transition-colors ${
                    active
                      ? 'border-[#dc2626] font-semibold text-[#dc2626]'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>

          <div className="p-4 sm:p-5">
            {trendError ? (
              <Alert type="error" showIcon message={trendError} action={<Button size="small" onClick={() => setTrendReloadKey((v) => v + 1)}>Thử lại</Button>} />
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
                  {trendLoading
                    ? Array.from({ length: 10 }).map((_, i) => (
                        <div key={i} className="overflow-hidden rounded-lg bg-white">
                          <div className="aspect-[3/4] animate-pulse motion-reduce:animate-none rounded-lg bg-slate-100" />
                          <div className="mt-3 h-4 w-full animate-pulse motion-reduce:animate-none rounded bg-slate-100" />
                          <div className="mt-2 h-4 w-2/3 animate-pulse motion-reduce:animate-none rounded bg-slate-100" />
                          <div className="mt-3 h-5 w-20 animate-pulse motion-reduce:animate-none rounded bg-slate-100" />
                        </div>
                      ))
                    : trendBooks.length > 0
                      ? trendBooks.map((product) => <BookCard key={product.id} product={product} />)
                      : <div className="col-span-full py-10 text-center text-sm text-slate-500">Chưa có sản phẩm trong nhóm này.</div>}
                </div>

                <div className="mt-5 flex justify-center">
                  <Link
                    to={activeTrendTab?.danhMucId ? `/san-pham?danhMucId=${activeTrendTab.danhMucId}` : '/san-pham'}
                    className="inline-flex items-center justify-center rounded-lg border-2 border-[#183bff] px-10 py-2 text-sm font-semibold text-[#183bff] transition-colors hover:bg-[#183bff] hover:text-white"
                  >
                    Xem Thêm
                  </Link>
                </div>
              </>
            )}
          </div>
        </section>

        {/* Block 3: Best Sellers */}
        <section className="overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-sm">
          <div className="flex items-center gap-2.5 border-b border-slate-100 px-4 py-3.5 sm:px-5">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-orange-50 text-[#ee4248]">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
                <path d="M13.5.67s.74 2.65.74 4.8c0 2.06-1.35 3.73-3.41 3.73-2.07 0-3.63-1.67-3.63-3.73l.03-.36C5.21 7.51 4 10.62 4 14c0 4.42 3.58 8 8 8s8-3.58 8-8C20 8.61 17.41 3.8 13.5.67zM11.71 19c-1.78 0-3.22-1.4-3.22-3.14 0-1.62 1.05-2.76 2.81-3.12 1.77-.36 3.6-1.21 4.62-2.58.39 1.29.59 2.65.59 4.04 0 2.65-2.15 4.8-4.8 4.8z"/>
              </svg>
            </span>
            <h2 className="text-base font-bold text-slate-800 sm:text-lg">Best Sellers</h2>
          </div>

          <div className="flex items-center gap-6 overflow-x-auto border-b border-slate-100 px-4 pt-2 sm:px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {bestTabs.map((tab) => {
              const active = activeBestTab?.key === tab.key
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => { setBestTab(tab.key); setBestSelectedIndex(0) }}
                  className={`shrink-0 border-b-2 pb-2.5 text-sm transition-colors ${
                    active ? 'border-[#dc2626] font-semibold text-[#dc2626]' : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>

          {bestError ? (
            <div className="p-4 sm:p-5">
              <Alert type="error" showIcon message={bestError} action={<Button size="small" onClick={() => setBestReloadKey((v) => v + 1)}>Thử lại</Button>} />
            </div>
          ) : bestLoading ? (
            <div className="grid grid-cols-1 lg:grid-cols-12">
              <div className="divide-y divide-slate-100 border-b border-slate-100 lg:col-span-5 lg:border-b-0 lg:border-r">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-3 px-4 py-3">
                    <div className="h-4 w-4 animate-pulse motion-reduce:animate-none rounded bg-slate-100" />
                    <div className="h-16 w-12 animate-pulse motion-reduce:animate-none rounded bg-slate-100" />
                    <div className="flex-1 space-y-2">
                      <div className="h-4 w-full animate-pulse motion-reduce:animate-none rounded bg-slate-100" />
                      <div className="h-3 w-20 animate-pulse motion-reduce:animate-none rounded bg-slate-100" />
                    </div>
                  </div>
                ))}
              </div>
              <div className="p-6 lg:col-span-7">
                <div className="h-56 w-40 animate-pulse motion-reduce:animate-none rounded-xl bg-slate-100" />
              </div>
            </div>
          ) : bestProducts.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">Chưa có sản phẩm trong danh mục này.</div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12">
              <div className="divide-y divide-slate-100 border-b border-slate-100 lg:col-span-5 lg:border-b-0 lg:border-r">
                {bestProducts.map((product, index) => {
                  const active = index === bestSelectedIndex
                  return (
                    <button
                      key={product.id}
                      type="button"
                      onMouseEnter={() => setBestSelectedIndex(index)}
                      onClick={() => setBestSelectedIndex(index)}
                      className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors ${
                        active ? 'bg-slate-50/90 border-l-4 border-l-[#183bff] pl-3' : 'border-l-4 border-l-transparent hover:bg-slate-50/70'
                      }`}
                    >
                      <span className={`mt-1 w-5 shrink-0 text-center text-sm font-bold ${index < 3 ? 'text-[#dc2626]' : 'text-slate-500'}`}>
                        {index + 1}
                      </span>
                      <div className="h-16 w-12 shrink-0 overflow-hidden rounded bg-slate-50 p-1">
                        <SanPhamImage src={product.hinhAnh} alt={product.tenSp} fit="contain" className="h-full w-full object-contain" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="mb-1 inline-flex rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#dc2626]">Top {index + 1}</span>
                        <p className="line-clamp-2 text-[13.5px] font-medium leading-snug text-slate-800">{product.tenSp}</p>
                        <p className="mt-1 text-xs font-bold text-[#dc2626]">{formatMoneyWhole(product.giaBan)}</p>
                      </div>
                    </button>
                  )
                })}
              </div>

              <div className="flex flex-col justify-between p-5 sm:p-6 lg:col-span-7">
                {selectedBest && (
                  <>
                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-[208px_1fr]">
                      <Link to={`/san-pham/${selectedBest.id}`} className="mx-auto flex aspect-[3/4] w-44 items-center justify-center rounded-xl border border-slate-200/80 bg-white p-3 shadow-sm sm:mx-0 sm:w-52">
                        <SanPhamImage src={selectedBest.hinhAnh} alt={selectedBest.tenSp} fit="contain" className="h-full w-full object-contain" />
                      </Link>
                      <div className="min-w-0">
                        <Link to={`/san-pham/${selectedBest.id}`} className="block">
                          <h3 className="text-lg font-bold leading-snug text-slate-900 hover:text-[#183bff] sm:text-xl">{selectedBest.tenSp}</h3>
                        </Link>
                        <div className="mt-3 space-y-1.5 text-sm text-slate-600">
                          {selectedBest.tacGia && <p><span className="text-slate-500">Tác giả:</span> <span className="font-medium text-slate-800">{selectedBest.tacGia}</span></p>}
                          {(selectedBest.nhaXuatBan || selectedBest.danhMuc?.tenDanhMuc) && (
                            <p><span className="text-slate-500">Nhà xuất bản / Danh mục:</span> <span className="font-medium text-slate-800">{selectedBest.nhaXuatBan || selectedBest.danhMuc?.tenDanhMuc}</span></p>
                          )}
                          <p>
                            <span className="text-slate-500">Tình trạng:</span>{' '}
                            <span className={`font-medium ${selectedBest.conHang ? 'text-emerald-600' : 'text-red-600'}`}>
                              {selectedBest.conHang ? 'Còn hàng' : 'Hết hàng'}
                            </span>
                          </p>
                        </div>
                        <p className="my-3 text-2xl font-bold text-[#dc2626]">{formatMoneyWhole(selectedBest.giaBan)}</p>
                        <ThemVaoGio
                          sanPhamId={selectedBest.id}
                          disabled={!selectedBest.conHang}
                          size="large"
                          className="!bg-[#dc2626] hover:!bg-[#b91c1c] !border-[#dc2626] hover:!border-[#b91c1c] !font-semibold !rounded-lg !px-6"
                        />
                      </div>
                    </div>

                    {selectedBest.moTa && (
                      <div className="mt-6 border-t border-slate-100 pt-4">
                        <h4 className="mb-2 text-sm font-bold text-slate-800">Mô tả sản phẩm</h4>
                        <p className="line-clamp-4 text-sm leading-relaxed text-slate-600 whitespace-pre-line">{selectedBest.moTa}</p>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          <div className="flex justify-center border-t border-slate-100 py-4">
            <Link
              to={activeBestTab?.danhMucId ? `/san-pham?danhMucId=${activeBestTab.danhMucId}` : '/san-pham'}
              className="inline-flex items-center justify-center rounded-lg border-2 border-[#183bff] px-10 py-2 text-sm font-semibold text-[#183bff] transition-colors hover:bg-[#183bff] hover:text-white"
            >
              Xem Thêm
            </Link>
          </div>
        </section>
      </div>
    </div>
  )
}
