import { Alert, App, Button, Card, Form, Input, Modal, Select, Table, Tag, Typography, type TableProps } from 'antd'
import { useEffect, useState } from 'react'
import { ApiError } from '../services/api'
import {
  taiKhoanService,
  VAI_TRO_NHAN_VIEN,
  type CreateTaiKhoanInput,
  type TaiKhoanDto,
  type UpdateTaiKhoanInput,
  type VaiTroNhanVien,
} from '../services/tai-khoan.service'
import { formatDateTime } from '../utils/money'

const { Text, Paragraph } = Typography

const roleColor: Record<string, string> = {
  ADMIN: 'geekblue',
  THU_NGAN: 'blue',
  NHAN_VIEN_KHO: 'cyan',
}
const roleLabel: Record<string, string> = {
  ADMIN: 'Quản trị viên',
  THU_NGAN: 'Thu ngân',
  NHAN_VIEN_KHO: 'Nhân viên kho',
}

interface FormValues {
  username: string
  hoTen: string
  email: string
  vaiTro: VaiTroNhanVien
}

/** UC16 — quản lý tài khoản nhân viên; toàn bộ API chỉ ADMIN. */
export function AdminTaiKhoan() {
  const { message, modal } = App.useApp()
  const [form] = Form.useForm<FormValues>()
  const [rows, setRows] = useState<TaiKhoanDto[]>([])
  const [pagination, setPagination] = useState({ page: 1, pageSize: 10, total: 0 })
  const [q, setQ] = useState('')
  const [keyword, setKeyword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<TaiKhoanDto | null>(null)
  const [saving, setSaving] = useState(false)
  const [tempPassword, setTempPassword] = useState<{ ten: string; matKhau: string } | null>(null)

  const load = async (page = pagination.page, pageSize = pagination.pageSize, search = q) => {
    setLoading(true)
    setError('')
    try {
      const result = await taiKhoanService.list({ page, pageSize, q: search.trim() || undefined })
      setRows(result.data)
      setPagination({ page, pageSize, total: result.pagination.total })
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Không tải được danh sách tài khoản')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load(1, pagination.pageSize, '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const openCreate = () => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({ vaiTro: 'THU_NGAN' })
    setFormOpen(true)
  }

  const openEdit = (record: TaiKhoanDto) => {
    setEditing(record)
    form.resetFields()
    form.setFieldsValue({
      username: record.username,
      hoTen: record.hoTen,
      email: record.email ?? '',
      vaiTro: record.vaiTro,
    })
    setFormOpen(true)
  }

  const onFinish = async (values: FormValues) => {
    setSaving(true)
    setError('')
    try {
      if (editing) {
        const payload: UpdateTaiKhoanInput = {
          hoTen: values.hoTen.trim(),
          email: values.email.trim(),
          vaiTro: values.vaiTro,
        }
        await taiKhoanService.update(editing.id, payload)
        message.success('Cập nhật tài khoản thành công')
        setFormOpen(false)
        await load()
      } else {
        const payload: CreateTaiKhoanInput = {
          username: values.username.trim(),
          hoTen: values.hoTen.trim(),
          email: values.email.trim(),
          vaiTro: values.vaiTro,
        }
        const result = await taiKhoanService.create(payload)
        setFormOpen(false)
        setTempPassword({ ten: result.taiKhoan.username, matKhau: result.matKhauTam })
        message.success('Tạo tài khoản thành công')
        await load()
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Không lưu được tài khoản')
    } finally {
      setSaving(false)
    }
  }

  const confirmAction = (record: TaiKhoanDto, action: 'khoa' | 'moKhoa' | 'reset') => {
    const config = {
      khoa: { title: 'Khóa tài khoản?', content: `Khóa "${record.username}"? Người dùng sẽ không đăng nhập được.`, okText: 'Khóa' },
      moKhoa: { title: 'Mở khóa tài khoản?', content: `Mở khóa "${record.username}"?`, okText: 'Mở khóa' },
      reset: { title: 'Đặt lại mật khẩu?', content: `Tạo mật khẩu tạm mới cho "${record.username}"?`, okText: 'Đặt lại' },
    }[action]

    modal.confirm({
      ...config,
      cancelText: 'Hủy',
      onOk: async () => {
        try {
          if (action === 'reset') {
            const result = await taiKhoanService.resetMatKhau(record.id)
            setTempPassword({ ten: record.username, matKhau: result.matKhauTam })
            message.success('Đã đặt lại mật khẩu')
          } else {
            await (action === 'khoa' ? taiKhoanService.khoa(record.id) : taiKhoanService.moKhoa(record.id))
            message.success(action === 'khoa' ? 'Đã khóa tài khoản' : 'Đã mở khóa tài khoản')
            await load()
          }
        } catch (caught) {
          message.error(caught instanceof ApiError ? caught.message : 'Thao tác không thành công')
        }
      },
    })
  }

  const columns: TableProps<TaiKhoanDto>['columns'] = [
    { title: 'Tên đăng nhập', dataIndex: 'username', key: 'username', width: 170 },
    {
      title: 'Họ tên',
      key: 'hoTen',
      ellipsis: true,
      render: (_v, record) => (
        <div className="flex flex-col leading-tight">
          <span>{record.hoTen}</span>
          {record.maNv && <span className="text-xs text-muted">{record.maNv}</span>}
        </div>
      ),
    },
    { title: 'Email', dataIndex: 'email', key: 'email', ellipsis: true, render: (v: string | null) => v ?? '—' },
    {
      title: 'Vai trò',
      dataIndex: 'vaiTro',
      key: 'vaiTro',
      width: 140,
      render: (v: string) => <Tag color={roleColor[v] ?? 'default'}>{roleLabel[v] ?? v}</Tag>,
    },
    {
      title: 'Trạng thái',
      dataIndex: 'trangThai',
      key: 'trangThai',
      width: 120,
      render: (v: string) => (
        <Tag color={v === 'HOAT_DONG' ? 'success' : 'error'}>
          {v === 'HOAT_DONG' ? 'Hoạt động' : 'Bị khóa'}
        </Tag>
      ),
    },
    { title: 'Ngày tạo', dataIndex: 'ngayTao', key: 'ngayTao', width: 170, render: (v: string) => formatDateTime(v) },
    {
      title: '',
      key: 'actions',
      width: 240,
      render: (_v, record) => (
        <div className="flex flex-wrap gap-1">
          <Button type="link" size="small" onClick={() => openEdit(record)}>Sửa</Button>
          {record.trangThai === 'HOAT_DONG' ? (
            <Button type="link" size="small" danger onClick={() => confirmAction(record, 'khoa')}>Khóa</Button>
          ) : (
            <Button type="link" size="small" onClick={() => confirmAction(record, 'moKhoa')}>Mở khóa</Button>
          )}
          <Button type="link" size="small" onClick={() => confirmAction(record, 'reset')}>Reset mật khẩu</Button>
        </div>
      ),
    },
  ]

  return (
    <Card className="!border-line">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Input.Search
          allowClear
          aria-label="Tìm tài khoản nhân viên"
          placeholder="Tìm tên đăng nhập, họ tên hoặc email"
          className="w-full sm:max-w-sm"
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          onSearch={(value) => {
            setQ(value.trim())
            void load(1, pagination.pageSize, value.trim())
          }}
          enterButton="Tìm"
        />
        <Button type="primary" onClick={openCreate}>Thêm tài khoản</Button>
      </div>

      {error && <Alert type="error" showIcon message={error} className="!mb-3" closable onClose={() => setError('')} />}
      {formOpen && error && <Text type="danger" className="!mb-2 !block !text-xs">{error}</Text>}

      <Table<TaiKhoanDto>
        rowKey="id"
        size="small"
        loading={loading}
        dataSource={rows}
        columns={columns}
        scroll={{ x: 1000 }}
        pagination={{
          current: pagination.page,
          pageSize: pagination.pageSize,
          total: pagination.total,
          size: 'small',
          showSizeChanger: true,
          pageSizeOptions: [10, 20, 60],
          onChange: (page, pageSize) => void load(page, pageSize, q),
        }}
        locale={{ emptyText: 'Không có tài khoản nhân viên phù hợp.' }}
      />

      <Modal
        open={formOpen}
        title={editing ? 'Chỉnh sửa tài khoản' : 'Thêm tài khoản nhân viên'}
        onCancel={() => setFormOpen(false)}
        footer={null}
        width={520}
      >
        <Form form={form} layout="vertical" requiredMark={false} onFinish={(values) => void onFinish(values as FormValues)}>
          {!editing && (
            <Form.Item name="username" label="Tên đăng nhập" rules={[{ required: true, message: 'Nhập tên đăng nhập' }]}>
              <Input placeholder="vd: thu-ngan-01" disabled={saving} />
            </Form.Item>
          )}
          <Form.Item name="hoTen" label="Họ tên" rules={[{ required: true, message: 'Nhập họ tên' }]}>
            <Input placeholder="Nguyễn Văn A" disabled={saving} />
          </Form.Item>
          <Form.Item name="email" label="Email" rules={[{ required: true, type: 'email', message: 'Email không hợp lệ' }]}>
            <Input placeholder="nv@example.com" disabled={saving} />
          </Form.Item>
          <Form.Item name="vaiTro" label="Vai trò" rules={[{ required: true, message: 'Chọn vai trò' }]}>
            <Select options={VAI_TRO_NHAN_VIEN} disabled={saving} />
          </Form.Item>
          {!editing && (
            <Alert
              type="info"
              showIcon
              className="!mb-3"
              message="Hệ thống sẽ tạo mật khẩu tạm và hiển thị một lần sau khi lưu."
            />
          )}
          <div className="flex justify-end gap-2">
            <Button onClick={() => setFormOpen(false)} disabled={saving}>Hủy</Button>
            <Button type="primary" htmlType="submit" loading={saving}>
              {editing ? 'Lưu thay đổi' : 'Tạo tài khoản'}
            </Button>
          </div>
        </Form>
      </Modal>

      <Modal
        open={Boolean(tempPassword)}
        title="Mật khẩu tạm"
        footer={[
          <Button key="close" type="primary" onClick={() => setTempPassword(null)}>Đã lưu</Button>,
        ]}
        width={480}
        onCancel={() => setTempPassword(null)}
      >
        <Alert
          type="warning"
          showIcon
          className="!mb-3"
          message="Chỉ hiển thị một lần. Hãy sao chép và bàn giao cho nhân viên; hệ thống không gửi email và không lưu mật khẩu dạng rõ."
        />
        <Paragraph copyable code>{tempPassword?.matKhau ?? ''}</Paragraph>
        <Text type="secondary">Tài khoản: {tempPassword?.ten}</Text>
      </Modal>
    </Card>
  )
}
