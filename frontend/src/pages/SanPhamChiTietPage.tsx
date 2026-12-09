import { Alert, App, Button, Card, Empty, InputNumber, Rate, Tooltip } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { DatTruocButton } from '../components/DatTruocButton'
import { Icon } from '../components/Icon'
import { SanPhamImage } from '../components/SanPhamImage'
import { StoreProductGrid } from '../components/StoreProductGrid'
import { ThemVaoGio } from '../components/ThemVaoGio'
import { getReadSamplePages } from '../data/readSampleConfig'
import { useAuth } from '../routes/AuthContext'
import { useCart } from '../routes/CartContext'
import { ApiError } from '../services/api'
import {
  catalogService,
  type SanPhamChiTietDto,
  type SanPhamListResponse,
  type SanPhamPublicDto,
} from '../services/catalog.service'
import { gioHangService } from '../services/gio-hang.service'
import { formatMoneyWhole } from '../utils/money'

const MAX_QUANTITY = 9999
/** Lấy dư 1 phần tử để sau khi loại sản phẩm hiện tại vẫn còn tối đa 8 gợi ý. */
const RELATED_PAGE_SIZE = 9
const RELATED_LIMIT = 8
const DESCRIPTION_CLAMP_LENGTH = 400

const RELATED_GRID_CLASS = 'grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-5'

type DetailRequest = { key: string; promise: Promise<SanPhamChiTietDto> }
type RelatedRequest = { key: string; promise: Promise<SanPhamListResponse> }

function DetailSkeleton() {
  return (
    <div className="space-y-4">
      <div className="h-4 w-72 max-w-full animate-pulse motion-reduce:animate-none rounded bg-surface" />
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          <div className="aspect-[4/5] w-full animate-pulse motion-reduce:animate-none rounded-[10px] bg-surface" />
          <div className="grid grid-cols-2 gap-3">
            <div className="h-12 animate-pulse motion-reduce:animate-none rounded-lg bg-surface" />
            <div className="h-12 animate-pulse motion-reduce:animate-none rounded-lg bg-surface" />
          </div>
          <div className="h-36 animate-pulse motion-reduce:animate-none rounded-[10px] bg-surface" />
        </div>
        <div className="space-y-4 lg:col-span-7">
          <div className="h-56 animate-pulse motion-reduce:animate-none rounded-[10px] bg-surface" />
          <div className="h-28 animate-pulse motion-reduce:animate-none rounded-[10px] bg-surface" />
          <div className="h-56 animate-pulse motion-reduce:animate-none rounded-[10px] bg-surface" />
        </div>
      </div>
    </div>
  )
}

function NotFoundState() {
  return (
    <Card className="!rounded-[10px] !border-line">
      <Empty description="Không tìm thấy sản phẩm hoặc sản phẩm đã ngừng bán.">
        <Link to="/san-pham">
          <Button type="primary">Về danh sách sản phẩm</Button>
        </Link>
      </Empty>
    </Card>
  )
}

function PolicyRow({ icon, title, desc }: { icon: 'truck' | 'receipt' | 'package'; title: string; desc: string }) {
  return (
    <div className="flex items-center gap-3 border-b border-slate-100 py-3 last:border-b-0 last:pb-0 first:pt-0">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-surface text-primary">
        <Icon name={icon} size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-ink">{title}</p>
        <p className="text-xs text-muted">{desc}</p>
      </div>
      <Icon name="chevron" size={14} className="shrink-0 text-muted/70" />
    </div>
  )
}

interface SpecRowData {
  label: string
  value?: string | number | null
  href?: string
  emphasize?: boolean
  showWhenEmpty?: boolean
}

function SpecRow({ label, value, href, emphasize, showWhenEmpty }: SpecRowData) {
  const hasValue = value !== undefined && value !== null && String(value).trim() !== ''
  if (!hasValue && !showWhenEmpty) return null
  const display = hasValue ? value : 'Đang cập nhật'
  return (
    <div className="grid grid-cols-[140px_minmax(0,1fr)] gap-3 border-b border-slate-100 py-2.5 text-sm last:border-b-0 sm:grid-cols-[208px_minmax(0,1fr)]">
      <span className="text-sm text-slate-500">{label}</span>
      {href && hasValue ? (
        <Link to={href} className="text-sm font-medium text-[#183bff] hover:underline">
          {display}
        </Link>
      ) : (
        <span className={`text-sm font-medium ${emphasize && hasValue ? 'text-[#183bff]' : 'text-slate-800'}`}>
          {display}
        </span>
      )}
    </div>
  )
}

