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
 * tài khoản/giỏ hàng bên phải và footer gọn.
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

      <Content className="mx-auto w-full max-w-7xl px-4 py-6">
        <Outlet />
      </Content>

      <Footer className="!bg-transparent !px-0 !py-0">
        <div className="mx-auto w-full max-w-7xl px-4 pb-6">
          <div className="mt-2 rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm lg:p-8">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="lg:col-span-4 lg:border-r lg:border-slate-200 lg:pr-6">
                <Link to="/" className="inline-flex items-center" aria-label="BookMark về trang chủ">
                  <Logo className="h-12 w-auto" />
                </Link>
                <p className="mt-4 text-sm leading-relaxed text-slate-600">
                  BookMark là nhà sách trực tuyến dành cho sách, truyện tranh và đồ dùng học tập.
                  Chúng tôi mang đến trải nghiệm mua sắm rõ ràng, tiện lợi và đáng tin cậy.
                </p>
                <div className="mt-4 space-y-2 text-sm text-slate-600">
                  <p><span className="font-semibold text-slate-800">Địa chỉ:</span> 123 Nguyễn Văn Cừ, Quận 5, TP. Hồ Chí Minh</p>
                  <p>
                    <span className="font-semibold text-slate-800">Email:</span>{' '}
                    <a href="mailto:cskh@bookmark.vn" className="transition hover:text-[#183bff]">cskh@bookmark.vn</a>
                  </p>
                  <p>
                    <span className="font-semibold text-slate-800">Hotline:</span>{' '}
                    <a href="tel:19001234" className="transition hover:text-[#183bff]">1900 1234</a>
                  </p>
                </div>
              </div>

              <div className="lg:col-span-8">
                <div className="grid grid-cols-2 gap-6 sm:grid-cols-3">
                  <div>
                    <h3 className="text-sm font-bold uppercase tracking-wide text-slate-800">DỊCH VỤ</h3>
                    <div className="mt-1.5 mb-3 h-0.5 w-8 bg-[#183bff]"></div>
                    <ul className="space-y-2 text-sm text-slate-600">
                      <li><Link to="/" className="transition hover:text-[#183bff]">Điều khoản sử dụng</Link></li>
                      <li><Link to="/" className="transition hover:text-[#183bff]">Chính sách bảo mật thông tin</Link></li>
                      <li><Link to="/" className="transition hover:text-[#183bff]">Giới thiệu BookMark</Link></li>
                      <li><Link to="/san-pham" className="transition hover:text-[#183bff]">Hệ thống sản phẩm</Link></li>
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-sm font-bold uppercase tracking-wide text-slate-800">HỖ TRỢ</h3>
                    <div className="mt-1.5 mb-3 h-0.5 w-8 bg-[#183bff]"></div>
                    <ul className="space-y-2 text-sm text-slate-600">
                      <li><Link to="/don-hang" className="transition hover:text-[#183bff]">Chính sách đổi - trả - hoàn tiền</Link></li>
                      <li><Link to="/don-hang" className="transition hover:text-[#183bff]">Chính sách bảo hành</Link></li>
                      <li><Link to="/san-pham" className="transition hover:text-[#183bff]">Chính sách vận chuyển</Link></li>
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-sm font-bold uppercase tracking-wide text-slate-800">TÀI KHOẢN CỦA TÔI</h3>
                    <div className="mt-1.5 mb-3 h-0.5 w-8 bg-[#183bff]"></div>
                    <ul className="space-y-2 text-sm text-slate-600">
                      <li><Link to={status === 'authenticated' ? '/' : '/dang-nhap'} className="transition hover:text-[#183bff]">Đăng nhập / Tạo tài khoản</Link></li>
                      <li><Link to={status === 'authenticated' ? '/don-hang' : '/dang-nhap'} className="transition hover:text-[#183bff]">Đơn hàng của tôi</Link></li>
                      <li><Link to={status === 'authenticated' ? '/gio-hang' : '/dang-nhap'} className="transition hover:text-[#183bff]">Giỏ hàng</Link></li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-400">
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
