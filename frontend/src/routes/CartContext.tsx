import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { gioHangService } from '../services/gio-hang.service'
import { useAuth } from './AuthContext'

interface CartContextValue {
  soLuong: number
  refresh: () => Promise<void>
}

const CartContext = createContext<CartContextValue | null>(null)

/** Đếm giỏ dùng chung cho header và các trang sản phẩm; chỉ gọi API khi là KHACH_HANG. */
export function CartProvider({ children }: { children: ReactNode }) {
  const { status, role } = useAuth()
  const [soLuong, setSoLuong] = useState(0)

  const refresh = useCallback(async () => {
    if (status !== 'authenticated' || role !== 'KHACH_HANG') {
      setSoLuong(0)
      return
    }
    try {
      const cart = await gioHangService.lay()
      setSoLuong(cart.tongSoLuong)
    } catch {
      // 401 đã do apiFetch xử lý (xóa token + chuyển đăng nhập); không làm vỡ giao diện.
      setSoLuong(0)
    }
  }, [status, role])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const value = useMemo(() => ({ soLuong, refresh }), [soLuong, refresh])
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext)
  if (!context) throw new Error('useCart phải được dùng bên trong CartProvider')
  return context
}
