import { Alert, App, Button, Card, Form, Input, InputNumber, Modal, Select, Table, Tag, Typography, type TableProps } from 'antd'
import { useEffect, useState } from 'react'
import {
  AdminSanPhamFormFields,
  toSanPhamPayload,
  type SanPhamFormValues,
} from './AdminSanPhamFormFields'
import { SanPhamImage } from './SanPhamImage'
import { ApiError } from '../services/api'
import {
  adminCatalogService,
  type AdminDanhMucNode,
  type AdminNhaCungCapDto,
  type AdminSanPhamDto,
  type AdminThanhPhan,
} from '../services/admin-catalog.service'
import { tenLoaiSanPham, type LoaiSanPham } from '../services/catalog.service'
import { docLoiBieuMau } from '../utils/admin-catalog-error'
import { formatMoney } from '../utils/money'

const { Text } = Typography

const COMBO_TYPES: LoaiSanPham[] = ['COMBO', 'BO_TRUYEN']
const PRODUCT_FIELDS = [
  'maSp', 'isbn', 'tenSp', 'loaiSp', 'danhMucId', 'nhaCungCapId', 'tacGia',
  'nguoiDich', 'tenNhaCungCap', 'nhaXuatBan', 'namXuatBan', 'ngonNgu', 'trongLuongGr',
  'kichThuocBaoBi', 'soTrang', 'hinhThucBia', 'moTa', 'hinhAnh', 'giaBan', 'nguongTonToiThieu',
]

interface ThanhPhanRow {
  sanPhamId: string
  maSp: string
  tenSp: string
  loaiSp: string
  giaBan: string
  soLuong: number
  trangThai: string
}

const laCombo = (loaiSp: string): boolean => COMBO_TYPES.includes(loaiSp as LoaiSanPham)

/** Tính tổng theo cent để tránh sai số khi cộng tiền ở client. */
function tongGiaLe(rows: ThanhPhanRow[]): string {
  const cents = rows.reduce((sum, row) => {
    const amount = Number(row.giaBan)
    return Number.isFinite(amount) ? sum + Math.round(amount * 100) * row.soLuong : sum
  }, 0)
  return (cents / 100).toFixed(2)
}

