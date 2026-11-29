import { Alert, App, Button, Card, Empty, InputNumber, Spin, Table, Tag, Tooltip, Typography, type TableProps } from 'antd'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { SanPhamImage } from '../components/SanPhamImage'
import { useCart } from '../routes/CartContext'
import { ApiError } from '../services/api'
import { catalogService } from '../services/catalog.service'
import { gioHangService, type GioHangLine, type GioHangResponse } from '../services/gio-hang.service'
import { formatMoney } from '../utils/money'

const { Title, Text } = Typography

/** UC12 — trang giỏ hàng online; UC14 thêm nút chuyển sang trang thanh toán. */
export function GioHangPage() {
  const { message, modal } = App.useApp()
  const navigate = useNavigate()
  const { refresh: refreshCart } = useCart()
  const [cart, setCart] = useState<GioHangResponse | null>(null)
  const [images, setImages] = useState<Record<string, string | null>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [updatingId, setUpdatingId] = useState('')
  const [draftQty, setDraftQty] = useState<Record<string, number>>({})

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

  const changeQty = async (line: GioHangLine, value: number | null) => {
    const soLuong = Number(value ?? 0)
    if (!Number.isInteger(soLuong) || soLuong < 1) return
    setUpdatingId(line.sanPhamId)
    try {
      await gioHangService.capNhat(line.sanPhamId, soLuong)
      setDraftQty((current) => {
        const next = { ...current }
        delete next[line.sanPhamId]
        return next
      })
      await load()
      await refreshCart()
    } catch (caught) {
      if (caught instanceof ApiError) {
        const ton = caught.details?.soLuongTon
        message.error(ton !== undefined ? `${caught.message}. Tồn hiện có: ${ton}` : caught.message)
      } else {
        message.error('Không cập nhật được số lượng')
      }
    } finally {
      setUpdatingId('')
    }
  }

  const removeLine = async (line: GioHangLine) => {
    setUpdatingId(line.sanPhamId)
    try {
      await gioHangService.xoa(line.sanPhamId)
      message.success('Đã xóa sản phẩm khỏi giỏ hàng')
      await load()
      await refreshCart()
    } catch (caught) {
      message.error(caught instanceof ApiError ? caught.message : 'Không xóa được sản phẩm')
    } finally {
      setUpdatingId('')
    }
  }

  const clearCart = () => {
    modal.confirm({
      title: 'Làm trống giỏ hàng?',
      content: 'Tất cả sản phẩm trong giỏ sẽ bị xóa. Bạn có chắc chắn không?',
      okText: 'Làm trống',
      cancelText: 'Hủy',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await gioHangService.lamTrong()
          message.success('Đã làm trống giỏ hàng')
          await load()
          await refreshCart()
        } catch (caught) {
          message.error(caught instanceof ApiError ? caught.message : 'Không làm trống được giỏ hàng')
        }
      },
    })
  }

  const columns: TableProps<GioHangLine>['columns'] = [
    {
      title: 'Sản phẩm',
      key: 'sanPham',
      render: (_value: unknown, record) => (
        <div className="flex items-center gap-3">
          <SanPhamImage src={images[record.sanPhamId] ?? null} alt={record.tenSp} className="h-16 w-16 shrink-0 rounded-lg" />
          <div className="min-w-0">
            <div className="truncate font-medium">{record.tenSp}</div>
            <div className="text-xs text-muted">{record.maSp}</div>
            <div className="mt-1 flex flex-wrap gap-1">
              {record.khongConBan && <Tag color="red">Sản phẩm đã ngừng bán</Tag>}
              {!record.duTon && <Tag color="orange">Số lượng vượt tồn kho</Tag>}
            </div>
          </div>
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
      title: 'Số lượng',
      dataIndex: 'soLuong',
      key: 'soLuong',
      width: 130,
      align: 'center',
      render: (value: number, record) => (
        <InputNumber
          min={1}
          max={9999}
          value={draftQty[record.sanPhamId] ?? value}
          disabled={updatingId === record.sanPhamId}
          onChange={(next) =>
            setDraftQty((current) => ({ ...current, [record.sanPhamId]: Number(next ?? 0) }))
          }
        />
      ),
    },
    {
      title: 'Thành tiền',
      dataIndex: 'thanhTien',
      key: 'thanhTien',
      width: 140,
      align: 'right',
      render: (value: string) => <Text strong>{formatMoney(value)}</Text>,
    },
    {
      title: '',
      key: 'xoa',
      width: 130,
      render: (_value: unknown, record) => {
        const next = draftQty[record.sanPhamId]
        return (
          <div className="flex flex-wrap gap-1">
            {next !== undefined && next !== record.soLuong && (
              <Button
                type="primary"
                size="small"
                disabled={updatingId === record.sanPhamId}
                onClick={() => void changeQty(record, next)}
              >
                Cập nhật
              </Button>
            )}
            <Button type="link" danger size="small" disabled={updatingId === record.sanPhamId} onClick={() => void removeLine(record)}>
              Xóa
            </Button>
          </div>
        )
      },
    },
  ]

  return (
    <div className="gio-hang-page -mx-4 -my-5 min-h-[calc(100vh-160px)] px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <Title level={3} className="!mb-0 !text-primary">Giỏ hàng của bạn</Title>
            <Text type="secondary">Kiểm tra số lượng và tổng tiền trước khi thanh toán</Text>
          </div>
          {cart && cart.data.length > 0 && (
            <Button type="text" size="small" danger className="cart-clear-btn" onClick={clearCart}>
              Làm trống giỏ
            </Button>
          )}
        </div>

        {error && <Alert type="error" showIcon message={error} className="!mb-3" />}

        {loading && !cart ? (
          <div className="grid place-items-center py-16"><Spin size="large" /></div>
        ) : !cart || cart.data.length === 0 ? (
          <Card className="cart-card">
            <Empty description="Giỏ hàng của bạn đang trống">
              <Link to="/san-pham">
                <Button type="primary">Tiếp tục mua sắm</Button>
              </Link>
            </Empty>
          </Card>
        ) : (
          <>
            <Card className="cart-card">
              <Table<GioHangLine>
                rowKey="sanPhamId"
                size="small"
                dataSource={cart.data}
                columns={columns}
                pagination={false}
                scroll={{ x: 720 }}
              />
            </Card>

            <Card className="cart-card">
              <div className="flex flex-wrap items-end justify-between gap-5">
                <div className="text-sm text-muted">
                  Tổng số lượng: <strong className="text-ink">{cart.tongSoLuong}</strong> sản phẩm
                </div>
                <div className="flex flex-col items-end gap-3">
                  <div className="text-right">
                    <div className="text-xs text-muted">Tổng tạm tính</div>
                    <div className="text-2xl font-bold text-primary">{formatMoney(cart.tongTien)}</div>
                  </div>
                  <Tooltip
                    title={
                      coSanPhamHopLe
                        ? undefined
                        : 'Cập nhật sản phẩm hết hàng hoặc ngừng bán trước khi thanh toán'
                    }
                  >
                    <Button
                      type="primary"
                      className="cart-checkout-btn"
                      disabled={!coSanPhamHopLe}
                      onClick={() => navigate('/thanh-toan')}
                    >
                      Tiến hành thanh toán
                    </Button>
                  </Tooltip>
                </div>
              </div>
            </Card>
          </>
        )}
      </div>
    </div>
  )
}
