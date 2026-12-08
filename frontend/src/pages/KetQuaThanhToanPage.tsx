import { Alert, Button, Card, Col, List, Result, Row, Space, Spin, Tag, Typography } from 'antd'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { useCart } from '../routes/CartContext'
import { donHangService, type DonHangDto } from '../services/don-hang.service'
import { isPaymentUrl, thanhToanService } from '../services/thanh-toan.service'
import { moTaLoi } from '../utils/api-error'
import { orderStatusLabel, paymentMethodLabel, paymentStatusLabel } from '../utils/labels'
import { formatDateTime, formatMoney } from '../utils/money'

const { Title, Text, Paragraph } = Typography

const MAX_POLLS = 5
const POLL_MS = 5000

interface TrangThaiHienThi {
  tieuDe: string
  moTa: string
  loai: 'success' | 'info' | 'warning' | 'error'
  coTheThanhToanLai: boolean
}

/** Nhãn tiếng Việt theo trạng thái ĐơnHang/ThanhToan do backend trả về. */
function tinhTrangThai(order: DonHangDto | null): TrangThaiHienThi {
  if (!order) {
    return {
      tieuDe: 'Chưa có thông tin đơn hàng',
      moTa: 'Vui lòng cung cấp mã đơn hợp lệ để xem kết quả thanh toán.',
      loai: 'info',
      coTheThanhToanLai: false,
    }
  }
  switch (order.trangThai) {
    case 'DA_THANH_TOAN':
      return {
        tieuDe: 'Thanh toán thành công',
        moTa: 'Máy chủ đã xác nhận kết quả từ VNPAY. Tồn kho và điểm tích lũy đã được cập nhật.',
        loai: 'success',
        coTheThanhToanLai: false,
      }
    case 'CHO_HOAN_TIEN':
      return {
        tieuDe: 'Khoản thanh toán đang chờ hoàn tiền/đối soát',
        moTa: 'Giao dịch cần được đối soát và xử lý hoàn tiền thủ công. Vui lòng liên hệ cửa hàng để được hỗ trợ.',
        loai: 'warning',
        coTheThanhToanLai: false,
      }
    case 'DA_HOAN_TIEN':
      return {
        tieuDe: 'Đơn đã hoàn tiền',
        moTa: 'Khoản thanh toán đã được hoàn trả theo xác nhận của máy chủ.',
        loai: 'info',
        coTheThanhToanLai: false,
      }
    case 'DA_HUY':
      return {
        tieuDe: 'Đơn đã hủy',
        moTa: 'Đơn hàng đã bị hủy hoặc hết thời gian giữ đơn, không thể tiếp tục thanh toán.',
        loai: 'error',
        coTheThanhToanLai: false,
      }
    case 'CHO_THANH_TOAN':
      if (order.thanhToan?.trangThai === 'THAT_BAI') {
        return {
          tieuDe: 'Thanh toán thất bại',
          moTa: 'Đơn vẫn được giữ lại. Hệ thống sẽ quyết định có mở giao dịch mới hay dùng lại giao dịch đang chờ.',
          loai: 'warning',
          coTheThanhToanLai: true,
        }
      }
      return {
        tieuDe: 'Đang chờ VNPAY xác nhận',
        moTa: 'Chưa nhận được xác nhận từ cổng thanh toán. Trạng thái sẽ được cập nhật khi VNPAY gửi kết quả về máy chủ.',
        loai: 'info',
        coTheThanhToanLai: false,
      }
    default:
      return {
        tieuDe: orderStatusLabel(order.trangThai),
        moTa: 'Trạng thái do máy chủ cung cấp.',
        loai: 'info',
        coTheThanhToanLai: false,
      }
  }
}

/**
 * Phase 4.3 — trang kết quả. Không đọc cờ success/loi trên query để kết luận;
 * mọi trạng thái được đọc lại từ GET /api/don-hang/:id.
 * IPN vẫn là nguồn xác nhận thanh toán duy nhất; trang này chỉ đọc dữ liệu.
 */
