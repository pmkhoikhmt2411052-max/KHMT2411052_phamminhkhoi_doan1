import { Alert, Button, Card, Form, Input, Typography } from 'antd'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AuthWave } from '../components/AuthWave'
import { Icon } from '../components/Icon'
import { Logo } from '../components/Logo'
import { authService } from '../services/auth.service'
import { ApiError } from '../services/api'
import { maxLengthRule, minLengthRule, requiredRule } from '../utils/formRules'

const { Title, Text, Paragraph } = Typography

interface DatLaiMatKhauValues {
  matKhauMoi: string
  xacNhatMatKhauMoi: string
}

const INVALID_TOKEN_MESSAGE =
  'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn. Vui lòng yêu cầu gửi lại liên kết mới.'

export function DatLaiMatKhauPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') ?? ''
  const [form] = Form.useForm<DatLaiMatKhauValues>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(token ? '' : INVALID_TOKEN_MESSAGE)
  const [success, setSuccess] = useState(false)

  useEffect(() => {
    if (!token) setError(INVALID_TOKEN_MESSAGE)
  }, [token])

  const onFinish = async (values: DatLaiMatKhauValues) => {
    if (!token) {
      setError(INVALID_TOKEN_MESSAGE)
      return
    }
    setLoading(true)
    setError('')
    try {
      await authService.datLaiMatKhau({
        token,
        matKhauMoi: values.matKhauMoi,
        xacNhatMatKhauMoi: values.xacNhatMatKhauMoi,
      })
      setSuccess(true)
      form.resetFields()
    } catch (caught) {
      setError(
        caught instanceof ApiError && caught.status === 400
          ? INVALID_TOKEN_MESSAGE
          : 'Đặt lại mật khẩu thất bại. Vui lòng thử lại sau.',
      )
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
            Đặt lại mật khẩu
          </Title>
          <Text type="secondary" className="!mb-6 block !text-center">
            Nhập mật khẩu mới cho tài khoản BookMark của bạn
          </Text>

          {error && (
            <Alert type="error" showIcon message={error} className="!mb-4" closable onClose={() => setError('')} />
          )}

          {success ? (
            <div>
              <Alert
                type="success"
                showIcon
                message="Đặt lại mật khẩu thành công"
                description="Bạn có thể đăng nhập bằng mật khẩu mới."
                className="!mb-4"
              />
              <Link to="/dang-nhap">
                <Button type="primary" size="large" block>
                  Đi đến đăng nhập
                </Button>
              </Link>
            </div>
          ) : (
            <Form<DatLaiMatKhauValues>
              form={form}
              layout="vertical"
              requiredMark={false}
              initialValues={{ matKhauMoi: '', xacNhatMatKhauMoi: '' }}
              onFinish={(values) => void onFinish(values)}
            >
              <Form.Item
                name="matKhauMoi"
                label="Mật khẩu mới"
                rules={[requiredRule('mật khẩu mới'), minLengthRule('Mật khẩu mới', 8), maxLengthRule('Mật khẩu mới', 72)]}
              >
                <Input.Password
                  size="large"
                  autoComplete="new-password"
                  placeholder="Ít nhất 8 ký tự"
                  prefix={<Icon name="lock" className="text-muted" />}
                />
              </Form.Item>
              <Form.Item
                name="xacNhatMatKhauMoi"
                label="Nhập lại mật khẩu mới"
                dependencies={['matKhauMoi']}
                rules={[
                  requiredRule('xác nhận mật khẩu mới'),
                  ({ getFieldValue }) => ({
                    validator: (_rule, value) =>
                      !value || value === getFieldValue('matKhauMoi')
                        ? Promise.resolve()
                        : Promise.reject(new Error('Mật khẩu xác nhận không khớp')),
                  }),
                ]}
              >
                <Input.Password
                  size="large"
                  autoComplete="new-password"
                  placeholder="Nhập lại mật khẩu mới"
                  prefix={<Icon name="lock" className="text-muted" />}
                />
              </Form.Item>
              <Button type="primary" htmlType="submit" size="large" block loading={loading} disabled={!token}>
                Xác nhận đặt lại
              </Button>
            </Form>
          )}

          {!success && (
            <Paragraph className="!mb-0 !mt-4 !text-center !text-sm !text-muted">
              Liên kết chỉ dùng được trong 15 phút.{' '}
              <Link to="/quen-mat-khau" className="font-medium text-primary hover:text-primary-hover">
                Gửi lại liên kết
              </Link>
            </Paragraph>
          )}
        </Card>
      </div>
    </div>
  )
}
