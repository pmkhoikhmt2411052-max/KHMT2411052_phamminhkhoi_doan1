import {
  Alert,
  Button,
  Card,
  Descriptions,
  Empty,
  InputNumber,
  Tabs,
  Tag,
  Tooltip,
} from 'antd'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { DatTruocButton } from '../components/DatTruocButton'
import { Icon } from '../components/Icon'
import { SanPhamImage } from '../components/SanPhamImage'
import { StoreProductGrid } from '../components/StoreProductGrid'
import { ThemVaoGio } from '../components/ThemVaoGio'
import { useAuth } from '../routes/AuthContext'
import { ApiError } from '../services/api'
import {
  catalogService,
  tenLoaiSanPham,
  type SanPhamChiTietDto,
  type SanPhamListResponse,
  type SanPhamPublicDto,
} from '../services/catalog.service'
import { formatMoneyWhole } from '../utils/money'

const MAX_QUANTITY = 9999
/** Lấy dư 1 phần tử để sau khi loại sản phẩm hiện tại vẫn còn tối đa 8 gợi ý. */
const RELATED_PAGE_SIZE = 9
const RELATED_LIMIT = 8
const DESCRIPTION_CLAMP_LENGTH = 260

const TYPE_TAG_STYLE = {
  background: '#EAF0FF',
  color: '#183BFF',
  borderColor: '#D9E4FF',
} as const

const RELATED_GRID_CLASS = 'grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4'

type DetailRequest = { key: string; promise: Promise<SanPhamChiTietDto> }
type RelatedRequest = { key: string; promise: Promise<SanPhamListResponse> }

/** Skeleton giữ đúng bố cục hai cột để trang không nhảy khi dữ liệu về. */
function DetailSkeleton() {
  return (
    <div className="space-y-6">
      <div className="h-4 w-64 max-w-full animate-pulse rounded bg-surface" />

      <Card className="!border-line" styles={{ body: { padding: 0 } }}>
        <div className="grid gap-5 p-4 sm:gap-6 sm:p-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] lg:gap-10 xl:grid-cols-[420px_1fr]">
          <div className="mx-auto w-full max-w-[280px] sm:max-w-[320px] lg:mx-0 lg:max-w-none">
            <div className="aspect-[2/3] w-full animate-pulse rounded-xl bg-surface" />
            <div className="mx-auto mt-3 h-3 w-2/3 animate-pulse rounded bg-surface" />
          </div>

          <div className="min-w-0 space-y-4">
            <div className="h-3 w-40 animate-pulse rounded bg-surface" />
            <div className="h-8 w-11/12 animate-pulse rounded bg-surface" />
            <div className="h-8 w-2/3 animate-pulse rounded bg-surface" />
            <div className="h-4 w-1/2 animate-pulse rounded bg-surface" />
            <div className="h-24 w-full animate-pulse rounded-xl bg-surface" />
            <div className="h-11 w-full animate-pulse rounded-lg bg-surface" />
            <div className="flex gap-3">
              <div className="h-11 w-28 animate-pulse rounded-lg bg-surface" />
              <div className="h-11 w-40 animate-pulse rounded-lg bg-surface" />
            </div>
          </div>
        </div>
      </Card>

      <Card className="!border-line" styles={{ body: { padding: 16 } }}>
        <div className="h-5 w-44 animate-pulse rounded bg-surface" />
        <div className="mt-5 space-y-2">
          <div className="h-4 w-full animate-pulse rounded bg-surface" />
          <div className="h-4 w-5/6 animate-pulse rounded bg-surface" />
          <div className="h-4 w-2/3 animate-pulse rounded bg-surface" />
        </div>
      </Card>
    </div>
  )
}

function NotFoundState() {
  return (
    <Card className="!border-line">
      <Empty description="Không tìm thấy sản phẩm hoặc sản phẩm đã ngừng bán.">
        <Link to="/san-pham">
          <Button type="primary">Về danh sách sản phẩm</Button>
        </Link>
      </Empty>
    </Card>
  )
}

