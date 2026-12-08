import { Alert, App, Button, Card, Col, List, Row, Skeleton, Space, Tag, Typography } from 'antd'
import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { ApiError } from '../services/api'
import { donHangService, type DonHangDto } from '../services/don-hang.service'
import { channelLabel, orderStatusColor, orderStatusLabel, paymentMethodLabel, paymentStatusLabel } from '../utils/labels'
import { formatDateTime, formatMoney } from '../utils/money'

const { Title, Text, Paragraph } = Typography

function alertTypeFor(order: DonHangDto): 'success' | 'info' | 'warning' | 'error' {
  switch (order.trangThai) {
    case 'DA_THANH_TOAN':
      return 'success'
    case 'CHO_HOAN_TIEN':
      return 'warning'
    case 'DA_HUY':
      return 'error'
    default:
      return 'info'
  }
}

/** Phase 4.4 — chi tiết một đơn online; backend trả 404 nếu đơn không thuộc khách hiện tại. */
export function DonHangChiTietPage() {
  const { id } = useParams<{ id: string }>()
  const { message, modal } = App.useApp()
  const [order, setOrder] = useState<DonHangDto | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [cancelling, setCancelling] = useState(false)

  const load = useCallback(async () => {
    if (!id) {
      setError('Thiếu mã đơn hàng.')
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      setOrder(await donHangService.chiTiet(id))
    } catch (caught) {
      setOrder(null)
      setError(caught instanceof ApiError ? caught.message : 'Không tải được chi tiết đơn hàng')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    void load()
  }, [load])

  const handleHuy = () => {
    if (!order) return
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
        setCancelling(true)
        try {
          const result = await donHangService.huy(order.id)
          setOrder(result)
          message.success('Đã hủy đơn hàng')
        } catch (caught) {
          message.error(caught instanceof ApiError ? caught.message : 'Không hủy được đơn hàng')
        } finally {
          setCancelling(false)
        }
      },
    })
  }

  if (loading) {
    return (
      <Card className="!border-line">
        <Skeleton active paragraph={{ rows: 8 }} />
      </Card>
    )
  }

  if (error || !order) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Alert
          type="error"
          showIcon
          message={error || 'Không tìm thấy đơn hàng'}
          description="Đơn hàng không tồn tại hoặc không thuộc tài khoản đang đăng nhập."
        />
        <Space wrap>
          <Button onClick={() => void load()}>Thử lại</Button>
          <Link to="/don-hang">
            <Button type="primary">Về danh sách đơn hàng</Button>
          </Link>
        </Space>
      </div>
    )
  }

  const itemCount = order.chiTiet.reduce((sum, line) => sum + line.soLuong, 0)

  return (
    <div className="space-y-5">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <Link to="/" className="transition hover:text-primary">
          Trang chủ
        </Link>
        <Icon name="chevron" size={12} />
        <Link to="/don-hang" className="transition hover:text-primary">
          Đơn hàng của tôi
        </Link>
        <Icon name="chevron" size={12} />
        <span className="font-medium text-ink">{order.maDh}</span>
      </nav>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Title level={2} className="!mb-1 !text-primary">
            Chi tiết đơn hàng
          </Title>
          <Text type="secondary">
            Mã đơn <strong>{order.maDh}</strong> · {formatDateTime(order.ngayTao)}
          </Text>
        </div>
        <div className="flex flex-wrap gap-2">
          {order.trangThai === 'CHO_THANH_TOAN' && (
            <>
              <Link to={`/thanh-toan/ket-qua?donHangId=${order.id}`}>
                <Button>Xem trạng thái thanh toán</Button>
              </Link>
              <Button danger loading={cancelling} disabled={cancelling} onClick={handleHuy}>
                Hủy đơn
              </Button>
            </>
          )}
          <Link to="/san-pham">
            <Button type="primary">Tiếp tục mua sắm</Button>
          </Link>
        </div>
      </div>

      <Alert
        type={alertTypeFor(order)}
        showIcon
        message={
          <span className="flex flex-wrap items-center gap-2">
            <span>{orderStatusLabel(order.trangThai)}</span>
            <Tag color={orderStatusColor(order.trangThai)} className="!m-0">
              {channelLabel(order.kenhBan)}
            </Tag>
          </span>
        }
        description={
          order.trangThai === 'CHO_THANH_TOAN'
            ? 'Đơn đang chờ thanh toán. Trạng thái chỉ chuyển sang đã thanh toán khi máy chủ nhận xác nhận IPN từ VNPAY.'
            : order.trangThai === 'DA_THANH_TOAN'
              ? 'Máy chủ đã xác nhận thanh toán và cập nhật tồn kho, điểm tích lũy.'
              : order.trangThai === 'CHO_HOAN_TIEN'
                ? 'Giao dịch cần đối soát/hoàn tiền thủ công. Vui lòng liên hệ cửa hàng.'
                : undefined
        }
      />

      <Row gutter={[20, 20]}>
        <Col xs={24} lg={15}>
          <Card className="!border-line" title={`Sản phẩm trong đơn (${itemCount})`}>
            <List
              size="small"
              dataSource={order.chiTiet}
              renderItem={(line) => (
                <List.Item>
                  <div className="flex w-full flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        to={`/san-pham/${line.sanPhamId}`}
                        className="line-clamp-2 font-medium text-ink transition hover:text-primary"
                      >
                        {line.tenSp}
                      </Link>
                      <Text type="secondary" className="!text-xs">
                        {line.maSp} · SL {line.soLuong} × {formatMoney(line.donGia)}
                      </Text>
                    </div>
                    <Text strong>{formatMoney(line.thanhTien)}</Text>
                  </div>
                </List.Item>
              )}
            />
            <div className="mt-4 space-y-2 border-t border-line pt-3 text-sm">
              <div className="flex justify-between gap-3">
                <Text type="secondary">Tiền hàng</Text>
                <Text>{formatMoney(order.tienHang)}</Text>
              </div>
              <div className="flex justify-between gap-3">
                <Text type="secondary">Giảm voucher</Text>
                <Text>-{formatMoney(order.tienGiamVoucher)}</Text>
              </div>
              <div className="flex justify-between gap-3">
                <Text type="secondary">Giảm điểm</Text>
                <Text>-{formatMoney(order.tienGiamDiem)}</Text>
              </div>
              <div className="flex justify-between gap-3">
                <Text type="secondary">Phí vận chuyển</Text>
                <Text>{formatMoney(order.phiVanChuyen)}</Text>
              </div>
              <div className="flex justify-between gap-3 border-t border-line pt-2">
                <Text strong>Tổng thanh toán</Text>
                <Text strong className="!text-primary">
                  {formatMoney(order.tongTien)}
                </Text>
              </div>
            </div>
          </Card>
        </Col>

        <Col xs={24} lg={9}>
          <div className="space-y-4">
            <Card className="!border-line" title="Thông tin nhận hàng">
              <div className="space-y-2 text-sm">
                <div className="flex justify-between gap-3">
                  <Text type="secondary">Người nhận</Text>
                  <Text className="!text-right">{order.tenNguoiNhan}</Text>
                </div>
                <div className="flex justify-between gap-3">
                  <Text type="secondary">Số điện thoại</Text>
                  <Text className="!text-right">{order.sdtNguoiNhan}</Text>
                </div>
                <div className="flex justify-between gap-3">
                  <Text type="secondary">Địa chỉ</Text>
                  <Text className="!text-right">{order.diaChiGiaoHang}</Text>
                </div>
                {order.ghiChu && (
                  <div className="flex justify-between gap-3">
                    <Text type="secondary">Ghi chú</Text>
                    <Text className="!text-right">{order.ghiChu}</Text>
                  </div>
                )}
              </div>
            </Card>

            <Card className="!border-line" title="Thanh toán">
              <div className="space-y-2 text-sm">
                <div className="flex justify-between gap-3">
                  <Text type="secondary">Phương thức</Text>
                  <Text>{paymentMethodLabel(order.thanhToan?.phuongThuc)}</Text>
                </div>
                <div className="flex justify-between gap-3">
                  <Text type="secondary">Trạng thái giao dịch</Text>
                  <Text>{paymentStatusLabel(order.thanhToan?.trangThai)}</Text>
                </div>
                {order.thanhToan?.maGiaoDich && (
                  <div className="flex justify-between gap-3">
                    <Text type="secondary">Mã giao dịch</Text>
                    <Text className="!break-all !text-right">{order.thanhToan.maGiaoDich}</Text>
                  </div>
                )}
                {order.ngayThanhToan && (
                  <div className="flex justify-between gap-3">
                    <Text type="secondary">Ngày thanh toán</Text>
                    <Text className="!text-right">{formatDateTime(order.ngayThanhToan)}</Text>
                  </div>
                )}
                <div className="flex justify-between gap-3">
                  <Text type="secondary">Điểm sử dụng</Text>
                  <Text>{order.diemSuDung}</Text>
                </div>
                <div className="flex justify-between gap-3">
                  <Text type="secondary">Điểm được cộng</Text>
                  <Text>{order.diemCong}</Text>
                </div>
              </div>
              <Paragraph type="secondary" className="!mb-0 !mt-3 !text-xs">
                Kết quả thanh toán do máy chủ xác nhận qua IPN VNPAY; giao diện không tự cập nhật trạng thái
                từ đường dẫn quay về.
              </Paragraph>
            </Card>
          </div>
        </Col>
      </Row>

      <div className="text-center">
        <Link to="/don-hang" className="text-sm text-primary transition hover:text-primary-hover">
          ← Về danh sách đơn hàng
        </Link>
      </div>
    </div>
  )
}
