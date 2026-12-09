import { Alert, App, Button, Form, Input } from 'antd'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { useAuth } from '../routes/AuthContext'
import { ROLE_HOME, type RegisterInput } from '../services/auth.service'
import { ApiError } from '../services/api'
import { emailRule, minLengthRule, phoneRule, requiredRule } from '../utils/formRules'

/** Dịch lỗi 400/409 của API sang thông báo tiếng Việt rõ ràng. */
function registerErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Đăng ký thất bại. Vui lòng thử lại.'
  if (error.status === 409) {
    const text = error.message
    if (text.includes('Tên đăng nhập')) return 'Tên đăng nhập đã tồn tại. Vui lòng chọn tên khác.'
    if (text.includes('Email')) return 'Email đã tồn tại. Vui lòng dùng email khác.'
    if (text.includes('Số điện thoại') || text.includes('điện thoại')) {
      return 'Số điện thoại đã tồn tại. Vui lòng dùng số khác.'
    }
    return 'Thông tin đăng ký đã tồn tại. Vui lòng kiểm tra lại.'
  }
  if (error.status === 400) {
    const details = error.issues.map((issue) => issue.message).filter(Boolean).join('; ')
    return details ? `Dữ liệu chưa hợp lệ: ${details}` : 'Dữ liệu đầu vào không hợp lệ. Vui lòng kiểm tra lại.'
  }
  return error.message || 'Đăng ký thất bại. Vui lòng thử lại.'
}

const inputClassName =
  '!h-11 !rounded-xl !border-slate-300 !bg-slate-50/50 !px-3.5 !text-sm shadow-none transition hover:!border-slate-400 focus:!border-[#183bff] focus:!bg-white focus:!shadow-[0_0_0_3px_rgba(24,59,255,0.12)]'
const passwordClassName =
  '!h-11 !rounded-xl !border-slate-300 !bg-slate-50/50 !px-3.5 !text-sm shadow-none transition hover:!border-slate-400 focus-within:!border-[#183bff] focus-within:!bg-white focus-within:!shadow-[0_0_0_3px_rgba(24,59,255,0.12)]'

function PasswordVisibilityIcon(visible: boolean) {
  return (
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
  )
}

