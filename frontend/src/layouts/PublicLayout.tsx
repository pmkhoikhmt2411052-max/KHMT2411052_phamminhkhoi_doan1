import { Avatar, Badge, Button, Drawer, Dropdown, Layout, type MenuProps } from 'antd'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { Logo } from '../components/Logo'
import { useAuth } from '../routes/AuthContext'
import { useCart } from '../routes/CartContext'
import { ROLE_HOME, ROLE_LABELS, type Role } from '../services/auth.service'
import { catalogService, type DanhMucNode } from '../services/catalog.service'

const { Content, Footer } = Layout

/**
 * Khung storefront công khai: header một hàng, tìm kiếm, mega menu danh mục,
 * tài khoản/giỏ hàng bên phải và footer nhiều cột.
 */
export function PublicLayout() {
  const { status, user, role, signOut } = useAuth()
  const { soLuong: cartCount } = useCart()
  const navigate = useNavigate()
  const location = useLocation()

  const [categories, setCategories] = useState<DanhMucNode[]>([])
  const [megaOpen, setMegaOpen] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [newsletterEmail, setNewsletterEmail] = useState('')
  const [newsletterDone, setNewsletterDone] = useState(false)
  const categoryMenuRef = useRef<HTMLDivElement | null>(null)
  const [activeCategoryId, setActiveCategoryId] = useState<number | 'all'>('all')

  useEffect(() => {
    if (categories.length === 0) {
      setActiveCategoryId('all')
      return
    }
    setActiveCategoryId((current) => {
      if (current === 'all') return 'all'
      return categories.some((item) => item.id === current) ? current : 'all'
    })
  }, [categories])

  const displayName = user?.khachHang?.hoTen ?? user?.taiKhoan.username ?? 'Khách hàng'
  const isCustomer = status === 'authenticated' && role === 'KHACH_HANG'
  /** Guest bấm "Đơn đặt trước" sẽ được RequireAuth đưa tới đăng nhập rồi quay lại đúng trang. */
  const showOrderNav = status !== 'authenticated' || role === 'KHACH_HANG'
  const canUseCart = !role || role === 'KHACH_HANG'
  const sanPhamActive = location.pathname === '/san-pham' || location.pathname.startsWith('/san-pham/')
  const homeActive = location.pathname === '/'
  const cartActive = location.pathname === '/gio-hang'
  const ordersActive = location.pathname === '/don-hang' || location.pathname.startsWith('/don-hang/')

  useEffect(() => {
    let active = true
    catalogService
      .danhMuc()
      .then((rows) => {
        if (!active) return
        setCategories(rows)
      })
      .catch(() => {
        if (active) setCategories([])
      })
    return () => {
      active = false
    }
  }, [])

  // Đồng bộ ô tìm kiếm với ?q= trên trang danh sách; xóa từ khóa khi rời trang.
  useEffect(() => {
    const q =
      location.pathname === '/san-pham'
        ? new URLSearchParams(location.search).get('q') ?? ''
        : ''
    setKeyword(q)
  }, [location.pathname, location.search])

  useEffect(() => {
    setMegaOpen(false)
    setMobileOpen(false)
  }, [location.pathname, location.search])

  // Đóng menu danh mục khi bấm ra ngoài hoặc nhấn Escape.
  useEffect(() => {
    if (!megaOpen) return
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null
      if (categoryMenuRef.current && target && !categoryMenuRef.current.contains(target)) {
        setMegaOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMegaOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [megaOpen])

  const closeMobile = () => setMobileOpen(false)

  const handleLogout = () => {
    signOut()
    navigate('/', { replace: true })
  }

  const submitSearch = (event: FormEvent) => {
    event.preventDefault()
    const term = keyword.trim()
    navigate(term ? `/san-pham?q=${encodeURIComponent(term)}` : '/san-pham')
    setMegaOpen(false)
    setMobileOpen(false)
  }

  const handleNewsletterSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!newsletterEmail.trim()) return
    setNewsletterDone(true)
  }

  const accountItems: MenuProps['items'] = [
    {
      key: 'account-label',
      label: (
        <div className="px-1 py-0.5">
          <p className="max-w-48 truncate text-sm font-semibold text-ink">{displayName}</p>
          {role && <p className="text-xs text-muted">{ROLE_LABELS[role as Role]}</p>}
        </div>
      ),
      disabled: true,
    },
    { type: 'divider' },
    { key: 'home', label: 'Trang chủ cửa hàng' },
    ...(isCustomer
      ? [
          { key: 'cart', label: 'Giỏ hàng' },
          { key: 'orders', label: 'Đơn hàng của tôi' },
          { key: 'dat-truoc', label: 'Đơn đặt trước' },
        ]
      : []),
    ...(role && role !== 'KHACH_HANG' ? [{ key: 'workspace', label: 'Trang làm việc' }] : []),
    { type: 'divider' as const },
    { key: 'logout', danger: true, label: 'Đăng xuất' },
  ]

  const onAccountClick: MenuProps['onClick'] = ({ key }) => {
    if (key === 'logout') {
      handleLogout()
      return
    }
    if (key === 'home') navigate('/')
    if (key === 'cart') navigate('/gio-hang')
    if (key === 'orders') navigate('/don-hang')
    if (key === 'dat-truoc') navigate('/dat-truoc')
    if (key === 'workspace' && role) navigate(ROLE_HOME[role])
  }

  const searchInput = (
    <input
      value={keyword}
      onChange={(event) => setKeyword(event.target.value)}
      aria-label="Tìm kiếm sản phẩm"
      placeholder="Tìm sách, tác giả, mã sản phẩm..."
      className="min-w-0 flex-1 border-0 bg-transparent text-sm text-ink outline-none placeholder:text-muted"
    />
  )

  const searchButton = (
    <button
      type="submit"
      className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-primary text-white transition hover:bg-primary-hover"
      aria-label="Tìm kiếm"
    >
      <Icon name="search" size={17} className="!text-white" />
    </button>
  )

  return (
    <Layout className="min-h-screen bg-white">
      <header className="sticky top-0 z-40 bg-primary h-16 flex items-center justify-between px-4 py-2">
        <div className="flex items-center gap-2 flex-wrap">
          <Link
            to="/"
            className="flex shrink-0 items-center"
            aria-label="BookMark - Về trang chủ"
          >
            <Logo className="h-9 sm:h-10 brightness-0 invert" />
          </Link>

          <div
            ref={categoryMenuRef}
            className="relative hidden lg:block"
          >
            <button
              type="button"
              className={`inline-flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-white transition hover:bg-white/10 ${megaOpen ? 'bg-white/10' : ''}`}
              onClick={() => setMegaOpen((value) => !value)}
              aria-expanded={megaOpen}
              aria-haspopup="true"
            >
              <Icon name="grid" size={18} />
              <span>Danh mục</span>
              <Icon name="chevron" size={14} className={`transition ${megaOpen ? 'rotate-90' : ''}`} />
            </button>

            {megaOpen && (() => {
              const activeCategory = activeCategoryId === 'all'
                ? null
                : categories.find((item) => item.id === activeCategoryId) ?? null
              const activeName = activeCategory?.tenDanhMuc ?? 'Tất cả sản phẩm'
              const activeLink = activeCategory ? `/san-pham?danhMucId=${activeCategory.id}` : '/san-pham'
              const activeChildren = activeCategory?.con ?? []
              const getCategoryIcon = (name: string) => {
                const key = name.toLowerCase()
                if (key.includes('truyện tranh') || key.includes('manga') || key.includes('comic')) return 'bookOpen' as const
                if (key.includes('đồ dùng') || key.includes('văn phòng') || key.includes('dụng cụ')) return 'pencil' as const
                if (key.includes('bộ truyện')) return 'layers' as const
                if (key.includes('combo') || key.includes('ưu đãi')) return 'gift' as const
                if (key.includes('sách') || key.includes('tiểu thuyết') || key.includes('tâm lý') || key.includes('kỹ năng') || key.includes('văn học')) return 'bookOpen' as const
                return 'book' as const
              }
              const quickFilters = [
                { label: 'Mới cập nhật', to: '/san-pham?sort=ngayTao&order=desc', icon: 'bookOpen' as const },
                { label: 'Giá tốt dưới 100.000đ', to: '/san-pham?sort=giaBan&order=asc', icon: 'gift' as const },
                { label: 'Sẵn hàng giao ngay', to: '/san-pham', icon: 'truck' as const },
                { label: 'Ưu đãi thành viên', to: '/san-pham', icon: 'user' as const },
              ]

              return (
                <div className="absolute left-0 top-full z-50 mt-2 w-[820px] max-w-[92vw] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
                  <div className="flex min-h-[360px]">
                    <div className="w-64 shrink-0 border-r border-slate-200/80 bg-slate-50/90 p-3">
                      <p className="px-3 pb-2 text-[11px] font-bold uppercase tracking-wide text-slate-400">Danh mục sản phẩm</p>
                      <div className="space-y-1">
                        <button
                          type="button"
                          onMouseEnter={() => setActiveCategoryId('all')}
                          onClick={() => setActiveCategoryId('all')}
                          className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition ${activeCategoryId === 'all' ? 'bg-white font-semibold text-[#183bff] shadow-sm ring-1 ring-slate-200/70' : 'text-slate-700 hover:bg-white/80 hover:text-[#183bff]'}`}
                        >
                          <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${activeCategoryId === 'all' ? 'bg-blue-50 text-[#183bff]' : 'bg-white text-slate-500 ring-1 ring-slate-200/70'}`}>
                            <Icon name="grid" size={16} />
                          </span>
                          <span className="min-w-0 flex-1 truncate">Tất cả sản phẩm</span>
                          <Icon name="chevron" size={14} className={activeCategoryId === 'all' ? 'text-[#183bff]' : 'text-slate-400'} />
                        </button>

                        {categories.map((parent) => {
                          const isActive = activeCategoryId === parent.id
                          const iconName = getCategoryIcon(parent.tenDanhMuc)
                          return (
                            <button
                              key={`mega-left-${parent.id}`}
                              type="button"
                              onMouseEnter={() => setActiveCategoryId(parent.id)}
                              onClick={() => setActiveCategoryId(parent.id)}
                              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition ${isActive ? 'bg-white font-semibold text-[#183bff] shadow-sm ring-1 ring-slate-200/70' : 'text-slate-700 hover:bg-white/80 hover:text-[#183bff]'}`}
                            >
                              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${isActive ? 'bg-blue-50 text-[#183bff]' : 'bg-white text-slate-500 ring-1 ring-slate-200/70'}`}>
                                <Icon name={iconName} size={16} />
                              </span>
                              <span className="min-w-0 flex-1 truncate">{parent.tenDanhMuc}</span>
                              <Icon name="chevron" size={14} className={isActive ? 'text-[#183bff]' : 'text-slate-400'} />
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col justify-between bg-white p-5">
                      <div>
                        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Danh mục đang chọn</p>
                            <h3 className="mt-1 truncate text-lg font-bold text-slate-900">{activeName}</h3>
                          </div>
                          <Link
                            to={activeLink}
                            onClick={() => setMegaOpen(false)}
                            className="shrink-0 text-sm font-semibold text-[#183bff] transition hover:underline"
                          >
                            Xem tất cả
                          </Link>
                        </div>

                        {activeCategory && activeChildren.length > 0 ? (
                          <div className="mt-4 grid grid-cols-2 gap-2.5">
                            {activeChildren.map((child) => (
                              <Link
                                key={`mega-child-${child.id}`}
                                to={`/san-pham?danhMucId=${child.id}`}
                                onClick={() => setMegaOpen(false)}
                                className="group flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3 transition hover:border-[#183bff]/40 hover:bg-blue-50/50"
                              >
                                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-[#183bff] ring-1 ring-slate-200/70">
                                  <Icon name="book" size={16} />
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-sm font-medium text-slate-800 group-hover:text-[#183bff]">{child.tenDanhMuc}</span>
                                  <span className="block text-xs text-slate-500">Khám phá ngay</span>
                                </span>
                                <Icon name="chevron" size={14} className="shrink-0 text-slate-400 group-hover:text-[#183bff]" />
                              </Link>
                            ))}
                          </div>
                        ) : (
                          <div className="mt-4">
                            <p className="mb-3 text-sm text-slate-500">
                              {activeCategory
                                ? 'Danh mục này chưa có danh mục con. Khám phá nhanh theo gợi ý bên dưới.'
                                : 'Chọn một danh mục để xem chi tiết, hoặc khám phá nhanh theo gợi ý bên dưới.'}
                            </p>
                            <div className="grid grid-cols-2 gap-2.5">
                              {quickFilters.map((item) => (
                                <Link
                                  key={item.label}
                                  to={item.to}
                                  onClick={() => setMegaOpen(false)}
                                  className="group flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3 transition hover:border-[#183bff]/40 hover:bg-blue-50/50"
                                >
                                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-[#183bff] ring-1 ring-slate-200/70">
                                    <Icon name={item.icon} size={16} />
                                  </span>
                                  <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm font-medium text-slate-800 group-hover:text-[#183bff]">{item.label}</span>
                                    <span className="block text-xs text-slate-500">Khám phá ngay</span>
                                  </span>
                                  <Icon name="chevron" size={14} className="shrink-0 text-slate-400 group-hover:text-[#183bff]" />
                                </Link>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />100% Sách chính hãng</span>
                        <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-[#183bff]" />Freeship đơn từ 250K</span>
                        <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" />Đổi trả 30 ngày</span>
                      </div>
                    </div>
                  </div>
                </div>
              )
            })()}
          </div>
        </div>

        <div className="hidden min-w-0 flex-1 md:block">
          <form onSubmit={submitSearch} className="min-w-0 flex-1">
            <div className="flex h-11 items-center gap-2 rounded-lg bg-white pl-4 pr-1 shadow-sm ring-1 ring-white/30 transition focus-within:ring-2 focus-within:ring-white/70">
              {searchInput}
              {searchButton}
            </div>
          </form>
        </div>

        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          {canUseCart && (
            <button
              type="button"
              onClick={() => {
                if (isCustomer) navigate('/gio-hang')
                else navigate('/dang-nhap')
              }}
              className="relative grid h-10 w-10 place-items-center rounded-lg text-white transition hover:bg-white/10"
              aria-label="Giỏ hàng"
            >
              <Badge count={isCustomer ? cartCount : 0} size="small" offset={[-2, 2]}>
                <Icon name="cart" size={20} className="!text-white" />
              </Badge>
            </button>
          )}

          {status === 'authenticated' ? (
            <Dropdown menu={{ items: accountItems, onClick: onAccountClick }} trigger={['click']} placement="bottomRight">
              <button
                type="button"
                className="flex items-center gap-2 rounded-lg px-1.5 py-1.5 text-white transition hover:bg-white/10"
                aria-label="Tài khoản"
              >
                <Avatar size={30} className="!bg-white/20 !text-white ring-1 ring-white/25" icon={<Icon name="user" size={16} />} />
                <span className="hidden max-w-28 truncate text-sm font-medium lg:inline">{displayName}</span>
                <Icon name="chevron" size={12} className="hidden rotate-90 opacity-80 lg:inline" />
              </button>
            </Dropdown>
          ) : (
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => navigate('/dang-nhap')}
                className="hidden h-10 items-center gap-2 rounded-lg px-2 text-sm font-medium text-white transition hover:bg-white/10 sm:inline-flex"
              >
                <Icon name="user" size={17} />
                <span className="hidden lg:inline">Đăng nhập</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/dang-nhap')}
                className="grid h-10 w-10 place-items-center rounded-lg text-white transition hover:bg-white/10 sm:hidden"
                aria-label="Đăng nhập"
              >
                <Icon name="user" size={20} />
              </button>
              <Button
                size="middle"
                onClick={() => navigate('/dang-ky')}
                className="!hidden !h-10 !rounded-lg !border-white !bg-white !px-4 !text-sm !font-semibold !text-primary hover:!border-surface hover:!bg-surface sm:!inline-flex"
              >
                Đăng ký
              </Button>
            </div>
          )}
        </div>
      </header>

      <Content className="mx-auto w-full max-w-7xl px-4 py-6">
        <Outlet />
      </Content>

      <Footer className="!bg-transparent !px-0 !py-0">
        <div className="mx-auto w-full max-w-7xl px-4 pb-6">
          <div className="mt-2 rounded-xl bg-gradient-to-r from-[#183bff] to-[#2563eb] px-4 py-4 shadow-sm sm:px-6">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-3 text-white">
                <span className="grid h-10 w-10 place-items-center rounded-lg bg-white/15">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>
                </span>
                <p className="text-sm font-bold uppercase tracking-wide sm:text-base">ĐĂNG KÝ NHẬN BẢN TIN</p>
              </div>
              <form onSubmit={handleNewsletterSubmit} className="flex w-full flex-col gap-2 sm:flex-row lg:max-w-[620px]">
                <input type="email" value={newsletterEmail} onChange={(e) => { setNewsletterEmail(e.target.value); setNewsletterDone(false) }} placeholder="Nhập địa chỉ email của bạn" aria-label="Email nhận bản tin" className="h-11 min-w-0 flex-1 rounded-md border-0 bg-white px-4 text-sm text-ink outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-white/60" />
                <button type="submit" className="h-11 shrink-0 rounded-md bg-[#f97316] px-6 text-sm font-bold text-white transition hover:bg-[#ea580c]">Đăng ký</button>
              </form>
            </div>
            {newsletterDone && newsletterEmail.trim() && (<p className="mt-2 text-sm text-orange-50">Đã ghi nhận email đăng ký. Cảm ơn bạn!</p>)}
          </div>

          <div className="mt-4 rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm lg:p-8">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="lg:col-span-4 lg:border-r lg:border-slate-200 lg:pr-6">
                <Link to="/" className="inline-flex items-center" aria-label="BookMark về trang chủ">
                  <Logo className="h-12 w-auto" />
                </Link>
                <p className="mt-4 text-sm leading-relaxed text-slate-600">BookMark là nhà sách trực tuyến dành cho sách, truyện tranh và đồ dùng học tập. Chúng tôi mang đến trải nghiệm mua sách tiện lợi, minh bạch và đáng tin cậy.</p>
                <p className="mt-3 text-sm leading-relaxed text-slate-600"><span className="font-semibold text-slate-800">Địa chỉ:</span> 123 Nguyễn Văn Cừ, Quận 5, TP. Hồ Chí Minh</p>

                <div className="mt-4 inline-flex items-center gap-2 rounded-md border border-[#0066b3]/20 bg-[#0066b3] px-3 py-2 text-white shadow-sm">
                  <span className="grid h-5 w-5 place-items-center rounded-full bg-white text-[#0066b3]">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4 10-10" /></svg>
                  </span>
                  <span className="text-[11px] font-bold uppercase tracking-wide">Đã thông báo Bộ Công Thương</span>
                </div>

                <div className="mt-4 flex items-center gap-3">
                  <a href="https://www.facebook.com" target="_blank" rel="noreferrer" aria-label="Facebook" className="grid h-9 w-9 place-items-center rounded-full bg-[#1877F2] text-white shadow-sm transition hover:brightness-110">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M22 12a10 10 0 1 0-11.56 9.88v-6.99H7.9V12h2.54V9.8c0-2.5 1.49-3.89 3.77-3.89 1.09 0 2.24.2 2.24.2v2.46H15.2c-1.24 0-1.63.77-1.63 1.56V12h2.78l-.44 2.89h-2.34v6.99A10 10 0 0 0 22 12Z"/></svg>
                  </a>
                  <a href="https://www.instagram.com" target="_blank" rel="noreferrer" aria-label="Instagram" className="grid h-9 w-9 place-items-center rounded-full text-white shadow-sm transition hover:brightness-110" style={{ background: 'linear-gradient(45deg,#f9ce34,#ee2a7b,#6228d7)' }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>
                  </a>
                  <a href="https://www.youtube.com" target="_blank" rel="noreferrer" aria-label="YouTube" className="grid h-9 w-9 place-items-center rounded-full bg-[#FF0000] text-white shadow-sm transition hover:brightness-110">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M23 12s0-3.2-.4-4.7a3 3 0 0 0-2.1-2.1C19 4.8 12 4.8 12 4.8s-7 0-8.5.4a3 3 0 0 0-2.1 2.1C1 8.8 1 12 1 12s0 3.2.4 4.7a3 3 0 0 0 2.1 2.1c1.5.4 8.5.4 8.5.4s7 0 8.5-.4a3 3 0 0 0 2.1-2.1c.4-1.5.4-4.7.4-4.7ZM9.8 15.5v-7l5.6 3.5-5.6 3.5Z"/></svg>
                  </a>
                  <a href="https://www.tiktok.com" target="_blank" rel="noreferrer" aria-label="TikTok" className="relative grid h-9 w-9 place-items-center rounded-full bg-[#0F172A] text-white shadow-sm transition hover:brightness-110">
                    <span className="absolute inset-0 rounded-full ring-1 ring-[#25F4EE]/40" aria-hidden="true"></span>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 3h2.2c.2 1.4 1 2.7 2.2 3.6 1 .7 2.1 1.1 3.3 1.2V10a8.3 8.3 0 0 1-4.8-1.5v6.7A5.7 5.7 0 1 1 11.2 9.5v2.5a3.2 3.2 0 1 0 2.3 3V3Z"/></svg>
                  </a>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <span className="inline-flex items-center gap-2.5 rounded-lg bg-[#111827] px-3.5 py-2 text-white shadow-sm transition hover:bg-black">
                    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                      <path fill="#34A853" d="M2 4.5 13 12 2 19.5V4.5Z"/>
                      <path fill="#4285F4" d="m13 12 3.2-3.2L4.2 2.2A2 2 0 0 0 2 4v.5L13 12Z"/>
                      <path fill="#FBBC05" d="m13 12 3.2 3.2 3.3-1.9c1-.6 1-2 0-2.6l-3.3-1.9L13 12Z"/>
                      <path fill="#EA4335" d="M2 19.5V20c0 1.5 1.6 2.4 2.9 1.6l11.3-6.4L13 12 2 19.5Z"/>
                    </svg>
                    <span className="leading-none">
                      <span className="block text-[9px] uppercase tracking-wide text-white/70">Tải trên</span>
                      <span className="block text-sm font-semibold">Google Play</span>
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-2.5 rounded-lg bg-[#111827] px-3.5 py-2 text-white shadow-sm transition hover:bg-black">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.4 12.5c0-2 1.7-3 1.8-3.1-1-1.4-2.5-1.6-3-1.6-1.3-.1-2.5.8-3.1.8-.7 0-1.7-.8-2.8-.7-1.4 0-2.8.8-3.5 2.1-1.5 2.6-.4 6.5 1 8.6.7 1 1.5 2.1 2.6 2.1 1 0 1.4-.7 2.7-.7 1.2 0 1.6.7 2.7.7 1.1 0 1.9-1 2.5-2 .8-1.1 1.1-2.2 1.1-2.3 0 0-2-.8-2-3.9ZM14.3 6.4c.6-.7 1-1.7.9-2.7-.8 0-1.9.6-2.5 1.3-.5.6-1 1.7-.9 2.6 1 .1 1.9-.5 2.5-1.2Z"/></svg>
                    <span className="leading-none">
                      <span className="block text-[9px] uppercase tracking-wide text-white/70">Tải trên</span>
                      <span className="block text-sm font-semibold">App Store</span>
                    </span>
                  </span>
                </div>
              </div>

              <div className="lg:col-span-8">
                <div className="grid grid-cols-2 gap-6 sm:grid-cols-3">
                  <div>
                    <h3 className="text-sm font-bold uppercase tracking-wide text-slate-800">DỊCH VỤ</h3>
                    <div className="mt-1.5 mb-3 h-0.5 w-8 bg-[#183bff]"></div>
                    <ul className="space-y-2 text-sm text-slate-600">
                      <li><Link to="/" className="transition hover:text-[#183bff]">Điều khoản sử dụng</Link></li>
                      <li><Link to="/" className="transition hover:text-[#183bff]">Chính sách bảo mật thông tin cá nhân</Link></li>
                      <li><Link to="/" className="transition hover:text-[#183bff]">Chính sách bảo mật thanh toán</Link></li>
                      <li><Link to="/" className="transition hover:text-[#183bff]">Giới thiệu BookMark</Link></li>
                      <li><Link to="/san-pham" className="transition hover:text-[#183bff]">Hệ thống nhà sách</Link></li>
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-sm font-bold uppercase tracking-wide text-slate-800">HỖ TRỢ</h3>
                    <div className="mt-1.5 mb-3 h-0.5 w-8 bg-[#183bff]"></div>
                    <ul className="space-y-2 text-sm text-slate-600">
                      <li><Link to="/don-hang" className="transition hover:text-[#183bff]">Chính sách đổi - trả - hoàn tiền</Link></li>
                      <li><Link to="/don-hang" className="transition hover:text-[#183bff]">Chính sách bảo hành - bồi hoàn</Link></li>
                      <li><Link to="/san-pham" className="transition hover:text-[#183bff]">Chính sách vận chuyển</Link></li>
                      <li><Link to="/san-pham" className="transition hover:text-[#183bff]">Chính sách khách sỉ</Link></li>
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-sm font-bold uppercase tracking-wide text-slate-800">TÀI KHOẢN CỦA TÔI</h3>
                    <div className="mt-1.5 mb-3 h-0.5 w-8 bg-[#183bff]"></div>
                    <ul className="space-y-2 text-sm text-slate-600">
                      <li><Link to={status === 'authenticated' ? '/' : '/dang-nhap'} className="transition hover:text-[#183bff]">Đăng nhập / Tạo mới tài khoản</Link></li>
                      <li><Link to={status === 'authenticated' ? '/don-hang' : '/dang-nhap'} className="transition hover:text-[#183bff]">Thay đổi địa chỉ khách hàng</Link></li>
                      <li><Link to={status === 'authenticated' ? '/don-hang' : '/dang-nhap'} className="transition hover:text-[#183bff]">Chi tiết tài khoản</Link></li>
                      <li><Link to="/don-hang" className="transition hover:text-[#183bff]">Lịch sử mua hàng</Link></li>
                    </ul>
                  </div>
                </div>

                <div className="mt-8">
                  <h3 className="text-sm font-bold uppercase tracking-wide text-slate-800">LIÊN HỆ</h3>
                  <div className="mt-1.5 mb-3 h-0.5 w-8 bg-[#183bff]"></div>
                  <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
                    <span className="inline-flex items-center gap-2"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 21s-7-6.2-7-11a7 7 0 1 1 14 0c0 4.8-7 11-7 11Z"/><circle cx="12" cy="10" r="2.7"/></svg>123 Nguyễn Văn Cừ, Q.5, TP.HCM</span>
                    <a href="mailto:cskh@bookmark.vn" className="inline-flex items-center gap-2 transition hover:text-[#183bff]"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>cskh@bookmark.vn</a>
                    <a href="tel:19001234" className="inline-flex items-center gap-2 transition hover:text-[#183bff]"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1A19.5 19.5 0 0 1 5.2 12.8 19.8 19.8 0 0 1 2.1 4.1 2 2 0 0 1 4 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.7.7 2.5a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6.1 6.1l1.6-1.3a2 2 0 0 1 2.1-.4c.8.3 1.6.6 2.5.7A2 2 0 0 1 22 17Z"/></svg>Hotline: 1900 1234</a>
                  </div>
                </div>

                <div className="mt-8 space-y-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-500">ĐƠN VỊ VẬN CHUYỂN</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <span className="inline-flex h-9 items-center gap-2 rounded-md border border-orange-200 bg-orange-50 px-3 text-xs font-extrabold tracking-wide">
                        <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#f97316]"></span>
                        <span className="text-[#f97316]">GHN</span>
                        <span className="text-[#1e3a8a]">Express</span>
                      </span>
                      <span className="inline-flex h-9 items-center rounded-md border border-red-100 bg-red-50 px-3 text-xs font-extrabold tracking-wide text-[#ee0033]">Viettel Post</span>
                      <span className="inline-flex h-9 items-center rounded-md border border-orange-100 bg-orange-50 px-3 text-xs font-black italic tracking-wide text-[#ee4d2d]">SPX Express</span>
                      <span className="inline-flex h-9 items-center gap-1 rounded-md border border-amber-100 bg-amber-50 px-3 text-xs font-extrabold tracking-wide">
                        <span className="text-[#f59e0b]">Vietnam</span>
                        <span className="text-[#1e3a8a]">Post</span>
                      </span>
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-500">CỔNG THANH TOÁN</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <span className="inline-flex h-9 items-center gap-1 rounded-md border border-blue-100 bg-blue-50 px-3 text-xs font-extrabold shadow-sm">
                        <span className="text-[#ed1c24]">VN</span>
                        <span className="text-[#005baa]">PAY</span>
                        <span className="ml-0.5 rounded bg-[#005baa] px-1 py-0.5 text-[10px] font-bold text-white">QR</span>
                      </span>
                      <span className="inline-flex h-9 items-center gap-1.5 rounded-md border border-pink-100 bg-pink-50 px-3 text-xs font-extrabold text-[#a50064] shadow-sm">
                        <span className="grid h-4 w-4 place-items-center rounded-sm bg-[#a50064] text-[9px] font-black text-white">m</span>
                        MoMo
                      </span>
                      <span className="inline-flex h-9 items-center gap-1.5 rounded-md border border-orange-100 bg-orange-50 px-3 text-xs font-extrabold text-[#ee4d2d] shadow-sm">
                        <span className="grid h-4 w-4 place-items-center rounded-sm bg-[#ee4d2d] text-[9px] font-black text-white">S</span>
                        ShopeePay
                      </span>
                      <span className="inline-flex h-9 items-center gap-1 rounded-md border border-blue-100 bg-sky-50 px-3 text-xs font-extrabold shadow-sm">
                        <span className="text-[#0068ff]">Zalo</span>
                        <span className="text-[#00b14f]">Pay</span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-400">
              © 2026 BookMark — Hệ thống Nhà sách Trực tuyến. Tất cả quyền được bảo lưu.
            </div>
          </div>
        </div>
      </Footer>

      <Drawer
        open={mobileOpen}
        onClose={closeMobile}
        placement="left"
        width={320}
        title={
          <Link to="/" onClick={closeMobile} className="inline-flex items-center">
            <Logo className="h-9" />
          </Link>
        }
        styles={{ body: { padding: 0 } }}
      >
        <div className="space-y-5 p-4">
          <nav className="space-y-1">
            <Link
              to="/"
              onClick={closeMobile}
              className={`flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium ${
                homeActive ? 'bg-surface text-primary' : 'text-ink hover:bg-surface'
              }`}
            >
              <Icon name="home" size={16} /> Trang chủ
            </Link>
            <Link
              to="/san-pham"
              onClick={closeMobile}
              className={`flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium ${
                sanPhamActive && !location.search.includes('danhMucId')
                  ? 'bg-surface text-primary'
                  : 'text-ink hover:bg-surface'
              }`}
            >
              <Icon name="book" size={16} /> Sản phẩm
            </Link>
            {showOrderNav && (
              <Link
                to="/dat-truoc"
                onClick={closeMobile}
                className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-ink hover:bg-surface"
              >
                <Icon name="package" size={16} /> Đơn đặt trước
              </Link>
            )}
            {isCustomer && (
              <>
                <Link
                  to="/gio-hang"
                  onClick={closeMobile}
                  className={`flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium ${
                    cartActive ? 'bg-surface text-primary' : 'text-ink hover:bg-surface'
                  }`}
                >
                  <Icon name="cart" size={16} /> Giỏ hàng
                </Link>
                <Link
                  to="/don-hang"
                  onClick={closeMobile}
                  className={`flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium ${
                    ordersActive ? 'bg-surface text-primary' : 'text-ink hover:bg-surface'
                  }`}
                >
                  <Icon name="receipt" size={16} /> Đơn hàng của tôi
                </Link>
              </>
            )}
          </nav>

          <div>
            <p className="px-3 text-xs font-semibold uppercase tracking-wide text-muted">Danh mục sản phẩm</p>
            <div className="mt-2 space-y-1">
              {categories.length === 0 && <p className="px-3 text-sm text-muted">Chưa có danh mục.</p>}
              {categories.map((parent) => (
                <div key={`drawer-${parent.id}`}>
                  <Link
                    to={`/san-pham?danhMucId=${parent.id}`}
                    onClick={closeMobile}
                    className="flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-surface hover:text-primary"
                  >
                    {parent.tenDanhMuc}
                    <Icon name="chevron" size={13} />
                  </Link>
                  {parent.con.length > 0 && (
                    <div className="ml-4 space-y-0.5 border-l border-line pl-3">
                      {parent.con.map((child) => (
                        <Link
                          key={`drawer-child-${child.id}`}
                          to={`/san-pham?danhMucId=${child.id}`}
                          onClick={closeMobile}
                          className="block rounded-md px-2 py-1.5 text-sm text-muted hover:bg-surface hover:text-primary"
                        >
                          {child.tenDanhMuc}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {status === 'authenticated' ? (
            <Button block danger onClick={handleLogout} icon={<Icon name="logout" size={15} />}>
              Đăng xuất
            </Button>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Button
                block
                onClick={() => {
                  closeMobile()
                  navigate('/dang-nhap')
                }}
              >
                Đăng nhập
              </Button>
              <Button
                block
                type="primary"
                onClick={() => {
                  closeMobile()
                  navigate('/dang-ky')
                }}
              >
                Đăng ký
              </Button>
            </div>
          )}

          {status === 'authenticated' && (
            <p className="rounded-lg bg-surface px-3 py-2 text-sm font-medium text-primary">{displayName}</p>
          )}
        </div>
      </Drawer>
    </Layout>
  )
}