/**
 * Trang chi tiết sản phẩm công khai.
 * Giữ nguyên logic tải dữ liệu, thêm giỏ hàng, đặt trước, điều hướng và sản phẩm liên quan.
 */
export function SanPhamChiTietPage() {
  const { id } = useParams<{ id: string }>()
  const { status, role } = useAuth()
  const { refresh } = useCart()
  const { message } = App.useApp()
  const navigate = useNavigate()

  const [product, setProduct] = useState<SanPhamChiTietDto | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const [quantity, setQuantity] = useState(1)
  const [descriptionExpanded, setDescriptionExpanded] = useState(false)
  const [buyNowLoading, setBuyNowLoading] = useState(false)

  const [relatedProducts, setRelatedProducts] = useState<SanPhamPublicDto[]>([])
  const [relatedLoading, setRelatedLoading] = useState(false)

  const detailRequestRef = useRef<DetailRequest | null>(null)
  const relatedRequestRef = useRef<RelatedRequest | null>(null)
  const [ctaHidden, setCtaHidden] = useState(false)

  const [selectedImageIndex, setSelectedImageIndex] = useState(0)
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [lightboxIndex, setLightboxIndex] = useState(0)
  const [lightboxZoom, setLightboxZoom] = useState<1 | 1.75>(1)
  const [lightboxGrid, setLightboxGrid] = useState(false)
  const [brokenSrcs, setBrokenSrcs] = useState<Record<string, true>>({})

  const canPurchase = !role || role === 'KHACH_HANG'
  const hasLongDescription = (product?.moTa?.length ?? 0) > DESCRIPTION_CLAMP_LENGTH

  const readSample = product
    ? getReadSamplePages({
        maSp: product.maSp,
        tenSp: product.tenSp,
        danhMucTen: product.danhMuc.tenDanhMuc,
        moTa: product.moTa,
        tacGia: product.tacGia,
        nhaXuatBan: product.nhaXuatBan,
      })
    : null
  const samplePages = readSample?.pages ?? []
  const galleryLabel = readSample?.label ?? 'Xem ảnh'
  const galleryImages: Array<{ src: string | null; title: string; isCover: boolean }> = product
    ? [
        { src: product.hinhAnh, title: 'Ảnh bìa', isCover: true },
        ...samplePages
            .filter((page) => !brokenSrcs[page.src])
            .map((page) => ({ src: page.src, title: page.title, isCover: false })),
      ]
    : []
  const galleryLen = galleryImages.length
  const safeSelectedIndex = Math.min(selectedImageIndex, Math.max(0, galleryLen - 1))
  const safeLightboxIndex = Math.min(lightboxIndex, Math.max(0, galleryLen - 1))

  const markBroken = (src: string | null | undefined) => {
    if (!src) return
    setBrokenSrcs((prev) => (prev[src] ? prev : { ...prev, [src]: true }))
  }

  // Đổi sản phẩm thì đưa trang về đầu và đặt lại lựa chọn hiển thị.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
    setQuantity(1)
    setDescriptionExpanded(false)
    setCtaHidden(false)
    setSelectedImageIndex(0)
    setLightboxOpen(false)
    setLightboxIndex(0)
    setLightboxZoom(1)
    setLightboxGrid(false)
    setBrokenSrcs({})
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
    // dùng lại promise đang bay khi effect mount lại.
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
        setRelatedProducts(result.data.filter((item) => item.id !== product.id).slice(0, RELATED_LIMIT))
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

  // Khóa cuộn nền khi mở lightbox.
  useEffect(() => {
    if (!lightboxOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [lightboxOpen])

  // Phím tắt điều hướng lightbox.
  useEffect(() => {
    if (!lightboxOpen || galleryLen === 0) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setLightboxOpen(false)
        return
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        setLightboxIndex((current) => (current - 1 + galleryLen) % galleryLen)
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault()
        setLightboxIndex((current) => (current + 1) % galleryLen)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [lightboxOpen, galleryLen])

  const openLightbox = (index: number) => {
    if (galleryLen === 0) return
    const safeIndex = Math.min(Math.max(index, 0), galleryLen - 1)
    setLightboxIndex(safeIndex)
    setLightboxZoom(1)
    setLightboxGrid(false)
    setLightboxOpen(true)
  }

  const closeLightbox = () => setLightboxOpen(false)

  const handleBuyNow = async () => {
    if (!product) return
    if (status !== 'authenticated' || role !== 'KHACH_HANG') {
      navigate('/dang-nhap')
      return
    }
    setBuyNowLoading(true)
    try {
      await gioHangService.them(product.id, quantity)
      await refresh()
      navigate('/gio-hang')
    } catch (caught) {
      if (caught instanceof ApiError) {
        const ton = caught.details?.soLuongTon
        message.error(ton !== undefined ? `${caught.message}. Tồn hiện có: ${ton}` : caught.message)
      } else {
        message.error('Không thể mua ngay lúc này. Vui lòng thử lại.')
      }
    } finally {
      setBuyNowLoading(false)
    }
  }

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

  const relatedTitle = product.loaiSp === 'DO_DUNG_HOC_TAP' ? 'Sản phẩm liên quan' : 'BookMark giới thiệu'
  const stockLabel = product.conHang ? 'Còn hàng' : 'Hết hàng'
  const nhaCungCap = product.tenNhaCungCap?.trim() || null

  const specRows: SpecRowData[] = [
    { label: 'Mã hàng', value: product.maSp, showWhenEmpty: true },
    { label: 'Tên Nhà Cung Cấp', value: nhaCungCap, showWhenEmpty: true, emphasize: true },
    { label: 'Tác giả', value: product.tacGia, showWhenEmpty: true },
    { label: 'Người Dịch', value: product.nguoiDich },
    { label: 'NXB', value: product.nhaXuatBan, showWhenEmpty: true },
    { label: 'Năm XB', value: product.namXuatBan ?? null },
    { label: 'Ngôn Ngữ', value: product.ngonNgu },
    { label: 'Trọng lượng (gr)', value: product.trongLuongGr ?? null },
    { label: 'Kích Thước Bao Bì', value: product.kichThuocBaoBi },
    { label: 'Số trang', value: product.soTrang ?? null },
    { label: 'Hình thức', value: product.hinhThucBia },
    { label: 'Danh mục', value: product.danhMuc.tenDanhMuc, href: `/san-pham?danhMucId=${product.danhMuc.id}`, showWhenEmpty: true, emphasize: true },
    { label: 'Tình trạng kho', value: stockLabel, showWhenEmpty: true },
  ]

  const activeGalleryImage = galleryImages[safeSelectedIndex] ?? galleryImages[0]
  const currentLightboxImage = galleryImages[safeLightboxIndex] ?? galleryImages[0]

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-sm text-muted">
        <Link to="/" className="transition hover:text-primary">
          Trang chủ
        </Link>
        <Icon name="chevron" size={12} className="text-muted/60" />
        <Link to="/san-pham" className="transition hover:text-primary">
          Danh mục
        </Link>
        <Icon name="chevron" size={12} className="text-muted/60" />
        <Link
          to={`/san-pham?danhMucId=${product.danhMuc.id}`}
          className="max-w-[220px] truncate transition hover:text-primary sm:max-w-[320px]"
        >
          {product.danhMuc.tenDanhMuc}
        </Link>
        <Icon name="chevron" size={12} className="text-muted/60" />
        <span aria-current="page" className="min-w-0 max-w-full truncate font-medium text-ink">
          {product.tenSp}
        </span>
      </nav>

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Cột trái */}
        <div className="space-y-4 lg:col-span-5 lg:sticky lg:top-[84px] lg:self-start">
          <section className="rounded-[10px] border border-line bg-white p-4 shadow-sm">
            <button
              type="button"
              onClick={() => openLightbox(safeSelectedIndex)}
              className="group relative mx-auto block aspect-square max-h-[380px] w-full max-w-[380px] cursor-zoom-in overflow-hidden rounded-[10px] border border-line bg-white p-3"
              aria-label="Mở xem ảnh và đọc thử"
              title="Bấm để xem ảnh lớn / đọc thử"
            >
              {activeGalleryImage?.isCover ? (
                <SanPhamImage
                  src={product.hinhAnh}
                  alt={product.tenSp}
                  fit="contain"
                  className="h-full w-full transition duration-200 group-hover:scale-[1.02]"
                />
              ) : (
                <img
                  src={activeGalleryImage?.src ?? ''}
                  alt={activeGalleryImage?.title ?? product.tenSp}
                  className="h-full w-full bg-[#fffdf8] object-contain transition duration-200 group-hover:scale-[1.02]"
                  onError={() => markBroken(activeGalleryImage?.src)}
                />
              )}
              <span className="pointer-events-none absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-2.5 py-1 text-[11px] font-medium text-slate-600 shadow-sm">
                <Icon name="search" size={12} />
                {galleryLabel}
              </span>
            </button>

            <div className="mx-auto mt-2.5 grid max-w-[380px] grid-cols-5 gap-2">
              {galleryImages.slice(0, 5).map((img, idx) => {
                const isActive = idx === safeSelectedIndex
                const remaining = galleryImages.length - 5
                const showOverlay = idx === 4 && remaining > 0
                return (
                  <button
                    key={`${img.title}-${idx}`}
                    type="button"
                    onClick={() => {
                      setSelectedImageIndex(idx)
                      if (showOverlay) openLightbox(idx)
                    }}
                    className={`relative aspect-square overflow-hidden rounded-lg border-2 bg-white p-0.5 transition ${
                      isActive ? 'border-primary ring-1 ring-primary/20' : 'border-slate-200 hover:border-slate-300'
                    }`}
                    aria-label={`Xem ${img.title}`}
                    aria-current={isActive ? 'true' : undefined}
                    title={showOverlay ? `${img.title} (+${remaining} trang)` : img.title}
                  >
                    {img.isCover ? (
                      <SanPhamImage src={product.hinhAnh} alt={img.title} fit="contain" className="h-full w-full rounded-md" />
                    ) : (
                      <img
                        src={img.src ?? ''}
                        alt={img.title}
                        className="h-full w-full rounded-md bg-[#fffdf8] object-contain"
                        loading="lazy"
                        onError={() => markBroken(img.src)}
                      />
                    )}
                    {showOverlay && (
                      <span
                        className="absolute inset-0 flex items-center justify-center rounded-md bg-slate-900/75 text-xs font-bold text-white"
                        onClick={(event) => {
                          event.stopPropagation()
                          openLightbox(idx)
                        }}
                      >
                        +{remaining}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>

            {canPurchase && (
              <div className="mt-4 grid grid-cols-2 gap-3">
                {product.conHang ? (
                  <ThemVaoGio
                    sanPhamId={product.id}
                    quantity={quantity}
                    size="large"
                    className="!h-12 !w-full !rounded-lg !border !border-[#183bff] !bg-white !font-semibold !text-[#183bff] shadow-none hover:!bg-surface"
                  />
                ) : (
                  <Tooltip title="Sản phẩm đã hết hàng. Vui lòng dùng Đặt trước.">
                    <span className="inline-flex w-full">
                      <ThemVaoGio
                        sanPhamId={product.id}
                        disabled
                        size="large"
                        className="!h-12 !w-full !rounded-lg !border !border-[#183bff] !bg-white !font-semibold !text-[#183bff]"
                      />
                    </span>
                  </Tooltip>
                )}

                <Button
                  type="primary"
                  size="large"
                  loading={buyNowLoading}
                  disabled={!product.conHang}
                  onClick={() => void handleBuyNow()}
                  className="!h-12 !rounded-lg !border-[#dc2626] !bg-[#dc2626] !font-bold !text-white hover:!bg-[#c81e1e] hover:!border-[#c81e1e] disabled:!border-slate-200 disabled:!bg-slate-200 disabled:!text-slate-400"
                >
                  Mua ngay
                </Button>
              </div>
            )}

            {!product.conHang && (
              <div className="mt-3">
                <DatTruocButton sanPhamId={product.id} conHang={product.conHang} size="large" className="!h-11 !w-full !rounded-lg" />
              </div>
            )}
          </section>

          <section className="rounded-[10px] border border-line bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-ink">Chính sách ưu đãi của BookMark</h2>
            <div className="mt-2">
              <PolicyRow icon="truck" title="Thời gian giao hàng" desc="Giao nhanh và uy tín" />
              <PolicyRow icon="receipt" title="Chính sách đổi trả" desc="Đổi trả miễn phí toàn quốc" />
              <PolicyRow icon="package" title="Chính sách khách sỉ" desc="Ưu đãi khi mua số lượng lớn" />
            </div>
          </section>
        </div>

        {/* Cột phải */}
        <div className="space-y-4 lg:col-span-7">
          <section className="rounded-[10px] border border-line bg-white p-5 shadow-sm">
            <div className="min-w-0">
              <h1 className="text-xl font-bold leading-snug text-slate-900">
                <span className="mr-2 inline-flex align-middle items-center rounded bg-blue-50 px-2 py-0.5 text-xs font-semibold text-[#183bff]">
                  Chính hãng
                </span>
                {product.tenSp}
              </h1>

              <div className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
                {(product.tenNhaCungCap || product.nhaXuatBan) && (
                  <p className="text-slate-500">
                    Nhà cung cấp: <span className="font-medium text-[#183bff]">{product.tenNhaCungCap || product.nhaXuatBan}</span>
                  </p>
                )}
                {product.tacGia && (
                  <p className="text-slate-500">
                    Tác giả: <span className="font-medium text-slate-900">{product.tacGia}</span>
                  </p>
                )}
                {product.nhaXuatBan && (
                  <p className="text-slate-500">
                    Nhà xuất bản: <span className="font-medium text-slate-900">{product.nhaXuatBan}</span>
                  </p>
                )}
                <p className="text-slate-500">
                  Danh mục:{' '}
                  <Link
                    to={`/san-pham?danhMucId=${product.danhMuc.id}`}
                    className="font-medium text-[#183bff] hover:underline"
                  >
                    {product.danhMuc.tenDanhMuc}
                  </Link>
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
              <Rate disabled allowHalf={false} value={0} className="!text-[16px]" />
              <span className="text-muted">(0 đánh giá)</span>
              <span className="text-muted/50">|</span>
              <span className="text-muted">Đã bán: <span className="font-medium text-ink">-</span></span>
            </div>

            <div className="mt-4">
              <div className="flex flex-wrap items-end gap-3">
                <p className="text-2xl font-bold leading-none text-[#dc2626]">{formatMoneyWhole(product.giaBan)}</p>
              </div>
              <div className="mt-3 rounded-lg bg-blue-50/90 px-3.5 py-2 text-sm font-medium text-[#183bff]">
                {product.conHang
                  ? 'Sẵn hàng tại hệ thống nhà sách BookMark — Giao nhanh toàn quốc'
                  : 'Tạm hết hàng trực tuyến — Hỗ trợ đặt trước'}
              </div>
            </div>

            <div className="mt-5 border-t border-slate-100 pt-4">
              <div className="flex flex-wrap items-center gap-4">
                <span className="text-sm font-medium text-ink">Số lượng:</span>
                <InputNumber
                  min={1}
                  max={MAX_QUANTITY}
                  precision={0}
                  value={quantity}
                  onChange={(value) => setQuantity(typeof value === 'number' ? value : 1)}
                  disabled={!product.conHang || !canPurchase}
                  className="!w-28"
                  aria-label="Số lượng sản phẩm"
                />
                <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${product.conHang ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>
                  {stockLabel}
                </span>
              </div>
              {product.conHang && canPurchase && (
                <p className="mt-2 text-xs text-muted">Tối đa 9.999 sản phẩm mỗi lần thêm. Số lượng tồn sẽ được kiểm tra lại khi thêm vào giỏ.</p>
              )}
              {!product.conHang && (
                <p className="mt-2 text-xs text-amber-700">Sản phẩm hiện hết hàng. Bạn có thể đặt trước để được liên hệ khi có hàng.</p>
              )}
            </div>
          </section>

          <section className="rounded-[10px] border border-line bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-ink">Thông tin vận chuyển &amp; ưu đãi</h2>
            <div className="mt-3 space-y-3 text-sm">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface text-primary">
                  <Icon name="truck" size={16} />
                </span>
                <div>
                  <p className="font-medium text-ink">Giao hàng tiêu chuẩn</p>
                  <p className="text-muted">Dự kiến giao nhanh 2-5 ngày làm việc (tùy khu vực).</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface text-primary">
                  <Icon name="package" size={16} />
                </span>
                <div>
                  <p className="font-medium text-ink">Tình trạng: <span className={product.conHang ? 'text-emerald-700' : 'text-red-600'}>{stockLabel}</span></p>
                  <p className="text-muted">{product.conHang ? 'Sản phẩm sẵn sàng để đặt mua.' : 'Tạm hết hàng, vui lòng đặt trước.'}</p>
                </div>
              </div>
            </div>

            <div className="mt-4">
              <p className="mb-2.5 text-sm font-semibold text-ink">Ưu đãi liên quan</p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="flex overflow-hidden rounded-lg border border-slate-200 bg-white">
                  <div className="flex w-11 shrink-0 items-center justify-center bg-[#183bff] text-white">
                    <Icon name="truck" size={18} />
                  </div>
                  <div className="flex min-w-0 items-center px-3 py-2.5 text-xs font-medium text-slate-700">
                    Freeship đơn từ 250K
                  </div>
                </div>
                <div className="flex overflow-hidden rounded-lg border border-slate-200 bg-white">
                  <div className="flex w-11 shrink-0 items-center justify-center bg-[#7c3aed] text-white">
                    <Icon name="gift" size={18} />
                  </div>
                  <div className="flex min-w-0 items-center px-3 py-2.5 text-xs font-medium text-slate-700">
                    Giảm thêm cho thành viên
                  </div>
                </div>
                <div className="flex overflow-hidden rounded-lg border border-slate-200 bg-white">
                  <div className="flex w-11 shrink-0 items-center justify-center bg-[#183bff] text-white">
                    <Icon name="package" size={18} />
                  </div>
                  <div className="flex min-w-0 items-center px-3 py-2.5 text-xs font-medium text-slate-700">
                    Đổi trả miễn phí 30 ngày
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-[10px] border border-line bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">Thông tin chi tiết</h2>
            <div className="mt-3">
              {specRows.map((row) => (
                <SpecRow key={row.label} {...row} />
              ))}
            </div>
          </section>

          <section className="rounded-[10px] border border-line bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">Mô tả sản phẩm</h2>
            {product.moTa ? (
              <div className="mt-3">
                <div className="relative">
                  <div
                    className={`whitespace-pre-line text-sm leading-relaxed text-slate-700 ${hasLongDescription && !descriptionExpanded ? 'max-h-[220px] overflow-hidden' : ''}`}
                  >
                    {product.moTa}
                  </div>
                  {hasLongDescription && !descriptionExpanded && (
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-white to-transparent" aria-hidden="true" />
                  )}
                </div>
                {hasLongDescription && (
                  <div className="mt-3 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setDescriptionExpanded((value) => !value)}
                      className="inline-flex items-center gap-1 text-sm font-semibold text-[#183bff] transition hover:text-[#122ed6]"
                    >
                      {descriptionExpanded ? 'Thu gọn' : 'Xem thêm'}
                      <Icon name="chevron" size={14} className={descriptionExpanded ? '-rotate-90 transition' : 'rotate-90 transition'} />
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-500">Sản phẩm chưa có nội dung mô tả.</p>
            )}

            {product.thanhPhan.length > 0 && (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <h3 className="text-sm font-bold text-ink">Thành phần ({product.thanhPhan.length})</h3>
                <div className="mt-3 divide-y divide-line rounded-[10px] border border-line">
                  {product.thanhPhan.map((item) => (
                    <div key={item.id} className="flex items-center gap-3 p-3">
                      <Link to={`/san-pham/${item.id}`} className="shrink-0">
                        <SanPhamImage src={item.hinhAnh} alt={item.tenSp} fit="contain" className="h-16 w-12 rounded-md border border-line bg-white" />
                      </Link>
                      <div className="min-w-0 flex-1">
                        <Link to={`/san-pham/${item.id}`} className="line-clamp-2 text-sm font-semibold text-ink transition hover:text-primary">
                          {item.tenSp}
                        </Link>
                        <p className="mt-0.5 text-xs text-muted">{item.maSp} · Số lượng: {item.soLuong}</p>
                        <p className="mt-0.5 text-sm font-semibold text-primary">{formatMoneyWhole(item.giaBan)}</p>
                      </div>
                      <span className={`shrink-0 text-xs font-semibold ${item.conHang ? 'text-emerald-600' : 'text-red-500'}`}>
                        {item.conHang ? 'Còn hàng' : 'Hết hàng'}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-xs text-muted">Giá hiển thị là giá bán hiện tại của từng sản phẩm thành phần.</p>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Đánh giá sản phẩm */}
      <section className="rounded-[10px] border border-line bg-white p-5 shadow-sm">
        <h2 className="text-base font-bold text-ink">Đánh giá sản phẩm</h2>
        <div className="mt-4 grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)_220px] lg:items-center">
          <div className="text-center lg:text-left">
            <div className="flex items-end justify-center gap-1 lg:justify-start">
              <span className="text-4xl font-bold text-ink">0</span>
              <span className="pb-1 text-lg text-muted">/5</span>
            </div>
            <Rate disabled value={0} className="!mt-1 !text-[18px]" />
            <p className="mt-2 text-sm text-muted">(0 đánh giá)</p>
          </div>

          <div className="space-y-2">
            {[5, 4, 3, 2, 1].map((star) => (
              <div key={star} className="flex items-center gap-3 text-sm">
                <span className="w-10 shrink-0 text-muted">{star} sao</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-amber-400" style={{ width: '0%' }} />
                </div>
                <span className="w-8 shrink-0 text-right text-muted">0%</span>
              </div>
            ))}
          </div>

          <div className="text-center lg:text-right">
            <p className="text-sm text-muted">Chỉ có thành viên đã mua hàng mới có thể viết nhận xét.</p>
            <Button className="!mt-3 !rounded-lg" disabled>
              Viết đánh giá
            </Button>
          </div>
        </div>
      </section>

      {/* Sản phẩm liên quan */}
      {(relatedLoading || relatedProducts.length > 0) && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-ink">{relatedTitle}</h2>
              <p className="mt-1 text-sm text-muted">Khám phá thêm trong {product.danhMuc.tenDanhMuc}.</p>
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
            skeletonCount={5}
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
              <p className="text-[11px] text-muted">{product.conHang ? 'Giá bán' : 'Tạm hết hàng'}</p>
              <p className="truncate text-base font-bold text-red-600">{formatMoneyWhole(product.giaBan)}</p>
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-2">
              {product.conHang ? (
                <>
                  <ThemVaoGio sanPhamId={product.id} quantity={quantity} size="middle" className="!h-10" />
                  <Button
                    type="primary"
                    size="middle"
                    loading={buyNowLoading}
                    onClick={() => void handleBuyNow()}
                    className="!h-10 !rounded-lg !bg-[#dc2626] !font-semibold hover:!bg-[#c81e1e]"
                  >
                    Mua ngay
                  </Button>
                </>
              ) : (
                <DatTruocButton sanPhamId={product.id} conHang={product.conHang} size="middle" />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Lightbox đọc thử / xem ảnh */}
      {lightboxOpen && currentLightboxImage && (
        <div
          className="fixed inset-0 z-50 flex select-none flex-col bg-black/90 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Xem ảnh và đọc thử sản phẩm"
        >
          <div className="flex items-center justify-between gap-3 border-b border-white/10 px-3 py-3 text-white sm:px-5">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold sm:text-base">{currentLightboxImage.title}</p>
              <p className="text-xs text-white/70">
                {safeLightboxIndex + 1} / {galleryLen}
                {samplePages.length > 0 ? ` · ${galleryLabel}` : ''}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setLightboxZoom((z) => (z === 1 ? 1.75 : 1))}
                className="rounded-lg border border-white/20 bg-white/5 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/10"
                aria-label={lightboxZoom === 1 ? 'Phóng to' : 'Thu nhỏ'}
                title={lightboxZoom === 1 ? 'Phóng to' : 'Thu nhỏ'}
              >
                {lightboxZoom === 1 ? 'Phóng to 1.75x' : 'Thu nhỏ 1x'}
              </button>
              <button
                type="button"
                onClick={() => setLightboxGrid((value) => !value)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${lightboxGrid ? 'border-[#5b7cff] bg-[#183bff] text-white' : 'border-white/20 bg-white/5 text-white hover:bg-white/10'}`}
                aria-label={lightboxGrid ? 'Xem từng trang' : 'Xem lưới tất cả trang'}
                title={lightboxGrid ? 'Xem từng trang' : 'Xem lưới tất cả trang'}
              >
                {lightboxGrid ? 'Xem từng trang' : 'Xem lưới'}
              </button>
              <button
                type="button"
                onClick={closeLightbox}
                className="grid h-9 w-9 place-items-center rounded-lg border border-white/20 bg-white/5 text-white transition hover:bg-white/10"
                aria-label="Đóng"
                title="Đóng (Esc)"
              >
                <span className="text-lg leading-none">×</span>
              </button>
            </div>
          </div>

          <div className="relative flex min-h-0 flex-1 items-center justify-center px-3 py-4 sm:px-6">
            {!lightboxGrid ? (
              <>
                {galleryLen > 1 && (
                  <button
                    type="button"
                    onClick={() => setLightboxIndex((current) => (current - 1 + galleryLen) % galleryLen)}
                    className="absolute left-2 top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white ring-1 ring-white/20 backdrop-blur transition hover:bg-white/20 sm:left-5 sm:h-11 sm:w-11"
                    aria-label="Trang trước"
                    title="Trang trước (←)"
                  >
                    <Icon name="chevron" size={22} className="rotate-180" />
                  </button>
                )}

                <div className="flex max-h-full max-w-full items-center justify-center overflow-auto px-10 sm:px-14">
                  {currentLightboxImage.isCover && !currentLightboxImage.src ? (
                    <div className="grid h-[60vh] w-[min(70vw,420px)] place-items-center rounded-lg bg-white text-sm text-slate-400 shadow-2xl">
                      Không có ảnh sản phẩm
                    </div>
                  ) : (
                    <img
                      src={currentLightboxImage.src ?? ''}
                      alt={currentLightboxImage.title}
                      className="max-h-[74vh] max-w-[90vw] rounded bg-white object-contain shadow-2xl transition-transform duration-200"
                      style={{ transform: `scale(${lightboxZoom})`, transformOrigin: 'center center' }}
                      draggable={false}
                      onError={() => markBroken(currentLightboxImage.src)}
                    />
                  )}
                </div>

                {galleryLen > 1 && (
                  <button
                    type="button"
                    onClick={() => setLightboxIndex((current) => (current + 1) % galleryLen)}
                    className="absolute right-2 top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white ring-1 ring-white/20 backdrop-blur transition hover:bg-white/20 sm:right-5 sm:h-11 sm:w-11"
                    aria-label="Trang sau"
                    title="Trang sau (→)"
                  >
                    <Icon name="chevron" size={22} />
                  </button>
                )}
              </>
            ) : (
              <div className="max-h-full w-full max-w-6xl overflow-auto rounded-xl bg-black/20 p-3 sm:p-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                  {galleryImages.map((img, idx) => (
                    <button
                      key={`grid-${img.title}-${idx}`}
                      type="button"
                      onClick={() => {
                        setLightboxIndex(idx)
                        setLightboxGrid(false)
                      }}
                      className={`group overflow-hidden rounded-lg border bg-white/5 text-left transition ${idx === safeLightboxIndex ? 'border-[#5b7cff] ring-2 ring-[#183bff]' : 'border-white/15 hover:border-white/40'}`}
                    >
                      <div className="aspect-[3/4] bg-white/90 p-1.5">
                        {img.isCover ? (
                          <SanPhamImage src={product.hinhAnh} alt={img.title} fit="contain" className="h-full w-full" />
                        ) : (
                          <img src={img.src ?? ''} alt={img.title} className="h-full w-full object-contain" loading="lazy" onError={() => markBroken(img.src)} />
                        )}
                      </div>
                      <div className="px-2 py-1.5">
                        <p className="truncate text-[11px] font-medium text-white/90">{idx + 1}. {img.title}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-white/10 px-3 py-3 sm:px-5">
            <div className="mx-auto flex w-max max-w-full gap-2 overflow-x-auto px-1 pb-1">
              {galleryImages.map((img, idx) => (
                <button
                  key={`thumb-${img.title}-${idx}`}
                  type="button"
                  onClick={() => {
                    setLightboxIndex(idx)
                    setLightboxGrid(false)
                  }}
                  className={`h-16 w-12 shrink-0 overflow-hidden rounded-md border bg-white p-0.5 transition sm:h-[72px] sm:w-14 ${
                    idx === safeLightboxIndex
                      ? 'border-[#5b7cff] ring-2 ring-[#183bff]'
                      : 'border-white/20 opacity-80 hover:border-white/50 hover:opacity-100'
                  }`}
                  aria-label={`Mở ${img.title}`}
                  aria-current={idx === safeLightboxIndex ? 'true' : undefined}
                  title={img.title}
                >
                  {img.isCover ? (
                    <SanPhamImage src={product.hinhAnh} alt={img.title} fit="contain" className="h-full w-full rounded-[4px]" />
                  ) : (
                    <img src={img.src ?? ''} alt={img.title} className="h-full w-full rounded-[4px] bg-[#fffdf8] object-contain" loading="lazy" onError={() => markBroken(img.src)} />
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
