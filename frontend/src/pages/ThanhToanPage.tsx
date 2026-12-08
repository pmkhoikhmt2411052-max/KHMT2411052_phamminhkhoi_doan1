import {
  Alert,
  Button,
  Card,
  Col,
  Form,
  Input,
  Row,
  Spin,
  Tag,
  Typography,
} from 'antd'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { useAuth } from '../routes/AuthContext'
import { ApiError } from '../services/api'
import { donHangService, type DonHangDto } from '../services/don-hang.service'
import { gioHangService, type GioHangResponse } from '../services/gio-hang.service'
import { isPaymentUrl, thanhToanService } from '../services/thanh-toan.service'
import { moTaLoi } from '../utils/api-error'
import { phoneRule, requiredRule } from '../utils/formRules'
import { formatMoney } from '../utils/money'

const { Title, Text, Paragraph } = Typography

/**
 * Backend báo thiếu cấu hình VNPAY bằng code riêng (message có thể chứa tên biến môi trường).
 * Chỉ chuyển đúng lỗi cấu hình sang thông báo thân thiện; các lỗi khác vẫn hiển thị nguyên nhân.
 */
const VNPAY_CONFIG_ERROR_CODE = 'VNPAY_CHUA_CAU_HINH'
const VNPAY_CONFIG_ERROR_MESSAGE =
  'Hiện chưa thể khởi tạo thanh toán trực tuyến. Đơn hàng của bạn đã được tạo và được giữ lại. Vui lòng thử lại để tiếp tục thanh toán.'

function moTaLoiThanhToan(error: unknown): string {
  if (error instanceof ApiError && error.code === VNPAY_CONFIG_ERROR_CODE) {
    return VNPAY_CONFIG_ERROR_MESSAGE
  }
  return moTaLoi(
    error,
    'Không thể tạo liên kết thanh toán. Đơn hàng vẫn được giữ lại, bạn có thể thử lại.',
  )
}

interface ThongTinNhanHang {
  tenNguoiNhan: string
  sdtNguoiNhan: string
  diaChiGiaoHang: string
  ghiChu?: string
}

/**
 * Đơn đã chốt nhưng chưa lấy được URL thì lưu lại trước khi gọi API tạo URL.
 * Nếu token hết hạn ở bước này, apiFetch chuyển trang đăng nhập và state trong
 * component mất đi; sessionStorage giúp khôi phục đúng donHangId sau khi đăng nhập.
 */
const PENDING_ORDER_KEY = 'bookmark_don_hang_cho_url'
type DonHangDaLuu = Pick<DonHangDto, 'id' | 'maDh' | 'phiVanChuyen' | 'tongTien'>

function luuDonHangDaLuu(order: DonHangDto): DonHangDaLuu {
  const data: DonHangDaLuu = {
    id: order.id,
    maDh: order.maDh,
    phiVanChuyen: order.phiVanChuyen,
    tongTien: order.tongTien,
  }
  try {
    sessionStorage.setItem(PENDING_ORDER_KEY, JSON.stringify(data))
  } catch {
    // Không lưu được thì vẫn giữ trong state của phiên hiện tại.
  }
  return data
}

function docDonHangDaLuu(): DonHangDaLuu | null {
  try {
    const raw = sessionStorage.getItem(PENDING_ORDER_KEY)
    if (!raw) return null
    const data = JSON.parse(raw) as Partial<DonHangDaLuu>
    const hopLe =
      typeof data.id === 'string' &&
      !!data.id &&
      typeof data.maDh === 'string' &&
      typeof data.phiVanChuyen === 'string' &&
      typeof data.tongTien === 'string'
    if (!hopLe) {
      sessionStorage.removeItem(PENDING_ORDER_KEY)
      return null
    }
    return {
      id: data.id!,
      maDh: data.maDh!,
      phiVanChuyen: data.phiVanChuyen!,
      tongTien: data.tongTien!,
    }
  } catch {
    return null
  }
}

function xoaDonHangDaLuu(): void {
  try {
    sessionStorage.removeItem(PENDING_ORDER_KEY)
  } catch {
    // Bỏ qua nếu trình duyệt chặn bộ nhớ phiên.
  }
}

