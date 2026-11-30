import {
  Alert,
  App,
  Button,
  Card,
  Descriptions,
  Form,
  Input,
  InputNumber,
  Modal,
  Pagination,
  Select,
  Spin,
  Table,
  Tabs,
  Tag,
  Typography,
  type TableProps,
} from 'antd'
import { useEffect, useState } from 'react'
import { ApiError } from '../services/api'
import { adminCatalogService, type AdminNhaCungCapDto } from '../services/admin-catalog.service'
import { catalogService, type SanPhamPublicDto } from '../services/catalog.service'
import {
  nhapKhoService,
  TRANG_THAI_PHIEU,
  type ChiTietPhieuNhapDto,
  type LichSuTonKhoDto,
  type PhieuNhapDto,
  type TonKhoSanPhamDto,
} from '../services/nhap-kho.service'
import {
  datTruocService,
  TRANG_THAI_DAT_TRUOC,
  trangThaiColor,
  trangThaiLabel,
  type DonDatTruocDto,
  type TrangThaiDatTruoc,
} from '../services/dat-truoc.service'
import { bienDongTonKhoLabel, phieuNhapStatusLabel } from '../utils/labels'
import { formatDateTime, formatMoney } from '../utils/money'

const { Title, Text } = Typography

interface DraftLine {
  sanPhamId: string
  maSp: string
  tenSp: string
  soLuong: number
  giaNhap: string
}

interface PaginationState {
  page: number
  pageSize: number
  total: number
}

interface DieuChinhFormValues {
  sanPhamId: string
  soLuongMoi: number
  lyDo: string
}

const statusColor: Record<string, string> = {
  NHAP: 'default',
  CHO_XAC_NHAN: 'processing',
  DA_NHAP_KHO: 'success',
  DA_HUY: 'error',
}

function apiMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback
}

function lineAmount(line: { soLuong: number; giaNhap: string }): string {
  return (line.soLuong * Number(line.giaNhap || 0)).toFixed(2)
}

