import { Alert, App, Button, Card, Form, Input, Modal, Select, Table, Tag, Typography, type TableProps } from 'antd'
import { useEffect, useState } from 'react'
import { AdminSanPhamFormFields, toSanPhamPayload, type SanPhamFormValues } from './AdminSanPhamFormFields'
import { SanPhamImage } from './SanPhamImage'
import { ApiError } from '../services/api'
import {
  adminCatalogService,
  type AdminDanhMucNode,
  type AdminNhaCungCapDto,
  type AdminSanPhamDto,
} from '../services/admin-catalog.service'
import { tenLoaiSanPham } from '../services/catalog.service'
import { danhMucOptions } from '../utils/admin-catalog'
import { docLoiBieuMau } from '../utils/admin-catalog-error'
import { formatMoney } from '../utils/money'

const { Text } = Typography

const TRANG_THAI_OPTIONS: Array<{ value: 'DANG_BAN' | 'NGUNG_BAN'; label: string }> = [
  { value: 'DANG_BAN', label: 'Đang bán' },
  { value: 'NGUNG_BAN', label: 'Ngừng bán' },
]

const PRODUCT_FIELDS = [
  'maSp', 'isbn', 'tenSp', 'loaiSp', 'danhMucId', 'nhaCungCapId', 'tacGia',
  'nguoiDich', 'tenNhaCungCap', 'nhaXuatBan', 'namXuatBan', 'ngonNgu', 'trongLuongGr',
  'kichThuocBaoBi', 'soTrang', 'hinhThucBia', 'moTa', 'hinhAnh', 'giaBan', 'nguongTonToiThieu',
]