export function KetQuaThanhToanPage() {
  const [params] = useSearchParams()
  const donHangId = params.get('donHangId')
  const { refresh: refreshCart } = useCart()

  const [order, setOrder] = useState<DonHangDto | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [retryError, setRetryError] = useState('')
  const [retrying, setRetrying] = useState(false)
  const [pollCount, setPollCount] = useState(0)
  const retryRef = useRef(false)

  const load = useCallback(
    async (initial = false) => {
      if (!donHangId) {
        setError('Thiếu mã đơn hàng. Vui lòng kiểm tra lại liên kết từ VNPay.')
        setLoading(false)
        return
      }
      if (initial) setLoading(true)
      setRefreshing(true)
      setError('')
      try {
        const result = await donHangService.chiTiet(donHangId)
        setOrder(result)
        if (result.trangThai === 'DA_THANH_TOAN') void refreshCart()
      } catch (caught) {
        setError(moTaLoi(caught, 'Không đọc được trạng thái đơn hàng'))
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [donHangId, refreshCart],
  )

  useEffect(() => {
    void load(true)
  }, [load])

  const dangChoXacNhan =
    order?.trangThai === 'CHO_THANH_TOAN' && order.thanhToan?.trangThai === 'CHO_XU_LY'

  // Tự làm mới có giới hạn chỉ khi attempt vẫn đang chờ; không gọi API tạo thanh toán.
  useEffect(() => {
    if (!dangChoXacNhan) return
    let daPoll = 0
    const timer = window.setInterval(() => {
      if (daPoll >= MAX_POLLS) {
        window.clearInterval(timer)
        return
      }
      daPoll += 1
      setPollCount(daPoll)
      void load()
    }, POLL_MS)
    return () => window.clearInterval(timer)
  }, [dangChoXacNhan, load])

  const kiemTraLai = async () => {
    setPollCount(0)
    await load()
  }

  const thanhToanLai = async () => {
    if (!donHangId || retryRef.current) return
    retryRef.current = true
    setRetrying(true)
    setRetryError('')
    try {
      const result = await thanhToanService.taoUrl(donHangId)
      if (!isPaymentUrl(result.paymentUrl)) {
        throw new Error('Backend không trả về đường dẫn thanh toán hợp lệ')
      }
      window.location.assign(result.paymentUrl)
    } catch (caught) {
      setRetryError(moTaLoi(caught, 'Không thể tạo lại liên kết thanh toán cho đơn này'))
    } finally {
      setRetrying(false)
      retryRef.current = false
    }
  }

  const hienThi = tinhTrangThai(order)

  if (loading) {
    return (
      <div className="grid min-h-72 place-items-center">
        <Spin size="large" />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <Link to="/" className="transition hover:text-primary">
          Trang chủ
        </Link>
        <Icon name="chevron" size={12} />
        <Link to="/don-hang" className="transition hover:text-primary">
          Đơn hàng của tôi
        </Link>
        <Icon name="chevron" size={12} />
        <span className="font-medium text-ink">Kết quả thanh toán</span>
      </nav>

      <div>
        <Title level={2} className="!mb-1 !text-primary">
          Kết quả thanh toán
        </Title>
        <Text type="secondary">
          Trạng thái được đọc từ máy chủ BookMark, không dựa vào tham số trên đường dẫn.
        </Text>
      </div>

      {error && <Alert type="error" showIcon message={error} />}
      {retryError && <Alert type="error" showIcon message={retryError} />}

      <Card className="!border-line">
        <Result
          status={hienThi.loai}
          title={hienThi.tieuDe}
          subTitle={hienThi.moTa}
          extra={
            <Space wrap className="justify-center">
              <Button loading={refreshing} disabled={!donHangId} onClick={() => void kiemTraLai()}>
                Kiểm tra lại
              </Button>
              {order && (
                <Link to={`/don-hang/${order.id}`}>
                  <Button type="primary">Xem đơn hàng</Button>
                </Link>
              )}
              <Link to="/san-pham">
                <Button>Tiếp tục mua sắm</Button>
              </Link>
            </Space>
          }
        />
      </Card>

      {dangChoXacNhan && (
        <Alert
          type="info"
          showIcon
          message="Đang chờ VNPAY xác nhận"
          description={`Tự kiểm tra ${pollCount}/${MAX_POLLS} lần, mỗi ${POLL_MS / 1000} giây. Bạn cũng có thể bấm “Kiểm tra lại” bất kỳ lúc nào.`}
        />
      )}

      {hienThi.coTheThanhToanLai && (
        <Card className="!border-line">
          <Space direction="vertical" size="small" className="w-full">
            <Text>
              Chỉ thanh toán lại trên chính đơn này. Hệ thống sẽ quyết định có mở attempt mới hay dùng lại
              giao dịch đang chờ.
            </Text>
            <Button
              type="primary"
              loading={retrying}
              disabled={retrying}
              onClick={() => void thanhToanLai()}
            >
              Thanh toán lại
            </Button>
          </Space>
        </Card>
      )}

      {order && (
        <Row gutter={[20, 20]}>
          <Col xs={24} lg={10}>
            <Card className="!border-line" title="Thông tin đơn hàng">
              <div className="space-y-2 text-sm">
                <div className="flex justify-between gap-3">
                  <Text type="secondary">Mã đơn</Text>
                  <Text strong>{order.maDh}</Text>
                </div>
                <div className="flex justify-between gap-3">
                  <Text type="secondary">Trạng thái đơn</Text>
                  <Tag>{orderStatusLabel(order.trangThai)}</Tag>
                </div>
                <div className="flex justify-between gap-3">
                  <Text type="secondary">Kênh bán</Text>
                  <Text>{order.kenhBan === 'ONLINE' ? 'Trực tuyến' : 'Tại quầy'}</Text>
                </div>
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
                <div className="flex justify-between gap-3">
                  <Text type="secondary">Tổng tiền</Text>
                  <Text strong className="!text-primary">
                    {formatMoney(order.tongTien)}
                  </Text>
                </div>
                <div className="flex justify-between gap-3">
                  <Text type="secondary">Ngày đặt</Text>
                  <Text>{formatDateTime(order.ngayTao)}</Text>
                </div>
                {order.ngayThanhToan && (
                  <div className="flex justify-between gap-3">
                    <Text type="secondary">Ngày thanh toán</Text>
                    <Text>{formatDateTime(order.ngayThanhToan)}</Text>
                  </div>
                )}
                {order.thanhToan?.thoiGian && (
                  <div className="flex justify-between gap-3">
                    <Text type="secondary">Thời gian giao dịch</Text>
                    <Text>{formatDateTime(order.thanhToan.thoiGian)}</Text>
                  </div>
                )}
                <div className="flex justify-between gap-3">
                  <Text type="secondary">Người nhận</Text>
                  <Text>{order.tenNguoiNhan}</Text>
                </div>
                <div className="flex justify-between gap-3">
                  <Text type="secondary">Số điện thoại</Text>
                  <Text>{order.sdtNguoiNhan}</Text>
                </div>
                <div className="flex justify-between gap-3">
                  <Text type="secondary">Địa chỉ</Text>
                  <Text className="!text-right">{order.diaChiGiaoHang}</Text>
                </div>
              </div>
            </Card>
          </Col>
          <Col xs={24} lg={14}>
            <Card className="!border-line" title="Sản phẩm trong đơn">
              <List
                size="small"
                dataSource={order.chiTiet}
                renderItem={(line) => (
                  <List.Item>
                    <div className="flex w-full flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate font-medium">{line.tenSp}</div>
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
              <Paragraph type="secondary" className="!mb-0 !mt-3 !text-xs">
                Giỏ hàng chỉ được làm trống sau khi máy chủ xác nhận thanh toán thành công. IPN của VNPAY là
                nguồn xác nhận kết quả thanh toán.
              </Paragraph>
            </Card>
          </Col>
        </Row>
      )}

      <div className="flex flex-wrap items-center justify-center gap-4 text-sm">
        <Link to="/don-hang" className="text-primary transition hover:text-primary-hover">
          Xem đơn hàng của tôi
        </Link>
        <span className="text-line">|</span>
        <Link to="/gio-hang" className="text-primary transition hover:text-primary-hover">
          Về giỏ hàng
        </Link>
      </div>
    </div>
  )
}
