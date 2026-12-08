import { Alert, App, Button, Card, Empty, Spin, Tag, Tooltip, Typography } from 'antd'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { SanPhamImage } from '../components/SanPhamImage'
import { useCart } from '../routes/CartContext'
import { ApiError } from '../services/api'
import { catalogService } from '../services/catalog.service'
import { gioHangService, type GioHangLine, type GioHangResponse } from '../services/gio-hang.service'
import { formatMoney } from '../utils/money'

const { Title, Text } = Typography

/** Giới hạn số lượng của API giỏ hàng (docs/api.md 3.13). */
const MAX_QUANTITY = 9999

interface CartSummaryRowProps {
  label: string
  value: string
  strong?: boolean
  secondary?: boolean
}

function CartSummaryRow({ label, value, strong, secondary }: CartSummaryRowProps) {
  return (
    <div className="flex items-start justify-between gap-4">
      <span className={secondary ? 'text-muted' : 'text-ink'}>{label}</span>
      <span
        className={
          strong
            ? 'text-right text-lg font-bold text-primary'
            : secondary
              ? 'text-right text-muted'
              : 'text-right font-medium text-ink'
        }
      >
        {value}
      </span>
    </div>
  )
}

/**
 * Phase 4.1 — giỏ hàng storefront.
 * Mọi giá trị tiền/số lượng hiển thị lấy từ response của backend; không tự tính tổng.
 */
