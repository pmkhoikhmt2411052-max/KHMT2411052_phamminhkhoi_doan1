import { useEffect, useRef, useState, type MouseEvent, type TouchEvent } from 'react'
import { Link } from 'react-router-dom'
import type { DanhMucNode } from '../services/catalog.service'

interface HomeBannersProps {
  categories: DanhMucNode[]
}

interface BannerImage {
  src: string
  alt: string
  /**
   * Đích của banner: slug danh mục thật (vd. 'truyen-tranh') hoặc một đường dẫn
   * bắt đầu bằng '/' (vd. '/san-pham'). Slug được tra id qua API danh mục sẵn có.
   */
  to: string
  /** Ảnh cần tải ngay (banner đầu trang). Mặc định là lazy. */
  eager?: boolean
  /** Tên class CSS bổ sung (chỉ dùng cho Banner component). */
  className?: string
}

/** Danh sách slide của banner lớn — 3 slide, thứ tự và liên kết đã định sẵn. */
const HERO_SLIDES: BannerImage[] = [
  {
    src: '/banners/hero3.jpg',
    alt: 'Đại tiệc Giáng sinh',
    to: '/san-pham',
    eager: true,
  },
  { src: '/banners/hero.jpg', alt: 'Hội sách cuối năm', to: 'sach' },
  { src: '/banners/hero2.jpg', alt: 'Thế giới truyện tranh', to: 'truyen-tranh' },
]

const SIDE_BANNERS: BannerImage[] = [
  { src: '/banners/banner-giang-sinh-top.jpg', alt: 'Banner Giáng Sinh - Ưu đãi mùa lễ hội', to: '/san-pham' },
  { src: '/banners/banner-giang-sinh-bottom.jpg', alt: 'Banner Giáng Sinh - Gợi ý quà tặng', to: '/san-pham' },
]

const ROW_BANNERS: BannerImage[] = [
  { src: '/banners/tile1.jpg', alt: 'Sách hay đón Noel', to: 'sach' },
  { src: '/banners/tile2.jpg', alt: 'Thế giới truyện tranh', to: 'truyen-tranh' },
  { src: '/banners/tile3.jpg', alt: 'Gợi ý combo sách', to: 'combo' },
  { src: '/banners/tile4.jpg', alt: 'Đồ dùng học tập', to: 'do-dung-hoc-tap' },
]

const AUTOPLAY_MS = 4000
const SLIDE_MS = 500
const SWIPE_THRESHOLD = 40

/** Tra slug thật của danh mục; khi chưa tải xong hoặc slug đổi thì về trang sản phẩm. */
function resolveTo(to: string, categories: DanhMucNode[]): string {
  if (to.startsWith('/')) return to
  const category = categories.find((item) => item.slug === to)
  return category ? `/san-pham?danhMucId=${category.id}` : '/san-pham'
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  return reduced
}

function useDocumentHidden(): boolean {
  const [hidden, setHidden] = useState(false)

  useEffect(() => {
    const update = () => setHidden(document.visibilityState === 'hidden')
    update()
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])

  return hidden
}

const ARROW_CLASS =
  'absolute top-1/2 z-10 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-white/60 bg-white/90 text-primary shadow-sm transition duration-200 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100'

/**
 * Banner lớn dạng carousel: tự chuyển mỗi 4 giây bằng transform, có mũi tên,
 * chấm chọn slide và vuốt trên điện thoại. Dùng clone đầu/cuối để vòng lặp
 * liền mạch; không thư viện ngoài.
 */