/** UC06/UC07 — màn quản lý kho: phiếu nhập, xác nhận/hủy và sổ tồn kho. */
export function KhoPage() {
  const { message, modal } = App.useApp()

  const [tab, setTab] = useState('danh-sach')

  // Danh sách phiếu
  const [rows, setRows] = useState<PhieuNhapDto[]>([])
  const [listPagination, setListPagination] = useState<PaginationState>({ page: 1, pageSize: 10, total: 0 })
  const [trangThai, setTrangThai] = useState<string | undefined>()
  const [listLoading, setListLoading] = useState(false)
  const [listError, setListError] = useState('')
  const [suppliers, setSuppliers] = useState<AdminNhaCungCapDto[]>([])
  const [supplierLoading, setSupplierLoading] = useState(false)

  // Chi tiết phiếu
  const [detail, setDetail] = useState<PhieuNhapDto | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const [newStock, setNewStock] = useState<Record<string, number>>({})
  const [editLines, setEditLines] = useState<DraftLine[] | null>(null)

  // Tạo phiếu
  const [nhaCungCapId, setNhaCungCapId] = useState<number | undefined>()
  const [ghiChu, setGhiChu] = useState('')
  const [lines, setLines] = useState<DraftLine[]>([])
  const [productQuery, setProductQuery] = useState('')
  const [products, setProducts] = useState<SanPhamPublicDto[]>([])
  const [searching, setSearching] = useState(false)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  // Lịch sử tồn kho
  const [historyProduct, setHistoryProduct] = useState<SanPhamPublicDto | null>(null)
  const [historyQuery, setHistoryQuery] = useState('')
  const [historyProducts, setHistoryProducts] = useState<SanPhamPublicDto[]>([])
  const [historyRows, setHistoryRows] = useState<LichSuTonKhoDto[]>([])
  const [historyPagination, setHistoryPagination] = useState<PaginationState>({ page: 1, pageSize: 10, total: 0 })
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState('')

  // Đơn đặt trước (UC13) — chỉ Kho/Admin dùng tab này.
  const [ddtRows, setDdtRows] = useState<DonDatTruocDto[]>([])
  const [ddtPagination, setDdtPagination] = useState<PaginationState>({ page: 1, pageSize: 10, total: 0 })
  const [ddtTrangThai, setDdtTrangThai] = useState<TrangThaiDatTruoc | undefined>()
  const [ddtLoading, setDdtLoading] = useState(false)
  const [ddtError, setDdtError] = useState('')

  // Điều chỉnh tồn kho (UC07)
  const [dieuChinhForm] = Form.useForm<DieuChinhFormValues>()
  const watchedSoLuongMoi = Form.useWatch('soLuongMoi', dieuChinhForm)
  const [dieuChinhOpen, setDieuChinhOpen] = useState(false)
  const [dieuChinhQuery, setDieuChinhQuery] = useState('')
  const [dieuChinhOptions, setDieuChinhOptions] = useState<SanPhamPublicDto[]>([])
  const [dieuChinhSearching, setDieuChinhSearching] = useState(false)
  const [dieuChinhProduct, setDieuChinhProduct] = useState<TonKhoSanPhamDto | null>(null)
  const [dieuChinhSaving, setDieuChinhSaving] = useState(false)
  const [dieuChinhError, setDieuChinhError] = useState('')

  const loadList = async (page = listPagination.page, pageSize = listPagination.pageSize) => {
    setListLoading(true)
    setListError('')
    try {
      const result = await nhapKhoService.list({ trangThai: trangThai as never, page, pageSize })
      setRows(result.data)
      setListPagination({ page, pageSize, total: result.pagination.total })
    } catch (error) {
      setListError(apiMessage(error, 'Không tải được danh sách phiếu nhập'))
    } finally {
      setListLoading(false)
    }
  }

  useEffect(() => {
    void loadList(1, listPagination.pageSize)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trangThai])

  // UC15: NHAN_VIEN_KHO được phép gọi API này để chọn NCC khi lập phiếu nhập.
  useEffect(() => {
    let active = true
    setSupplierLoading(true)
    adminCatalogService
      .danhSachNhaCungCap()
      .then((rows) => {
        if (active) setSuppliers(rows)
      })
      .catch(() => {
        if (active) setSuppliers([])
      })
      .finally(() => {
        if (active) setSupplierLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!productQuery.trim()) {
        setProducts([])
        return
      }
      setSearching(true)
      catalogService
        .danhSach({ q: productQuery.trim(), page: 1, pageSize: 12 })
        .then((result) => setProducts(result.data))
        .catch(() => setProducts([]))
        .finally(() => setSearching(false))
    }, 300)
    return () => window.clearTimeout(timer)
  }, [productQuery])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!historyQuery.trim()) {
        setHistoryProducts([])
        return
      }
      catalogService
        .danhSach({ q: historyQuery.trim(), page: 1, pageSize: 12 })
        .then((result) => setHistoryProducts(result.data))
        .catch(() => setHistoryProducts([]))
    }, 300)
    return () => window.clearTimeout(timer)
  }, [historyQuery])

  useEffect(() => {
    if (!dieuChinhOpen) return
    const timer = window.setTimeout(() => {
      if (!dieuChinhQuery.trim()) {
        setDieuChinhOptions([])
        return
      }
      setDieuChinhSearching(true)
      catalogService
        .danhSach({ q: dieuChinhQuery.trim(), page: 1, pageSize: 12 })
        .then((result) => setDieuChinhOptions(result.data))
        .catch(() => setDieuChinhOptions([]))
        .finally(() => setDieuChinhSearching(false))
    }, 300)
    return () => window.clearTimeout(timer)
  }, [dieuChinhOpen, dieuChinhQuery])

  const loadDdt = async (page = ddtPagination.page, pageSize = ddtPagination.pageSize) => {
    setDdtLoading(true)
    setDdtError('')
    try {
      const result = await datTruocService.list({ page, pageSize, trangThai: ddtTrangThai })
      setDdtRows(result.data)
      setDdtPagination({ page, pageSize, total: result.pagination.total })
    } catch (error) {
      setDdtRows([])
      setDdtError(apiMessage(error, 'Không tải được danh sách đơn đặt trước'))
    } finally {
      setDdtLoading(false)
    }
  }

  useEffect(() => {
    if (tab !== 'dat-truoc') return
    void loadDdt(1, ddtPagination.pageSize)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, ddtTrangThai])

  const handleDdtCoHang = (row: DonDatTruocDto) => {
    modal.confirm({
      title: 'Đánh dấu đã có hàng?',
      content: `Xác nhận hàng đã về kho cho đơn ${row.maDdt} (${row.tenSp}).`,
      okText: 'Đã có hàng',
      cancelText: 'Hủy',
      onOk: async () => {
        try {
          await datTruocService.coHang(row.id)
          message.success(`Đơn ${row.maDdt} đã có hàng`)
        } catch (error) {
          if (error instanceof ApiError && error.code === 'HANG_CHUA_VE_KHO') {
            message.error('Hàng chưa về kho')
          } else {
            message.error(apiMessage(error, 'Không đánh dấu được đơn đặt trước'))
          }
        } finally {
          await loadDdt(ddtPagination.page, ddtPagination.pageSize)
        }
      },
    })
  }

  const loadNewStock = async (phieu: PhieuNhapDto) => {
    if (phieu.trangThai !== 'DA_NHAP_KHO') {
      setNewStock({})
      return
    }
    const entries = await Promise.all(
      phieu.chiTiet.map(async (line) => {
        try {
          const result = await nhapKhoService.lichSuTonKho(line.sanPhamId, { page: 1, pageSize: 1 })
          return [line.sanPhamId, result.data[0]?.soLuongSau] as const
        } catch {
          return [line.sanPhamId, undefined] as const
        }
      }),
    )
    const next: Record<string, number> = {}
    for (const [id, value] of entries) if (value !== undefined) next[id] = value
    setNewStock(next)
  }

  const openDetail = async (id: string) => {
    setDetailLoading(true)
    setDetailError('')
    setDetail(null)
    setEditLines(null)
    try {
      const result = await nhapKhoService.detail(id)
      setDetail(result)
      await loadNewStock(result)
    } catch (error) {
      setDetailError(apiMessage(error, 'Không tải được chi tiết phiếu'))
    } finally {
      setDetailLoading(false)
    }
  }

  const refreshDetail = async (id: string) => {
    await openDetail(id)
    await loadList()
  }

  const runAction = async (action: 'gui' | 'huy' | 'xacNhan', id: string) => {
    setDetailLoading(true)
    try {
      await nhapKhoService[action](id)
      message.success(
        action === 'xacNhan' ? 'Đã xác nhận nhập kho' : action === 'gui' ? 'Đã gửi chờ xác nhận' : 'Đã hủy phiếu',
      )
      await refreshDetail(id)
    } catch (error) {
      setDetailError(apiMessage(error, 'Thao tác không thành công'))
    } finally {
      setDetailLoading(false)
    }
  }

  const addLine = (product: SanPhamPublicDto) => {
    setFormError('')
    setLines((current) => {
      const existing = current.find((line) => line.sanPhamId === product.id)
      if (existing) {
        return current.map((line) =>
          line.sanPhamId === product.id ? { ...line, soLuong: line.soLuong + 1 } : line,
        )
      }
      return [
        ...current,
        {
          sanPhamId: product.id,
          maSp: product.maSp,
          tenSp: product.tenSp,
          soLuong: 1,
          giaNhap: Number(product.giaBan).toFixed(2),
        },
      ]
    })
  }

  const updateLine = (sanPhamId: string, patch: Partial<DraftLine>) => {
    setLines((current) => current.map((line) => (line.sanPhamId === sanPhamId ? { ...line, ...patch } : line)))
  }

  const validateDraft = (): string => {
    if (!nhaCungCapId || nhaCungCapId <= 0) return 'Vui lòng chọn nhà cung cấp'
    if (lines.length === 0) return 'Phiếu phải có ít nhất một dòng sản phẩm'
    if (lines.some((line) => !Number.isInteger(line.soLuong) || line.soLuong <= 0)) {
      return 'Số lượng phải là số nguyên lớn hơn 0'
    }
    if (lines.some((line) => Number(line.giaNhap) < 0)) return 'Giá nhập không được âm'
    return ''
  }

  const saveDraft = async (trangThaiPhieu: 'NHAP' | 'CHO_XAC_NHAN') => {
    const invalid = validateDraft()
    if (invalid) {
      setFormError(invalid)
      return
    }
    setSaving(true)
    setFormError('')
    try {
      await nhapKhoService.create({
        nhaCungCapId: Number(nhaCungCapId),
        ngayNhap: new Date().toISOString(),
        ...(ghiChu.trim() ? { ghiChu: ghiChu.trim() } : {}),
        trangThai: trangThaiPhieu,
        chiTiet: lines.map((line) => ({
          sanPhamId: line.sanPhamId,
          soLuong: line.soLuong,
          giaNhap: Number(line.giaNhap).toFixed(2),
        })),
      })
      message.success(trangThaiPhieu === 'NHAP' ? 'Đã lưu nháp' : 'Đã gửi chờ xác nhận')
      setLines([])
      setGhiChu('')
      setNhaCungCapId(undefined)
      setProductQuery('')
      setProducts([])
      setTab('danh-sach')
      await loadList()
    } catch (error) {
      // Giữ nguyên dữ liệu đang nhập khi API trả 400/409.
      setFormError(apiMessage(error, 'Không lưu được phiếu nhập'))
    } finally {
      setSaving(false)
    }
  }

  const lineColumns: TableProps<DraftLine>['columns'] = [
    { title: 'Sản phẩm', dataIndex: 'tenSp', key: 'tenSp', ellipsis: true },
    { title: 'Mã SP', dataIndex: 'maSp', key: 'maSp', width: 110 },
    {
      title: 'Số lượng',
      dataIndex: 'soLuong',
      key: 'soLuong',
      width: 110,
      render: (value: number, record) => (
        <InputNumber
          size="small"
          min={1}
          value={value}
          onChange={(next) => updateLine(record.sanPhamId, { soLuong: Number(next ?? 0) })}
        />
      ),
    },
    {
      title: 'Giá nhập',
      dataIndex: 'giaNhap',
      key: 'giaNhap',
      width: 130,
      render: (value: string, record) => (
        <InputNumber
          size="small"
          min={0}
          step={0.01}
          value={Number(value)}
          onChange={(next) => updateLine(record.sanPhamId, { giaNhap: Number(next ?? 0).toFixed(2) })}
        />
      ),
    },
    {
      title: 'Thành tiền',
      key: 'thanhTien',
      width: 120,
      align: 'right',
      render: (_value: unknown, record) => formatMoney(lineAmount(record)),
    },
    {
      title: '',
      key: 'xoa',
      width: 50,
      render: (_value: unknown, record) => (
        <Button
          type="text"
          danger
          size="small"
          onClick={() => setLines((current) => current.filter((line) => line.sanPhamId !== record.sanPhamId))}
        >
          Xóa
        </Button>
      ),
    },
  ]

  const detailColumns: TableProps<ChiTietPhieuNhapDto>['columns'] = [
    { title: 'Sản phẩm', dataIndex: 'tenSp', key: 'tenSp', ellipsis: true },
    { title: 'SL', dataIndex: 'soLuong', key: 'soLuong', width: 60 },
    { title: 'Đơn giá', dataIndex: 'giaNhap', key: 'giaNhap', width: 110, align: 'right', render: (v: string) => formatMoney(v) },
    { title: 'Thành tiền', dataIndex: 'thanhTien', key: 'thanhTien', width: 120, align: 'right', render: (v: string) => formatMoney(v) },
    {
      title: 'Tồn mới',
      key: 'tonMoi',
      width: 90,
      align: 'right',
      render: (_v: unknown, record) =>
        newStock[record.sanPhamId] !== undefined ? <Text strong>{newStock[record.sanPhamId]}</Text> : '—',
    },
  ]

  const historyColumns: TableProps<LichSuTonKhoDto>['columns'] = [
    { title: 'Thời gian', dataIndex: 'ngayTao', key: 'ngayTao', width: 170, render: (v: string) => formatDateTime(v) },
    {
      title: 'Loại',
      dataIndex: 'loaiBienDong',
      key: 'loaiBienDong',
      width: 120,
      render: (v: string) => bienDongTonKhoLabel(v),
    },
    {
      title: 'Thay đổi',
      dataIndex: 'soLuongThayDoi',
      key: 'soLuongThayDoi',
      width: 100,
      align: 'right',
      render: (v: number) => <Text type={v >= 0 ? 'success' : 'danger'}>{v > 0 ? `+${v}` : v}</Text>,
    },
    { title: 'Trước', dataIndex: 'soLuongTruoc', key: 'soLuongTruoc', width: 80, align: 'right' },
    {
      title: 'Sau',
      dataIndex: 'soLuongSau',
      key: 'soLuongSau',
      width: 80,
      align: 'right',
      render: (v: number) => <Text strong>{v}</Text>,
    },
    { title: 'Ghi chú', dataIndex: 'ghiChu', key: 'ghiChu', ellipsis: true, render: (v: string | null) => v ?? '—' },
  ]

  const ddtColumns: TableProps<DonDatTruocDto>['columns'] = [
    { title: 'Mã đặt trước', dataIndex: 'maDdt', key: 'maDdt', width: 190 },
    {
      title: 'Sản phẩm',
      dataIndex: 'tenSp',
      key: 'tenSp',
      ellipsis: true,
      render: (name: string, row) => (
        <div className="min-w-0">
          <div className="truncate font-medium">{name}</div>
          <Text type="secondary" className="!text-xs">
            {row.maSp}
          </Text>
        </div>
      ),
    },
    { title: 'SL', dataIndex: 'soLuong', key: 'soLuong', width: 60, align: 'right' },
    { title: 'Người nhận', dataIndex: 'tenNguoiNhan', key: 'tenNguoiNhan', width: 120 },
    { title: 'SĐT', dataIndex: 'sdtNguoiNhan', key: 'sdtNguoiNhan', width: 120 },
    { title: 'Địa chỉ', dataIndex: 'diaChi', key: 'diaChi', ellipsis: true, width: 180 },
    {
      title: 'Ngày tạo',
      dataIndex: 'ngayTao',
      key: 'ngayTao',
      width: 170,
      render: (value: string) => formatDateTime(value),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'trangThai',
      key: 'trangThai',
      width: 180,
      render: (value: TrangThaiDatTruoc) => <Tag color={trangThaiColor(value)}>{trangThaiLabel(value)}</Tag>,
    },
    {
      title: 'Thao tác',
      key: 'action',
      width: 150,
      fixed: 'right',
      render: (_value, row) =>
        row.trangThai === 'CHO_HANG' ? (
          <Button size="small" type="primary" onClick={() => handleDdtCoHang(row)}>
            Đánh dấu đã có hàng
          </Button>
        ) : null,
    },
  ]

  const openDieuChinh = () => {
    dieuChinhForm.resetFields()
    setDieuChinhProduct(null)
    setDieuChinhQuery('')
    setDieuChinhOptions([])
    setDieuChinhError('')
    setDieuChinhOpen(true)
  }

  const closeDieuChinh = () => {
    setDieuChinhOpen(false)
    setDieuChinhProduct(null)
    setDieuChinhQuery('')
    setDieuChinhOptions([])
    setDieuChinhError('')
    dieuChinhForm.resetFields()
  }

  const loadTonKho = async (sanPhamId: string) => {
    setDieuChinhError('')
    setDieuChinhProduct(null)
    try {
      const stock = await nhapKhoService.tonKhoSanPham(sanPhamId)
      setDieuChinhProduct(stock)
      dieuChinhForm.setFieldsValue({ soLuongMoi: stock.soLuongTon })
    } catch (error) {
      setDieuChinhError(apiMessage(error, 'Không tải được tồn kho của sản phẩm'))
    }
  }

  const submitDieuChinh = (values: DieuChinhFormValues) => {
    if (!dieuChinhProduct || dieuChinhProduct.sanPhamId !== values.sanPhamId) {
      setDieuChinhError('Vui lòng chọn lại sản phẩm để tải tồn hiện tại.')
      return
    }
    const chenhLech = values.soLuongMoi - dieuChinhProduct.soLuongTon
    modal.confirm({
      title: 'Xác nhận điều chỉnh tồn kho?',
      content: (
        <div className="space-y-1">
          <div>
            {dieuChinhProduct.maSp} — {dieuChinhProduct.tenSp}
          </div>
          <div>
            Tồn hiện tại: {dieuChinhProduct.soLuongTon} → tồn mới: {values.soLuongMoi} (chênh lệch:{' '}
            {chenhLech > 0 ? `+${chenhLech}` : chenhLech})
          </div>
          <div>Lý do: {values.lyDo.trim()}</div>
        </div>
      ),
      okText: 'Xác nhận điều chỉnh',
      cancelText: 'Hủy',
      onOk: async () => {
        setDieuChinhSaving(true)
        setDieuChinhError('')
        try {
          const result = await nhapKhoService.dieuChinhTonKho({
            sanPhamId: values.sanPhamId,
            soLuongMoi: values.soLuongMoi,
            lyDo: values.lyDo.trim(),
          })
          message.success(
            result.daThayDoi
              ? `Đã điều chỉnh tồn: ${result.soLuongTruoc} → ${result.soLuongSau}`
              : 'Tồn không thay đổi, không ghi biến động mới',
          )
          setDieuChinhOpen(false)
          dieuChinhForm.resetFields()
          setDieuChinhProduct(null)
          setDieuChinhQuery('')
          setDieuChinhOptions([])
          if (historyProduct?.id === result.sanPhamId) {
            void loadHistory(result.sanPhamId, historyPagination.page, historyPagination.pageSize)
          }
        } catch (error) {
          // Giữ nguyên form để người dùng sửa khi API trả 400/404.
          setDieuChinhError(apiMessage(error, 'Không điều chỉnh được tồn kho'))
        } finally {
          setDieuChinhSaving(false)
        }
      },
    })
  }

  const dieuChinhChenhLech =
    dieuChinhProduct && typeof watchedSoLuongMoi === 'number'
      ? watchedSoLuongMoi - dieuChinhProduct.soLuongTon
      : null

  const loadHistory = async (productId: string, page = 1, pageSize = 10) => {
    setHistoryLoading(true)
    setHistoryError('')
    try {
      const result = await nhapKhoService.lichSuTonKho(productId, { page, pageSize })
      setHistoryRows(result.data)
      setHistoryPagination({ page, pageSize, total: result.pagination.total })
    } catch (error) {
      setHistoryError(apiMessage(error, 'Không tải được lịch sử tồn kho'))
    } finally {
      setHistoryLoading(false)
    }
  }

  const listColumns: TableProps<PhieuNhapDto>['columns'] = [
    { title: 'Mã phiếu', dataIndex: 'maPn', key: 'maPn', width: 180 },
    { title: 'Nhà cung cấp', key: 'ncc', ellipsis: true, render: (_v, r) => r.nhaCungCap.tenNhaCungCap },
    {
      title: 'Trạng thái',
      dataIndex: 'trangThai',
      key: 'trangThai',
      width: 130,
      render: (v: string) => <Tag color={statusColor[v] ?? 'default'}>{phieuNhapStatusLabel(v)}</Tag>,
    },
    { title: 'Tổng tiền', dataIndex: 'tongTien', key: 'tongTien', width: 130, align: 'right', render: (v: string) => formatMoney(v) },
    { title: 'Ngày nhập', dataIndex: 'ngayNhap', key: 'ngayNhap', width: 170, render: (v: string) => formatDateTime(v) },
    {
      title: '',
      key: 'xem',
      width: 100,
      render: (_v, record) => (
        <Button type="link" size="small" onClick={() => void openDetail(record.id)}>
          Xem chi tiết
        </Button>
      ),
    },
  ]

  const totalDraft = lines.reduce((sum, line) => sum + Number(lineAmount(line)), 0)
  const editable = detail?.trangThai === 'NHAP' || detail?.trangThai === 'CHO_XAC_NHAN'

  const saveEdits = async () => {
    if (!detail || !editLines) return
    setDetailLoading(true)
    setDetailError('')
    try {
      for (const line of editLines) {
        await nhapKhoService.upsertChiTiet(detail.id, {
          sanPhamId: line.sanPhamId,
          soLuong: line.soLuong,
          giaNhap: Number(line.giaNhap).toFixed(2),
        })
      }
      message.success('Đã cập nhật dòng phiếu')
      await refreshDetail(detail.id)
    } catch (error) {
      setDetailError(apiMessage(error, 'Không cập nhật được dòng phiếu'))
    } finally {
      setDetailLoading(false)
    }
  }

  return (
    <div className="space-y-5">
      <Card className="!border-line">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Title level={2} className="!mb-1 !text-primary">Quản lý kho</Title>
            <Text type="secondary">Lập phiếu nhập, xác nhận tồn kho và xem lịch sử biến động.</Text>
          </div>
          <Button type="primary" onClick={openDieuChinh}>
            Điều chỉnh tồn kho
          </Button>
        </div>
      </Card>

      <Tabs
        activeKey={tab}
        onChange={setTab}
        items={[
          {
            key: 'danh-sach',
            label: 'Danh sách phiếu',
            children: (
              <Card className="!border-line">
                <div className="mb-3 flex flex-wrap items-center gap-3">
                  <Select
                    allowClear
                    placeholder="Tất cả trạng thái"
                    value={trangThai}
                    onChange={(value) => setTrangThai(value)}
                    options={TRANG_THAI_PHIEU.map((item) => ({ value: item.value, label: item.label }))}
                    className="!w-52"
                  />
                  <Button onClick={() => void loadList()}>Tải lại</Button>
                </div>
                {listError && <Alert type="error" showIcon message={listError} className="!mb-3" />}
                <Table<PhieuNhapDto>
                  rowKey="id"
                  size="small"
                  loading={listLoading}
                  dataSource={rows}
                  columns={listColumns}
                  scroll={{ x: 900 }}
                  pagination={{
                    current: listPagination.page,
                    pageSize: listPagination.pageSize,
                    total: listPagination.total,
                    showSizeChanger: true,
                    pageSizeOptions: [10, 20, 60],
                    onChange: (page, pageSize) => void loadList(page, pageSize),
                  }}
                  locale={{ emptyText: 'Chưa có phiếu nhập nào.' }}
                />
              </Card>
            ),
          },
          {
            key: 'tao-phieu',
            label: 'Tạo phiếu nhập',
            children: (
              <Card className="!border-line">
                {formError && (
                  <Alert type="error" showIcon closable message={formError} className="!mb-4" onClose={() => setFormError('')} />
                )}
                <div className="mb-3 flex flex-wrap items-center gap-3">
                  <Select
                    allowClear
                    showSearch
                    optionFilterProp="label"
                    loading={supplierLoading}
                    placeholder="Chọn nhà cung cấp"
                    value={nhaCungCapId}
                    onChange={setNhaCungCapId}
                    options={suppliers.map((item) => ({ value: item.id, label: `${item.maNcc} — ${item.tenNhaCungCap}` }))}
                    notFoundContent={supplierLoading ? 'Đang tải…' : 'Chưa có nhà cung cấp'}
                    className="!w-72"
                  />
                  <Input
                    value={ghiChu}
                    onChange={(event) => setGhiChu(event.target.value)}
                    placeholder="Ghi chú (tùy chọn)"
                    className="!w-64"
                  />
                </div>

                <Input
                  allowClear
                  placeholder="Tìm sản phẩm theo tên, mã hoặc ISBN"
                  value={productQuery}
                  onChange={(event) => setProductQuery(event.target.value)}
                  prefix={<Text type="secondary">🔍</Text>}
                  className="!mb-2"
                />
                {searching && <Spin size="small" />}
                {products.length > 0 && (
                  <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {products.map((product) => (
                      <Button key={product.id} size="small" onClick={() => addLine(product)} className="!text-left">
                        {product.tenSp} · {product.maSp} · {formatMoney(product.giaBan)}
                      </Button>
                    ))}
                  </div>
                )}

                <Table<DraftLine>
                  rowKey="sanPhamId"
                  size="small"
                  dataSource={lines}
                  columns={lineColumns}
                  pagination={false}
                  scroll={{ x: 700 }}
                  locale={{ emptyText: 'Chưa có dòng. Tìm sản phẩm ở trên để thêm.' }}
                />

                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <Text>
                    Tổng tiền: <strong className="text-primary">{formatMoney(totalDraft.toFixed(2))}</strong>
                  </Text>
                  <div className="flex gap-2">
                    <Button disabled={saving || lines.length === 0} onClick={() => void saveDraft('NHAP')}>
                      Lưu nháp
                    </Button>
                    <Button
                      type="primary"
                      loading={saving}
                      disabled={lines.length === 0}
                      onClick={() => void saveDraft('CHO_XAC_NHAN')}
                    >
                      Gửi chờ xác nhận
                    </Button>
                  </div>
                </div>
              </Card>
            ),
          },
          {
            key: 'lich-su',
            label: 'Lịch sử tồn kho',
            children: (
              <Card className="!border-line">
                <Input
                  allowClear
                  placeholder="Tìm sản phẩm để xem lịch sử tồn kho"
                  value={historyQuery}
                  onChange={(event) => setHistoryQuery(event.target.value)}
                  className="!mb-3"
                />
                {historyProducts.length > 0 && (
                  <div className="mb-3 flex flex-wrap gap-2">
                    {historyProducts.map((product) => (
                      <Button
                        key={product.id}
                        size="small"
                        type={historyProduct?.id === product.id ? 'primary' : 'default'}
                        onClick={() => {
                          setHistoryProduct(product)
                          void loadHistory(product.id)
                        }}
                      >
                        {product.tenSp}
                      </Button>
                    ))}
                  </div>
                )}
                {historyProduct && (
                  <div className="mb-2">
                    <Text strong>{historyProduct.tenSp}</Text> <Text type="secondary">({historyProduct.maSp})</Text>
                  </div>
                )}
                {historyError && <Alert type="error" showIcon message={historyError} className="!mb-3" />}
                <Table<LichSuTonKhoDto>
                  rowKey="id"
                  size="small"
                  loading={historyLoading}
                  dataSource={historyRows}
                  columns={historyColumns}
                  scroll={{ x: 800 }}
                  pagination={{
                    current: historyPagination.page,
                    pageSize: historyPagination.pageSize,
                    total: historyPagination.total,
                    showSizeChanger: true,
                    pageSizeOptions: [10, 20, 60],
                    onChange: (page, pageSize) => {
                      if (historyProduct) void loadHistory(historyProduct.id, page, pageSize)
                    },
                  }}
                  locale={{ emptyText: 'Chọn một sản phẩm để xem lịch sử.' }}
                />
              </Card>
            ),
          },
          {
            key: 'dieu-chinh',
            label: 'Điều chỉnh tồn kho',
            children: (
              <Card className="!border-line">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <Text strong className="!text-primary">Điều chỉnh số lượng tồn thực tế</Text>
                    <div>
                      <Text type="secondary">
                        Chọn sản phẩm, nhập tồn sau điều chỉnh và lý do. Mọi thay đổi được ghi vào sổ tồn kho.
                      </Text>
                    </div>
                  </div>
                  <Button type="primary" onClick={openDieuChinh}>
                    Điều chỉnh tồn kho
                  </Button>
                </div>
              </Card>
            ),
          },
          {
            key: 'dat-truoc',
            label: 'Đơn đặt trước',
            children: (
              <Card className="!border-line">
                <Select
                  allowClear
                  placeholder="Lọc trạng thái"
                  options={TRANG_THAI_DAT_TRUOC.map(({ value, label }) => ({ value, label }))}
                  value={ddtTrangThai}
                  onChange={(value) => {
                    setDdtTrangThai(value)
                    setDdtPagination((current) => ({ ...current, page: 1 }))
                  }}
                  className="!mb-3 !w-56"
                />
                {ddtError && (
                  <Alert
                    type="error"
                    showIcon
                    message={ddtError}
                    action={<Button size="small" onClick={() => void loadDdt()}>Thử lại</Button>}
                    className="!mb-3"
                  />
                )}
                <Table
                  rowKey="id"
                  columns={ddtColumns}
                  dataSource={ddtRows}
                  loading={ddtLoading}
                  pagination={false}
                  scroll={{ x: 1240 }}
                  locale={{ emptyText: 'Chưa có đơn đặt trước nào.' }}
                />
                {ddtPagination.total > 0 && (
                  <div className="mt-4 flex justify-end">
                    <Pagination
                      current={ddtPagination.page}
                      pageSize={ddtPagination.pageSize}
                      total={ddtPagination.total}
                      showSizeChanger
                      pageSizeOptions={[10, 20, 60]}
                      showTotal={(count) => `Tổng ${count} đơn`}
                      onChange={(page, pageSize) => void loadDdt(page, pageSize)}
                    />
                  </div>
                )}
              </Card>
            ),
          },
        ]}
      />

      <Modal
        open={Boolean(detail || detailLoading || detailError)}
        onCancel={() => setDetail(null)}
        footer={null}
        width={860}
        title={detail ? `Chi tiết phiếu ${detail.maPn}` : 'Chi tiết phiếu'}
      >
        {detailLoading && <div className="grid place-items-center py-10"><Spin size="large" /></div>}
        {detailError && <Alert type="error" showIcon message={detailError} />}
        {detail && (
          <div className="space-y-4">
            <Descriptions column={2} size="small" bordered>
              <Descriptions.Item label="Mã phiếu">{detail.maPn}</Descriptions.Item>
              <Descriptions.Item label="Trạng thái">{phieuNhapStatusLabel(detail.trangThai)}</Descriptions.Item>
              <Descriptions.Item label="Nhà cung cấp">{detail.nhaCungCap.tenNhaCungCap}</Descriptions.Item>
              <Descriptions.Item label="Ngày nhập">{formatDateTime(detail.ngayNhap)}</Descriptions.Item>
              <Descriptions.Item label="Người lập">{detail.nguoiLap?.hoTen ?? '—'}</Descriptions.Item>
              <Descriptions.Item label="Tổng tiền">{formatMoney(detail.tongTien)}</Descriptions.Item>
              <Descriptions.Item label="Ghi chú" span={2}>{detail.ghiChu ?? '—'}</Descriptions.Item>
            </Descriptions>

            <Table<ChiTietPhieuNhapDto>
              rowKey="sanPhamId"
              size="small"
              dataSource={detail.chiTiet}
              columns={detailColumns}
              pagination={false}
              scroll={{ x: 600 }}
            />

            {editable && (
              <div className="flex flex-wrap gap-2">
                {detail.trangThai === 'NHAP' && (
                  <Button onClick={() => void runAction('gui', detail.id)} disabled={detailLoading}>
                    Gửi chờ xác nhận
                  </Button>
                )}
                {detail.trangThai === 'CHO_XAC_NHAN' && (
                  <Button type="primary" onClick={() => void runAction('xacNhan', detail.id)} disabled={detailLoading}>
                    Xác nhận nhập kho
                  </Button>
                )}
                <Button onClick={() => setEditLines(editLines ? null : detail.chiTiet.map((line) => ({
                  sanPhamId: line.sanPhamId,
                  maSp: line.maSp,
                  tenSp: line.tenSp,
                  soLuong: line.soLuong,
                  giaNhap: line.giaNhap,
                })))}>
                  {editLines ? 'Đóng sửa' : 'Sửa dòng'}
                </Button>
                <Button danger onClick={() => void runAction('huy', detail.id)} disabled={detailLoading}>
                  Hủy phiếu
                </Button>
              </div>
            )}

            {editLines && editable && (
              <div className="space-y-2 rounded-lg border border-line p-3">
                {editLines.map((line) => (
                  <div key={line.sanPhamId} className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="min-w-40 flex-1">{line.tenSp}</span>
                    <InputNumber
                      size="small"
                      min={1}
                      value={line.soLuong}
                      onChange={(value) => setEditLines((current) => current?.map((item) =>
                        item.sanPhamId === line.sanPhamId ? { ...item, soLuong: Number(value ?? 0) } : item,
                      ) ?? null)}
                    />
                    <InputNumber
                      size="small"
                      min={0}
                      step={0.01}
                      value={Number(line.giaNhap)}
                      onChange={(value) => setEditLines((current) => current?.map((item) =>
                        item.sanPhamId === line.sanPhamId ? { ...item, giaNhap: Number(value ?? 0).toFixed(2) } : item,
                      ) ?? null)}
                    />
                    <Text>{formatMoney(lineAmount(line))}</Text>
                    <Button
                      type="text"
                      danger
                      size="small"
                      onClick={async () => {
                        if (!detail) return
                        try {
                          await nhapKhoService.xoaChiTiet(detail.id, line.sanPhamId)
                          await refreshDetail(detail.id)
                        } catch (error) {
                          setDetailError(apiMessage(error, 'Không xóa được dòng'))
                        }
                      }}
                    >
                      Xóa
                    </Button>
                  </div>
                ))}
                <Button type="primary" size="small" onClick={() => void saveEdits()} disabled={detailLoading}>
                  Lưu thay đổi
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={dieuChinhOpen}
        title="Điều chỉnh tồn kho"
        okText="Tiếp tục"
        cancelText="Hủy"
        confirmLoading={dieuChinhSaving}
        onOk={() => dieuChinhForm.submit()}
        onCancel={closeDieuChinh}
        width={560}
      >
        {dieuChinhError && (
          <Alert type="error" showIcon closable message={dieuChinhError} className="!mb-4" onClose={() => setDieuChinhError('')} />
        )}
        <Form form={dieuChinhForm} layout="vertical" onFinish={submitDieuChinh}>
          <Form.Item
            name="sanPhamId"
            label="Sản phẩm"
            rules={[{ required: true, message: 'Vui lòng chọn sản phẩm' }]}
          >
            <Select
              showSearch
              filterOption={false}
              loading={dieuChinhSearching}
              placeholder="Tìm theo mã hoặc tên sản phẩm"
              onSearch={setDieuChinhQuery}
              onChange={(value: string) => void loadTonKho(value)}
              options={dieuChinhOptions.map((product) => ({
                value: product.id,
                label: `${product.maSp} — ${product.tenSp}`,
              }))}
              notFoundContent={
                dieuChinhSearching
                  ? 'Đang tải…'
                  : dieuChinhQuery.trim()
                    ? 'Không tìm thấy sản phẩm'
                    : 'Nhập mã hoặc tên để tìm'
              }
            />
          </Form.Item>
          {dieuChinhProduct && (
            <div className="mb-4 text-sm">
              <Text type="secondary">
                {dieuChinhProduct.maSp} — {dieuChinhProduct.tenSp} · {dieuChinhProduct.danhMuc.tenDanhMuc}
              </Text>
            </div>
          )}
          <Form.Item label="Số lượng tồn hiện tại">
            <InputNumber value={dieuChinhProduct?.soLuongTon ?? 0} disabled className="!w-full" />
          </Form.Item>
          <Form.Item
            name="soLuongMoi"
            label="Số lượng tồn sau điều chỉnh"
            rules={[
              { required: true, message: 'Vui lòng nhập tồn sau điều chỉnh' },
              { type: 'integer', min: 0, message: 'Số lượng phải là số nguyên không âm' },
            ]}
          >
            <InputNumber min={0} precision={0} className="!w-full" placeholder="Ví dụ: 0" />
          </Form.Item>
          <Form.Item
            name="lyDo"
            label="Lý do điều chỉnh"
            rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập lý do điều chỉnh' }]}
          >
            <Input.TextArea rows={3} maxLength={500} placeholder="Ví dụ: Điều chỉnh tồn để kiểm tra UC13" />
          </Form.Item>
          {dieuChinhChenhLech !== null && (
            <div className="rounded-lg border border-line bg-slate-50 p-3 text-sm">
              <Text type="secondary">Chênh lệch dự kiến: </Text>
              <Text strong className="!text-primary">
                {dieuChinhChenhLech > 0 ? `+${dieuChinhChenhLech}` : dieuChinhChenhLech}
              </Text>
            </div>
          )}
        </Form>
      </Modal>
    </div>
  )
}