export function GioHangPage() {
  const { message, modal } = App.useApp()
  const navigate = useNavigate()
  const { refresh: refreshCart } = useCart()
  const [cart, setCart] = useState<GioHangResponse | null>(null)
  const [images, setImages] = useState<Record<string, string | null>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState('')
  const [clearing, setClearing] = useState(false)
  const busyRef = useRef('')

  const coSanPhamHopLe =
    !!cart &&
    cart.data.length > 0 &&
    cart.data.every((line) => line.soLuong > 0 && line.duTon && !line.khongConBan)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await gioHangService.lay()
      setCart(result)
      const entries = await Promise.all(
        result.data.map(async (line) => {
          try {
            const detail = await catalogService.chiTiet(line.sanPhamId)
            return [line.sanPhamId, detail.hinhAnh] as const
          } catch {
            // Sản phẩm ngừng bán / ẩn danh mục → public detail trả 404, dùng placeholder.
            return [line.sanPhamId, null] as const
          }
        }),
      )
      setImages(Object.fromEntries(entries))
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Không tải được giỏ hàng')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  /** Dùng response mới nhất của API làm nguồn dữ liệu duy nhất cho cả trang và header. */
  const applyCart = async (result: GioHangResponse) => {
    setCart(result)
    setError('')
    await refreshCart()
  }

  const updateQuantity = async (line: GioHangLine, soLuong: number) => {
    if (busyRef.current) return
    if (soLuong < 1) return
    if (soLuong > MAX_QUANTITY) {
      message.warning(`Số lượng tối đa cho mỗi sản phẩm là ${MAX_QUANTITY}`)
      return
    }
    busyRef.current = line.sanPhamId
    setBusyId(line.sanPhamId)
    try {
      const result = await gioHangService.capNhat(line.sanPhamId, soLuong)
      await applyCart(result)
    } catch (caught) {
      if (caught instanceof ApiError) {
        const ton = caught.details?.soLuongTon
        message.error(ton !== undefined ? `${caught.message}. Tồn hiện có: ${ton}` : caught.message)
      } else {
        message.error('Không cập nhật được số lượng')
      }
    } finally {
      busyRef.current = ''
      setBusyId('')
    }
  }

  const changeQuantity = (line: GioHangLine, delta: number) => {
    if (busyRef.current || line.khongConBan) return
    // Đã vượt tồn thì chỉ cho giảm, tránh tăng thêm số lượng không hợp lệ.
    if (delta > 0 && !line.duTon) return
    void updateQuantity(line, line.soLuong + delta)
  }

  const removeLine = (line: GioHangLine) => {
    modal.confirm({
      title: 'Xóa sản phẩm khỏi giỏ?',
      content: (
        <div className="space-y-1">
          <div>
            <strong>{line.tenSp}</strong> sẽ bị xóa khỏi giỏ hàng.
          </div>
          <Text type="secondary">Bạn có thể thêm lại sản phẩm bất kỳ lúc nào.</Text>
        </div>
      ),
      okText: 'Xóa',
      okType: 'danger',
      cancelText: 'Giữ lại',
      onOk: async () => {
        if (busyRef.current) return
        busyRef.current = line.sanPhamId
        setBusyId(line.sanPhamId)
        try {
          const result = await gioHangService.xoa(line.sanPhamId)
          await applyCart(result)
          message.success('Đã xóa sản phẩm khỏi giỏ hàng')
        } catch (caught) {
          message.error(caught instanceof ApiError ? caught.message : 'Không xóa được sản phẩm')
        } finally {
          busyRef.current = ''
          setBusyId('')
        }
      },
    })
  }

  const clearCart = () => {
    modal.confirm({
      title: 'Làm trống giỏ hàng?',
      content: 'Tất cả sản phẩm trong giỏ sẽ bị xóa. Bạn có chắc chắn không?',
      okText: 'Làm trống',
      cancelText: 'Hủy',
      okButtonProps: { danger: true },
      onOk: async () => {
        if (busyRef.current || clearing) return
        setClearing(true)
        try {
          const result = await gioHangService.lamTrong()
          await applyCart(result)
          message.success('Đã làm trống giỏ hàng')
        } catch (caught) {
          message.error(caught instanceof ApiError ? caught.message : 'Không làm trống được giỏ hàng')
        } finally {
          setClearing(false)
        }
      },
    })
  }

  return (
    <div className="space-y-6">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <Link to="/" className="transition hover:text-primary">
          Trang chủ
        </Link>
        <Icon name="chevron" size={12} />
        <span className="font-medium text-ink">Giỏ hàng</span>
      </nav>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Title level={2} className="!mb-1 !text-primary">
            Giỏ hàng của bạn
          </Title>
          <Text type="secondary">
            Kiểm tra sách đã chọn, cập nhật số lượng rồi chuyển sang thanh toán.
          </Text>
        </div>
        {cart && cart.data.length > 0 && (
          <Button
            type="text"
            danger
            className="cart-clear-btn"
            loading={clearing}
            disabled={clearing || !!busyId}
            onClick={clearCart}
          >
            Làm trống giỏ
          </Button>
        )}
      </div>

      {error && !cart ? (
        <Card className="cart-card">
          <div className="space-y-4 py-6 text-center">
            <Alert type="error" showIcon message={error} />
            <Button type="primary" onClick={() => void load()}>
              Thử lại
            </Button>
          </div>
        </Card>
      ) : loading && !cart ? (
        <div className="grid place-items-center py-20">
          <Spin size="large" />
        </div>
      ) : !cart || cart.data.length === 0 ? (
        <Card className="cart-card">
          <Empty description="Giỏ hàng của bạn đang trống">
            <div className="flex flex-wrap justify-center gap-2">
              <Link to="/san-pham">
                <Button type="primary">Tiếp tục mua sắm</Button>
              </Link>
              <Link to="/dat-truoc">
                <Button>Xem đơn đặt trước</Button>
              </Link>
            </div>
          </Empty>
        </Card>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-3">
            {coSanPhamHopLe ? (
              <Alert
                type="success"
                showIcon
                message="Sản phẩm đã sẵn sàng thanh toán"
                description="Giá và tồn kho được kiểm tra lại ở máy chủ khi bạn đặt hàng."
              />
            ) : (
              <Alert
                type="warning"
                showIcon
                message="Một số sản phẩm cần cập nhật"
                description="Sản phẩm đã ngừng bán hoặc vượt tồn kho. Hãy giảm số lượng hoặc xóa sản phẩm trước khi thanh toán."
              />
            )}

            <Card className="cart-card" styles={{ body: { padding: 0 } }}>
              <div className="divide-y divide-line">
                {cart.data.map((line) => {
                  const busy = busyId === line.sanPhamId
                  return (
                    <div key={line.sanPhamId} className="flex flex-col gap-4 p-4 sm:flex-row">
                      <Link
                        to={`/san-pham/${line.sanPhamId}`}
                        className="mx-auto shrink-0 sm:mx-0"
                        aria-label={`Xem ${line.tenSp}`}
                      >
                        <SanPhamImage
                          fit="contain"
                          src={images[line.sanPhamId] ?? null}
                          alt={line.tenSp}
                          className="h-28 w-[84px] rounded-lg"
                        />
                      </Link>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <Link
                              to={`/san-pham/${line.sanPhamId}`}
                              className="line-clamp-2 font-semibold text-ink transition hover:text-primary"
                            >
                              {line.tenSp}
                            </Link>
                            <div className="mt-0.5 text-xs text-muted">Mã: {line.maSp}</div>
                            <div className="mt-1 flex flex-wrap gap-1">
                              {line.khongConBan && <Tag color="red">Sản phẩm đã ngừng bán</Tag>}
                              {!line.duTon && <Tag color="orange">Số lượng vượt tồn kho</Tag>}
                            </div>
                          </div>
                          <Button
                            type="text"
                            danger
                            size="small"
                            loading={busy}
                            disabled={!!busyId && !busy}
                            onClick={() => removeLine(line)}
                          >
                            Xóa
                          </Button>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                          <div className="text-sm">
                            <span className="text-muted">Đơn giá </span>
                            <span className="font-medium text-ink">{formatMoney(line.donGia)}</span>
                          </div>

                          <div className="flex items-center gap-2">
                            <Button
                              size="small"
                              className="!h-9 !w-9 !p-0"
                              aria-label={`Giảm số lượng ${line.tenSp}`}
                              disabled={busy || !!busyId || line.soLuong <= 1}
                              onClick={() => changeQuantity(line, -1)}
                            >
                              −
                            </Button>
                            <span className="min-w-9 text-center text-base font-semibold text-ink">
                              {line.soLuong}
                            </span>
                            <Tooltip
                              title={
                                line.khongConBan
                                  ? 'Sản phẩm đã ngừng bán'
                                  : !line.duTon
                                    ? 'Số lượng đã vượt tồn kho, hãy giảm trước'
                                    : undefined
                              }
                            >
                              <Button
                                size="small"
                                className="!h-9 !w-9 !p-0"
                                aria-label={`Tăng số lượng ${line.tenSp}`}
                                disabled={busy || !!busyId || line.khongConBan || !line.duTon}
                                onClick={() => changeQuantity(line, 1)}
                              >
                                +
                              </Button>
                            </Tooltip>
                          </div>

                          <div className="text-right text-sm">
                            <span className="text-muted">Thành tiền </span>
                            <span className="font-semibold text-primary">{formatMoney(line.thanhTien)}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </Card>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <Link to="/san-pham">
                <Button icon={<Icon name="chevron" size={14} className="rotate-180" />}>
                  Tiếp tục mua sắm
                </Button>
              </Link>
              <Text type="secondary" className="!text-xs">
                Giá hiển thị là giá hiện tại của cửa hàng, được máy chủ kiểm tra lại khi đặt hàng.
              </Text>
            </div>
          </div>

          <Card className="cart-card lg:sticky lg:top-28" title="Tóm tắt đơn hàng">
            <div className="space-y-3 text-sm">
              <CartSummaryRow label="Số mặt hàng" value={`${cart.data.length}`} />
              <CartSummaryRow label="Tổng số lượng" value={`${cart.tongSoLuong} sản phẩm`} />
              <div className="border-t border-line pt-3">
                <CartSummaryRow label="Tạm tính" value={formatMoney(cart.tongTien)} />
              </div>
              <CartSummaryRow label="Phí vận chuyển" value="Tính khi đặt hàng" secondary />
              <div className="border-t border-line pt-3">
                <CartSummaryRow label="Tổng tiền hàng" value={formatMoney(cart.tongTien)} strong />
                <p className="mt-1 text-xs text-muted">
                  Tổng thanh toán cuối cùng (gồm phí vận chuyển) do máy chủ chốt khi đặt hàng.
                </p>
              </div>

              <Alert
                type="info"
                showIcon
                message="Không tính tiền ở trình duyệt"
                description="BookMark chỉ hiển thị dữ liệu giỏ hàng từ máy chủ. Giá, phí vận chuyển và tổng tiền được xác nhận lại ở bước đặt hàng."
              />

              <Tooltip
                title={
                  coSanPhamHopLe
                    ? undefined
                    : 'Cập nhật sản phẩm hết hàng hoặc ngừng bán trước khi thanh toán'
                }
              >
                <Button
                  type="primary"
                  block
                  size="large"
                  className="cart-checkout-btn"
                  disabled={!coSanPhamHopLe || !!busyId}
                  onClick={() => navigate('/thanh-toan')}
                >
                  Tiến hành thanh toán
                </Button>
              </Tooltip>

              <div className="text-center">
                <Link to="/don-hang" className="text-sm text-primary transition hover:text-primary-hover">
                  Xem đơn hàng của tôi
                </Link>
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  )
}
