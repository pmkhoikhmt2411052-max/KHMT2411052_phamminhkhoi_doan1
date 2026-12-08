import { App, Button, Form, Input, InputNumber, Modal, Typography } from 'antd'
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../routes/AuthContext'
import { ApiError } from '../services/api'
import { datTruocService, type TaoDatTruocInput } from '../services/dat-truoc.service'
import { Icon } from './Icon'

const { Text } = Typography

interface DatTruocButtonProps {
  sanPhamId: string
  /** Public DTO chỉ trả conHang (soLuongTon > 0); conHang = false tương đương tồn = 0. */
  conHang: boolean
  size?: 'small' | 'middle' | 'large'
  className?: string
}

interface FormValues extends TaoDatTruocInput {}

/** UC13 — nút đặt trước chỉ xuất hiện khi SP hết tồn; guest được đưa tới đăng nhập. */
export function DatTruocButton({ sanPhamId, conHang, size = 'middle', className }: DatTruocButtonProps) {
  const { message, modal } = App.useApp()
  const navigate = useNavigate()
  const location = useLocation()
  const { status, role, user } = useAuth()
  const [form] = Form.useForm<FormValues>()
  const [open, setOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // Chỉ xác thực xong mới quyết định: tránh staff thấy nút trong lúc AuthContext đang load.
  if (status === 'loading') return null
  // SP còn tồn hoặc ngừng bán (public API đã lọc) thì không hiện nút.
  if (conHang) return null
  // Vai trò khác khách (kể cả kho/admin) không được tạo đơn đặt trước.
  if (role && role !== 'KHACH_HANG') return null

  const goLogin = () => {
    navigate('/dang-nhap', {
      state: { from: location.pathname + location.search },
    })
  }

  const openForm = () => {
    if (status !== 'authenticated' || role !== 'KHACH_HANG') {
      goLogin()
      return
    }
    form.setFieldsValue({
      sanPhamId,
      soLuong: 1,
      tenNguoiNhan: user?.khachHang?.hoTen ?? '',
      sdtNguoiNhan: user?.khachHang?.sdt ?? '',
      diaChi: '',
      ghiChu: '',
    })
    setOpen(true)
  }

  const onFinish = async (values: FormValues) => {
    setSubmitting(true)
    try {
      const result = await datTruocService.create({
        sanPhamId,
        soLuong: Number(values.soLuong),
        tenNguoiNhan: values.tenNguoiNhan.trim(),
        sdtNguoiNhan: values.sdtNguoiNhan.trim(),
        diaChi: values.diaChi.trim(),
        ...(values.ghiChu?.trim() ? { ghiChu: values.ghiChu.trim() } : {}),
      })
      setOpen(false)
      form.resetFields()
      modal.success({
        title: 'Đặt trước thành công',
        content: (
          <div className="space-y-1">
            <div>
              Mã đặt trước: <strong>{result.maDdt}</strong>
            </div>
            <Text type="secondary">Cửa hàng sẽ liên hệ khi hàng về.</Text>
          </div>
        ),
      })
    } catch (error) {
      if (error instanceof ApiError && error.issues.length > 0) {
        form.setFields(
          error.issues.map((issue) => ({
            name: issue.path.split('.')[0] as keyof FormValues,
            errors: [issue.message],
          })),
        )
      }
      message.error(error instanceof ApiError ? error.message : 'Không gửi được đơn đặt trước')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <Button
        type="primary"
        size={size}
        icon={<Icon name="package" size={16} />}
        onClick={openForm}
        className={className}
      >
        Đặt trước
      </Button>

      <Modal
        open={open}
        title="Đặt trước sản phẩm"
        onCancel={() => setOpen(false)}
        footer={null}
        width={520}
      >
        <Form form={form} layout="vertical" requiredMark={false} onFinish={(values) => void onFinish(values as FormValues)}>
          <Form.Item name="sanPhamId" hidden>
            <Input />
          </Form.Item>
          <Form.Item
            name="soLuong"
            label="Số lượng"
            rules={[
              { required: true, message: 'Nhập số lượng' },
              { type: 'number', min: 1, max: 9999, message: 'Số lượng từ 1 đến 9999' },
            ]}
          >
            <InputNumber min={1} max={9999} className="!w-full" />
          </Form.Item>
          <Form.Item
            name="tenNguoiNhan"
            label="Họ tên người nhận"
            rules={[
              { required: true, message: 'Nhập họ tên người nhận' },
              { max: 100, message: 'Tối đa 100 ký tự' },
            ]}
          >
            <Input placeholder="Nguyễn Văn A" maxLength={100} />
          </Form.Item>
          <Form.Item
            name="sdtNguoiNhan"
            label="Số điện thoại"
            rules={[
              { required: true, message: 'Nhập số điện thoại' },
              {
                validator: (_rule, value) => {
                  const normalized = String(value ?? '').replace(/[\s().-]/g, '')
                  return /^\+?\d{9,15}$/.test(normalized)
                    ? Promise.resolve()
                    : Promise.reject(new Error('Số điện thoại không hợp lệ'))
                },
              },
            ]}
          >
            <Input placeholder="09xxxxxxxx" />
          </Form.Item>
          <Form.Item
            name="diaChi"
            label="Địa chỉ nhận hàng"
            rules={[
              { required: true, message: 'Nhập địa chỉ nhận hàng' },
              { max: 255, message: 'Tối đa 255 ký tự' },
            ]}
          >
            <Input placeholder="Số nhà, đường, quận/thành phố" maxLength={255} />
          </Form.Item>
          <Form.Item name="ghiChu" label="Ghi chú (không bắt buộc)" rules={[{ max: 1000, message: 'Tối đa 1000 ký tự' }]}>
            <Input.TextArea rows={3} maxLength={1000} placeholder="Ghi chú cho cửa hàng" />
          </Form.Item>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setOpen(false)} disabled={submitting}>
              Hủy
            </Button>
            <Button type="primary" htmlType="submit" loading={submitting} disabled={submitting}>
              Xác nhận đặt trước
            </Button>
          </div>
        </Form>
      </Modal>
    </>
  )
}
