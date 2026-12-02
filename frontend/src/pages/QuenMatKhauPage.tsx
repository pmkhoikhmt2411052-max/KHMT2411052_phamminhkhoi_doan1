import { Alert, App, Button, Card, Form, Input, Typography } from 'antd'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AuthWave } from '../components/AuthWave'
import { Icon } from '../components/Icon'
import { Logo } from '../components/Logo'
import { authService } from '../services/auth.service'
import { systemService } from '../services/system.service'
import { emailRule, requiredRule } from '../utils/formRules'

const { Title, Text } = Typography

interface QuenMatKhauValues {
  email: string
}

/** Dùng chung cho mọi email: không cho phép dò tài khoản qua thông báo. */
const GENERIC_MESSAGE =
  'Nếu email tồn tại và đủ điều kiện, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu. Vui lòng kiểm tra hộp thư.'

/** Bản demo Render Free tạm tắt email đặt lại mật khẩu. */
const DEMO_DISABLED_MESSAGE =
  'Chức năng khôi phục mật khẩu qua email tạm thời chưa khả dụng trên bản demo. Vui lòng liên hệ quản trị viên để được hỗ trợ.'

export function QuenMatKhauPage() {
  const { message } = App.useApp()
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState<{ type: 'success' | 'warning'; text: string } | null>(null)
  const [emailResetEnabled, setEmailResetEnabled] = useState<boolean | null>(null)

  useEffect(() => {
    let active = true
    systemService
      .health()
      .then((health) => {
        if (active) setEmailResetEnabled(health.features.passwordResetEmail)
      })
      .catch(() => {
        // Không đọc được cờ: giữ form hoạt động bình thường, backend vẫn trả thông báo chung.
      })
    return () => {
      active = false
    }
  }, [])

  const onFinish = async (values: QuenMatKhauValues) => {
    if (emailResetEnabled === false) {
      setNotice({ type: 'warning', text: DEMO_DISABLED_MESSAGE })
      return
    }
    setLoading(true)
    setNotice(null)
    try {
      await authService.quenMatKhau(values.email.trim().toLowerCase())
      setNotice({ type: 'success', text: GENERIC_MESSAGE })
    } catch {
      // Vẫn dùng một thông báo chung, kể cả khi không gửi được yêu cầu.
      setNotice({ type: 'warning', text: GENERIC_MESSAGE })
      message.warning('Không thể gửi yêu cầu lúc này. Vui lòng thử lại sau.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-white">
      <div className="mx-auto grid min-h-screen max-w-5xl items-center gap-8 px-4 py-10 lg:grid-cols-2">
        <div className="relative hidden min-h-96 items-center justify-center overflow-hidden rounded-2xl bg-surface lg:flex">
          <AuthWave />
          <div className="relative z-10 rounded-2xl bg-white px-8 py-6 shadow-sm">
            <Logo className="h-40" />
          </div>
        </div>

        <Card className="border-line shadow-sm" styles={{ body: { padding: 32 } }}>
          <Logo className="mx-auto mb-4 h-20 lg:hidden" />
          <Title level={2} className="!mb-1 !text-center !text-primary">
            Quên mật khẩu?
          </Title>
          <Text type="secondary" className="!mb-6 block !text-center">
            Nhập email đã đăng ký để nhận hướng dẫn đặt lại mật khẩu
          </Text>

          {emailResetEnabled === false && (
            <Alert
              type="warning"
              showIcon
              message="Chức năng tạm thời chưa khả dụng"
              description={DEMO_DISABLED_MESSAGE}
              className="!mb-4"
            />
          )}

          {notice && (
            <Alert
              type={notice.type}
              showIcon
              message={notice.text}
              className="!mb-4"
              closable
              onClose={() => setNotice(null)}
            />
          )}

          <Form<QuenMatKhauValues>
            layout="vertical"
            requiredMark={false}
            initialValues={{ email: '' }}
            onFinish={(values) => void onFinish(values)}
          >
            <Form.Item name="email" label="Email đã đăng ký" rules={[requiredRule('email'), emailRule()]}>
              <Input
                size="large"
                type="email"
                autoComplete="email"
                placeholder="a@example.com"
                prefix={<Icon name="mail" className="text-muted" />}
              />
            </Form.Item>
            <Button
              type="primary"
              htmlType="submit"
              size="large"
              block
              loading={loading}
              disabled={emailResetEnabled === false}
            >
              Gửi hướng dẫn đặt lại
            </Button>
          </Form>

          <div className="mt-4 text-center text-sm text-muted">
            <Link to="/dang-nhap" className="font-medium text-primary hover:text-primary-hover">
              Quay lại đăng nhập
            </Link>
          </div>
        </Card>
      </div>
    </div>
  )
}
