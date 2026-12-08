import { Alert, App, Button, Card, Empty, Pagination, Skeleton, Tag, Typography } from 'antd'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { ApiError } from '../services/api'
import { donHangService, type DonHangDto } from '../services/don-hang.service'
import { channelLabel, orderStatusColor, orderStatusLabel, paymentMethodLabel } from '../utils/labels'
import { formatDateTime, formatMoney } from '../utils/money'

const { Title, Text } = Typography

function OrderCardSkeleton() {
  return (
    <Card className="!border-line">
      <Skeleton active paragraph={{ rows: 3 }} title={{ width: '45%' }} />
    </Card>
  )
}

/** Phase 4.4 — lịch sử đơn online của chính khách đang đăng nhập (backend lọc theo JWT). */
export function DonHangCuaToiPage() {
  const { message, modal } = App.useApp()
  const [rows, setRows] = useState<DonHangDto[]>([])
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [cancellingId, setCancellingId] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await donHangService.danhSach({ page, pageSize })
      setRows(result.data)
      setTotal(result.pagination.total)
    } catch (caught) {
      setRows([])
      setTotal(0)
      setError(caught instanceof ApiError ? caught.message : 'Không tải được danh sách đơn hàng')
    } finally {
      setLoading(false)
    }
  }, [page, pageSize])

  useEffect(() => {
    void load()
  }, [load])

  const handleHuy = (order: DonHangDto) => {
    modal.confirm({
      title: 'Hủy đơn hàng?',
      content: (
        <div className="space-y-1">
          <div>
            Đơn <strong>{order.maDh}</strong> sẽ bị hủy.
          </div>
          <Text type="secondary">Chỉ đơn đang chờ thanh toán mới có thể hủy.</Text>
        </div>
      ),
      okText: 'Hủy đơn',
      okType: 'danger',
      cancelText: 'Giữ lại',
      onOk: async () => {
        setCancellingId(order.id)
        try {
          await donHangService.huy(order.id)
          message.success('Đã hủy đơn hàng')
          if (rows.length === 1 && page > 1) setPage((current) => current - 1)
          else await load()
        } catch (caught) {
          message.error(caught instanceof ApiError ? caught.message : 'Không hủy được đơn hàng')
        } finally {
          setCancellingId('')
        }
      },
    })
  }

  const showSkeleton = loading && rows.length === 0
  const showEmpty = !loading && !error && rows.length === 0

  return (
    <div className="space-y-5">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <Link to="/" className="transition hover:text-primary">
          Trang chủ
        </Link>
        <Icon name="chevron" size={12} />
        <span className="font-medium text-ink">Đơn hàng của tôi</span>
      </nav>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Title level={2} className="!mb-1 !text-primary">
            Đơn hàng của tôi
          </Title>
          <Text type="secondary">
            Theo dõi đơn mua sách trực tuyến, xem chi tiết và trạng thái thanh toán.
          </Text>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button icon={<Icon name="package" size={15} />} loading={loading} onClick={() => void load()}>
            Làm mới
          </Button>
          <Link to="/san-pham">
            <Button type="primary">Tiếp tục mua sắm</Button>
          </Link>
        </div>
      </div>

      {error && (
        <Alert
          type="error"
          showIcon
          message={error}
          action={
            <Button size="small" onClick={() => void load()}>
              Thử lại
            </Button>
          }
        />
      )}

      {showSkeleton ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <OrderCardSkeleton />
          <OrderCardSkeleton />
        </div>
      ) : showEmpty ? (
        <Card className="!border-line">
          <Empty description="Bạn chưa có đơn hàng trực tuyến nào">
            <Link to="/san-pham">
              <Button type="primary">Khám phá sách</Button>
            </Link>
          </Empty>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2" aria-busy={loading}>
          {rows.map((order) => {
            const itemCount = order.chiTiet.reduce((sum, line) => sum + line.soLuong, 0)
            const preview = order.chiTiet.slice(0, 2)
            const conLai = order.chiTiet.length - preview.length
            return (
              <Card key={order.id} className="!border-line" styles={{ body: { padding: 18 } }}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs uppercase tracking-wide text-muted">Mã đơn</div>
                    <div className="font-semibold text-ink">{order.maDh}</div>
                    <div className="mt-1 text-xs text-muted">{formatDateTime(order.ngayTao)}</div>
                  </div>
                  <div className="flex flex-wrap justify-end gap-1.5">
                    <Tag color={orderStatusColor(order.trangThai)} className="!m-0">
                      {orderStatusLabel(order.trangThai)}
                    </Tag>
                    <Tag className="!m-0" color={order.kenhBan === 'ONLINE' ? 'blue' : 'default'}>
                      {channelLabel(order.kenhBan)}
                    </Tag>
                  </div>
                </div>

                <div className="mt-4 space-y-2 rounded-xl bg-surface/70 p-3">
                  {preview.map((line) => (
                    <div key={line.sanPhamId} className="flex items-start justify-between gap-3 text-sm">
                      <div className="min-w-0">
                        <div className="line-clamp-1 font-medium text-ink">{line.tenSp}</div>
                        <div className="text-xs text-muted">
                          {line.maSp} · SL {line.soLuong}
                        </div>
                      </div>
                      <span className="shrink-0 font-medium text-ink">{formatMoney(line.thanhTien)}</span>
                    </div>
                  ))}
                  {conLai > 0 && (
                    <div className="text-xs text-muted">+ {conLai} sản phẩm khác trong đơn</div>
                  )}
                </div>

                <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                  <div className="flex items-center justify-between gap-3 sm:block">
                    <Text type="secondary">Số lượng</Text>
                    <div className="font-medium">{itemCount} sản phẩm</div>
                  </div>
                  <div className="flex items-center justify-between gap-3 sm:block sm:text-right">
                    <Text type="secondary">Tổng tiền</Text>
                    <div className="text-lg font-bold text-primary">{formatMoney(order.tongTien)}</div>
                  </div>
                  <div className="flex items-center justify-between gap-3 sm:block">
                    <Text type="secondary">Thanh toán</Text>
                    <div>{paymentMethodLabel(order.thanhToan?.phuongThuc)}</div>
                  </div>
                  <div className="flex items-center justify-between gap-3 sm:block sm:text-right">
                    <Text type="secondary">Người nhận</Text>
                    <div className="line-clamp-1">{order.tenNguoiNhan}</div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
                  {order.trangThai === 'CHO_THANH_TOAN' && (
                    <>
                      <Link to={`/thanh-toan/ket-qua?donHangId=${order.id}`}>
                        <Button size="small">Xem trạng thái thanh toán</Button>
                      </Link>
                      <Button
                        size="small"
                        danger
                        loading={cancellingId === order.id}
                        disabled={!!cancellingId}
                        onClick={() => handleHuy(order)}
                      >
                        Hủy đơn
                      </Button>
                    </>
                  )}
                  <Link to={`/don-hang/${order.id}`}>
                    <Button size="small" type="primary">
                      Xem chi tiết
                    </Button>
                  </Link>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {total > 0 && (
        <div className="flex justify-center sm:justify-end">
          <Pagination
            current={page}
            pageSize={pageSize}
            total={total}
            showSizeChanger
            pageSizeOptions={[10, 20, 60]}
            showTotal={(count) => `Tổng ${count} đơn`}
            onChange={(nextPage, nextSize) => {
              setPage(nextSize === pageSize ? nextPage : 1)
              setPageSize(nextSize)
            }}
          />
        </div>
      )}
    </div>
  )
}
