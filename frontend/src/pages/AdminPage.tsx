import { Alert, Card, Col, Row, Spin, Statistic, Tabs, Typography } from 'antd'
import { useEffect, useState } from 'react'
import { AdminBaoCao } from '../components/AdminBaoCao'
import { AdminComboTab } from '../components/AdminComboTab'
import { AdminDanhMucTab } from '../components/AdminDanhMucTab'
import { AdminSanPhamTab } from '../components/AdminSanPhamTab'
import { AdminTaiKhoan } from '../components/AdminTaiKhoan'
import { Icon, type IconName } from '../components/Icon'
import { Logo } from '../components/Logo'
import { ApiError } from '../services/api'
import { catalogService, type DanhMucNode } from '../services/catalog.service'
import { posService } from '../services/pos.service'

const { Title, Paragraph, Text } = Typography

interface CategoryStat {
  tenDanhMuc: string
  total: number
}

/** API /danh-muc trả cây: đếm cả danh mục cha và con đang hoạt động. */
function countCategories(nodes: DanhMucNode[]): number {
  return nodes.reduce((total, node) => total + 1 + countCategories(node.con), 0)
}

/** Chọn icon 2D phẳng cho từng nhóm danh mục (chỉ thuần trình bày). */
function categoryIcon(name: string): IconName {
  const key = name.toLowerCase()
  if (/combo|ưu đãi|khuyến mãi/.test(key)) return 'gift'
  if (/bộ|tập|series/.test(key)) return 'layers'
  if (/học tập|văn phòng|dụng cụ/.test(key)) return 'pen'
  if (/truyện|comic|manga/.test(key)) return 'bookOpen'
  return 'book'
}

/** Trang quản trị: dùng số liệu thật từ các API đã có (không gọi API báo cáo mới). */
export function AdminPage() {
  const [tab, setTab] = useState('tong-quan')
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

  if (loading) {
    return (
      <div className="grid min-h-96 place-items-center">
        <Spin size="large" />
      </div>
    )
  }

  if (error) {
    return <Alert type="error" showIcon message={error} />
  }

  const max = Math.max(1, ...categoryStats.map((item) => item.total))

  return (
    <div className="admin-dashboard space-y-6">
      <Card className="admin-intro-card !border-line">
        <div className="flex items-center gap-3">
          <Logo className="h-10" />
          <div>
            <Title level={2} className="!mb-1 !text-[26px] !font-bold !text-primary">
              Quản trị hệ thống
            </Title>
            <Text type="secondary">Quản lý toàn bộ hệ thống BookMark</Text>
          </div>
        </div>
        <Paragraph type="secondary" className="!mb-0 !mt-3 !text-sm">
          Tổng quan số liệu sản phẩm, danh mục và đơn hàng POS trong hệ thống BookMark.
        </Paragraph>
      </Card>

      <Tabs
        className="admin-tabs"
        activeKey={tab}
        onChange={setTab}
        items={[
          {
            key: 'tong-quan',
            label: 'Tổng quan',
            children: (
              <div className="space-y-5">
                <Row gutter={[16, 16]}>
                  <Col xs={24} sm={8}>
                    <Card className="admin-stat-card !border-line">
                      <Icon name="package" size={17} className="admin-stat-icon absolute right-5 top-5" />
                      <Statistic
                        title="Tổng sản phẩm"
                        value={totalProducts}
                        valueStyle={{ color: '#171923', fontWeight: 700 }}
                      />
                      <span className="admin-status">
                        <span className="admin-status-dot" />
                        Đang hoạt động
                      </span>
                    </Card>
                  </Col>
                  <Col xs={24} sm={8}>
                    <Card className="admin-stat-card !border-line">
                      <Icon name="book" size={17} className="admin-stat-icon absolute right-5 top-5" />
                      <Statistic
                        title="Tổng danh mục"
                        value={countCategories(categories)}
                        valueStyle={{ color: '#171923', fontWeight: 700 }}
                      />
                      <span className="admin-status">
                        <span className="admin-status-dot" />
                        Mới cập nhật
                      </span>
                    </Card>
                  </Col>
                  <Col xs={24} sm={8}>
                    <Card className="admin-stat-card !border-line">
                      <Icon name="receipt" size={17} className="admin-stat-icon absolute right-5 top-5" />
                      <Statistic
                        title="Đơn hàng"
                        value={totalOrders}
                        valueStyle={{ color: '#171923', fontWeight: 700 }}
                      />
                      <span className="admin-status">
                        <span className="admin-status-dot" />
                        Đang hoạt động
                      </span>
                    </Card>
                  </Col>
                </Row>

                <Card
                  className="admin-panel-card !border-line"
                  title={<span className="text-base font-semibold text-primary">Số sản phẩm theo danh mục</span>}
                  extra={<Text type="secondary" className="!text-xs">Top 5 danh mục</Text>}
                >
                  {categoryStats.length === 0 ? (
                    <Text type="secondary">Chưa có danh mục để hiển thị.</Text>
                  ) : (
                    <div className="space-y-4">
                      {categoryStats.map((item) => (
                        <div key={item.tenDanhMuc}>
                          <div className="mb-1.5 flex items-center justify-between text-sm">
                            <span className="flex min-w-0 items-center gap-2">
                              <Icon name={categoryIcon(item.tenDanhMuc)} size={15} className="category-icon" />
                              <span className="truncate text-ink">{item.tenDanhMuc}</span>
                            </span>
                            <span className="font-semibold text-primary">{item.total}</span>
                          </div>
                          <div className="category-track">
                            <div
                              className="category-fill"
                              style={{ width: `${Math.round((item.total / max) * 100)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            ),
          },
          {
            key: 'san-pham',
            label: 'Sản phẩm',
            children: <AdminSanPhamTab />,
          },
          {
            key: 'combo',
            label: 'Combo',
            children: <AdminComboTab />,
          },
          {
            key: 'nhom-hang',
            label: 'Nhóm hàng',
            children: <AdminDanhMucTab />,
          },
          {
            key: 'tai-khoan',
            label: 'Tài khoản',
            children: <AdminTaiKhoan />,
          },
          {
            key: 'bao-cao',
            label: 'Báo cáo',
            children: <AdminBaoCao />,
          },
        ]}
      />
    </div>
  )
}
