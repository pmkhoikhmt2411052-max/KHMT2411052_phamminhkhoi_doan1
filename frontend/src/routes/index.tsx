import { Spin } from 'antd'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from '../layouts/AppLayout'
import { AdminPage } from '../pages/AdminPage'
import { DatLaiMatKhauPage } from '../pages/DatLaiMatKhauPage'
import { DatTruocPage } from '../pages/DatTruocPage'
import { DonHangChiTietPage } from '../pages/DonHangChiTietPage'
import { DonHangCuaToiPage } from '../pages/DonHangCuaToiPage'
import { ForbiddenPage } from '../pages/ForbiddenPage'
import { GioHangPage } from '../pages/GioHangPage'
import { HomePage } from '../pages/HomePage'
import { KetQuaThanhToanPage } from '../pages/KetQuaThanhToanPage'
import { KhoPage } from '../pages/KhoPage'
import { LoginPage } from '../pages/LoginPage'
import { OrdersPage } from '../pages/OrdersPage'
import { PosPage } from '../pages/PosPage'
import { QuenMatKhauPage } from '../pages/QuenMatKhauPage'
import { RegisterPage } from '../pages/RegisterPage'
import { SanPhamChiTietPage } from '../pages/SanPhamChiTietPage'
import { ThanhToanPage } from '../pages/ThanhToanPage'
import { SanPhamListPage } from '../pages/SanPhamListPage'
import { PublicLayout } from '../layouts/PublicLayout'
import { ROLE_HOME, ROLES } from '../services/auth.service'
import { useAuth } from './AuthContext'
import { POS_ROLES, RequireAuth } from './RequireAuth'

function HomeRedirect() {
  const { status, role } = useAuth()
  if (status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spin size="large" />
      </div>
    )
  }
  if (status === 'guest' || !role) return <Navigate to="/dang-nhap" replace />
  return <Navigate to={ROLE_HOME[role]} replace />
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Navigate to="/dang-nhap" replace />} />
      <Route path="/khong-co-quyen" element={<ForbiddenPage />} />

      {/* Storefront công khai (gồm cả trang xác thực để có Header/Footer). */}
      <Route element={<PublicLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/san-pham" element={<SanPhamListPage />} />
        <Route path="/san-pham/:id" element={<SanPhamChiTietPage />} />
        <Route path="/dang-nhap" element={<LoginPage />} />
        <Route path="/dang-ky" element={<RegisterPage />} />
        {/* Quên/đặt lại mật khẩu — public, không yêu cầu đăng nhập. */}
        <Route path="/quen-mat-khau" element={<QuenMatKhauPage />} />
        <Route path="/dat-lai-mat-khau" element={<DatLaiMatKhauPage />} />
      </Route>

      {/* Giỏ hàng, thanh toán, đặt trước và đơn hàng của khách dùng chung storefront. */}
      <Route
        element={
          <RequireAuth allow={[ROLES.KHACH_HANG]}>
            <PublicLayout />
          </RequireAuth>
        }
      >
        <Route path="/gio-hang" element={<GioHangPage />} />
        <Route path="/dat-truoc" element={<DatTruocPage />} />
        <Route path="/thanh-toan" element={<ThanhToanPage />} />
        <Route path="/thanh-toan/ket-qua" element={<KetQuaThanhToanPage />} />
        <Route path="/don-hang" element={<DonHangCuaToiPage />} />
        <Route path="/don-hang/:id" element={<DonHangChiTietPage />} />
      </Route>
      <Route element={<RequireAuth allow={POS_ROLES}><AppLayout /></RequireAuth>}>
        <Route path="/pos" element={<PosPage />} />
        <Route path="/pos/don-hang" element={<OrdersPage />} />
      </Route>
      <Route element={<RequireAuth allow={[ROLES.NHAN_VIEN_KHO, ROLES.ADMIN]}><AppLayout /></RequireAuth>}>
        <Route path="/kho" element={<KhoPage />} />
      </Route>
      <Route element={<RequireAuth allow={[ROLES.ADMIN]}><AppLayout /></RequireAuth>}>
        <Route path="/quan-tri" element={<AdminPage />} />
      </Route>

      <Route path="*" element={<HomeRedirect />} />
    </Routes>
  )
}
