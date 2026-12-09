import { Alert, Tabs, Typography } from 'antd'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AdminBaoCao } from '../components/AdminBaoCao'
import { AdminComboTab } from '../components/AdminComboTab'
import { AdminDanhMucTab } from '../components/AdminDanhMucTab'
import { AdminSanPhamTab } from '../components/AdminSanPhamTab'
import { AdminTaiKhoan } from '../components/AdminTaiKhoan'
import { Icon, type IconName } from '../components/Icon'
import { ApiError } from '../services/api'
import { catalogService, type DanhMucNode } from '../services/catalog.service'
import { posService } from '../services/pos.service'

const { Title, Text } = Typography

interface CategoryStat {
  tenDanhMuc: string
  total: number
}

type AdminTabKey = 'tong-quan' | 'san-pham' | 'combo' | 'nhom-hang' | 'tai-khoan' | 'bao-cao'

const VALID_TABS: AdminTabKey[] = ['tong-quan', 'san-pham', 'combo', 'nhom-hang', 'tai-khoan', 'bao-cao']

function normalizeTab(value: string | null): AdminTabKey {
  return VALID_TABS.includes((value ?? '') as AdminTabKey) ? (value as AdminTabKey) : 'tong-quan'
}

/** API /danh-muc trả cây: đếm cả danh mục cha và con đang hoạt động. */
function countCategories(nodes: DanhMucNode[]): number {
  return nodes.reduce((total, node) => total + 1 + countCategories(node.con), 0)
}

function categoryIcon(name: string): IconName {
  const key = name.toLowerCase()
  if (/combo|ưu đãi|khuyến mãi/.test(key)) return 'gift'
  if (/bộ|tập|series/.test(key)) return 'layers'
  if (/học tập|văn phòng|dụng cụ/.test(key)) return 'pen'
  if (/truyện|comic|manga/.test(key)) return 'bookOpen'
  return 'book'
}

function formatPercent(value: number, total: number): string {
  if (total <= 0) return '0%'
  return `${Math.round((value / total) * 100)}%`
}

