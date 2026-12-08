import { App, Button } from 'antd'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError } from '../services/api'
import { gioHangService } from '../services/gio-hang.service'
import { useAuth } from '../routes/AuthContext'
import { useCart } from '../routes/CartContext'
import { Icon } from './Icon'

interface ThemVaoGioProps {
  sanPhamId: string
  disabled?: boolean
  size?: 'small' | 'middle' | 'large'
  /** Hợp đồng POST /api/gio-hang/chi-tiet hỗ trợ soLuong 1..9999; mặc định giữ hành vi cũ. */
  quantity?: number
  className?: string
}

/** UC12 — nút thêm vào giỏ; guest đi đăng nhập, vai trò khác ẩn nút. */
export function ThemVaoGio({
  sanPhamId,
  disabled = false,
  size = 'middle',
  quantity = 1,
  className,
}: ThemVaoGioProps) {
  const { message } = App.useApp()
  const navigate = useNavigate()
  const { status, role } = useAuth()
  const { refresh } = useCart()
  const [loading, setLoading] = useState(false)

  if (role && role !== 'KHACH_HANG') return null

  const handleClick = async () => {
    if (status !== 'authenticated' || role !== 'KHACH_HANG') {
      navigate('/dang-nhap')
      return
    }
    setLoading(true)
    try {
      await gioHangService.them(sanPhamId, quantity)
      await refresh()
      message.success('Đã thêm vào giỏ hàng')
    } catch (error) {
      if (error instanceof ApiError) {
        const ton = error.details?.soLuongTon
        message.error(
          ton !== undefined ? `${error.message}. Tồn hiện có: ${ton}` : error.message,
        )
      } else {
        message.error('Không thêm được vào giỏ hàng. Vui lòng thử lại.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <Button
      type="primary"
      size={size}
      loading={loading}
      disabled={disabled}
      icon={<Icon name="cart" size={16} />}
      onClick={() => void handleClick()}
      className={className}
    >
      Thêm vào giỏ
    </Button>
  )
}
