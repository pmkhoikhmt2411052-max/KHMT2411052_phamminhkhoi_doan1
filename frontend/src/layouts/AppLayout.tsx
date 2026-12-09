import { Avatar, Button, Drawer, Tooltip } from 'antd'
import { useMemo, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Icon, type IconName } from '../components/Icon'
import { Logo } from '../components/Logo'
import { useAuth } from '../routes/AuthContext'
import { ROLES, ROLE_LABELS, type Role } from '../services/auth.service'

interface NavItem {
  to: string
  label: string
  icon: IconName
  roles: Role[]
  tab?: string
  end?: boolean
}

interface NavGroup {
  title: string
  items: NavItem[]
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'VẬN HÀNH',
    items: [
      { to: '/quan-tri', label: 'Tổng quan', icon: 'chart', roles: [ROLES.ADMIN], tab: 'tong-quan', end: true },
      { to: '/pos', label: 'Bán hàng (POS)', icon: 'cart', roles: [ROLES.THU_NGAN, ROLES.ADMIN], end: true },
      { to: '/pos/don-hang', label: 'Đơn hàng', icon: 'receipt', roles: [ROLES.THU_NGAN, ROLES.ADMIN], end: true },
      { to: '/kho', label: 'Kho hàng', icon: 'warehouse', roles: [ROLES.NHAN_VIEN_KHO, ROLES.ADMIN], end: true },
    ],
  },
  {
    title: 'DANH MỤC & HỆ THỐNG',
    items: [
      { to: '/quan-tri?tab=san-pham', label: 'Sản phẩm', icon: 'book', roles: [ROLES.ADMIN], tab: 'san-pham' },
      { to: '/quan-tri?tab=combo', label: 'Combo & Bộ truyện', icon: 'package', roles: [ROLES.ADMIN], tab: 'combo' },
      { to: '/quan-tri?tab=nhom-hang', label: 'Nhóm hàng', icon: 'grid', roles: [ROLES.ADMIN], tab: 'nhom-hang' },
      { to: '/quan-tri?tab=tai-khoan', label: 'Tài khoản', icon: 'user', roles: [ROLES.ADMIN], tab: 'tai-khoan' },
      { to: '/quan-tri?tab=bao-cao', label: 'Báo cáo', icon: 'chart', roles: [ROLES.ADMIN], tab: 'bao-cao' },
    ],
  },
]

function isItemActive(item: NavItem, pathname: string, search: string): boolean {
  if (item.tab) {
    const params = new URLSearchParams(search)
    const currentTab = params.get('tab') ?? 'tong-quan'
    return pathname === '/quan-tri' && currentTab === item.tab
  }
  if (item.end) return pathname === item.to
  return pathname === item.to || pathname.startsWith(`${item.to}/`)
}

function pageTitle(pathname: string, search: string): string {
  const params = new URLSearchParams(search)
  const tab = params.get('tab')
  if (pathname === '/quan-tri') {
    const map: Record<string, string> = {
      'san-pham': 'Sản phẩm',
      combo: 'Combo & Bộ truyện',
      'nhom-hang': 'Nhóm hàng',
      'tai-khoan': 'Tài khoản',
      'bao-cao': 'Báo cáo',
    }
    return map[tab ?? ''] ?? 'Tổng quan quản trị'
  }
  if (pathname === '/pos/don-hang') return 'Đơn hàng POS'
  if (pathname === '/pos') return 'Bán hàng (POS)'
  if (pathname === '/kho') return 'Kho hàng'
  return 'Quản trị'
}