/** Trang quản trị: tổng quan + các tab quản lý (giữ nguyên logic/route hiện có). */
export function AdminPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab = normalizeTab(searchParams.get('tab'))

  const [categories, setCategories] = useState<DanhMucNode[]>([])
  const [totalProducts, setTotalProducts] = useState(0)
  const [totalOrders, setTotalOrders] = useState(0)
  const [categoryStats, setCategoryStats] = useState<CategoryStat[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([
      catalogService.danhMuc(),
      catalogService.danhSach({ page: 1, pageSize: 1 }),
      posService.danhSachDonHang({ page: 1, pageSize: 1 }),
    ])
      .then(async ([tree, products, orders]) => {
        if (!active) return
        setCategories(tree)
        setTotalProducts(products.pagination.total)
        setTotalOrders(orders.pagination.total)

        const roots = tree.slice(0, 5)
        const stats = await Promise.all(
          roots.map(async (root) => {
            try {
              const result = await catalogService.danhSach({ page: 1, pageSize: 1, danhMucId: root.id })
              return { tenDanhMuc: root.tenDanhMuc, total: result.pagination.total }
            } catch {
              return { tenDanhMuc: root.tenDanhMuc, total: 0 }
            }
          }),
        )
        if (active) setCategoryStats(stats)
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof ApiError ? caught.message : 'Không tải được dữ liệu quản trị')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const totalCategoryCount = useMemo(() => countCategories(categories), [categories])

  const setTab = (next: string) => {
    const tab = normalizeTab(next)
    if (tab === 'tong-quan') {
      setSearchParams({}, { replace: true })
    } else {
      setSearchParams({ tab }, { replace: true })
    }
  }

  const kpis = [
    {
      label: 'Tổng sản phẩm',
      value: totalProducts,
      note: 'Đang quản lý trong catalog',
      icon: 'package' as IconName,
      iconWrap: 'bg-blue-50 text-[#183bff]',
    },
    {
      label: 'Tổng danh mục',
      value: totalCategoryCount,
      note: 'Bao gồm danh mục cha và con',
      icon: 'book' as IconName,
      iconWrap: 'bg-emerald-50 text-emerald-600',
    },
    {
      label: 'Đơn hàng',
      value: totalOrders,
      note: 'Đơn POS đã ghi nhận',
      icon: 'receipt' as IconName,
      iconWrap: 'bg-amber-50 text-amber-600',
    },
  ]

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">Hệ thống BookMark</p>
          <Title level={2} className="!mb-1 !mt-1 !text-[28px] !font-bold !text-slate-900">
            Quản trị hệ thống
          </Title>
          <Text className="!text-sm !text-slate-500">
            Theo dõi số liệu và quản lý vận hành cửa hàng từ một nơi.
          </Text>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('san-pham')}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-xs transition hover:border-[#183bff]/30 hover:text-[#183bff]"
          >
            <span className="text-base leading-none">+</span>
            Thêm sản phẩm
          </button>
          <button
            type="button"
            onClick={() => navigate('/pos')}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#183bff] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1233d6]"
          >
            <Icon name="cart" size={16} className="!text-white" />
            Mở quầy bán hàng POS
          </button>
        </div>
      </div>

      <Tabs
        activeKey={activeTab}
        onChange={setTab}
        className="admin-tabs-modern"
        items={[
          {
            key: 'tong-quan',
            label: 'Tổng quan',
            children: (
              <div className="space-y-5">
                {error && <Alert type="error" showIcon message={error} />}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  {kpis.map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-slate-500">{item.label}</p>
                          <p className="mt-2 text-3xl font-bold tabular-nums tracking-tight text-slate-900">
                            {loading ? '—' : item.value.toLocaleString('vi-VN')}
                          </p>
                        </div>
                        <span className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${item.iconWrap}`}>
                          <Icon name={item.icon} size={18} />
                        </span>
                      </div>
                      <p className="mt-4 text-xs text-slate-500">{item.note}</p>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">Phân bổ sản phẩm theo danh mục</h2>
                      <p className="mt-1 text-sm text-slate-500">Số lượng sản phẩm đang có trong các danh mục gốc.</p>
                    </div>
                    <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-[#183bff]">
                      Top 5 danh mục
                    </span>
                  </div>

                  {loading ? (
                    <div className="mt-6 space-y-4">
                      {Array.from({ length: 4 }).map((_, index) => (
                        <div key={index} className="space-y-2">
                          <div className="h-4 w-40 animate-pulse rounded bg-slate-100" />
                          <div className="h-2 rounded-full bg-slate-100" />
                        </div>
                      ))}
                    </div>
                  ) : categoryStats.length === 0 ? (
                    <p className="mt-6 text-sm text-slate-500">Chưa có danh mục để hiển thị.</p>
                  ) : (
                    <div className="mt-6 space-y-4">
                      {categoryStats.map((item) => {
                        const ratio = totalProducts > 0 ? Math.min(1, item.total / totalProducts) : 0
                        return (
                          <div key={item.tenDanhMuc}>
                            <div className="mb-2 flex items-center justify-between gap-4 text-sm">
                              <span className="flex min-w-0 items-center gap-2.5 text-slate-700">
                                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-500">
                                  <Icon name={categoryIcon(item.tenDanhMuc)} size={14} />
                                </span>
                                <span className="truncate font-medium">{item.tenDanhMuc}</span>
                              </span>
                              <span className="shrink-0 font-semibold tabular-nums text-slate-900">
                                {item.total.toLocaleString('vi-VN')}
                                <span className="ml-2 text-xs font-medium text-slate-400">{formatPercent(item.total, totalProducts)}</span>
                              </span>
                            </div>
                            <div className="h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                              <div
                                className="h-full origin-left rounded-full bg-[#183bff] transition-transform duration-300 motion-reduce:transition-none"
                                style={{ transform: `scaleX(${ratio})` }}
                              />
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>
            ),
          },
          { key: 'san-pham', label: 'Sản phẩm', children: <AdminSanPhamTab /> },
          { key: 'combo', label: 'Combo & Bộ truyện', children: <AdminComboTab /> },
          { key: 'nhom-hang', label: 'Nhóm hàng', children: <AdminDanhMucTab /> },
          { key: 'tai-khoan', label: 'Tài khoản', children: <AdminTaiKhoan /> },
          { key: 'bao-cao', label: 'Báo cáo', children: <AdminBaoCao /> },
        ]}
      />
    </div>
  )
}
