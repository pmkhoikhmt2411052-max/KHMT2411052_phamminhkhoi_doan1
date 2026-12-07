import { Alert, Button, Card, Empty } from 'antd'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { BookHeroArt } from '../components/BookHeroArt'
import { Icon, type IconName } from '../components/Icon'
import { StoreProductGrid } from '../components/StoreProductGrid'
import { ApiError } from '../services/api'
import {
  catalogService,
  type DanhMucNode,
  type SanPhamPublicDto,
} from '../services/catalog.service'

const CATEGORY_ICONS: IconName[] = ['bookOpen', 'layers', 'pen', 'package', 'gift']

const FEATURES: Array<{ icon: IconName; label: string }> = [
  { icon: 'package', label: 'Đặt trước khi hết hàng' },
  { icon: 'lock', label: 'Thanh toán VNPay' },
  { icon: 'gift', label: 'Tích điểm thành viên' },
]

function errorMessage(caught: unknown, fallback: string): string {
  return caught instanceof ApiError ? caught.message : fallback
}

function SectionHeading({
  title,
  subtitle,
  action,
}: {
  title: string
  subtitle?: string
  action?: ReactNode
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-xl font-bold text-ink sm:text-2xl">{title}</h2>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

function SectionLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="inline-flex items-center gap-1 text-sm font-semibold text-primary transition hover:text-primary-hover"
    >
      {children}
      <Icon name="chevron" size={14} />
    </Link>
  )
}

function CategorySkeleton() {
  return (
    <Card className="!border-line" styles={{ body: { padding: 16 } }}>
      <div className="h-10 w-10 animate-pulse rounded-lg bg-surface" />
      <div className="mt-4 h-4 w-2/3 animate-pulse rounded bg-surface" />
      <div className="mt-2 h-3 w-1/2 animate-pulse rounded bg-surface" />
    </Card>
  )
}