/**
 * UC11 — chi tiết sản phẩm công khai.
 * Chỉ hiển thị dữ liệu DTO công khai: không tồn kho chính xác, không giá gốc/giảm giá,
 * không đánh giá hay số bán. Combo/bộ truyện dùng đúng mảng `thanhPhan` của API.
 */
export function SanPhamChiTietPage() {
  const { id } = useParams<{ id: string }>()
  const { role } = useAuth()

  const [product, setProduct] = useState<SanPhamChiTietDto | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const [quantity, setQuantity] = useState(1)
  const [descriptionExpanded, setDescriptionExpanded] = useState(false)

  const [relatedProducts, setRelatedProducts] = useState<SanPhamPublicDto[]>([])
  const [relatedLoading, setRelatedLoading] = useState(false)

  const detailRequestRef = useRef<DetailRequest | null>(null)
  const relatedRequestRef = useRef<RelatedRequest | null>(null)
  const [ctaHidden, setCtaHidden] = useState(false)

  const canPurchase = !role || role === 'KHACH_HANG'
  const hasLongDescription = (product?.moTa?.length ?? 0) > DESCRIPTION_CLAMP_LENGTH

  // Đổi sản phẩm thì đưa trang về đầu và đặt lại lựa chọn số lượng.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
    setQuantity(1)
    setDescriptionExpanded(false)
    setCtaHidden(false)
  }, [id])

  useEffect(() => {
    if (!id) {
      setNotFound(true)
      setLoading(false)
      return
    }

    let active = true
    setLoading(true)
    setError('')
    setNotFound(false)
    setProduct(null)
    setRelatedProducts([])
    setRelatedLoading(true)

    // Cache theo khóa để StrictMode không phát sinh request trùng, nhưng vẫn
    // dùng lại được promise đang bay khi effect mount lại.
    const key = `${id}:${reloadKey}`
    let request = detailRequestRef.current
    if (!request || request.key !== key) {
      request = { key, promise: catalogService.chiTiet(id) }
      detailRequestRef.current = request
    }

    request.promise
      .then((result) => {
        if (!active) return
        setProduct(result)
      })
      .catch((caught: unknown) => {
        if (!active) return
        setProduct(null)
        if (caught instanceof ApiError && (caught.status === 404 || caught.status === 400)) {
          setNotFound(true)
        } else {
          setError(
            caught instanceof ApiError ? caught.message : 'Không tải được chi tiết sản phẩm',
          )
        }
        if (detailRequestRef.current?.key === key) detailRequestRef.current = null
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [id, reloadKey])

  useEffect(() => {
    if (!product || loading || notFound || error) return

    const categoryId = product.danhMuc.id
    const key = `${product.id}:${categoryId}`
    let active = true
    setRelatedLoading(true)

    let request = relatedRequestRef.current
    if (!request || request.key !== key) {
      request = {
        key,
        promise: catalogService.danhSach({
          page: 1,
          pageSize: RELATED_PAGE_SIZE,
          danhMucId: categoryId,
          sort: 'ngayTao',
          order: 'desc',
        }),
      }
      relatedRequestRef.current = request
    }

    request.promise
      .then((result) => {
        if (!active) return
        setRelatedProducts(
          result.data.filter((item) => item.id !== product.id).slice(0, RELATED_LIMIT),
        )
      })
      .catch(() => {
        if (!active) return
        setRelatedProducts([])
        if (relatedRequestRef.current?.key === key) relatedRequestRef.current = null
      })
      .finally(() => {
        if (active) setRelatedLoading(false)
      })

    return () => {
      active = false
    }
  }, [product, loading, notFound, error])

  // Ẩn CTA cố định khi footer bắt đầu đi vào vùng nhìn để không che nội dung cuối trang.
  useEffect(() => {
    const update = () => {
      const footer = document.querySelector('.ant-layout-footer')
      if (footer) {
        setCtaHidden(footer.getBoundingClientRect().top < window.innerHeight)
        return
      }
      const doc = document.documentElement
      setCtaHidden(window.innerHeight + window.scrollY >= doc.scrollHeight - 80)
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [product?.id, relatedProducts.length])

  if (loading) return <DetailSkeleton />
  if (notFound) return <NotFoundState />

  if (error) {
    return (
      <div className="space-y-3">
        <Alert
          type="error"
          showIcon
          message="Không tải được chi tiết sản phẩm"
          description={error}
          action={
            <Button size="small" onClick={() => setReloadKey((current) => current + 1)}>
              Thử lại
            </Button>
          }
        />
        <Link to="/san-pham" className="inline-flex text-sm font-semibold text-primary hover:text-primary-hover">
          ← Về danh sách sản phẩm
        </Link>
      </div>
    )
  }

  if (!product) return null

  const loaiLabel = tenLoaiSanPham(product.loaiSp)
  const relatedTitle =
    product.loaiSp === 'DO_DUNG_HOC_TAP' ? 'Sản phẩm cùng danh mục' : 'Sách cùng danh mục'

  const detailItems = [
    { key: 'maSp', label: 'Mã sản phẩm', children: product.maSp },
    ...(product.isbn
      ? [{ key: 'isbn', label: 'ISBN', children: product.isbn }]
      : []),
    ...(product.tacGia
      ? [{ key: 'tacGia', label: 'Tác giả', children: product.tacGia }]
      : []),
    ...(product.nhaXuatBan
      ? [{ key: 'nhaXuatBan', label: 'Nhà xuất bản', children: product.nhaXuatBan }]
      : []),
    ...(product.namXuatBan
      ? [{ key: 'namXuatBan', label: 'Năm xuất bản', children: product.namXuatBan }]
      : []),
    {
      key: 'danhMuc',
      label: 'Danh mục',
      children: (
        <Link
          to={`/san-pham?danhMucId=${product.danhMuc.id}`}
          className="font-medium text-primary hover:text-primary-hover"
        >
          {product.danhMuc.tenDanhMuc}
        </Link>
      ),
    },
    { key: 'loaiSp', label: 'Loại sản phẩm', children: loaiLabel },
    {
      key: 'trangThai',
      label: 'Trạng thái',
      children: product.conHang ? 'Còn hàng' : 'Hết hàng',
    },
  ]

  const tabItems = [
    {
      key: 'gioi-thieu',
      label: 'Giới thiệu',
      children: product.moTa ? (
        <div>
          <div
            className={`whitespace-pre-line text-sm leading-relaxed text-ink ${
              hasLongDescription && !descriptionExpanded ? 'line-clamp-6 lg:line-clamp-none' : ''
            }`}
          >
            {product.moTa}
          </div>
          {hasLongDescription && (
            <Button
              type="link"
              size="small"
              className="!mt-1 !px-0 lg:!hidden"
              onClick={() => setDescriptionExpanded((value) => !value)}
            >
              {descriptionExpanded ? 'Thu gọn' : 'Xem thêm'}
            </Button>
          )}
        </div>
      ) : (
        <p className="text-sm text-muted">Sản phẩm chưa có nội dung giới thiệu.</p>
      ),
    },
    {
      key: 'thong-tin',
      label: 'Thông tin chi tiết',
      children: (
        <Descriptions
          column={{ xs: 1, sm: 2 }}
          size="small"
          colon={false}
          items={detailItems}
        />
      ),
    },
    ...(product.thanhPhan.length > 0
      ? [
          {
            key: 'thanh-phan',
            label: `Thành phần (${product.thanhPhan.length})`,
            children: (
              <div className="space-y-3">
                <div className="divide-y divide-line rounded-xl border border-line">
                  {product.thanhPhan.map((item) => (
                    <div key={item.id} className="flex items-center gap-3 p-3">
                      <Link to={`/san-pham/${item.id}`} className="shrink-0">
                        <SanPhamImage
                          src={item.hinhAnh}
                          alt={item.tenSp}
                          fit="contain"
                          className="h-16 w-12 rounded-md border border-line bg-white"
                        />
                      </Link>
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/san-pham/${item.id}`}
                          className="line-clamp-2 text-sm font-semibold text-ink transition hover:text-primary"
                        >
                          {item.tenSp}
                        </Link>
                        <p className="mt-0.5 text-xs text-muted">
                          {item.maSp} · Số lượng: {item.soLuong}
                        </p>
                        <p className="mt-0.5 text-sm font-semibold text-primary">
                          {formatMoneyWhole(item.giaBan)}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-xs font-semibold ${
                          item.conHang ? 'text-emerald-600' : 'text-red-500'
                        }`}
                      >
                        {item.conHang ? 'Còn hàng' : 'Hết hàng'}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted">
                  Giá hiển thị là giá bán hiện tại của từng sản phẩm thành phần.
                </p>
              </div>
            ),
          },
        ]
      : []),
  ]

  return (
    <div className="space-y-6 pb-20 lg:space-y-8 lg:pb-0">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-sm">
        <Link to="/" className="text-muted transition hover:text-primary">
          Trang chủ
        </Link>
        <Icon name="chevron" size={12} className="text-muted/60" />
        <Link to="/san-pham" className="text-muted transition hover:text-primary">
          Sản phẩm
        </Link>
        <Icon name="chevron" size={12} className="text-muted/60" />
        <Link
          to={`/san-pham?danhMucId=${product.danhMuc.id}`}
          className="max-w-[60%] truncate text-muted transition hover:text-primary sm:max-w-[40%]"
        >
          {product.danhMuc.tenDanhMuc}
        </Link>
        <Icon name="chevron" size={12} className="text-muted/60" />
        <span
          aria-current="page"
          className="min-w-0 max-w-full truncate font-semibold text-ink"
        >
          {product.tenSp}
        </span>
      </nav>

      {/* Khu vực sản phẩm chính */}
      <Card className="!border-line" styles={{ body: { padding: 0 } }}>
        <div className="grid gap-5 p-4 sm:gap-6 sm:p-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] lg:gap-10 xl:grid-cols-[420px_1fr]">
          <div className="mx-auto w-full max-w-[280px] sm:max-w-[320px] lg:mx-0 lg:max-w-none">
            <div className="aspect-[2/3] w-full overflow-hidden rounded-xl border border-line bg-white shadow-sm">
              <SanPhamImage
                src={product.hinhAnh}
                alt={product.tenSp}
                fit="contain"
                className="h-full w-full"
              />
            </div>
            <p className="mt-2 text-center text-xs text-muted">Ảnh bìa sản phẩm</p>
          </div>

          <div className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={`/san-pham?danhMucId=${product.danhMuc.id}`}
                className="text-xs font-semibold uppercase tracking-wide text-primary transition hover:text-primary-hover"
              >
                {product.danhMuc.tenDanhMuc}
              </Link>
              <Tag className="!m-0" style={TYPE_TAG_STYLE}>
                {loaiLabel}
              </Tag>
            </div>

            <div>
              <h1 className="text-xl font-bold leading-snug text-ink sm:text-2xl lg:text-3xl">
                {product.tenSp}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
                {product.tacGia && (
                  <span>
                    Tác giả: <span className="font-medium text-ink">{product.tacGia}</span>
                  </span>
                )}
                <span>
                  Mã sản phẩm: <span className="font-medium text-ink">{product.maSp}</span>
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                  product.conHang
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-red-50 text-red-600'
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {product.conHang ? 'Còn hàng' : 'Hết hàng'}
              </span>
              {product.isbn && (
                <span className="text-xs text-muted">ISBN: {product.isbn}</span>
              )}
            </div>

            <div className="rounded-xl border border-line bg-surface/50 p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-muted">Giá bán</p>
              <p className="mt-1 text-2xl font-bold text-primary sm:text-3xl">
                {formatMoneyWhole(product.giaBan)}
              </p>
            </div>

            {!product.conHang && (
              <Alert
                type="warning"
                showIcon
                message="Sản phẩm hiện đã hết hàng"
                description="Bạn có thể đặt trước để cửa hàng liên hệ khi hàng về."
              />
            )}

            <div className="space-y-3">
              <div className="flex flex-wrap items-end gap-3">
                {product.conHang && canPurchase && (
                  <div>
                    <span className="mb-1 block text-xs font-medium text-muted">Số lượng</span>
                    <InputNumber
                      min={1}
                      max={MAX_QUANTITY}
                      precision={0}
                      value={quantity}
                      onChange={(value) =>
                        setQuantity(typeof value === 'number' ? value : 1)
                      }
                      className="!w-28"
                      aria-label="Số lượng sản phẩm"
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  {product.conHang ? (
                    <ThemVaoGio
                      sanPhamId={product.id}
                      quantity={quantity}
                      size="large"
                    />
                  ) : (
                    <Tooltip title="Sản phẩm đã hết hàng. Vui lòng dùng nút Đặt trước.">
                      <span className="inline-flex">
                        <ThemVaoGio sanPhamId={product.id} disabled size="large" />
                      </span>
                    </Tooltip>
                  )}
                  <DatTruocButton
                    sanPhamId={product.id}
                    conHang={product.conHang}
                    size="large"
                  />
                </div>
              </div>

              {product.conHang && canPurchase && (
                <p className="text-xs text-muted">
                  Tối đa 9.999 sản phẩm mỗi lần thêm. Số lượng tồn sẽ được kiểm tra lại khi thêm
                  vào giỏ.
                </p>
              )}
              {!product.conHang && (
                <p className="text-xs text-muted">
                  Sản phẩm hết hàng nên không thể thêm vào giỏ. Vui lòng đặt trước để nhận thông
                  báo khi có hàng.
                </p>
              )}
            </div>
          </div>
        </div>
      </Card>

      {/* Thông tin sản phẩm */}
      <Card className="!border-line" styles={{ body: { paddingTop: 8 } }}>
        <Tabs defaultActiveKey="gioi-thieu" items={tabItems} />
      </Card>

      {/* Sách cùng danh mục */}
      {(relatedLoading || relatedProducts.length > 0) && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-ink">{relatedTitle}</h2>
              <p className="mt-1 text-sm text-muted">
                Khám phá thêm trong {product.danhMuc.tenDanhMuc}.
              </p>
            </div>
            <Link
              to={`/san-pham?danhMucId=${product.danhMuc.id}`}
              className="inline-flex items-center gap-1 text-sm font-semibold text-primary transition hover:text-primary-hover"
            >
              Xem tất cả <Icon name="chevron" size={14} />
            </Link>
          </div>
          <StoreProductGrid
            products={relatedProducts}
            loading={relatedLoading}
            error=""
            skeletonCount={4}
            gridClassName={RELATED_GRID_CLASS}
          />
        </section>
      )}

      {/* Sticky CTA mobile */}
      {canPurchase && !ctaHidden && (
        <div
          data-testid="mobile-cta"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 shadow-[0_-6px_20px_rgba(23,25,35,0.08)] backdrop-blur lg:hidden"
        >
          <div className="mx-auto flex w-full max-w-7xl items-center gap-3 px-4 py-2.5">
            <div className="min-w-0">
              <p className="text-[11px] text-muted">
                {product.conHang ? 'Giá bán' : 'Tạm hết hàng'}
              </p>
              <p className="truncate text-base font-bold text-primary">
                {formatMoneyWhole(product.giaBan)}
              </p>
            </div>
            <div className="ml-auto shrink-0 [&_.ant-btn]:h-10">
              {product.conHang ? (
                <ThemVaoGio sanPhamId={product.id} quantity={quantity} size="middle" />
              ) : (
                <DatTruocButton
                  sanPhamId={product.id}
                  conHang={product.conHang}
                  size="middle"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
