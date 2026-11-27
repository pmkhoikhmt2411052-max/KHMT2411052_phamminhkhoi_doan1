import { App, Button, Card, Input, Modal, Select, Table, Tag, Typography, type TableProps } from 'antd'
import { useEffect, useState } from 'react'
import { Icon } from '../components/Icon'
import { InvoicePanel } from '../components/InvoicePanel'
import { ApiError } from '../services/api'
import { posService, type DonHangRow, type HoaDonDto } from '../services/pos.service'
import { ORDER_STATUS_OPTIONS, orderStatusLabel } from '../utils/labels'
import { formatDateTime, formatMoney, toVietnamDayBoundary } from '../utils/money'

const { Title, Text } = Typography

const statusColor: Record<string, string> = {
  CHO_THANH_TOAN: 'processing',
  DA_THANH_TOAN: 'success',
  CHO_HOAN_TIEN: 'warning',
  DA_HOAN_TIEN: 'default',
  DA_HUY: 'error',
}

interface AppliedFilters {
  trangThai?: string
  tuNgay?: string
  denNgay?: string
}

/** UC05 — danh sách đơn POS: tìm mã, lọc trạng thái/ngày, phân trang, xem hóa đơn. */
export function OrdersPage() {
  const { message } = App.useApp()
  const [keyword, setKeyword] = useState('')
  const [maDh, setMaDh] = useState('')
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState<DonHangRow[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [invoice, setInvoice] = useState<HoaDonDto | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  // Bộ lọc nháp -> áp dụng; ngày lưu dạng YYYY-MM-DD từ input type="date".
  const [statusDraft, setStatusDraft] = useState<string | undefined>()
  const [fromDraft, setFromDraft] = useState('')
  const [toDraft, setToDraft] = useState('')
  const [filters, setFilters] = useState<AppliedFilters>({})

  useEffect(() => {
    setLoading(true)
    void posService
      .danhSachDonHang({
        page,
        pageSize: 10,
        maDh: maDh.trim() || undefined,
        ...(filters.trangThai ? { trangThai: filters.trangThai } : {}),
        ...(filters.tuNgay ? { tuNgay: filters.tuNgay } : {}),
        ...(filters.denNgay ? { denNgay: filters.denNgay } : {}),
      })
      .then((result) => {
        setRows(result.data)
        setTotal(result.pagination.total)
      })
      .catch((error: unknown) => {
        message.error(error instanceof ApiError ? error.message : 'Không tải được danh sách hóa đơn')
      })
      .finally(() => setLoading(false))
  }, [page, maDh, filters, message])

  const openDetail = async (id: string) => {
    setDetailLoading(true)
    try {
      setInvoice(await posService.xemHoaDon(id))
    } catch (error) {
      message.error(error instanceof ApiError ? error.message : 'Không tải được hóa đơn')
    } finally {
      setDetailLoading(false)
    }
  }

  const applyFilters = () => {
    setFilters({
      trangThai: statusDraft,
      tuNgay: fromDraft ? toVietnamDayBoundary(fromDraft) : undefined,
      denNgay: toDraft ? toVietnamDayBoundary(toDraft, true) : undefined,
    })
    setPage(1)
  }

  const clearFilters = () => {
    setStatusDraft(undefined)
    setFromDraft('')
    setToDraft('')
    setFilters({})
    setMaDh('')
    setKeyword('')
    setPage(1)
  }

  const hasActiveFilter = Boolean(maDh || filters.trangThai || filters.tuNgay || filters.denNgay)

  const columns: TableProps<DonHangRow>['columns'] = [
    { title: 'Mã đơn', dataIndex: 'maDh', key: 'maDh', width: 180 },
    {
      title: 'Ngày tạo',
      dataIndex: 'ngayTao',
      key: 'ngayTao',
      width: 170,
      render: (value: string) => formatDateTime(value),
    },
    {
      title: 'Khách hàng',
      key: 'khachHang',
      ellipsis: true,
      render: (_value: unknown, record) => record.khachHang?.hoTen ?? 'Khách lẻ',
    },
    {
      title: 'Nhân viên',
      key: 'nhanVien',
      width: 160,
      ellipsis: true,
      render: (_value: unknown, record) =>
        record.nhanVien ? (
          <div className="flex flex-col leading-tight">
            <span className="text-ink">{record.nhanVien.hoTen}</span>
            <span className="text-xs text-muted">{record.nhanVien.maNv}</span>
          </div>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    { title: 'Số dòng', dataIndex: 'soDong', key: 'soDong', width: 90, align: 'center' },
    {
      title: 'Tổng tiền',
      dataIndex: 'tongTien',
      key: 'tongTien',
      width: 130,
      align: 'right',
      render: (value: string) => formatMoney(value),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'trangThai',
      key: 'trangThai',
      width: 140,
      render: (value: string) => (
        <Tag color={statusColor[value] ?? 'default'}>{orderStatusLabel(value)}</Tag>
      ),
    },
    {
      title: '',
      key: 'xem',
      width: 70,
      render: (_value: unknown, record) => (
        <Button type="link" size="small" onClick={() => void openDetail(record.id)}>
          Xem
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <div>
        <Title level={3} className="!mb-0 !text-primary">Danh sách hóa đơn POS</Title>
        <Text type="secondary">Xem lại và in hóa đơn đã thanh toán</Text>
      </div>

      <Card size="small" className="!border-line">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <Input.Search
            allowClear
            className="w-full lg:max-w-sm"
            placeholder="Tìm theo mã đơn (DH-...)"
            prefix={<Icon name="search" className="text-muted" />}
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            onSearch={(value) => {
              setMaDh(value.trim())
              setPage(1)
            }}
            enterButton="Tìm"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Select
              allowClear
              placeholder="Trạng thái"
              value={statusDraft}
              onChange={(value) => {
                setStatusDraft(value)
                setPage(1)
              }}
              options={ORDER_STATUS_OPTIONS}
              className="!w-40"
            />
            <Input
              type="date"
              aria-label="Từ ngày"
              value={fromDraft}
              onChange={(event) => {
                setFromDraft(event.target.value)
                setPage(1)
              }}
              className="!w-40"
            />
            <Input
              type="date"
              aria-label="Đến ngày"
              value={toDraft}
              onChange={(event) => {
                setToDraft(event.target.value)
                setPage(1)
              }}
              className="!w-40"
            />
            <Button type="primary" onClick={applyFilters}>
              Áp dụng bộ lọc
            </Button>
            <Button onClick={clearFilters} disabled={!hasActiveFilter && !statusDraft && !fromDraft && !toDraft}>
              Xóa bộ lọc
            </Button>
          </div>
        </div>

        {hasActiveFilter && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Text type="secondary" className="!text-xs">Đang lọc:</Text>
            {maDh && (
              <Tag closable onClose={() => { setMaDh(''); setKeyword(''); setPage(1) }}>
                Mã đơn: {maDh}
              </Tag>
            )}
            {filters.trangThai && (
              <Tag color="blue" closable onClose={() => { setStatusDraft(undefined); setFilters((f) => ({ ...f, trangThai: undefined })); setPage(1) }}>
                Trạng thái: {orderStatusLabel(filters.trangThai)}
              </Tag>
            )}
            {filters.tuNgay && (
              <Tag closable onClose={() => { setFromDraft(''); setFilters((f) => ({ ...f, tuNgay: undefined })); setPage(1) }}>
                Từ: {filters.tuNgay.slice(0, 10)}
              </Tag>
            )}
            {filters.denNgay && (
              <Tag closable onClose={() => { setToDraft(''); setFilters((f) => ({ ...f, denNgay: undefined })); setPage(1) }}>
                Đến: {filters.denNgay.slice(0, 10)}
              </Tag>
            )}
          </div>
        )}

        <Table<DonHangRow>
          className="mt-3"
          rowKey="id"
          size="small"
          loading={loading || detailLoading}
          dataSource={rows}
          columns={columns}
          pagination={{
            current: page,
            pageSize: 10,
            total,
            size: 'small',
            onChange: (next) => setPage(next),
          }}
          scroll={{ x: 1000 }}
          locale={{ emptyText: 'Không có đơn hàng phù hợp.' }}
        />
      </Card>

      {invoice && (
        <Modal open onCancel={() => setInvoice(null)} footer={null} width={780} title={`Hóa đơn ${invoice.maDh}`}>
          <InvoicePanel hoaDon={invoice} />
        </Modal>
      )}
    </div>
  )
}