/** UC15 — quản trị sản phẩm. Tồn kho chỉ đọc, thay đổi qua nghiệp vụ kho. */
export function AdminSanPhamTab() {
  const { message, modal } = App.useApp()
  const [form] = Form.useForm<SanPhamFormValues>()
  const [rows, setRows] = useState<AdminSanPhamDto[]>([])
  const [categories, setCategories] = useState<AdminDanhMucNode[]>([])
  const [suppliers, setSuppliers] = useState<AdminNhaCungCapDto[]>([])
  const [pagination, setPagination] = useState({ page: 1, pageSize: 10, total: 0 })
  const [keyword, setKeyword] = useState('')
  const [q, setQ] = useState('')
  const [danhMucId, setDanhMucId] = useState<number | undefined>()
  const [trangThai, setTrangThai] = useState<'DANG_BAN' | 'NGUNG_BAN' | undefined>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<AdminSanPhamDto | null>(null)
  const [saving, setSaving] = useState(false)

  const load = async (
    page = pagination.page,
    pageSize = pagination.pageSize,
    search = q,
    category = danhMucId,
    status = trangThai,
  ) => {
    setLoading(true)
    setError('')
    try {
      const result = await adminCatalogService.danhSachSanPham({
        page,
        pageSize,
        q: search.trim() || undefined,
        danhMucId: category,
        trangThai: status,
      })
      setRows(result.data)
      setPagination({ page, pageSize, total: result.pagination.total })
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Không tải được danh sách sản phẩm')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void Promise.all([adminCatalogService.danhMucCay(), adminCatalogService.danhSachNhaCungCap()])
      .then(([tree, nhaCungCaps]) => {
        setCategories(tree)
        setSuppliers(nhaCungCaps)
      })
      .catch((caught: unknown) => {
        setError(caught instanceof ApiError ? caught.message : 'Không tải được nhóm hàng / nhà cung cấp')
      })
    void load(1, 10, '', undefined, undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const openCreate = () => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({ giaBan: '0', nguongTonToiThieu: 0 })
    setFormOpen(true)
  }

  const openEdit = (record: AdminSanPhamDto) => {
    setEditing(record)
    form.resetFields()
    form.setFieldsValue({
      maSp: record.maSp,
      isbn: record.isbn ?? '',
      tenSp: record.tenSp,
      loaiSp: record.loaiSp,
      danhMucId: record.danhMucId,
      nhaCungCapId: record.nhaCungCapId ?? undefined,
      tacGia: record.tacGia ?? '',
      nguoiDich: record.nguoiDich ?? '',
      tenNhaCungCap: record.tenNhaCungCap ?? '',
      nhaXuatBan: record.nhaXuatBan ?? '',
      namXuatBan: record.namXuatBan ?? undefined,
      ngonNgu: record.ngonNgu ?? '',
      trongLuongGr: record.trongLuongGr ?? undefined,
      kichThuocBaoBi: record.kichThuocBaoBi ?? '',
      soTrang: record.soTrang ?? undefined,
      hinhThucBia: record.hinhThucBia ?? '',
      moTa: record.moTa ?? '',
      hinhAnh: record.hinhAnh ?? '',
      giaBan: record.giaBan,
      nguongTonToiThieu: record.nguongTonToiThieu,
    })
    setFormOpen(true)
  }

  const onFinish = async (values: SanPhamFormValues) => {
    setSaving(true)
    try {
      const payload = toSanPhamPayload(values)
      if (editing) await adminCatalogService.capNhatSanPham(editing.id, payload)
      else await adminCatalogService.taoSanPham(payload)
      message.success(editing ? 'Cập nhật sản phẩm thành công' : 'Thêm sản phẩm thành công')
      setFormOpen(false)
      await load()
    } catch (caught) {
      const loi = docLoiBieuMau(caught, PRODUCT_FIELDS)
      form.setFields(loi.fields as Parameters<typeof form.setFields>[0])
      message.error(loi.message)
    } finally {
      setSaving(false)
    }
  }

  const doiTrangThai = (record: AdminSanPhamDto, status: 'DANG_BAN' | 'NGUNG_BAN') => {
    const ngungBan = status === 'NGUNG_BAN'
    modal.confirm({
      title: ngungBan ? 'Ngừng bán sản phẩm?' : 'Mở bán lại sản phẩm?',
      content: ngungBan
        ? `Ngừng bán "${record.tenSp}"? Sản phẩm sẽ không hiện ở cửa hàng nhưng vẫn giữ lại lịch sử đơn hàng.`
        : `Mở bán lại "${record.tenSp}"? Sản phẩm sẽ hiển thị lại nếu nhóm hàng đang hoạt động.`,
      okText: ngungBan ? 'Ngừng bán' : 'Mở bán lại',
      okButtonProps: { danger: ngungBan },
      cancelText: 'Hủy',
      onOk: async () => {
        try {
          await adminCatalogService.capNhatSanPham(record.id, { trangThai: status })
          message.success(ngungBan ? 'Đã ngừng bán sản phẩm' : 'Đã mở bán lại sản phẩm')
          await load()
        } catch (caught) {
          message.error(caught instanceof ApiError ? caught.message : 'Thao tác không thành công')
        }
      },
    })
  }

  const columns: TableProps<AdminSanPhamDto>['columns'] = [
    {
      title: 'Ảnh',
      key: 'hinhAnh',
      width: 84,
      render: (_v, record) => (
        <SanPhamImage src={record.hinhAnh} alt={record.tenSp} className="h-12 w-16 rounded border border-line" />
      ),
    },
    { title: 'Mã', dataIndex: 'maSp', key: 'maSp', width: 130, ellipsis: true },
    {
      title: 'Tên sản phẩm',
      dataIndex: 'tenSp',
      key: 'tenSp',
      ellipsis: true,
      render: (value: string, record) => (
        <div className="flex min-w-0 flex-col leading-tight">
          <span className="truncate">{value}</span>
          <Text type="secondary" className="!text-xs">{tenLoaiSanPham(record.loaiSp)}</Text>
        </div>
      ),
    },
    {
      title: 'Nhóm hàng',
      key: 'danhMuc',
      ellipsis: true,
      render: (_v, record) => (
        <span>
          {record.danhMuc.tenDanhMuc}
          {record.danhMuc.trangThai === 'TAM_AN' && (
            <Tag color="default" className="!ml-2">nhóm đang ẩn</Tag>
          )}
        </span>
      ),
    },
    {
      title: 'Giá bán',
      dataIndex: 'giaBan',
      key: 'giaBan',
      width: 150,
      render: (v: string) => <span className="font-semibold">{formatMoney(v)}</span>,
    },
    {
      title: 'Tồn',
      key: 'soLuongTon',
      width: 80,
      render: (_v, record) => (
        <span className={record.soLuongTon < record.nguongTonToiThieu ? 'font-semibold text-red-600' : ''}>
          {record.soLuongTon}
        </span>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'trangThai',
      key: 'trangThai',
      width: 120,
      render: (v: string) => (
        <Tag color={v === 'DANG_BAN' ? 'success' : 'error'}>
          {v === 'DANG_BAN' ? 'Đang bán' : 'Ngừng bán'}
        </Tag>
      ),
    },
    {
      title: '',
      key: 'actions',
      width: 180,
      render: (_v, record) => (
        <div className="flex flex-wrap gap-1">
          <Button type="link" size="small" onClick={() => openEdit(record)}>Sửa</Button>
          {record.trangThai === 'DANG_BAN' ? (
            <Button type="link" size="small" danger onClick={() => doiTrangThai(record, 'NGUNG_BAN')}>
              Ngừng bán
            </Button>
          ) : (
            <Button type="link" size="small" onClick={() => doiTrangThai(record, 'DANG_BAN')}>
              Mở bán lại
            </Button>
          )}
        </div>
      ),
    },
  ]

  return (
    <Card className="!border-line">
      <Alert
        type="info"
        showIcon
        className="!mb-3"
        message="Sản phẩm đã phát sinh đơn chỉ được ngừng bán, không xóa khỏi hệ thống. Số tồn chỉ thay đổi qua nghiệp vụ kho."
      />
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Input.Search
          allowClear
          aria-label="Tìm sản phẩm"
          placeholder="Tìm theo tên hoặc mã sản phẩm"
          className="w-full sm:max-w-xs"
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          onSearch={(value) => {
            setQ(value.trim())
            void load(1, pagination.pageSize, value.trim(), danhMucId, trangThai)
          }}
          enterButton="Tìm"
        />
        <Select
          allowClear
          showSearch
          optionFilterProp="label"
          placeholder="Lọc nhóm hàng"
          className="!w-52"
          options={danhMucOptions(categories)}
          value={danhMucId}
          onChange={(value) => {
            setDanhMucId(value)
            void load(1, pagination.pageSize, q, value, trangThai)
          }}
        />
        <Select
          allowClear
          placeholder="Lọc trạng thái"
          className="!w-40"
          options={TRANG_THAI_OPTIONS}
          value={trangThai}
          onChange={(value) => {
            setTrangThai(value)
            void load(1, pagination.pageSize, q, danhMucId, value)
          }}
        />
        <Button type="primary" onClick={openCreate}>Thêm sản phẩm</Button>
      </div>

      {error && <Alert type="error" showIcon closable message={error} className="!mb-3" onClose={() => setError('')} />}

      <Table<AdminSanPhamDto>
        rowKey="id"
        size="small"
        loading={loading}
        dataSource={rows}
        columns={columns}
        scroll={{ x: 1050 }}
        pagination={{
          current: pagination.page,
          pageSize: pagination.pageSize,
          total: pagination.total,
          size: 'small',
          showSizeChanger: true,
          pageSizeOptions: [10, 20, 60],
          onChange: (page, pageSize) => void load(page, pageSize),
        }}
        locale={{ emptyText: 'Không có sản phẩm phù hợp.' }}
      />

      <Modal
        open={formOpen}
        title={editing ? 'Sửa sản phẩm' : 'Thêm sản phẩm'}
        onCancel={() => setFormOpen(false)}
        footer={null}
        width={760}
        destroyOnClose
      >
        <Form form={form} layout="vertical" requiredMark={false} onFinish={(values) => void onFinish(values)}>
          <AdminSanPhamFormFields form={form} categories={categories} suppliers={suppliers} disabled={saving} />
          <div className="mt-4 flex justify-end gap-2">
            <Button onClick={() => setFormOpen(false)} disabled={saving}>Hủy</Button>
            <Button type="primary" htmlType="submit" loading={saving}>
              {editing ? 'Lưu thay đổi' : 'Thêm sản phẩm'}
            </Button>
          </div>
        </Form>
      </Modal>
    </Card>
  )
}
