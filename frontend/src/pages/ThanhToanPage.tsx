import {
  Alert,
  Button,
  Card,
  Col,
  Form,
  Input,
  Row,
  Spin,
  Table,
  Tag,
  Typography,
  type TableProps,
} from 'antd'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../services/api'
import { donHangService, type DonHangDto } from '../services/don-hang.service'
import { gioHangService, type GioHangLine, type GioHangResponse } from '../services/gio-hang.service'
import { isPaymentUrl, thanhToanService } from '../services/thanh-toan.service'
import { moTaLoi } from '../utils/api-error'
import { phoneRule, requiredRule } from '../utils/formRules'
import { formatMoney } from '../utils/money'

const { Title, Text, Paragraph } = Typography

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

/**
 * UC14 bước 2 — xác nhận thông tin nhận hàng, tạo đơn online rồi lấy URL VNPAY từ server.
 * Không tính tiền, không tạo chữ ký, không tự xóa giỏ: mọi giá trị tiền đến từ backend.
 */
export function ThanhToanPage() {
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
    if (busyRef.current || redirecting) return
    let values: ThongTinNhanHang
    try {
      values = await form.validateFields()
    } catch {
      return
    }

    busyRef.current = true
    setSubmitting(true)
    setSubmitError('')
    try {
      // Đơn đã tạo thì chỉ thử lại bước lấy URL — tuyệt đối không tạo đơn trùng.
      let order: DonHangDaLuu
      if (createdOrder) {
        order = createdOrder
      } else {
        const created = await donHangService.datHang({
          tenNguoiNhan: values.tenNguoiNhan.trim(),
          sdtNguoiNhan: values.sdtNguoiNhan.trim(),
          diaChiGiaoHang: values.diaChiGiaoHang.trim(),
          ...(values.ghiChu?.trim() ? { ghiChu: values.ghiChu.trim() } : {}),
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
      setSubmitError(
        moTaLoi(
          error,
          'Không thể tạo liên kết thanh toán. Đơn hàng vẫn được giữ lại, bạn có thể thử lại.',
        ),
      )
    } finally {
      setSubmitting(false)
      busyRef.current = false
    }
  }

  const columns: TableProps<GioHangLine>['columns'] = [
    {
      title: 'Sản phẩm',
      key: 'sanPham',
      render: (_value: unknown, record) => (
        <div className="min-w-0">
          <div className="truncate font-medium">{record.tenSp}</div>
          <div className="text-xs text-muted">{record.maSp}</div>
          {(!record.duTon || record.khongConBan) && (
            <Tag color="error" className="!mt-1">
              Không đủ điều kiện thanh toán
            </Tag>
          )}
        </div>
      ),
    },
    {
      title: 'Đơn giá',
      dataIndex: 'donGia',
      key: 'donGia',
      width: 120,
      align: 'right',
      render: (value: string) => formatMoney(value),
    },
    {
      title: 'SL',
      dataIndex: 'soLuong',
      key: 'soLuong',
      width: 64,
      align: 'center',
    },
    {
      title: 'Thành tiền',
      dataIndex: 'thanhTien',
      key: 'thanhTien',
      width: 140,
      align: 'right',
      render: (value: string) => <Text strong>{formatMoney(value)}</Text>,
    },
  ]

  return (
    <div className="space-y-4">
      <div>
        <Title level={3} className="!mb-0 !text-primary">
          Thanh toán đơn hàng
        </Title>
        <Text type="secondary">
          Kiểm tra thông tin nhận hàng, hệ thống sẽ chốt tiền và chuyển bạn sang VNPAY.
        </Text>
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
        <div className="grid place-items-center py-16">
          <Spin size="large" />
        </div>
      ) : (
        <Row gutter={[16, 16]}>
          <Col xs={24} lg={14}>
            <Card className="!border-line" title="Thông tin nhận hàng">
              <Form<ThongTinNhanHang>
                form={form}
                layout="vertical"
                requiredMark={false}
                disabled={!!createdOrder || submitting || redirecting}
                initialValues={{ tenNguoiNhan: '', sdtNguoiNhan: '', diaChiGiaoHang: '', ghiChu: '' }}
              >
                <Form.Item
                  name="tenNguoiNhan"
                  label="Họ tên người nhận"
                  rules={[requiredRule('họ tên người nhận'), { max: 100, message: 'Tối đa 100 ký tự' }]}
                >
                  <Input size="large" placeholder="Nguyễn Văn A" autoComplete="name" />
                </Form.Item>
                <Form.Item
                  name="sdtNguoiNhan"
                  label="Số điện thoại nhận hàng"
                  rules={[requiredRule('số điện thoại nhận hàng'), phoneRule()]}
                >
                  <Input size="large" placeholder="0912345678" autoComplete="tel" />
                </Form.Item>
                <Form.Item
                  name="diaChiGiaoHang"
                  label="Địa chỉ giao hàng"
                  rules={[requiredRule('địa chỉ giao hàng'), { max: 255, message: 'Tối đa 255 ký tự' }]}
                >
                  <Input size="large" placeholder="Số nhà, đường, quận, thành phố" autoComplete="street-address" />
                </Form.Item>
                <Form.Item
                  name="ghiChu"
                  label="Ghi chú (không bắt buộc)"
                  rules={[{ max: 1000, message: 'Tối đa 1000 ký tự' }]}
                >
                  <Input.TextArea rows={3} placeholder="Ghi chú cho cửa hàng" />
                </Form.Item>
              </Form>
            </Card>

            <Card className="!border-line !mt-4" title="Sản phẩm trong đơn">
              {cart && cart.data.length > 0 ? (
                <Table<GioHangLine>
                  rowKey="sanPhamId"
                  size="small"
                  dataSource={cart.data}
                  columns={columns}
                  pagination={false}
                  scroll={{ x: 560 }}
                />
              ) : (
                <Paragraph type="secondary">Giỏ hàng hiện không có sản phẩm.</Paragraph>
              )}
            </Card>
          </Col>

          <Col xs={24} lg={10}>
            <Card className="!border-line" title="Tóm tắt thanh toán">
              <div className="space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <Text type="secondary">Tiền hàng (tạm tính)</Text>
                  <Text>{formatMoney(cart?.tongTien)}</Text>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <Text type="secondary">Phí vận chuyển</Text>
                  <Text>
                    {createdOrder ? formatMoney(createdOrder.phiVanChuyen) : 'Hệ thống tính khi chốt đơn'}
                  </Text>
                </div>
                <div className="flex items-center justify-between border-t border-line pt-3">
                  <Text strong>Tổng thanh toán</Text>
                  <Text strong className="!text-xl !text-primary">
                    {createdOrder ? formatMoney(createdOrder.tongTien) : 'Sẽ được chốt khi đặt hàng'}
                  </Text>
                </div>
                <Alert
                  type="info"
                  showIcon
                  message="Tiền được chốt ở máy chủ"
                  description="Đơn giá, phí vận chuyển và tổng tiền do hệ thống tính tại thời điểm đặt hàng; giỏ hàng chỉ được làm trống sau khi VNPAY xác nhận thanh toán."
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
                <div className="text-center">
                  <Link to="/gio-hang" className="text-sm text-primary hover:text-primary-hover">
                    Quay lại giỏ hàng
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