function HeroCarousel({
  slides,
  categories,
}: {
  slides: BannerImage[]
  categories: DanhMucNode[]
}) {
  const count = slides.length
  const reducedMotion = usePrefersReducedMotion()
  const documentHidden = useDocumentHidden()

  // pos chạy 0..count+1: 0 và count+1 là bản sao để chuyển slide vòng tròn.
  const [pos, setPos] = useState(1)
  const [animate, setAnimate] = useState(true)
  const [paused, setPaused] = useState(false)
  const touchStart = useRef<{ x: number; y: number } | null>(null)
  const suppressClick = useRef(false)

  const active = ((pos - 1) % count + count) % count

  // Tự chuyển slide; dừng khi rê chuột, khi tab bị ẩn hoặc người dùng giảm chuyển động.
  useEffect(() => {
    if (paused || documentHidden || reducedMotion) return
    const timer = window.setTimeout(() => {
      setPos((current) => Math.min(current + 1, count + 1))
    }, AUTOPLAY_MS)
    return () => window.clearTimeout(timer)
  }, [pos, paused, documentHidden, reducedMotion, count])

  // Đến bản sao đầu/cuối thì nhảy im lặng về slide thật tương ứng.
  useEffect(() => {
    if (pos > 0 && pos < count + 1) return
    const timer = window.setTimeout(
      () => {
        setAnimate(false)
        setPos(pos === 0 ? count : 1)
      },
      animate && !reducedMotion ? SLIDE_MS + 20 : 0,
    )
    return () => window.clearTimeout(timer)
  }, [pos, animate, reducedMotion, count])

  // Bật lại transition sau khi đã nhảy im lặng.
  useEffect(() => {
    if (animate) return
    const timer = window.setTimeout(() => setAnimate(true), 40)
    return () => window.clearTimeout(timer)
  }, [animate])

  const go = (delta: number) => {
    setPos((current) => Math.min(count + 1, Math.max(0, current + delta)))
  }

  const goTo = (index: number) => setPos(index + 1)

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    suppressClick.current = false
    const touch = event.touches[0]
    if (touch) touchStart.current = { x: touch.clientX, y: touch.clientY }
  }

  const handleTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const start = touchStart.current
    touchStart.current = null
    const touch = event.changedTouches[0]
    if (!start || !touch) return

    const deltaX = touch.clientX - start.x
    const deltaY = touch.clientY - start.y
    if (Math.abs(deltaX) < SWIPE_THRESHOLD || Math.abs(deltaX) <= Math.abs(deltaY)) return

    suppressClick.current = true
    go(deltaX < 0 ? 1 : -1)
  }

  // Chặn điều hướng do cú chạm cuối của thao tác vuốt gây ra.
  const handleClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (!suppressClick.current) return
    suppressClick.current = false
    event.preventDefault()
    event.stopPropagation()
  }

  const track = [slides[count - 1], ...slides, slides[0]]

  return (
    <div
      className="group relative aspect-[16/9] w-full touch-pan-y overflow-hidden rounded-[10px] border border-line/60 shadow-[0_6px_18px_rgba(20,30,90,0.10)] min-[900px]:aspect-auto min-[900px]:h-[clamp(260px,30vw,410px)]"
      role="region"
      aria-roledescription="carousel"
      aria-label="Banner khuyến mãi nổi bật"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onClickCapture={handleClickCapture}
    >
      <div
        className="flex h-full w-full will-change-transform"
        style={{
          transform: `translate3d(-${pos * 100}%, 0, 0)`,
          transition: `transform ${animate && !reducedMotion ? SLIDE_MS : 0}ms ease-out`,
        }}
      >
        {track.map((slide, index) => {
          const isActive = index === pos
          return (
            <Link
              key={`${slide.src}-${index}`}
              to={resolveTo(slide.to, categories)}
              aria-hidden={!isActive}
              tabIndex={isActive ? undefined : -1}
              draggable={false}
              className="relative h-full w-full shrink-0"
            >
              <img
                src={slide.src}
                alt={slide.alt}
                loading={index === 1 ? 'eager' : 'lazy'}
                decoding="async"
                draggable={false}
                className="h-full w-full object-cover object-left"
              />
            </Link>
          )
        })}
      </div>

      <button
        type="button"
        aria-label="Slide trước"
        onClick={() => go(-1)}
        className={`${ARROW_CLASS} left-2 sm:left-3`}
      >
        <span className="rotate-180">
          <Chevron />
        </span>
      </button>

      <button
        type="button"
        aria-label="Slide sau"
        onClick={() => go(1)}
        className={`${ARROW_CLASS} right-2 sm:right-3`}
      >
        <Chevron />
      </button>

      <div className="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex items-center justify-center">
        <div className="pointer-events-auto flex items-center gap-1.5 rounded-full bg-black/25 px-2.5 py-1 backdrop-blur-[2px]">
          {slides.map((slide, index) => {
            const isActive = index === active
            return (
              <button
                key={`dot-${slide.src}`}
                type="button"
                onClick={() => goTo(index)}
                aria-label={`Chuyển đến slide ${index + 1}`}
                aria-current={isActive ? 'true' : undefined}
                className="grid h-5 w-5 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <span
                  className={`block h-1.5 rounded-full transition-all duration-300 ${
                    isActive ? 'w-4 bg-white' : 'w-1.5 bg-white/70 hover:bg-white'
                  }`}
                />
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function Chevron() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 5l7 7-7 7" />
    </svg>
  )
}

function Banner({
  image,
  categories,
  className = '',
  objectPosition,
}: {
  image: BannerImage
  categories: DanhMucNode[]
  className?: string
  objectPosition?: string
}) {
  return (
    <Link
      to={resolveTo(image.to, categories)}
      className={`group block overflow-hidden rounded-[10px] border border-line/60 shadow-[0_4px_14px_rgba(20,30,90,0.08)] transition-[transform,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:shadow-[0_10px_24px_rgba(20,30,90,0.14)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${className}`}
    >
      <img
        src={image.src}
        alt={image.alt}
        loading={image.eager ? 'eager' : 'lazy'}
        decoding="async"
        className="block h-full w-full object-cover object-left"
        style={objectPosition ? { objectPosition } : undefined}
      />
    </Link>
  )
}

function TileSnow() {
  return (
    <svg
      className="pointer-events-none absolute -bottom-1 -left-1 z-20 h-10 w-16 text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.08)]"
      viewBox="0 0 80 48"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M0 48V28c6 2 10-2 16 0s10 8 18 6 10-10 20-8 14 10 26 6v16H0Z" opacity="0.98" />
      <path d="M0 48v-8c8 2 14-4 22-2s12 8 22 6 14-8 24-4 10 8 12 8H0Z" opacity="0.9" />
      <circle cx="10" cy="24" r="3.5" opacity="0.95" />
      <circle cx="28" cy="18" r="2.5" opacity="0.9" />
      <circle cx="52" cy="20" r="3" opacity="0.92" />
    </svg>
  )
}

function NoelTileBanner({ image, categories }: { image: BannerImage; categories: DanhMucNode[] }) {
  return (
    <Link
      to={resolveTo(image.to, categories)}
      className="group relative block rounded-[12px] border-[5px] border-[#b91c1c] bg-[#b91c1c] p-0 shadow-[0_6px_16px_rgba(120,20,20,0.16)] ring-1 ring-inset ring-[#fde68a]/80 transition-[transform,box-shadow] duration-300 ease-out hover:-translate-y-1 hover:shadow-[0_14px_28px_rgba(120,20,20,0.24)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
    >
      <div className="relative aspect-[1.55] overflow-hidden rounded-[6px] bg-[#fff8f5]">
        <div className="noel-tile-float h-full w-full">
          <img
            src={image.src}
            alt={image.alt}
            loading={image.eager ? 'eager' : 'lazy'}
            decoding="async"
            className="block h-full w-full object-cover object-left transition-[transform,filter] duration-500 ease-out group-hover:scale-[1.06] group-hover:brightness-[1.04]"
          />
        </div>
        <div className="noel-tile-shimmer" aria-hidden="true" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/10 via-transparent to-transparent opacity-60" />
      </div>

      <span className="noel-cta-pulse absolute bottom-2 right-2 z-20 inline-flex items-stretch overflow-hidden rounded-[3px] border border-[#d42b2b] bg-white shadow-[0_2px_8px_rgba(185,28,28,0.14)]">
        <span className="grid w-6 place-items-center bg-[#d71920] text-white">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12h14" />
            <path d="m13 6 6 6-6 6" />
          </svg>
        </span>
        <span className="px-2 py-1 text-[10px] font-extrabold uppercase tracking-[0.06em] text-[#d71920] sm:text-[11px]">
          Mua ngay
        </span>
      </span>

      <TileSnow />
    </Link>
  )
}

/**
 * Khu banner trang chủ theo thiết kế Noel: carousel banner lớn + 2 banner phụ
 * bên phải, bên dưới là hàng 4 banner. Ảnh tĩnh nằm trong public/banners
 * (không base64, không URL ngoài), không gọi thêm API — liên kết danh mục dùng
 * slug sẵn có.
 */
export function HomeBanners({ categories }: HomeBannersProps) {
  return (
    <section aria-label="Banner chiến dịch" className="flex flex-col gap-3">
      {/* Hàng trên: carousel (cột 1) + 2 banner phụ (cột 2) trên 900px+, mobile full-width */}
      <div className="grid grid-cols-1 gap-3 min-[900px]:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <HeroCarousel slides={HERO_SLIDES} categories={categories} />

        <div className="grid grid-cols-2 gap-3 min-[900px]:grid-cols-1 min-[900px]:grid-rows-[1.2fr_0.8fr]">
          {SIDE_BANNERS.map((image) => (
            <Banner
              key={image.src}
              image={image}
              categories={categories}
              className="aspect-[2.12/1] min-h-0 h-full min-[900px]:aspect-auto"
              objectPosition="center center"
            />
          ))}
        </div>
      </div>

      {/* Hàng dưới: 4 tile danh mục (khung Noel) */}
      <div className="grid grid-cols-2 gap-3 min-[900px]:grid-cols-4">
        {ROW_BANNERS.map((image) => (
          <NoelTileBanner key={image.src} image={image} categories={categories} />
        ))}
      </div>
    </section>
  )
}
