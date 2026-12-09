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
 * tài khoản/giỏ hàng bên phải và footer 2 tầng kiểu Fahasa.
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
  const [newsletterMessage, setNewsletterMessage] = useState('')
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

  const handleNewsletterSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!newsletterEmail.trim()) return
    setNewsletterMessage('Cảm ơn bạn đã đăng ký nhận bản tin từ BookMark!')
    setNewsletterEmail('')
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
      type="search"
      name="q"
      value={keyword}
      onChange={(event) => setKeyword(event.target.value)}
      aria-label="Tìm kiếm sản phẩm"
      placeholder="Tìm sách, tác giả, mã sản phẩm..."
      className="min-w-0 flex-1 border-0 bg-transparent text-sm text-ink outline-none placeholder:text-muted focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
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

          <div ref={categoryMenuRef} className="relative hidden lg:block">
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
                          <Link to={activeLink} onClick={() => setMegaOpen(false)} className="shrink-0 text-sm font-semibold text-[#183bff] transition hover:underline">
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
                        <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />Sách chính hãng</span>
                        <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-[#183bff]" />Đóng gói cẩn thận</span>
                        <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" />Hỗ trợ đổi trả theo quy định</span>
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

      {['/dang-nhap', '/dang-ky', '/quen-mat-khau', '/dat-lai-mat-khau'].includes(location.pathname) ? (
        <Content className="bg-[#f1f5f9]">
          <Outlet />
        </Content>
      ) : (
        <Content className="mx-auto w-full max-w-7xl px-4 py-6">
          <Outlet />
        </Content>
      )}

      <Footer className="!bg-transparent !px-0 !py-0">
        <div className="bg-[#183bff] text-white">
          <div className="mx-auto grid max-w-7xl grid-cols-1 gap-5 px-4 py-5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21z"/><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20"/></svg>
              </span>
              <div>
                <p className="text-sm font-semibold text-white">Đa dạng đầu sách hay</p>
                <p className="mt-1 text-xs leading-5 text-blue-100">Tuyển chọn chính hãng tại BookMark</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 7h11v8H3z"/><path d="M14 10h4l3 3v2h-7v-5z"/><circle cx="7.5" cy="18" r="1.7"/><circle cx="17.5" cy="18" r="1.7"/></svg>
              </span>
              <div>
                <p className="text-sm font-semibold text-white">Giao hàng toàn quốc</p>
                <p className="mt-1 text-xs leading-5 text-blue-100">Đóng gói cẩn thận, nhận hàng tận nơi</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3 20 6v6c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V6l8-3Z"/><path d="m9 12 2 2 4-5"/></svg>
              </span>
              <div>
                <p className="text-sm font-semibold text-white">Thanh toán VNPAY an toàn</p>
                <p className="mt-1 text-xs leading-5 text-blue-100">Hỗ trợ thanh toán trực tuyến &amp; COD</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="m8 12 3 3 5-6"/></svg>
              </span>
              <div>
                <p className="text-sm font-semibold text-white">Đổi trả dễ dàng</p>
                <p className="mt-1 text-xs leading-5 text-blue-100">Hỗ trợ đổi sản phẩm lỗi nhanh chóng</p>
              </div>
            </div>
          </div>
        </div>
        <div className="mx-auto w-full max-w-7xl px-4 pb-6">
          {/* Tầng 1: Đăng ký nhận bản tin */}
          <div className="bg-[#9ca3af] rounded-t-2xl px-5 sm:px-8 py-4">
            <div className="flex flex-col md:flex-row items-center justify-center gap-4 md:gap-8">
              <div className="flex items-center gap-3 text-white shrink-0">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3" y="5" width="18" height="14" rx="2" />
                  <path d="m3 7 9 6 9-6" />
                </svg>
                <p className="text-white font-semibold tracking-wide text-sm sm:text-base">ĐĂNG KÝ NHẬN BẢN TIN</p>
              </div>

              <div className="w-full max-w-lg">
                <form onSubmit={handleNewsletterSubmit} className="bg-white rounded-lg p-1 flex items-center w-full shadow-xs">
                  <input
                    type="email"
                    value={newsletterEmail}
                    onChange={(event) => {
                      setNewsletterEmail(event.target.value)
                      if (newsletterMessage) setNewsletterMessage('')
                    }}
                    placeholder="Nhập địa chỉ email của bạn"
                    aria-label="Nhập địa chỉ email nhận bản tin"
                    className="min-w-0 flex-1 bg-transparent px-3 py-2 text-sm text-slate-700 outline-none placeholder:text-slate-400"
                  />
                  <button
                    type="submit"
                    className="bg-[#f97316] hover:bg-[#ea580c] text-white font-semibold px-5 py-2 rounded-md shrink-0 transition-colors"
                  >
                    Đăng ký
                  </button>
                </form>
                {newsletterMessage && <p className="mt-2 text-xs text-white/95">{newsletterMessage}</p>}
              </div>
            </div>
          </div>

          {/* Tầng 2: Footer chính */}
          <div className="bg-white rounded-b-2xl border border-t-0 border-slate-200/80 px-6 sm:px-8 pt-8 pb-6 shadow-sm">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              {/* Cột trái */}
              <div className="lg:col-span-4 lg:border-r lg:border-slate-200 lg:pr-6">
                <Link to="/" className="inline-flex items-center" aria-label="BookMark về trang chủ">
                  <Logo className="h-12 w-auto" />
                </Link>

                <div className="mt-3 space-y-1.5 text-xs text-slate-600 leading-relaxed">
                  <p>123 Nguyễn Văn Cừ, Phường 4, Quận 5, TP. Hồ Chí Minh</p>
                  <p>Nhà Sách Trực Tuyến BookMark — Hệ thống phân phối sách, truyện tranh và văn phòng phẩm chính hãng.</p>
                  <p>BookMark nhận đặt hàng trực tuyến và giao hàng tận nơi trên toàn quốc.</p>
                </div>

                <div className="mt-5 flex items-center gap-2.5">
                  <a href="https://www.facebook.com/" target="_blank" rel="noreferrer noopener" aria-label="Facebook" className="w-8 h-8 rounded-full bg-slate-600 hover:bg-[#183bff] text-white flex items-center justify-center transition-colors">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5.02 3.66 9.19 8.44 9.94v-7.03H7.9v-2.91h2.54V9.85c0-2.52 1.49-3.92 3.78-3.92 1.1 0 2.24.2 2.24.2v2.47H15.2c-1.24 0-1.63.78-1.63 1.58v1.88h2.78l-.44 2.91h-2.34V20A10 10 0 0 0 22 12.06Z"/></svg>
                  </a>
                  <a href="https://www.instagram.com/" target="_blank" rel="noreferrer noopener" aria-label="Instagram" className="w-8 h-8 rounded-full bg-slate-600 hover:bg-[#183bff] text-white flex items-center justify-center transition-colors">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 2C4.24 2 2 4.24 2 7v10c0 2.76 2.24 5 5 5h10c2.76 0 5-2.24 5-5V7c0-2.76-2.24-5-5-5H7Zm0 2h10c1.66 0 3 1.34 3 3v10c0 1.66-1.34 3-3 3H7c-1.66 0-3-1.34-3-3V7c0-1.66 1.34-3 3-3Zm11 1.5a1 1 0 1 0 0 2 1 1 0 0 0 0-2ZM12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0 2a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z"/></svg>
                  </a>
                  <a href="https://www.youtube.com/" target="_blank" rel="noreferrer noopener" aria-label="YouTube" className="w-8 h-8 rounded-full bg-slate-600 hover:bg-[#183bff] text-white flex items-center justify-center transition-colors">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M23 12s0-3.2-.4-4.7a2.5 2.5 0 0 0-1.76-1.77C19.33 5.13 12 5.13 12 5.13s-7.33 0-8.84.4A2.5 2.5 0 0 0 1.4 7.3C1 8.8 1 12 1 12s0 3.2.4 4.7a2.5 2.5 0 0 0 1.76 1.77c1.51.4 8.84.4 8.84.4s7.33 0 8.84-.4a2.5 2.5 0 0 0 1.76-1.77c.4-1.5.4-4.7.4-4.7ZM9.75 15.57V8.43L15.67 12l-5.92 3.57Z"/></svg>
                  </a>
                  <a href="https://www.tiktok.com/" target="_blank" rel="noreferrer noopener" aria-label="TikTok" className="w-8 h-8 rounded-full bg-slate-600 hover:bg-[#183bff] text-white flex items-center justify-center transition-colors">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 3h2.2c.2 1.4 1 2.6 2.2 3.4 1 .7 2.2 1.1 3.4 1.1V10a8.3 8.3 0 0 1-4.8-1.5v6.7a5.7 5.7 0 1 1-5.7-5.7c.3 0 .7 0 1 .1v2.6a3 3 0 1 0 2 2.8V3Z"/></svg>
                  </a>
                </div>
              </div>

              {/* Cột phải */}
              <div className="lg:col-span-8 space-y-6">
                {/* Hàng 1: 3 cột liên kết */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 uppercase mb-2.5">DỊCH VỤ</h3>
                    <ul className="space-y-2 text-xs text-slate-600">
                      <li><Link to="/dieu-khoan-su-dung" className="hover:text-[#183bff] transition-colors">Điều khoản sử dụng</Link></li>
                      <li><Link to="/chinh-sach-bao-mat" className="hover:text-[#183bff] transition-colors">Chính sách bảo mật thông tin cá nhân</Link></li>
                      <li><Link to="/chinh-sach-bao-mat-thanh-toan" className="hover:text-[#183bff] transition-colors">Chính sách bảo mật thanh toán</Link></li>
                      <li><Link to="/gioi-thieu" className="hover:text-[#183bff] transition-colors">Giới thiệu BookMark</Link></li>
                      <li><Link to="/he-thong-nha-sach" className="hover:text-[#183bff] transition-colors">Hệ thống nhà sách</Link></li>
                    </ul>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-slate-900 uppercase mb-2.5">HỖ TRỢ</h3>
                    <ul className="space-y-2 text-xs text-slate-600">
                      <li><Link to="/chinh-sach-doi-tra" className="hover:text-[#183bff] transition-colors">Chính sách đổi - trả - hoàn tiền</Link></li>
                      <li><Link to="/chinh-sach-bao-hanh" className="hover:text-[#183bff] transition-colors">Chính sách bảo hành - bồi hoàn</Link></li>
                      <li><Link to="/chinh-sach-van-chuyen" className="hover:text-[#183bff] transition-colors">Chính sách vận chuyển</Link></li>
                      <li><Link to="/chinh-sach-khach-si" className="hover:text-[#183bff] transition-colors">Chính sách khách sỉ</Link></li>
                    </ul>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-slate-900 uppercase mb-2.5">TÀI KHOẢN CỦA TÔI</h3>
                    <ul className="space-y-2 text-xs text-slate-600">
                      <li><Link to="/dang-nhap" className="hover:text-[#183bff] transition-colors">Đăng nhập/Tạo mới tài khoản</Link></li>
                      <li><Link to="/tai-khoan" className="hover:text-[#183bff] transition-colors">Thay đổi địa chỉ khách hàng</Link></li>
                      <li><Link to="/tai-khoan" className="hover:text-[#183bff] transition-colors">Chi tiết tài khoản</Link></li>
                      <li><Link to="/don-hang" className="hover:text-[#183bff] transition-colors">Lịch sử mua hàng</Link></li>
                    </ul>
                  </div>
                </div>

                {/* Hàng 2: Liên hệ */}
                <div className="pt-2">
                  <h3 className="text-sm font-bold text-slate-900 uppercase mb-2.5">LIÊN HỆ</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-slate-600">
                    <div className="flex items-start gap-2">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="mt-0.5 shrink-0 text-[#183bff]" aria-hidden="true"><path d="M12 21s-7-6.2-7-11a7 7 0 1 1 14 0c0 4.8-7 11-7 11Z"/><circle cx="12" cy="10" r="2.7"/></svg>
                      <span>123 Nguyễn Văn Cừ, Q.5, TP. HCM</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="mt-0.5 shrink-0 text-[#183bff]" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>
                      <a href="mailto:cskh@bookmark.vn" className="hover:text-[#183bff] transition-colors">cskh@bookmark.vn</a>
                    </div>
                    <div className="flex items-start gap-2">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="mt-0.5 shrink-0 text-[#183bff]" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07A19.5 19.5 0 0 1 5.17 12.8 19.8 19.8 0 0 1 2.11 4.14 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.72c.13 1 .37 1.98.72 2.92a2 2 0 0 1-.45 2.11L8.09 10a16 16 0 0 0 5.91 5.91l1.27-1.27a2 2 0 0 1 2.11-.45c.94.35 1.92.59 2.92.72A2 2 0 0 1 22 16.9Z"/></svg>
                      <a href="tel:19001234" className="hover:text-[#183bff] transition-colors">1900 1234</a>
                    </div>
                  </div>
                </div>

                {/* Hàng 3: Đối tác vận chuyển & thanh toán */}
                <div className="pt-2 space-y-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-2">Đối tác vận chuyển</p>
                    <div className="flex flex-wrap items-center gap-6 sm:gap-10">
                      <span className="inline-flex items-center gap-1.5 text-sm font-extrabold tracking-tight">
                        <span className="text-[#f26522]">GHN</span>
                        <span className="text-slate-700">Express</span>
                      </span>
                      <span className="inline-flex items-center text-sm font-bold text-[#ee0033]">Viettel Post</span>
                      <span className="inline-flex items-center gap-1 text-sm font-bold">
                        <span className="text-[#ee4d2d]">SPX</span>
                        <span className="text-slate-700">Express</span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-sm font-bold">
                        <span className="text-[#f5a623]">Vietnam</span>
                        <span className="text-[#1a73e8]">Post</span>
                      </span>
                    </div>
                  </div>

                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-2">Phương thức thanh toán</p>
                    <div className="flex flex-wrap items-center gap-6 sm:gap-10">
                      <span className="inline-flex items-center rounded border border-[#005baa] px-2 py-1 text-xs font-extrabold tracking-wide">
                        <span className="text-[#005baa]">VN</span><span className="text-[#e51f28]">PAY</span>
                        <span className="ml-1 text-[10px] font-semibold text-slate-500">QR</span>
                      </span>
                      <span className="inline-flex items-center rounded bg-[#a50064] px-2.5 py-1 text-xs font-bold text-white">MoMo</span>
                      <span className="inline-flex items-center text-sm font-bold text-[#ee4d2d]">ShopeePay</span>
                      <span className="inline-flex items-center gap-1 text-sm font-bold">
                        <span className="text-[#0068ff]">Zalo</span><span className="text-[#00a651]">Pay</span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-8 pt-4 border-t border-slate-100 text-center text-xs text-slate-400">
              © 2026 BookMark - Nhà sách trực tuyến. Mọi quyền được bảo lưu.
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
            <Link to="/" onClick={closeMobile} className={`flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium ${homeActive ? 'bg-surface text-primary' : 'text-ink hover:bg-surface'}`}>
              <Icon name="home" size={16} /> Trang chủ
            </Link>
            <Link to="/san-pham" onClick={closeMobile} className={`flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium ${sanPhamActive && !location.search.includes('danhMucId') ? 'bg-surface text-primary' : 'text-ink hover:bg-surface'}`}>
              <Icon name="book" size={16} /> Sản phẩm
            </Link>
            {showOrderNav && (
              <Link to="/dat-truoc" onClick={closeMobile} className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-ink hover:bg-surface">
                <Icon name="package" size={16} /> Đơn đặt trước
              </Link>
            )}
            {isCustomer && (
              <>
                <Link to="/gio-hang" onClick={closeMobile} className={`flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium ${cartActive ? 'bg-surface text-primary' : 'text-ink hover:bg-surface'}`}>
                  <Icon name="cart" size={16} /> Giỏ hàng
                </Link>
                <Link to="/don-hang" onClick={closeMobile} className={`flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium ${ordersActive ? 'bg-surface text-primary' : 'text-ink hover:bg-surface'}`}>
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
                  <Link to={`/san-pham?danhMucId=${parent.id}`} onClick={closeMobile} className="flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-surface hover:text-primary">
                    {parent.tenDanhMuc}
                    <Icon name="chevron" size={13} />
                  </Link>
                  {parent.con.length > 0 && (
                    <div className="ml-4 space-y-0.5 border-l border-line pl-3">
                      {parent.con.map((child) => (
                        <Link key={`drawer-child-${child.id}`} to={`/san-pham?danhMucId=${child.id}`} onClick={closeMobile} className="block rounded-md px-2 py-1.5 text-sm text-muted hover:bg-surface hover:text-primary">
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
              <Button block onClick={() => { closeMobile(); navigate('/dang-nhap') }}>Đăng nhập</Button>
              <Button block type="primary" onClick={() => { closeMobile(); navigate('/dang-ky') }}>Đăng ký</Button>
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