function CheckoutSteps() {
  return (
    <ol className="flex flex-wrap items-center gap-2 text-sm">
      <li className="flex items-center gap-2 text-muted">
        <span className="grid h-7 w-7 place-items-center rounded-full border border-line bg-white text-xs font-semibold">
          1
        </span>
        Giỏ hàng
      </li>
      <Icon name="chevron" size={13} className="text-muted" />
      <li className="flex items-center gap-2 font-semibold text-primary">
        <span className="grid h-7 w-7 place-items-center rounded-full bg-primary text-xs font-semibold text-white">
          2
        </span>
        Thông tin &amp; thanh toán
      </li>
      <Icon name="chevron" size={13} className="text-muted" />
      <li className="flex items-center gap-2 text-muted">
        <span className="grid h-7 w-7 place-items-center rounded-full border border-line bg-white text-xs font-semibold">
          3
        </span>
        Hoàn tất
      </li>
    </ol>
  )
}

/**
 * Phase 4.2 — xác nhận thông tin nhận hàng, tạo đơn online rồi lấy URL VNPAY từ server.
 * Không tính tiền, không tạo chữ ký, không tự xóa giỏ: mọi giá trị tiền đến từ backend.
 * Đơn đã tạo thì chỉ thử lại URL trên đúng đơn đó, không tạo đơn trùng.
 */
