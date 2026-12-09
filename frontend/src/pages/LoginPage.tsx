import { App, Button, Form, Input } from 'antd'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { useAuth } from '../routes/AuthContext'
import { ROLE_HOME } from '../services/auth.service'
import { ApiError, consumeReturnPath, safeReturnPath } from '../services/api'
import { requiredRule } from '../utils/formRules'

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
    <div className="bg-[#f1f5f9] px-4 py-10 sm:py-14">
      <div className="w-full max-w-[460px] mx-auto mb-3.5">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white border border-slate-200/90 text-xs sm:text-sm font-medium text-slate-600 hover:text-[#183bff] hover:border-[#183bff]/40 shadow-xs transition"
        >
          <Icon name="arrowLeft" size={14} className="shrink-0" />
          <span>Về trang chủ</span>
        </Link>
      </div>

      <div className="mx-auto w-full max-w-[460px] overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-md">
        <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50/70">
          <div className="border-b-2 border-[#183bff] bg-white px-4 py-3.5 text-center text-sm font-bold uppercase tracking-wide text-[#183bff]">
            Đăng nhập
          </div>
          <Link
            to="/dang-ky"
            className="px-4 py-3.5 text-center text-sm font-semibold uppercase tracking-wide text-slate-500 transition hover:text-slate-800"
          >
            Đăng ký
          </Link>
        </div>

        <div className="space-y-4 p-6 sm:p-8">
          <p className="text-sm font-semibold text-slate-700">Vui lòng nhập thông tin tài khoản</p>

          <Form<LoginValues>
            layout="vertical"
            requiredMark={false}
            initialValues={{ dinhDanh: '', matKhau: '' }}
            onFinish={(values) => void onFinish(values)}
          >
            <Form.Item
              name="dinhDanh"
              label={<span className="text-sm font-medium text-slate-700">Tài khoản</span>}
              rules={[requiredRule('tên đăng nhập, email hoặc số điện thoại')]}
              className="!mb-4"
            >
              <Input
                size="large"
                autoComplete="username"
                placeholder="Tên đăng nhập, email hoặc số điện thoại"
                className="!h-11 !rounded-xl !border-slate-300 !bg-slate-50/50 !px-3.5 !text-sm shadow-none transition hover:!border-slate-400 focus:!border-[#183bff] focus:!bg-white focus:!shadow-[0_0_0_3px_rgba(24,59,255,0.12)]"
              />
            </Form.Item>

            <div className="mb-2 flex items-center justify-between gap-3">
              <label htmlFor="login-password" className="text-sm font-medium text-slate-700">
                Mật khẩu
              </label>
              <Link to="/quen-mat-khau" className="text-xs font-medium text-[#f97316] hover:underline">
                Quên mật khẩu?
              </Link>
            </div>
            <Form.Item name="matKhau" rules={[requiredRule('mật khẩu')]} className="!mb-5">
              <Input.Password
                id="login-password"
                size="large"
                autoComplete="current-password"
                placeholder="Nhập mật khẩu"
                className="!h-11 !rounded-xl !border-slate-300 !bg-slate-50/50 !px-3.5 !text-sm shadow-none transition hover:!border-slate-400 focus-within:!border-[#183bff] focus-within:!bg-white focus-within:!shadow-[0_0_0_3px_rgba(24,59,255,0.12)]"
                iconRender={(visible) => (
                  <span
                    role="button"
                    tabIndex={0}
                    aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="inline-flex cursor-pointer items-center text-slate-400 transition hover:text-slate-600"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        ;(e.currentTarget as HTMLElement).click()
                      }
                    }}
                  >
                    <Icon name={visible ? 'eyeOff' : 'eye'} size={18} />
                  </span>
                )}
              />
            </Form.Item>

            <Button
              type="primary"
              htmlType="submit"
              size="large"
              block
              className="!h-11 !rounded-xl !border-0 !bg-[#f97316] !text-sm !font-bold uppercase !tracking-wide !text-white shadow-sm transition hover:!bg-[#ea580c] active:scale-[0.99]"
            >
              Đăng nhập
            </Button>
          </Form>

          <div className="relative my-5">
            <div className="border-t border-slate-200" />
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-white px-3 text-xs font-medium text-slate-400">
              Dành cho khách hàng mới
            </span>
          </div>

          <Link
            to="/dang-ky"
            className="flex h-11 w-full items-center justify-center rounded-xl border-2 border-[#183bff] text-sm font-bold uppercase tracking-wide text-[#183bff] transition hover:bg-[#183bff] hover:text-white"
          >
            Tạo tài khoản BookMark
          </Link>
        </div>
      </div>
    </div>
  )
}
