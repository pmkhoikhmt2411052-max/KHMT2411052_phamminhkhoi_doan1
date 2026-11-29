import { Alert, Button, Card, Col, Empty, Input, Row, Select, Spin, Statistic, Table, Tag, Typography, type TableProps } from 'antd'
import { useEffect, useState } from 'react'
import { ApiError } from '../services/api'
import { baoCaoService, type BaoCaoDoanhThuResponse, type KenhBaoCao, type NhomTheo } from '../services/bao-cao.service'
import { catalogService, type DanhMucNode } from '../services/catalog.service'
import { formatMoney, toVietnamDayBoundary } from '../utils/money'

const { Text } = Typography

const KENH_OPTIONS: Array<{ value: KenhBaoCao; label: string }> = [
  { value: 'ALL', label: 'Tất cả kênh' },
  { value: 'POS', label: 'Tại quầy (POS)' },
  { value: 'ONLINE', label: 'Trực tuyến' },
]

const NHOM_OPTIONS: Array<{ value: NhomTheo; label: string }> = [
  { value: 'DAY', label: 'Theo ngày' },
  { value: 'WEEK', label: 'Theo tuần' },
  { value: 'MONTH', label: 'Theo tháng' },
]

function vnDateInput(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

function flattenCategories(nodes: DanhMucNode[]): DanhMucNode[] {
  return nodes.flatMap((node) => [node, ...flattenCategories(node.con)])
}

/** UC17 — báo cáo doanh thu theo thời gian, kênh bán và nhóm hàng. */
export function AdminBaoCao() {
  const today = vnDateInput(new Date())
  const monthStart = vnDateInput(new Date(Date.now() - 29 * 86_400_000))

  const [fromDraft, setFromDraft] = useState(monthStart)
  const [toDraft, setToDraft] = useState(today)
  const [kenh, setKenh] = useState<KenhBaoCao>('ALL')
  const [danhMucId, setDanhMucId] = useState<number | undefined>()
  const [nhomTheo, setNhomTheo] = useState<NhomTheo>('DAY')
  const [categories, setCategories] = useState<DanhMucNode[]>([])
  const [report, setReport] = useState<BaoCaoDoanhThuResponse | null>(null)
  const [filters, setFilters] = useState<{ tuNgay: string; denNgay: string; kenhBan: KenhBaoCao; danhMucId?: number; nhomTheo: NhomTheo }>({
    tuNgay: toVietnamDayBoundary(monthStart),
    denNgay: toVietnamDayBoundary(today, true),
    kenhBan: 'ALL',
    nhomTheo: 'DAY',
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    catalogService
      .danhMuc()
      .then(setCategories)
      .catch(() => setCategories([]))
  }, [])

  const load = async () => {
    if (fromDraft > toDraft) {
      setError('Từ ngày phải nhỏ hơn hoặc bằng đến ngày')
      return
    }
    setLoading(true)
    setError('')
    const applied = {
      tuNgay: toVietnamDayBoundary(fromDraft),
      denNgay: toVietnamDayBoundary(toDraft, true),
      kenhBan: kenh,
      ...(danhMucId ? { danhMucId } : {}),
      nhomTheo,
    }
    try {
      const result = await baoCaoService.doanhThu(applied)
      setFilters(applied)
      setReport(result)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Không tải được báo cáo doanh thu')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const categoryColumns: TableProps<BaoCaoDoanhThuResponse['categories'][number]>['columns'] = [
    { title: 'Danh mục', dataIndex: 'tenDanhMuc', key: 'tenDanhMuc', ellipsis: true },
    { title: 'Số SP', dataIndex: 'soSanPham', key: 'soSanPham', width: 90, align: 'center' },
    { title: 'SL bán', dataIndex: 'soLuongBan', key: 'soLuongBan', width: 90, align: 'center' },
    {
      title: 'Doanh thu',
      dataIndex: 'doanhThu',
      key: 'doanhThu',
      width: 150,
      align: 'right',
      render: (value: string) => <Text strong>{formatMoney(value)}</Text>,
    },
    {
      title: 'Tỷ trọng',
      dataIndex: 'tyTrong',
      key: 'tyTrong',
      width: 150,
      render: (value: string) => (
        <div className="flex items-center gap-2">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface">
            <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, Number(value))}%` }} />
          </div>
          <span className="w-14 text-right text-xs text-muted">{value}%</span>
        </div>
      ),
    },
  ]

  const maxTimeRevenue = Math.max(1, ...(report?.timeSeries ?? []).map((row) => Number(row.tongDoanhThu)))

  return (
    <div className="space-y-5">
      <Card className="!border-line">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <Text type="secondary" className="!text-xs">Từ ngày</Text>
            <Input type="date" value={fromDraft} onChange={(e) => setFromDraft(e.target.value)} className="!w-44" />
          </div>
          <div>
            <Text type="secondary" className="!text-xs">Đến ngày</Text>
            <Input type="date" value={toDraft} onChange={(e) => setToDraft(e.target.value)} className="!w-44" />
          </div>
          <div>
            <Text type="secondary" className="!text-xs">Kênh bán</Text>
            <Select value={kenh} onChange={setKenh} options={KENH_OPTIONS} className="!w-44" />
          </div>
          <div>
            <Text type="secondary" className="!text-xs">Nhóm hàng</Text>
            <Select
              allowClear
              placeholder="Tất cả danh mục"
              value={danhMucId}
              onChange={setDanhMucId}
              options={flattenCategories(categories).map((item) => ({ value: item.id, label: item.tenDanhMuc }))}
              className="!w-52"
            />
          </div>
          <div>
            <Text type="secondary" className="!text-xs">Nhóm thời gian</Text>
            <Select value={nhomTheo} onChange={setNhomTheo} options={NHOM_OPTIONS} className="!w-40" />
          </div>
          <Button type="primary" onClick={() => void load()} loading={loading}>Xem báo cáo</Button>
          <Button
            onClick={() => {
              setFromDraft(monthStart)
              setToDraft(today)
              setKenh('ALL')
              setDanhMucId(undefined)
              setNhomTheo('DAY')
              setError('')
            }}
          >
            Xóa bộ lọc
          </Button>
        </div>
        {error && <Alert type="error" showIcon message={error} className="!mt-3" />}
        <Text type="secondary" className="!mt-3 !block !text-xs">
          Doanh thu tính từ tổng tiền đơn đã thanh toán (đã trừ giảm giá), không tính đơn hủy/hoàn tiền. Khoảng tối đa 366 ngày.
        </Text>
      </Card>

      {loading && !report ? (
        <div className="grid place-items-center py-16"><Spin size="large" /></div>
      ) : report ? (
        <>
          <Row gutter={[16, 16]}>
            <Col xs={24} sm={12} lg={6}>
              <Card className="!border-line">
                <Statistic
                  title="Tổng doanh thu"
                  value={formatMoney(report.summary.tongDoanhThu)}
                  valueStyle={{ color: '#183BFF', fontWeight: 700 }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card className="!border-line">
                <Statistic title="Tổng số đơn" value={report.summary.tongSoDonHang} valueStyle={{ color: '#171923', fontWeight: 700 }} />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card className="!border-line">
                <Statistic title="Doanh thu POS" value={formatMoney(report.summary.doanhThuPos)} valueStyle={{ color: '#171923', fontWeight: 700 }} />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card className="!border-line">
                <Statistic
                  title="Doanh thu Online"
                  value={report.summary.coDuLieuOnline ? formatMoney(report.summary.doanhThuOnline) : 'Chưa có dữ liệu'}
                  valueStyle={{ color: '#697386', fontWeight: 700 }}
                />
              </Card>
            </Col>
          </Row>

          <Card className="!border-line" title={<span className="text-primary">Doanh thu theo thời gian</span>}>
            {report.timeSeries.length === 0 ? (
              <Empty description="Không có dữ liệu trong khoảng đã chọn" />
            ) : (
              <div className="space-y-3">
                {report.timeSeries.map((row) => (
                  <div key={row.thoiGian} className="grid grid-cols-[110px_1fr_130px] items-center gap-3 text-sm">
                    <Text type="secondary">{row.thoiGian}</Text>
                    <div className="flex h-6 overflow-hidden rounded-md bg-surface">
                      <div
                        className="bg-primary"
                        style={{ width: `${(Number(row.doanhThuPos) / maxTimeRevenue) * 100}%` }}
                        title={`POS ${formatMoney(row.doanhThuPos)}`}
                      />
                      <div
                        className="bg-primary-hover"
                        style={{ width: `${(Number(row.doanhThuOnline) / maxTimeRevenue) * 100}%` }}
                        title={`Online ${formatMoney(row.doanhThuOnline)}`}
                      />
                    </div>
                    <div className="text-right">
                      <div className="font-semibold text-ink">{formatMoney(row.tongDoanhThu)}</div>
                      <div className="text-xs text-muted">{row.soDonHang} đơn</div>
                    </div>
                  </div>
                ))}
                <div className="flex items-center gap-4 text-xs text-muted">
                  <span className="flex items-center gap-1"><i className="inline-block h-2 w-4 bg-primary" /> POS</span>
                  <span className="flex items-center gap-1"><i className="inline-block h-2 w-4 bg-primary-hover" /> Online</span>
                </div>
              </div>
            )}
          </Card>

          <Row gutter={[16, 16]}>
            <Col xs={24} md={12}>
              <Card className="!border-line" title={<span className="text-primary">So sánh kênh bán</span>}>
                {report.channels.length === 0 ? (
                  <Empty description="Chưa có dữ liệu kênh bán thực tế" />
                ) : (
                  <div className="space-y-3">
                    {report.channels.map((channel) => (
                      <div key={channel.kenh} className="flex items-center justify-between rounded-lg border border-line p-3">
                        <div>
                          <Tag color={channel.kenh === 'POS' ? 'blue' : 'geekblue'}>{channel.kenh}</Tag>
                          <Text type="secondary" className="!ml-2 !text-xs">{channel.soDonHang} đơn</Text>
                        </div>
                        <Text strong>{formatMoney(channel.doanhThu)}</Text>
                      </div>
                    ))}
                    {!report.summary.coDuLieuOnline && (
                      <Alert type="info" showIcon message="Kênh Online chưa có đơn hàng thực tế trong hệ thống." />
                    )}
                  </div>
                )}
              </Card>
            </Col>
            <Col xs={24} md={12}>
              <Card className="!border-line" title={<span className="text-primary">Khoảng thời gian</span>}>
                <div className="space-y-1 text-sm text-muted">
                  <div>Từ: {filters.tuNgay.slice(0, 10)} (UTC+7)</div>
                  <div>Đến: {filters.denNgay.slice(0, 10)} (UTC+7)</div>
                  <div>Kênh: {KENH_OPTIONS.find((item) => item.value === filters.kenhBan)?.label}</div>
                  <div>Nhóm: {NHOM_OPTIONS.find((item) => item.value === filters.nhomTheo)?.label}</div>
                </div>
              </Card>
            </Col>
          </Row>

          <Card className="!border-line" title={<span className="text-primary">Thống kê theo nhóm hàng</span>}>
            <Table
              rowKey="danhMucId"
              size="small"
              dataSource={report.categories}
              columns={categoryColumns}
              pagination={false}
              locale={{ emptyText: 'Không có dữ liệu nhóm hàng.' }}
            />
          </Card>
        </>
      ) : (
        <Card className="!border-line"><Empty description="Chọn bộ lọc và bấm Xem báo cáo" /></Card>
      )}
    </div>
  )
}