export function ThanhToanPage() {
  const { user } = useAuth()
  const [form] = Form.useForm<ThongTinNhanHang>()
  const [cart, setCart] = useState<GioHangResponse | null>(null)
  const [loadingCart, setLoadingCart] = useState(true)
  const [cartError, setCartError] = useState('')
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [redirecting, setRedirecting] = useState(false)
  const [createdOrder, setCreatedOrder] = useState<DonHangDaLuu | null>(() => docDonHangDaLuu())
  const busyRef = useRef(false)

  useEffect(() => {
    let active = true
    setLoadingCart(true)
    gioHangService
      .lay()
      .then((result) => {
        if (!active) return
        setCart(result)
        setCartError('')
      })
      .catch((error: unknown) => {
        if (!active) return
        setCartError(
          error instanceof ApiError && error.status === 401
            ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
            : moTaLoi(error, 'Không tải được giỏ hàng'),
        )
      })
      .finally(() => {
        if (active) setLoadingCart(false)
      })
    return () => {
      active = false
    }
  }, [])

  const hangHopLe =
    !!cart &&
    cart.data.length > 0 &&
    cart.data.every((line) => line.soLuong > 0 && line.duTon && !line.khongConBan)
  // Đơn đã tồn tại thì chỉ cần tạo URL; không bắt buộc giỏ còn hàng (backend đã chốt đơn).
  const coTheTiepTuc = hangHopLe || !!createdOrder

  const handleConfirm = async () => {
    if (busyRef.current || redirecting || submitting) return
    // Khóa đồng bộ NGAY trước khi validate: hai cú click sát nhau vẫn chỉ tạo một đơn.
    busyRef.current = true
    let values: ThongTinNhanHang | null = null
    // Đơn đã tạo (kể cả sau khi tải lại trang) thì chỉ thử lại URL, không cần form hợp lệ.
    if (!createdOrder) {
      try {
        values = await form.validateFields()
      } catch {
        busyRef.current = false
        return
      }
    }

    setSubmitting(true)
    setSubmitError('')
    try {
      // Đơn đã tạo thì chỉ thử lại bước lấy URL — tuyệt đối không tạo đơn trùng.
      let order: DonHangDaLuu
      if (createdOrder) {
        order = createdOrder
      } else {
        const created = await donHangService.datHang({
          tenNguoiNhan: values!.tenNguoiNhan.trim(),
          sdtNguoiNhan: values!.sdtNguoiNhan.trim(),
          diaChiGiaoHang: values!.diaChiGiaoHang.trim(),
          ...(values!.ghiChu?.trim() ? { ghiChu: values!.ghiChu.trim() } : {}),
        })
        // Lưu ngay sau khi có donHangId, trước khi gọi API có thể trả 401.
        order = luuDonHangDaLuu(created)
        setCreatedOrder(order)
      }

      const result = await thanhToanService.taoUrl(order.id)
      if (!isPaymentUrl(result.paymentUrl)) {
        throw new Error('Backend không trả về đường dẫn thanh toán hợp lệ')
      }
      xoaDonHangDaLuu()
      setRedirecting(true)
      window.location.assign(result.paymentUrl)
    } catch (error) {
      setRedirecting(false)
      setSubmitError(moTaLoiThanhToan(error))
    } finally {
      setSubmitting(false)
      busyRef.current = false
    }
  }

  return (
    <div className="space-y-5">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <Link to="/" className="transition hover:text-primary">
          Trang chủ
        </Link>
        <Icon name="chevron" size={12} />
        <Link to="/gio-hang" className="transition hover:text-primary">
          Giỏ hàng
        </Link>
        <Icon name="chevron" size={12} />
        <span className="font-medium text-ink">Thanh toán</span>
      </nav>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2">
          <Title level={2} className="!mb-0 !text-primary">
            Thanh toán đơn hàng
          </Title>
          <Text type="secondary">
            Kiểm tra thông tin nhận hàng, hệ thống sẽ chốt tiền và chuyển bạn sang VNPAY.
          </Text>
        </div>
        <CheckoutSteps />
      </div>

      {cartError && <Alert type="error" showIcon message={cartError} />}
      {submitError && (
        <Alert
          type="error"
          showIcon
          message={submitError}
          description={
            createdOrder
              ? `Mã đơn đã tạo: ${createdOrder.maDh}. Chọn “Thử lại tạo link thanh toán” để tiếp tục trên chính đơn này.`
              : undefined
          }
        />
      )}
      {createdOrder && !submitError && (
        <Alert
          type="info"
          showIcon
          message="Đơn hàng đã được tạo"
          description={`Mã đơn ${createdOrder.maDh} đang được giữ lại để tạo liên kết thanh toán.`}
        />
      )}

      {loadingCart && !cart ? (
        <div className="grid place-items-center py-20">
          <Spin size="large" />
        </div>
      ) : (
        <Row gutter={[20, 20]} align="top">
          <Col xs={24} lg={15}>
            <div className="space-y-4">
              <Card className="!border-line" title="Thông tin người nhận">
                <Form<ThongTinNhanHang>
                  form={form}
                  layout="vertical"
                  requiredMark={false}
                  disabled={!!createdOrder || submitting || redirecting}
                  initialValues={{
                    tenNguoiNhan: user?.khachHang?.hoTen ?? '',
                    sdtNguoiNhan: user?.khachHang?.sdt ?? '',
                    diaChiGiaoHang: '',
                    ghiChu: '',
                  }}
                >
                  <Row gutter={16}>
                    <Col xs={24} md={12}>
                      <Form.Item
                        name="tenNguoiNhan"
                        label="Họ tên người nhận"
                        rules={[
                          requiredRule('họ tên người nhận'),
                          { max: 100, message: 'Tối đa 100 ký tự' },
                        ]}
                      >
                        <Input size="large" placeholder="Nguyễn Văn A" autoComplete="name" />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item
                        name="sdtNguoiNhan"
                        label="Số điện thoại nhận hàng"
                        rules={[requiredRule('số điện thoại nhận hàng'), phoneRule()]}
                      >
                        <Input size="large" placeholder="0912345678" autoComplete="tel" />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Form.Item
                    name="diaChiGiaoHang"
                    label="Địa chỉ giao hàng"
                    rules={[
                      requiredRule('địa chỉ giao hàng'),
                      { max: 255, message: 'Tối đa 255 ký tự' },
                    ]}
                  >
                    <Input
                      size="large"
                      placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành phố"
                      autoComplete="street-address"
                    />
                  </Form.Item>
                  <Form.Item
                    name="ghiChu"
                    label="Ghi chú đơn hàng (không bắt buộc)"
                    rules={[{ max: 1000, message: 'Tối đa 1000 ký tự' }]}
                  >
                    <Input.TextArea rows={3} placeholder="Ví dụ: giao ngoài giờ hành chính, gọi trước khi giao…" />
                  </Form.Item>
                </Form>
              </Card>

              <Card className="!border-line" title={`Sản phẩm trong đơn${cart ? ` (${cart.data.length})` : ''}`}>
                {cart && cart.data.length > 0 ? (
                  <div className="divide-y divide-line">
                    {cart.data.map((line) => (
                      <div key={line.sanPhamId} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                        <div className="min-w-0">
                          <div className="font-medium text-ink">{line.tenSp}</div>
                          <div className="mt-0.5 text-xs text-muted">
                            {line.maSp} · SL {line.soLuong} × {formatMoney(line.donGia)}
                          </div>
                          {(!line.duTon || line.khongConBan) && (
                            <Tag color="error" className="!mt-1">
                              Không đủ điều kiện thanh toán
                            </Tag>
                          )}
                        </div>
                        <Text strong>{formatMoney(line.thanhTien)}</Text>
                      </div>
                    ))}
                  </div>
                ) : (
                  <Paragraph type="secondary" className="!mb-0">
                    Giỏ hàng hiện không có sản phẩm.
                  </Paragraph>
                )}
              </Card>

              <Card className="!border-line" title="Phương thức thanh toán">
                <div className="flex items-start gap-3 rounded-xl border-2 border-primary bg-surface p-4">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-sm font-extrabold text-primary shadow-sm">
                    VN
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink">VNPAY</span>
                      <Tag color="blue" className="!m-0">
                        Đang chọn
                      </Tag>
                    </div>
                    <p className="mt-1 text-sm text-muted">
                      Thanh toán trực tuyến qua cổng VNPAY Sandbox. Sau khi xác nhận, bạn sẽ được
                      chuyển sang trang thanh toán an toàn của VNPAY.
                    </p>
                  </div>
                </div>
              </Card>
            </div>
          </Col>

          <Col xs={24} lg={9}>
            <Card className="!border-line lg:sticky lg:top-28" title="Tóm tắt thanh toán">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <Text type="secondary">Số mặt hàng</Text>
                  <Text>{cart?.data.length ?? 0}</Text>
                </div>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <Text type="secondary">Tiền hàng (tạm tính)</Text>
                  <Text>{formatMoney(cart?.tongTien)}</Text>
                </div>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <Text type="secondary">Phí vận chuyển</Text>
                  <Text>
                    {createdOrder ? formatMoney(createdOrder.phiVanChuyen) : 'Hệ thống tính khi chốt đơn'}
                  </Text>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
                  <Text strong>Tổng thanh toán</Text>
                  <Text strong className="!text-xl !text-primary">
                    {createdOrder ? formatMoney(createdOrder.tongTien) : 'Sẽ được chốt khi đặt hàng'}
                  </Text>
                </div>
                <Alert
                  type="info"
                  showIcon
                  message="Tiền được chốt ở máy chủ"
                  description="Đơn giá, phí vận chuyển và tổng tiền do hệ thống tính tại thời điểm đặt hàng. Giỏ hàng chỉ được làm trống sau khi VNPAY xác nhận thanh toán."
                />
                <Button
                  type="primary"
                  size="large"
                  block
                  loading={submitting || redirecting}
                  disabled={!coTheTiepTuc || submitting || redirecting}
                  onClick={() => void handleConfirm()}
                >
                  {redirecting
                    ? 'Đang chuyển sang VNPAY…'
                    : createdOrder
                      ? 'Thử lại tạo link thanh toán'
                      : 'Xác nhận đặt hàng và thanh toán'}
                </Button>
                {!coTheTiepTuc && !loadingCart && (
                  <Text type="secondary" className="!block !text-center !text-xs">
                    Vui lòng cập nhật giỏ hàng để tất cả sản phẩm đều còn hàng và đang bán.
                  </Text>
                )}
                <div className="flex flex-wrap items-center justify-center gap-3 text-sm">
                  <Link to="/gio-hang" className="text-primary transition hover:text-primary-hover">
                    Quay lại giỏ hàng
                  </Link>
                  <span className="text-line">|</span>
                  <Link to="/san-pham" className="text-primary transition hover:text-primary-hover">
                    Tiếp tục mua sắm
                  </Link>
                </div>
              </div>
            </Card>
          </Col>
        </Row>
      )}
    </div>
  )
}
