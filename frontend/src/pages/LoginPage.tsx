import { App, Button, Card, Form, Input, Typography } from 'antd'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AuthIllustration } from '../components/AuthIllustration'
import { AuthWave } from '../components/AuthWave'
import { Icon } from '../components/Icon'
import { Logo } from '../components/Logo'
import { useAuth } from '../routes/AuthContext'
import { ROLE_HOME } from '../services/auth.service'
import { ApiError, consumeReturnPath, safeReturnPath } from '../services/api'
import { requiredRule } from '../utils/formRules'

const { Title, Text } = Typography

interface LoginValues {
  dinhDanh: string
  matKhau: string
}

export function LoginPage() {
  const { message } = App.useApp()
  const navigate = useNavigate()
  const location = useLocation()
  const { status, role, signIn } = useAuth()
  // RequireAuth gửi state.from; apiFetch gửi đường dẫn đã lưu khi 401 gây reload.
  const [storedFrom] = useState(() => consumeReturnPath())
  const from = safeReturnPath((location.state as { from?: unknown } | null)?.from) ?? storedFrom

  useEffect(() => {
    if (status === 'authenticated' && role) navigate(from ?? ROLE_HOME[role], { replace: true })
  }, [status, role, navigate, from])

  const onFinish = async (values: LoginValues) => {
    try {
      const me = await signIn(values.dinhDanh.trim(), values.matKhau)
      navigate(from ?? ROLE_HOME[me.taiKhoan.vaiTro], { replace: true })
      message.success(`Xin chào, ${me.taiKhoan.username}`)
    } catch (error) {
      message.error(error instanceof ApiError ? error.message : 'Đăng nhập thất bại. Vui lòng thử lại.')
    }
  }

  return (
    <div className="login-page grid min-h-screen lg:grid-cols-2">
      {/* Cột trái: nhận diện thương hiệu trên nền xanh dương chủ đạo. */}
      <div className="login-brand-panel relative flex min-h-[268px] flex-col items-center justify-center overflow-hidden px-6 py-10 text-white lg:min-h-screen lg:px-10">
        <AuthIllustration />
        <div className="login-glass relative z-10 w-full max-w-md rounded-[26px] px-6 py-8 text-center sm:px-10 sm:py-10">
          <div className="mx-auto flex w-fit items-center justify-center rounded-2xl bg-white/90 p-3 shadow-sm">
            <Logo className="h-14" />
          </div>
          <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.28em] text-white/75">
            Chào mừng đến với
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">BookMark Nhà Sách</h1>
          <p className="mx-auto mt-3 max-w-xs text-sm leading-relaxed text-white/80">
            Nơi tri thức được lưu giữ, quản lý và lan tỏa mỗi ngày.
          </p>
        </div>
      </div>

      {/* Cột phải: form đăng nhập dạng card nổi trên nền sáng. */}
      <div className="login-form-side relative flex items-center justify-center overflow-hidden px-4 py-8 sm:px-8 lg:px-12">
        <div className="pointer-events-none absolute inset-0 opacity-50">
          <AuthWave />
        </div>
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full border-[28px] border-primary/[0.04]" />

        <Card
          className="login-card relative z-10 w-full max-w-md"
          styles={{ body: { padding: 'clamp(24px, 4vw, 40px)' } }}
        >
          <Logo className="mx-auto mb-5 h-16 lg:hidden" />

          <div className="mb-6 text-center">
            <span className="inline-flex rounded-full bg-surface px-3 py-1 text-xs font-semibold text-primary">
              Cổng quản trị BookMark
            </span>
            <Title level={2} className="!mb-2 !mt-4 !text-[28px] !font-bold !text-ink">
              Đăng nhập
            </Title>
            <Text type="secondary">Đăng nhập để tiếp tục sử dụng hệ thống</Text>
          </div>

          <Form<LoginValues>
            layout="vertical"
            requiredMark={false}
            initialValues={{ dinhDanh: '', matKhau: '' }}
            onFinish={(values) => void onFinish(values)}
          >
            <Form.Item
              name="dinhDanh"
              label="Tài khoản"
              rules={[requiredRule('tên đăng nhập, email hoặc số điện thoại')]}
            >
              <Input
                className="auth-input"
                size="large"
                autoComplete="username"
                placeholder="Tên đăng nhập, email hoặc số điện thoại"
                prefix={<Icon name="user" size={18} className="text-primary" />}
              />
            </Form.Item>
            <Form.Item name="matKhau" label="Mật khẩu" rules={[requiredRule('mật khẩu')]}>
              <Input.Password
                className="auth-input"
                size="large"
                autoComplete="current-password"
                placeholder="Mật khẩu"
                prefix={<Icon name="lock" size={18} className="text-primary" />}
              />
            </Form.Item>
            <Button type="primary" htmlType="submit" size="large" block className="login-submit !mt-2">
              Đăng nhập
            </Button>
            <div className="mt-3 text-center text-sm">
              <Link to="/quen-mat-khau" className="font-medium text-primary hover:text-primary-hover">
                Quên mật khẩu?
              </Link>
            </div>
          </Form>

          <div className="mt-6 flex items-center justify-center gap-1.5 text-sm text-muted">
            <span>Chưa có tài khoản?</span>
            <Link to="/dang-ky" className="font-semibold text-primary underline-offset-4 hover:underline">
              Đăng ký tài khoản
            </Link>
          </div>
        </Card>
      </div>
    </div>
  )
}