/**
 * Trang chủ storefront công khai. Mọi dữ liệu đến từ API công khai hiện có:
 * danh mục và sản phẩm đang bán — không số bán, không đánh giá, không giá giảm.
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

  const [activeCategoryId, setActiveCategoryId] = useState<number | null>(null)
  const [categoryBooks, setCategoryBooks] = useState<SanPhamPublicDto[]>([])
  const [categoryBooksLoading, setCategoryBooksLoading] = useState(false)
  const [categoryBooksError, setCategoryBooksError] = useState('')
  const [categoryBooksReloadKey, setCategoryBooksReloadKey] = useState(0)

  const [featured, setFeatured] = useState<SanPhamPublicDto[]>([])
  const [featuredLoading, setFeaturedLoading] = useState(true)
  const [featuredError, setFeaturedError] = useState('')
  const [featuredReloadKey, setFeaturedReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    setCategoriesLoading(true)
    setCategoriesError('')
    catalogService
      .danhMuc()
      .then((rows) => {
        if (!active) return
        setCategories(rows)
        setActiveCategoryId((current) => current ?? rows[0]?.id ?? null)
      })
      .catch((caught: unknown) => {
        if (active) setCategoriesError(errorMessage(caught, 'Không tải được danh mục sản phẩm'))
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
    setNewBooksLoading(true)
    setNewBooksError('')
    catalogService
      .danhSach({ page: 1, pageSize: 8, sort: 'ngayTao', order: 'desc' })
      .then((result) => {
        if (active) setNewBooks(result.data)
      })
      .catch((caught: unknown) => {
        if (active) setNewBooksError(errorMessage(caught, 'Không tải được sách mới'))
      })
      .finally(() => {
        if (active) setNewBooksLoading(false)
      })
    return () => {
      active = false
    }
  }, [newBooksReloadKey])

  useEffect(() => {
    if (activeCategoryId === null) return
    let active = true
    setCategoryBooksLoading(true)
    setCategoryBooksError('')
    catalogService
      .danhSach({ page: 1, pageSize: 8, danhMucId: activeCategoryId, sort: 'ngayTao', order: 'desc' })
      .then((result) => {
        if (active) setCategoryBooks(result.data)
      })
      .catch((caught: unknown) => {
        if (active) setCategoryBooksError(errorMessage(caught, 'Không tải được sách theo danh mục'))
      })
      .finally(() => {
        if (active) setCategoryBooksLoading(false)
      })
    return () => {
      active = false
    }
  }, [activeCategoryId, categoryBooksReloadKey])

  useEffect(() => {
    if (categories.length === 0) {
      setFeaturedLoading(false)
      return
    }
    let active = true
    setFeaturedLoading(true)
    setFeaturedError('')

    // Mỗi danh mục chính lấy một đầu sách mới nhất: dữ liệu thật, không xếp hạng giả.
    const parents = categories.slice(0, 4)
    Promise.allSettled(
      parents.map((category) =>
        catalogService.danhSach({
          page: 1,
          pageSize: 1,
          danhMucId: category.id,
          sort: 'ngayTao',
          order: 'desc',
        }),
      ),
    )
      .then((results) => {
        if (!active) return
        const items: SanPhamPublicDto[] = []
        for (const result of results) {
          if (result.status === 'fulfilled' && result.value.data[0]) items.push(result.value.data[0])
        }
        const failed = results.filter((result) => result.status === 'rejected').length
        if (items.length === 0 && failed > 0) {
          setFeatured([])
          setFeaturedError('Không tải được sản phẩm nổi bật')
          return
        }
        setFeatured(items)
      })
      .finally(() => {
        if (active) setFeaturedLoading(false)
      })

    return () => {
      active = false
    }
  }, [categories, featuredReloadKey])

  const activeCategory = categories.find((category) => category.id === activeCategoryId) ?? null
  const showCategorySections = !categoriesLoading && !categoriesError && categories.length > 0

  return (
    <div className="space-y-10 pb-2">
      {/* Hero thương hiệu — nội dung tĩnh, CTA trỏ tới dữ liệu thật. */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary via-primary to-primary-hover px-6 py-10 text-white shadow-xl sm:px-10 lg:px-14 lg:py-14">
        <div className="pointer-events-none absolute -left-20 -top-24 h-64 w-64 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-24 right-1/3 h-56 w-56 rounded-full bg-white/10 blur-2xl" />

        <div className="relative z-10 max-w-2xl">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-white">
            <Icon name="bookOpen" size={14} />
            Nhà sách trực tuyến BookMark
          </span>
          <h1 className="mt-4 text-3xl font-bold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
            Tri thức thắp sáng tương lai
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-white/85 sm:text-base">
            Khám phá sách, truyện tranh và đồ dùng học tập tại BookMark. Đặt sách trực tuyến,
            đặt trước khi hết hàng và theo dõi đơn hàng dễ dàng.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link to="/san-pham">
              <Button
                size="large"
                icon={<Icon name="book" size={17} />}
                className="!border-white !bg-white !font-semibold !text-primary hover:!border-surface hover:!bg-surface hover:!text-primary"
              >
                Khám phá sách
              </Button>
            </Link>
            <a href="#sach-moi">
              <Button
                size="large"
                className="!border-white/60 !bg-transparent !text-white hover:!border-white hover:!bg-white/15 hover:!text-white"
              >
                Sách mới về
              </Button>
            </a>
          </div>

          <div className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-xs text-white/80 sm:text-sm">
            {FEATURES.map((feature) => (
              <span key={feature.label} className="inline-flex items-center gap-2">
                <Icon name={feature.icon} size={15} className="text-white" />
                {feature.label}
              </span>
            ))}
          </div>
        </div>

        <div className="pointer-events-none absolute right-8 top-1/2 hidden w-[40%] max-w-md -translate-y-1/2 lg:block">
          <div className="rounded-3xl bg-white/95 p-5 shadow-2xl ring-1 ring-white/60">
            <BookHeroArt />
            <p className="mt-1 text-center text-xs font-semibold text-primary">Sách hay mỗi ngày</p>
          </div>
        </div>
      </section>

      {/* Danh mục nổi bật */}
      <section>
        <SectionHeading
          title="Danh mục nổi bật"
          subtitle="Chọn nhóm sách và sản phẩm bạn đang tìm"
          action={<SectionLink to="/san-pham">Xem tất cả sản phẩm</SectionLink>}
        />

        {categoriesLoading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, index) => (
              <CategorySkeleton key={`category-skeleton-${index}`} />
            ))}
          </div>
        ) : categoriesError ? (
          <Alert
            type="error"
            showIcon
            message={categoriesError}
            action={
              <Button size="small" onClick={() => setCategoriesReloadKey((value) => value + 1)}>
                Thử lại
              </Button>
            }
          />
        ) : categories.length === 0 ? (
          <Card className="!border-line">
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có danh mục nào." />
          </Card>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {categories.map((category, index) => (
              <Link
                key={category.id}
                to={`/san-pham?danhMucId=${category.id}`}
                className="group rounded-xl border border-line bg-white p-4 transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
              >
                <span className="grid h-10 w-10 place-items-center rounded-lg bg-surface text-primary transition group-hover:bg-primary group-hover:text-white">
                  <Icon name={CATEGORY_ICONS[index % CATEGORY_ICONS.length]} size={20} />
                </span>
                <span className="mt-3 block truncate text-sm font-semibold text-ink group-hover:text-primary">
                  {category.tenDanhMuc}
                </span>
                <span className="mt-1 block truncate text-xs text-muted">
                  {category.con.length > 0 ? `${category.con.length} danh mục con` : category.moTa ?? 'Khám phá ngay'}
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Sách mới */}
      <section id="sach-moi" className="scroll-mt-36">
        <SectionHeading
          title="Sách mới"
          subtitle="Những đầu sách vừa được cập nhật tại BookMark"
          action={<SectionLink to="/san-pham">Xem tất cả</SectionLink>}
        />
        <StoreProductGrid
          products={newBooks}
          loading={newBooksLoading}
          error={newBooksError}
          onRetry={() => setNewBooksReloadKey((value) => value + 1)}
          emptyText="Chưa có sách mới trong thời gian này."
          skeletonCount={8}
        />
      </section>

      {/* Sách theo danh mục */}
      {showCategorySections && (
        <section>
          <SectionHeading
            title="Sách theo danh mục"
            subtitle="Khám phá từng nhóm sách và sản phẩm học tập"
            action={
              <SectionLink
                to={activeCategory ? `/san-pham?danhMucId=${activeCategory.id}` : '/san-pham'}
              >
                Xem danh mục
              </SectionLink>
            }
          />

          <div className="mb-4 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {categories.map((category) => (
              <button
                key={`tab-${category.id}`}
                type="button"
                onClick={() => setActiveCategoryId(category.id)}
                className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium transition ${
                  activeCategoryId === category.id
                    ? 'bg-primary text-white shadow-sm'
                    : 'border border-line bg-white text-muted hover:border-primary/40 hover:text-primary'
                }`}
              >
                {category.tenDanhMuc}
              </button>
            ))}
          </div>

          <StoreProductGrid
            products={categoryBooks}
            loading={categoryBooksLoading}
            error={categoryBooksError}
            onRetry={() => setCategoryBooksReloadKey((value) => value + 1)}
            emptyText={
              activeCategory
                ? `Danh mục ${activeCategory.tenDanhMuc} chưa có sản phẩm đang bán.`
                : 'Danh mục này chưa có sản phẩm.'
            }
            skeletonCount={8}
          />
        </section>
      )}

      {/* Sản phẩm nổi bật — một đầu sách thật từ mỗi danh mục chính */}
      {showCategorySections && (
        <section>
          <SectionHeading
            title="Sản phẩm nổi bật"
            subtitle="Gợi ý nổi bật từ các danh mục tại BookMark"
          />
          <StoreProductGrid
            products={featured}
            loading={featuredLoading}
            error={featuredError}
            onRetry={() => setFeaturedReloadKey((value) => value + 1)}
            emptyText="Chưa có sản phẩm nổi bật để hiển thị."
            skeletonCount={4}
          />
        </section>
      )}
    </div>
  )
}