export function RegisterPage() {
  const { message } = App.useApp()
  const navigate = useNavigate()
  const { signUp } = useAuth()
  const [form] = Form.useForm<RegisterInput>()
  const [formError, setFormError] = useState('')

  const onFinish = async (values: RegisterInput) => {
    setFormError('')
    try {
      const payload: RegisterInput = {
        username: values.username.trim().toLowerCase(),
        password: values.password,
        xacNhatMatKhau: values.xacNhatMatKhau,
        hoTen: values.hoTen.trim(),
        ...(values.email?.trim() ? { email: values.email.trim().toLowerCase() } : {}),
        ...(values.sdt?.trim() ? { sdt: values.sdt.trim() } : {}),
      }
      const me = await signUp(payload)
      message.success('Đăng ký thành công')
      navigate(ROLE_HOME[me.taiKhoan.vaiTro], { replace: true })
    } catch (error) {
      setFormError(registerErrorMessage(error))
    }
  }

  return (
    <div className="bg-[#f1f5f9] px-4 py-10 sm:py-14">
      <div className="w-full max-w-[720px] mx-auto mb-3.5">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white border border-slate-200/90 text-xs sm:text-sm font-medium text-slate-600 hover:text-[#183bff] hover:border-[#183bff]/40 shadow-xs transition"
        >
          <Icon name="arrowLeft" size={14} className="shrink-0" />
          <span>Về trang chủ</span>
        </Link>
      </div>

      <div className="mx-auto w-full max-w-[720px] overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-md">
        <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50/70">
          <Link
            to="/dang-nhap"
            className="px-4 py-3.5 text-center text-sm font-semibold uppercase tracking-wide text-slate-500 transition hover:text-slate-800"
          >
            Đăng nhập
          </Link>
          <div className="border-b-2 border-[#183bff] bg-white px-4 py-3.5 text-center text-sm font-bold uppercase tracking-wide text-[#183bff]">
            Đăng ký
          </div>
        </div>

        <div className="space-y-4 p-6 sm:p-8">
          <p className="text-sm font-semibold text-slate-700">Tạo tài khoản BookMark để mua sắm dễ dàng hơn</p>

          {formError && (
            <Alert
              type="error"
              showIcon
              closable
              message={formError}
              className="!rounded-xl"
              onClose={() => setFormError('')}
            />
          )}

          <Form<RegisterInput>
            form={form}
            layout="vertical"
            requiredMark={false}
            initialValues={{ username: '', password: '', hoTen: '', email: '', sdt: '' }}
            onFinish={(values) => void onFinish(values)}
          >
            <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
              <Form.Item
                name="hoTen"
                label={<span className="text-sm font-medium text-slate-700">Họ và tên</span>}
                rules={[requiredRule('họ tên')]}
                className="!mb-4"
              >
                <Input placeholder="Nguyễn Văn A" className={inputClassName} />
              </Form.Item>

              <Form.Item
                name="username"
                label={<span className="text-sm font-medium text-slate-700">Tên đăng nhập</span>}
                rules={[requiredRule('tên đăng nhập'), minLengthRule('Tên đăng nhập', 3)]}
                className="!mb-4"
              >
                <Input placeholder="vd: khach01" autoComplete="username" className={inputClassName} />
              </Form.Item>

              <Form.Item
                name="email"
                label={<span className="text-sm font-medium text-slate-700">Email</span>}
                dependencies={['sdt']}
                rules={[
                  emailRule(),
                  ({ getFieldValue }) => ({
                    validator: (_rule, value) =>
                      String(value ?? '').trim() || String(getFieldValue('sdt') ?? '').trim()
                        ? Promise.resolve()
                        : Promise.reject(new Error('Cần email hoặc số điện thoại')),
                  }),
                ]}
                className="!mb-4"
              >
                <Input placeholder="a@example.com" autoComplete="email" className={inputClassName} />
              </Form.Item>

              <Form.Item
                name="sdt"
                label={<span className="text-sm font-medium text-slate-700">Số điện thoại</span>}
                rules={[phoneRule()]}
                className="!mb-4"
              >
                <Input placeholder="09xxxxxxxx" autoComplete="tel" className={inputClassName} />
              </Form.Item>

              <Form.Item
                name="password"
                label={<span className="text-sm font-medium text-slate-700">Mật khẩu</span>}
                rules={[requiredRule('mật khẩu'), minLengthRule('Mật khẩu', 8)]}
                className="!mb-4"
              >
                <Input.Password
                  placeholder="Ít nhất 8 ký tự"
                  autoComplete="new-password"
                  className={passwordClassName}
                  iconRender={PasswordVisibilityIcon}
                />
              </Form.Item>

              <Form.Item
                name="xacNhatMatKhau"
                label={<span className="text-sm font-medium text-slate-700">Xác nhận mật khẩu</span>}
                dependencies={['password']}
                rules={[
                  requiredRule('xác nhận mật khẩu'),
                  ({ getFieldValue }) => ({
                    validator: (_rule, value) =>
                      !value || value === getFieldValue('password')
                        ? Promise.resolve()
                        : Promise.reject(new Error('Mật khẩu xác nhận không khớp')),
                  }),
                ]}
                className="!mb-4"
              >
                <Input.Password
                  placeholder="Nhập lại mật khẩu"
                  autoComplete="new-password"
                  className={passwordClassName}
                  iconRender={PasswordVisibilityIcon}
                />
              </Form.Item>
            </div>

            <p className="-mt-1 mb-5 text-xs text-slate-500">Nhập ít nhất email hoặc số điện thoại để tạo tài khoản.</p>

            <Button
              type="primary"
              htmlType="submit"
              size="large"
              block
              className="!h-11 !rounded-xl !border-0 !bg-[#f97316] !text-sm !font-bold uppercase !tracking-wide !text-white shadow-sm transition hover:!bg-[#ea580c] active:scale-[0.99]"
            >
              Đăng ký tài khoản
            </Button>
          </Form>

          <div className="relative my-5">
            <div className="border-t border-slate-200" />
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-white px-3 text-xs font-medium text-slate-400">
              Đã có tài khoản?
            </span>
          </div>

          <Link
            to="/dang-nhap"
            className="flex h-11 w-full items-center justify-center rounded-xl border-2 border-[#183bff] text-sm font-bold uppercase tracking-wide text-[#183bff] transition hover:bg-[#183bff] hover:text-white"
          >
            Đăng nhập ngay
          </Link>
        </div>
      </div>
    </div>
  )
}
