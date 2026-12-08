import { Avatar, Badge, Button, Drawer, Dropdown, Layout, Tag, type MenuProps } from 'antd'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { Logo } from '../components/Logo'
import { useAuth } from '../routes/AuthContext'
import { useCart } from '../routes/CartContext'
import { ROLE_HOME, ROLE_LABELS, type Role } from '../services/auth.service'
import { catalogService, type DanhMucNode } from '../services/catalog.service'

const { Header, Content, Footer } = Layout

/**
 * Khung storefront công khai: header hai tầng, tìm kiếm, mega menu danh mục,
 * tài khoản/giỏ hàng bên phải và footer nhiều cột.
 */
export function PublicLayout() {
  const { status, user, role, signOut } = useAuth()
  const { soLuong: cartCount } = useCart()
  const navigate = useNavigate()
  const location = useLocation()

  const [categories, setCategories] = useState<DanhMucNode[]>([])
  const [megaOpen, setMegaOpen] = useState(false)
  const [activeParentId, setActiveParentId] = useState<number | null>(null)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [keyword, setKeyword] = useState('')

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
        setActiveParentId((current) => current ?? rows[0]?.id ?? null)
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

  const activeParent = categories.find((item) => item.id === activeParentId) ?? categories[0]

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

  const linkClass = (active: boolean) =>
    `whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium transition ${
      active ? 'bg-white text-primary shadow-sm' : 'text-white/85 hover:bg-white/15 hover:text-white'
    }`

  const navClass = ({ isActive }: { isActive: boolean }) => linkClass(isActive)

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
    ...(role && role !== 'KHACH_HANG'
      ? [{ key: 'workspace', label: 'Trang làm việc' }]
      : []),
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

  const searchForm = (
    <form onSubmit={submitSearch} className="w-full" role="search">
      <div className="flex h-11 items-center gap-2 rounded-lg bg-white pl-3 pr-1 shadow-sm ring-1 ring-transparent transition focus-within:ring-2 focus-within:ring-white/60">
        <Icon name="search" size={17} className="shrink-0 text-muted" />
        <input
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          aria-label="Tìm kiếm sản phẩm"
          placeholder="Tìm sách, tác giả, mã sản phẩm..."
          className="min-w-0 flex-1 border-0 bg-transparent text-sm text-ink outline-none placeholder:text-muted"
        />
        <Button type="primary" htmlType="submit" size="small" className="!h-9 !rounded-md !px-4">
          Tìm
        </Button>
      </div>
    </form>
  )

  const categoryLinks = categories.map((category) => (
    <Link
      key={category.id}
      to={`/san-pham?danhMucId=${category.id}`}
      onClick={closeMobile}
      className="block rounded-md px-3 py-2 text-sm text-ink transition hover:bg-surface hover:text-primary"
    >
      {category.tenDanhMuc}
    </Link>
  ))

  return (
    <Layout className="min-h-screen bg-white">
      <div className="sticky top-0 z-40 shadow-sm">
        <Header className="!h-auto !bg-primary !px-0 !py-0 !leading-normal">
          <div className="mx-auto w-full max-w-7xl px-4">
            <div className="flex items-center gap-2 py-3 sm:gap-3 lg:gap-6">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-white transition hover:bg-white/15 lg:hidden"
                aria-label="Mở menu"
              >
                <Icon name="menu" size={22} />
              </button>

              <Link
                to="/"
                className="flex h-10 shrink-0 items-center rounded-lg bg-white px-2 py-0.5 shadow-sm sm:h-12"
                aria-label="BookMark — về trang chủ"
              >
                <Logo className="h-9 sm:h-11" />
              </Link>

              <div className="hidden min-w-0 flex-1 md:block">{searchForm}</div>

              <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
                {canUseCart && (
                  <button
                    type="button"
                    onClick={() => {
                      if (isCustomer) navigate('/gio-hang')
                      else navigate('/dang-nhap')
                    }}
                    className="topbar-cart-button"
                    aria-label="Giỏ hàng"
                  >
                    <Badge count={isCustomer ? cartCount : 0} size="small" offset={[-2, 2]}>
                      <Icon name="cart" size={19} className="!text-white" />
                    </Badge>
                  </button>
                )}

                {status === 'authenticated' ? (
                  <Dropdown menu={{ items: accountItems, onClick: onAccountClick }} trigger={['click']} placement="bottomRight">
                    <button
                      type="button"
                      className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-white transition hover:bg-white/15"
                      aria-label="Tài khoản"
                    >
                      <Avatar
                        size="small"
                        className="!bg-white !text-primary"
                        icon={<Icon name="user" size={16} />}
                      />
                      <span className="hidden max-w-32 truncate text-sm lg:inline">{displayName}</span>
                      <Icon name="chevron" size={12} className="hidden rotate-90 opacity-80 lg:inline" />
                    </button>
                  </Dropdown>
                ) : (
                  <>
                    <Button
                      size="small"
                      icon={<Icon name="user" size={15} />}
                      onClick={() => navigate('/dang-nhap')}
                      className="!border-white/60 !bg-transparent !text-white hover:!border-white hover:!bg-white/15 hover:!text-white"
                    >
                      Đăng nhập
                    </Button>
                    <Button
                      size="small"
                      onClick={() => navigate('/dang-ky')}
                      className="!hidden !border-white !bg-white !text-primary hover:!border-surface hover:!bg-surface hover:!text-primary sm:!inline-flex"
                    >
                      Đăng ký
                    </Button>
                  </>
                )}
              </div>
            </div>

            <div className="pb-3 md:hidden">{searchForm}</div>

            <nav className="hidden items-center gap-0.5 border-t border-white/15 py-1 lg:flex">
              <NavLink to="/" end className={navClass}>
                Trang chủ
              </NavLink>

              <div className="relative" onMouseLeave={() => setMegaOpen(false)}>
                <button
                  type="button"
                  className={linkClass(megaOpen)}
                  onMouseEnter={() => setMegaOpen(true)}
                  onClick={() => setMegaOpen((value) => !value)}
                  aria-expanded={megaOpen}
                >
                  <span className="flex items-center gap-1">
                    Danh mục
                    <Icon name="chevron" size={13} className={megaOpen ? 'rotate-90 transition' : 'transition'} />
                  </span>
                </button>

                {megaOpen && (
                  <div className="absolute left-0 top-full z-50 mt-1 w-[min(92vw,760px)] rounded-xl border border-line bg-white p-4 text-ink shadow-xl">
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-[220px_1fr]">
                      <div>
                        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Danh mục chính</p>
                        <div className="space-y-1">
                          {categories.length === 0 && <p className="text-sm text-muted">Chưa có danh mục.</p>}
                          {categories.map((item) => {
                            const active = activeParent?.id === item.id
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onMouseEnter={() => setActiveParentId(item.id)}
                                onClick={() => setActiveParentId(item.id)}
                                className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm transition ${
                                  active ? 'bg-surface font-semibold text-primary' : 'hover:bg-surface hover:text-primary'
                                }`}
                              >
                                <span className="truncate">{item.tenDanhMuc}</span>
                                <Icon name="chevron" size={13} />
                              </button>
                            )
                          })}
                        </div>
                      </div>

                      <div>
                        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                          {activeParent?.tenDanhMuc ?? 'Danh mục con'}
                        </p>
                        {activeParent?.con.length ? (
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                            {activeParent.con.map((child) => (
                              <Link
                                key={child.id}
                                to={`/san-pham?danhMucId=${child.id}`}
                                onClick={() => setMegaOpen(false)}
                                className="rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink transition hover:border-primary/40 hover:text-primary"
                              >
                                {child.tenDanhMuc}
                              </Link>
                            ))}
                          </div>
                        ) : (
                          <p className="text-sm text-muted">Danh mục này chưa có danh mục con.</p>
                        )}
                        {activeParent && (
                          <Link
                            to={`/san-pham?danhMucId=${activeParent.id}`}
                            onClick={() => setMegaOpen(false)}
                            className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:text-primary-hover"
                          >
                            Xem tất cả {activeParent.tenDanhMuc} <Icon name="chevron" size={13} />
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <NavLink to="/san-pham" className={() => linkClass(sanPhamActive)}>
                Sản phẩm
              </NavLink>

              {showOrderNav && (
                <NavLink to="/dat-truoc" className={navClass}>
                  Đơn đặt trước
                </NavLink>
              )}

              {isCustomer && (
                <NavLink to="/don-hang" className={navClass}>
                  Đơn hàng của tôi
                </NavLink>
              )}

              <span className="ml-auto hidden whitespace-nowrap text-xs text-white/70 xl:inline">
                Sách hay – Kiến thức thực – Khơi nguồn cảm hứng
              </span>
            </nav>
          </div>
        </Header>

        {/* Dải danh mục mobile: cuộn ngang, luôn truyền đúng danhMucId. */}
        {categories.length > 0 && (
          <div className="border-b border-line bg-white lg:hidden">
            <div className="mx-auto flex w-full max-w-7xl items-center gap-2 overflow-x-auto px-4 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <Link
                to="/san-pham"
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  sanPhamActive && !location.search.includes('danhMucId')
                    ? 'bg-primary text-white'
                    : 'border border-line bg-white text-muted'
                }`}
              >
                Tất cả
              </Link>
              {categories.map((category) => (
                <Link
                  key={`chip-${category.id}`}
                  to={`/san-pham?danhMucId=${category.id}`}
                  className="shrink-0 rounded-full border border-line bg-white px-3 py-1.5 text-xs font-medium text-ink transition hover:border-primary/40 hover:text-primary"
                >
                  {category.tenDanhMuc}
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>

      <Content className="mx-auto w-full max-w-7xl px-4 py-6">
        <Outlet />
      </Content>

      <Footer className="!bg-ink !px-0 !py-0 !text-white/70">
        <div className="mx-auto w-full max-w-7xl px-4 py-10">
          <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-4">
            <div>
              <Link to="/" className="inline-flex items-center rounded-lg bg-white px-2 py-1">
                <Logo className="h-10" />
              </Link>
              <p className="mt-4 max-w-xs text-sm leading-relaxed">
                BookMark – nhà sách trực tuyến dành cho sách, truyện tranh và đồ dùng học tập.
                Đặt sách dễ dàng, theo dõi đơn hàng và đặt trước khi hết hàng.
              </p>
            </div>

            <div>
              <h3 className="text-sm font-semibold uppercase tracking-wide text-white">Danh mục</h3>
              <div className="mt-3 space-y-2">
                {categories.length > 0 ? (
                  categoryLinks
                ) : (
                  <Link to="/san-pham" className="block text-sm transition hover:text-white">
                    Tất cả sản phẩm
                  </Link>
                )}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold uppercase tracking-wide text-white">Liên kết</h3>
              <div className="mt-3 space-y-2">
                <Link to="/" className="block text-sm transition hover:text-white">
                  Trang chủ
                </Link>
                <Link to="/san-pham" className="block text-sm transition hover:text-white">
                  Sản phẩm
                </Link>
                {showOrderNav && (
                  <Link to="/dat-truoc" className="block text-sm transition hover:text-white">
                    Đơn đặt trước
                  </Link>
                )}
                {isCustomer && (
                  <>
                    <Link to="/gio-hang" className="block text-sm transition hover:text-white">
                      Giỏ hàng
                    </Link>
                    <Link to="/don-hang" className="block text-sm transition hover:text-white">
                      Đơn hàng của tôi
                    </Link>
                  </>
                )}
                {!status || status === 'guest' ? (
                  <Link to="/dang-nhap" className="block text-sm transition hover:text-white">
                    Đăng nhập
                  </Link>
                ) : null}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold uppercase tracking-wide text-white">Hỗ trợ</h3>
              <p className="mt-3 text-sm leading-relaxed">
                Thông tin liên hệ và chính sách đang được cập nhật.
              </p>
            </div>
          </div>

          <div className="mt-8 flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-5 text-xs sm:flex-row">
            <span>© 2026 BookMark. Tất cả quyền được bảo lưu.</span>
            <span>Thanh toán trực tuyến qua VNPay</span>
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
              <Button block onClick={() => { closeMobile(); navigate('/dang-nhap') }}>
                Đăng nhập
              </Button>
              <Button block type="primary" onClick={() => { closeMobile(); navigate('/dang-ky') }}>
                Đăng ký
              </Button>
            </div>
          )}

          {status === 'authenticated' && (
            <Tag className="!m-0" style={{ background: '#EAF0FF', color: '#183BFF', borderColor: '#D9E4FF' }}>
              {displayName}
            </Tag>
          )}
        </div>
      </Drawer>
    </Layout>
  )
}