/** Khung quản trị/POS: sidebar trắng, topbar gọn, giữ nguyên route/quyền hạn. */
export function AppLayout() {
  const { user, role, signOut } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [mobileOpen, setMobileOpen] = useState(false)

  const displayName =
    user?.nhanVien?.hoTen ?? user?.khachHang?.hoTen ?? user?.taiKhoan.username ?? 'Tài khoản'
  const roleLabel = role ? ROLE_LABELS[role] : ''

  const groups = useMemo(() => {
    return NAV_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter((item) => role && item.roles.includes(role)),
    })).filter((group) => group.items.length > 0)
  }, [role])

  const handleLogout = () => {
    signOut()
    navigate('/dang-nhap', { replace: true })
  }

  const currentTitle = pageTitle(location.pathname, location.search)

  const nav = (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center gap-3 border-b border-slate-200/80 px-4">
        <Link to={role === ROLES.ADMIN ? '/quan-tri' : role === ROLES.NHAN_VIEN_KHO ? '/kho' : '/pos'} className="flex min-w-0 items-center gap-2.5">
          <Logo className="h-8 shrink-0" />
          <span className="inline-flex shrink-0 items-center rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-[#183bff]">
            POS &amp; Quản lý
          </span>
        </Link>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4">
        <div className="space-y-5">
          {groups.map((group) => (
            <div key={group.title}>
              <p className="px-3 pb-2 text-[11px] font-semibold tracking-[0.12em] text-slate-400">
                {group.title}
              </p>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const active = isItemActive(item, location.pathname, location.search)
                  return (
                    <NavLink
                      key={`${item.to}-${item.label}`}
                      to={item.to}
                      end={item.end}
                      onClick={() => setMobileOpen(false)}
                      className={`admin-nav-item flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${
                        active
                          ? 'border-l-[3px] border-[#183bff] bg-blue-50/80 pl-[9px] font-semibold text-[#183bff]'
                          : 'border-l-[3px] border-transparent text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <Icon name={item.icon} size={17} className={active ? '!text-[#183bff]' : '!text-slate-400'} />
                      <span className="min-w-0 truncate">{item.label}</span>
                    </NavLink>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </nav>

      <div className="border-t border-slate-200/80 p-3">
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-red-50 hover:text-red-600"
        >
          <Icon name="logout" size={17} className="!text-current" />
          <span>Đăng xuất</span>
        </button>
      </div>
    </div>
  )

  return (
    <div className="admin-shell min-h-screen bg-[#f8fafc]">
      <div className="flex min-h-screen">
        <aside className="hidden w-60 shrink-0 border-r border-slate-200/80 bg-white lg:flex lg:flex-col">
          {nav}
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 lg:hidden"
                aria-label="Mở menu điều hướng"
              >
                <Icon name="menu" size={18} />
              </button>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-medium text-slate-400">Quản trị BookMark</p>
                <h1 className="truncate text-sm font-semibold text-slate-900 sm:text-[15px]">{currentTitle}</h1>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <Link
                to="/"
                className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 transition hover:border-[#183bff]/30 hover:text-[#183bff] sm:inline-flex"
              >
                <Icon name="home" size={15} />
                <span>Về cửa hàng</span>
              </Link>

              {roleLabel && (
                <span className="hidden rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-[#183bff] md:inline-flex">
                  {roleLabel}
                </span>
              )}

              <div className="hidden items-center gap-2 pl-1 sm:flex">
                <Avatar size={30} className="!bg-slate-100 !text-slate-600" icon={<Icon name="user" size={15} />} />
                <div className="hidden leading-tight lg:block">
                  <p className="text-[11px] text-slate-400">Xin chào,</p>
                  <p className="max-w-[140px] truncate text-sm font-medium text-slate-700">{displayName}</p>
                </div>
              </div>

              <Tooltip title="Đăng xuất">
                <Button
                  size="small"
                  onClick={handleLogout}
                  icon={<Icon name="logout" size={14} />}
                  className="!h-9 !rounded-lg !border-slate-200 !bg-white !px-3 !text-slate-600 hover:!border-red-200 hover:!bg-red-50 hover:!text-red-600"
                >
                  <span className="hidden sm:inline">Đăng xuất</span>
                </Button>
              </Tooltip>
            </div>
          </header>

          <main className="flex-1 px-4 py-5 sm:px-6 sm:py-6">
            <div className="mx-auto w-full max-w-7xl">
              <Outlet />
            </div>
          </main>

          <footer className="border-t border-slate-200/80 bg-white px-4 py-3 sm:px-6">
            <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-3 text-xs text-slate-400">
              <span>© 2026 BookMark. Hệ thống quản trị nhà sách.</span>
              <span className="hidden sm:inline">POS &amp; Quản lý</span>
            </div>
          </footer>
        </div>
      </div>

      <Drawer
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        placement="left"
        width={280}
        styles={{ body: { padding: 0 }, header: { display: 'none' } }}
      >
        {nav}
      </Drawer>
    </div>
  )
}