/** UC15 — quản lý COMBO và BỘ TRUYỆN, kèm thành phần và tổng giá lẻ. */
export function AdminComboTab() {
  const { message, modal } = App.useApp()
  const [form] = Form.useForm<SanPhamFormValues>()
  const [rows, setRows] = useState<AdminSanPhamDto[]>([])
  const [categories, setCategories] = useState<AdminDanhMucNode[]>([])
  const [suppliers, setSuppliers] = useState<AdminNhaCungCapDto[]>([])
  const [keyword, setKeyword] = useState('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<AdminSanPhamDto | null>(null)
  const [saving, setSaving] = useState(false)

  const [thanhPhan, setThanhPhan] = useState<ThanhPhanRow[]>([])
  const [componentKeyword, setComponentKeyword] = useState('')
  const [componentOptions, setComponentOptions] = useState<AdminSanPhamDto[]>([])
  const [componentLoading, setComponentLoading] = useState(false)
  const [componentError, setComponentError] = useState('')

  const fetchByType = async (loaiSp: LoaiSanPham, search: string): Promise<AdminSanPhamDto[]> => {
    const first = await adminCatalogService.danhSachSanPham({ page: 1, pageSize: 60, q: search || undefined, loaiSp })
    const rest = await Promise.all(
      Array.from({ length: Math.max(0, first.pagination.totalPages - 1) }, (_, index) =>
        adminCatalogService.danhSachSanPham({ page: index + 2, pageSize: 60, q: search || undefined, loaiSp }),
      ),
    )
    return [...first.data, ...rest.flatMap((result) => result.data)]
  }

  const load = async (search = q) => {
    setLoading(true)
    setError('')
    try {
      const [combos, boTruyen] = await Promise.all([
        fetchByType('COMBO', search),
        fetchByType('BO_TRUYEN', search),
      ])
      setRows([...combos, ...boTruyen])
      setPage(1)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Không tải được danh sách combo')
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
    void load('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    let active = true
    const keyword = componentKeyword.trim()
    if (!keyword) {
      setComponentOptions([])
      setComponentLoading(false)
      return
    }
    setComponentLoading(true)
    const timer = window.setTimeout(() => {
      void adminCatalogService
        .danhSachSanPham({ page: 1, pageSize: 20, q: keyword })
        .then((result) => {
          if (!active) return
          setComponentOptions(result.data)
          setComponentLoading(false)
        })
        .catch(() => {
          if (!active) return
          setComponentOptions([])
          setComponentLoading(false)
        })
    }, 300)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [componentKeyword])

  const openCreate = () => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({ loaiSp: 'COMBO', giaBan: '0', nguongTonToiThieu: 0 })
    setThanhPhan([])
    setComponentKeyword('')
    setComponentError('')
    setFormOpen(true)
  }

  const openEdit = async (record: AdminSanPhamDto) => {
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
    try {
      const detail = await adminCatalogService.chiTietSanPham(record.id)
      setThanhPhan(
        (detail.thanhPhan ?? []).map((item: AdminThanhPhan) => ({
          sanPhamId: item.sanPhamId,
          maSp: item.maSp,
          tenSp: item.tenSp,
          loaiSp: item.loaiSp,
          giaBan: item.giaBan,
          soLuong: item.soLuong,
          trangThai: item.trangThai,
        })),
      )
    } catch (caught) {
      message.error(caught instanceof ApiError ? caught.message : 'Không tải được thành phần combo')
    }
  }

  const themThanhPhan = (sanPhamId: string) => {
    const product = componentOptions.find((item) => item.id === sanPhamId)
    setComponentError('')
    if (!product) return
    if (laCombo(product.loaiSp)) {
      setComponentError('Không thể chọn combo hoặc bộ truyện khác làm thành phần.')
      return
    }
    if (editing && product.id === editing.id) {
      setComponentError('Combo không thể chứa chính nó.')
      return
    }
    if (thanhPhan.some((item) => item.sanPhamId === product.id)) {
      setComponentError('Sản phẩm này đã có trong danh sách thành phần.')
      return
    }
    setThanhPhan((current) => [
      ...current,
      {
        sanPhamId: product.id,
        maSp: product.maSp,
        tenSp: product.tenSp,
        loaiSp: product.loaiSp,
        giaBan: product.giaBan,
        soLuong: 1,
        trangThai: product.trangThai,
      },
    ])
    setComponentKeyword('')
    setComponentOptions([])
  }

  const capNhatSoLuong = (sanPhamId: string, soLuong: number | null) => {
    setThanhPhan((current) =>
      current.map((item) => (item.sanPhamId === sanPhamId ? { ...item, soLuong: soLuong ?? 0 } : item)),
    )
  }

  const kiemTraThanhPhan = (values: SanPhamFormValues): string | null => {
    if (thanhPhan.length === 0) return 'Combo/bộ truyện cần ít nhất một thành phần.'
    if (laCombo(values.loaiSp) && thanhPhan.some((item) => laCombo(item.loaiSp) || item.sanPhamId === editing?.id)) {
      return 'Không thể chọn combo khác hoặc chính nó làm thành phần.'
    }
    if (new Set(thanhPhan.map((item) => item.sanPhamId)).size !== thanhPhan.length) {
      return 'Thành phần bị trùng.'
    }
    if (thanhPhan.some((item) => !Number.isInteger(item.soLuong) || item.soLuong <= 0)) {
      return 'Số lượng từng thành phần phải là số nguyên lớn hơn 0.'
    }
    return null
  }

  const onFinish = async (values: SanPhamFormValues) => {
    const loiThanhPhan = kiemTraThanhPhan(values)
    if (loiThanhPhan) {
      setComponentError(loiThanhPhan)
      message.error(loiThanhPhan)
      return
    }

    setSaving(true)
    setComponentError('')
    let saved: AdminSanPhamDto | null = editing
    try {
      const payload = toSanPhamPayload(values)
      saved = editing
        ? await adminCatalogService.capNhatSanPham(editing.id, payload)
        : await adminCatalogService.taoSanPham(payload)
      await adminCatalogService.datThanhPhan(saved.id, {
        thanhPhan: thanhPhan.map((item) => ({ sanPhamId: item.sanPhamId, soLuong: item.soLuong })),
      })
      message.success(editing ? 'Cập nhật combo thành công' : 'Thêm combo thành công')
      setFormOpen(false)
      await load()
    } catch (caught) {
      const loi = docLoiBieuMau(caught, [...PRODUCT_FIELDS, 'thanhPhan'])
      const fieldLoi = loi.fields.filter((field) => {
        const name = Array.isArray(field.name) ? field.name[0] : field.name
        return name !== 'thanhPhan'
      })
      const loiTp = loi.fields.find((field) => {
        const name = Array.isArray(field.name) ? field.name[0] : field.name
        return name === 'thanhPhan'
      })
      form.setFields(fieldLoi as Parameters<typeof form.setFields>[0])
      if (loiTp) setComponentError(loiTp.errors[0] ?? 'Thành phần combo không hợp lệ')
      message.error(loi.message)
      if (saved) setEditing(saved)
    } finally {
      setSaving(false)
    }
  }

  const doiTrangThai = (record: AdminSanPhamDto, status: 'DANG_BAN' | 'NGUNG_BAN') => {
    const ngungBan = status === 'NGUNG_BAN'
    modal.confirm({
      title: ngungBan ? 'Ngừng bán combo?' : 'Mở bán lại combo?',
      content: ngungBan
        ? `Ngừng bán "${record.tenSp}"? Combo vẫn được giữ lại trong lịch sử đơn hàng.`
        : `Mở bán lại "${record.tenSp}"?`,
      okText: ngungBan ? 'Ngừng bán' : 'Mở bán lại',
      okButtonProps: { danger: ngungBan },
      cancelText: 'Hủy',
      onOk: async () => {
        try {
          await adminCatalogService.capNhatSanPham(record.id, { trangThai: status })
          message.success(ngungBan ? 'Đã ngừng bán combo' : 'Đã mở bán lại combo')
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
      title: 'Tên combo / bộ truyện',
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
    { title: 'Nhóm hàng', key: 'danhMuc', ellipsis: true, render: (_v, record) => record.danhMuc.tenDanhMuc },
    {
      title: 'Giá combo',
      dataIndex: 'giaBan',
      key: 'giaBan',
      width: 150,
      render: (v: string) => <span className="font-semibold">{formatMoney(v)}</span>,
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
          <Button type="link" size="small" onClick={() => void openEdit(record)}>Sửa</Button>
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
        message="Combo và bộ truyện chỉ gồm sản phẩm thường làm thành phần; tổng giá lẻ bên dưới chỉ để tham khảo, giá bán do bạn nhập."
      />
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Input.Search
          allowClear
          aria-label="Tìm combo hoặc bộ truyện"
          placeholder="Tìm tên hoặc mã combo"
          className="w-full sm:max-w-xs"
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          onSearch={(value) => {
            setQ(value.trim())
            void load(value.trim())
          }}
          enterButton="Tìm"
        />
        <Button type="primary" onClick={openCreate}>Thêm combo</Button>
      </div>

      {error && <Alert type="error" showIcon closable message={error} className="!mb-3" onClose={() => setError('')} />}

      <Table<AdminSanPhamDto>
        rowKey="id"
        size="small"
        loading={loading}
        dataSource={rows}
        columns={columns}
        scroll={{ x: 1000 }}
        pagination={{
          current: page,
          pageSize,
          total: rows.length,
          size: 'small',
          showSizeChanger: true,
          pageSizeOptions: [10, 20, 60],
          onChange: (nextPage, nextPageSize) => {
            setPage(nextPage)
            setPageSize(nextPageSize)
          },
        }}
        locale={{ emptyText: 'Không có combo hoặc bộ truyện phù hợp.' }}
      />

      <Modal
        open={formOpen}
        title={editing ? 'Sửa combo / bộ truyện' : 'Thêm combo / bộ truyện'}
        onCancel={() => setFormOpen(false)}
        footer={null}
        width={820}
        destroyOnClose
      >
        <Form form={form} layout="vertical" requiredMark={false} onFinish={(values) => void onFinish(values)}>
          <AdminSanPhamFormFields
            form={form}
            categories={categories}
            suppliers={suppliers}
            disabled={saving}
            giaBanExtra={
              <Text type="secondary" className="!text-xs">
                Tổng giá lẻ thành phần: <span className="font-semibold text-primary">{formatMoney(tongGiaLe(thanhPhan))}</span>
              </Text>
            }
          />

          <div className="mt-2 rounded-lg border border-line bg-surface/40 p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-primary">Thành phần combo</span>
              <Text type="secondary" className="!text-xs">Tổng giá lẻ: {formatMoney(tongGiaLe(thanhPhan))}</Text>
            </div>
            <Select
              showSearch
              allowClear
              optionFilterProp="label"
              loading={componentLoading}
              placeholder="Tìm sản phẩm để thêm vào combo"
              className="w-full"
              disabled={saving}
              value={undefined}
              options={componentOptions
                .filter((item) => !thanhPhan.some((row) => row.sanPhamId === item.id))
                .map((item) => ({
                  value: item.id,
                  label: `${item.tenSp} (${item.maSp}) — ${formatMoney(item.giaBan)}${laCombo(item.loaiSp) ? ' - combo, không chọn' : ''}`,
                  disabled: laCombo(item.loaiSp),
                }))}
              onSearch={setComponentKeyword}
              onChange={(value) => {
                if (value) themThanhPhan(value)
              }}
            />
            {componentError && <div className="mt-1 text-xs text-red-600">{componentError}</div>}

            <div className="mt-3 space-y-2">
              {thanhPhan.length === 0 && (
                <Text type="secondary" className="!text-xs">Chưa có thành phần nào.</Text>
              )}
              {thanhPhan.map((item) => (
                <div key={item.sanPhamId} className="flex flex-wrap items-center gap-2 rounded border border-line bg-white p-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm">{item.tenSp}</div>
                    <Text type="secondary" className="!text-xs">
                      {item.maSp} · lẻ {formatMoney(item.giaBan)}
                      {item.trangThai === 'NGUNG_BAN' ? ' · đã ngừng bán' : ''}
                    </Text>
                  </div>
                  <InputNumber
                    min={1}
                    precision={0}
                    value={item.soLuong}
                    disabled={saving}
                    className="!w-24"
                    onChange={(value) => capNhatSoLuong(item.sanPhamId, value)}
                  />
                  <Button
                    type="link"
                    size="small"
                    danger
                    disabled={saving}
                    onClick={() => setThanhPhan((current) => current.filter((row) => row.sanPhamId !== item.sanPhamId))}
                  >
                    Bỏ dòng
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <Button onClick={() => setFormOpen(false)} disabled={saving}>Hủy</Button>
            <Button type="primary" htmlType="submit" loading={saving}>
              {editing ? 'Lưu thay đổi' : 'Thêm combo'}
            </Button>
          </div>
        </Form>
      </Modal>
    </Card>
  )
}
