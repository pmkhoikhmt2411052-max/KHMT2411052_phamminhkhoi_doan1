import { Alert, App, Button, Card, Empty, Pagination, Select, Skeleton, Tag, Typography } from 'antd'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { ApiError } from '../services/api'
import {
  datTruocService,
  TRANG_THAI_DAT_TRUOC,
  trangThaiColor,
  trangThaiLabel,
  type DonDatTruocDto,
  type TrangThaiDatTruoc,
} from '../services/dat-truoc.service'
import { formatDateTime } from '../utils/money'

const { Title, Text } = Typography

function PreorderSkeleton() {
  return (
    <Card className="!border-line">
      <Skeleton active paragraph={{ rows: 3 }} title={{ width: '55%' }} />
    </Card>
  )
}

/**
 * Phase 4.4 — danh sách đơn đặt trước của chính khách đang đăng nhập.
 * Chỉ hiển thị enum thật từ backend; chỉ cho hủy khi trạng thái là CHO_HANG.
 */
export function DatTruocPage() {
  const { message, modal } = App.useApp()
  const [rows, setRows] = useState<DonDatTruocDto[]>([])
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [total, setTotal] = useState(0)
  const [trangThai, setTrangThai] = useState<TrangThaiDatTruoc | undefined>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [cancellingId, setCancellingId] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await datTruocService.list({ page, pageSize, trangThai })
      setRows(result.data)
      setTotal(result.pagination.total)
    } catch (caught) {
      setRows([])
      setTotal(0)
      setError(caught instanceof ApiError ? caught.message : 'Không tải được danh sách đơn đặt trước')
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, trangThai])

  useEffect(() => {
    void load()
  }, [load])

  const handleHuy = (row: DonDatTruocDto) => {
    modal.confirm({
      title: 'Hủy đặt trước?',
      content: (
        <div className="space-y-1">
          <div>
            Đơn <strong>{row.maDdt}</strong> — {row.tenSp} sẽ bị hủy.
          </div>
          <Text type="secondary">Hành động này không thể hoàn tác.</Text>
        </div>
      ),
      okText: 'Hủy đặt trước',
      okType: 'danger',
      cancelText: 'Giữ lại',
      onOk: async () => {
        setCancellingId(row.id)
        try {
          await datTruocService.huy(row.id)
          message.success('Đã hủy đặt trước')
          // Nếu trang hiện tại vừa trống sau khi hủy, lùi về trang trước.
          if (rows.length === 1 && page > 1) setPage((current) => current - 1)
          else await load()
        } catch (caught) {
          message.error(caught instanceof ApiError ? caught.message : 'Không hủy được đơn đặt trước')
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
        <span className="font-medium text-ink">Đơn đặt trước</span>
      </nav>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Title level={2} className="!mb-1 !text-primary">
            Đơn đặt trước của tôi
          </Title>
          <Text type="secondary">
            Theo dõi sách đang chờ về và hủy đơn khi bạn không còn cần.
          </Text>
        </div>
        <Link to="/san-pham">
          <Button icon={<Icon name="book" size={15} />}>Tìm sách để đặt trước</Button>
        </Link>
      </div>

      <Card className="!border-line" size="small">
        <div className="flex flex-wrap items-center gap-3">
          <Select
            allowClear
            placeholder="Lọc theo trạng thái"
            options={TRANG_THAI_DAT_TRUOC.map(({ value, label }) => ({ value, label }))}
            value={trangThai}
            disabled={loading}
            onChange={(value) => {
              setTrangThai(value)
              setPage(1)
            }}
            className="!w-full sm:!w-60"
          />
          <Button icon={<Icon name="package" size={15} />} loading={loading} onClick={() => void load()}>
            Làm mới
          </Button>
          {total > 0 && (
            <Text type="secondary" className="!text-sm">
              Tổng {total} đơn
            </Text>
          )}
        </div>
      </Card>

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
        <div className="grid gap-4 md:grid-cols-2">
          <PreorderSkeleton />
          <PreorderSkeleton />
        </div>
      ) : showEmpty ? (
        <Card className="!border-line">
          <Empty description={trangThai ? 'Không có đơn đặt trước ở trạng thái này' : 'Bạn chưa có đơn đặt trước nào'}>
            <Link to="/san-pham">
              <Button type="primary">Tiếp tục mua sắm</Button>
            </Link>
          </Empty>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2" aria-busy={loading}>
          {rows.map((row) => (
            <Card key={row.id} className="!border-line">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs uppercase tracking-wide text-muted">Mã đặt trước</div>
                  <div className="font-semibold text-ink">{row.maDdt}</div>
                </div>
                <Tag color={trangThaiColor(row.trangThai)} className="!m-0">
                  {trangThaiLabel(row.trangThai)}
                </Tag>
              </div>

              <div className="mt-4 flex gap-3 rounded-xl bg-surface/70 p-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-white text-primary shadow-sm">
                  <Icon name="book" size={20} />
                </span>
                <div className="min-w-0">
                  <div className="line-clamp-2 font-medium text-ink">{row.tenSp}</div>
                  <div className="mt-0.5 text-xs text-muted">Mã sách: {row.maSp}</div>
                  <div className="mt-1 text-sm">
                    Số lượng đặt: <strong>{row.soLuong}</strong>
                  </div>
                </div>
              </div>

              <div className="mt-3 space-y-2 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <Text type="secondary">Ngày đặt</Text>
                  <Text className="!text-right">{formatDateTime(row.ngayTao)}</Text>
                </div>
                {row.ngayBaoCoHang && (
                  <div className="flex items-start justify-between gap-3">
                    <Text type="secondary">Báo có hàng</Text>
                    <Text className="!text-right">{formatDateTime(row.ngayBaoCoHang)}</Text>
                  </div>
                )}
                <div className="flex items-start justify-between gap-3">
                  <Text type="secondary">Người nhận</Text>
                  <Text className="!text-right">
                    {row.tenNguoiNhan} · {row.sdtNguoiNhan}
                  </Text>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <Text type="secondary">Địa chỉ</Text>
                  <Text className="!text-right">{row.diaChi}</Text>
                </div>
                {row.ghiChu && (
                  <div className="flex items-start justify-between gap-3">
                    <Text type="secondary">Ghi chú</Text>
                    <Text className="!text-right">{row.ghiChu}</Text>
                  </div>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
                <Text type="secondary" className="!text-xs">
                  {row.trangThai === 'CHO_HANG'
                    ? 'Bạn có thể hủy khi đơn còn chờ hàng.'
                    : row.trangThai === 'DA_CO_HANG'
                      ? 'Sách đã có hàng, vui lòng liên hệ cửa hàng để nhận sách.'
                      : 'Đơn đã ở trạng thái kết thúc.'}
                </Text>
                {row.trangThai === 'CHO_HANG' ? (
                  <Button
                    danger
                    size="small"
                    loading={cancellingId === row.id}
                    disabled={!!cancellingId}
                    onClick={() => handleHuy(row)}
                  >
                    Hủy đặt trước
                  </Button>
                ) : (
                  <Link to={`/san-pham/${row.sanPhamId}`} className="text-sm text-primary hover:text-primary-hover">
                    Xem sản phẩm
                  </Link>
                )}
              </div>
            </Card>
          ))}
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
