import { Alert, App, Button, Card, Pagination, Select, Table, Tag, Typography, type TableProps } from 'antd'
import { useCallback, useEffect, useState } from 'react'
import { ApiError } from '../services/api'
import {
  datTruocService,
  TRANG_THAI_DAT_TRUOC,
  trangThaiColor,
  trangThaiLabel,
  type DonDatTruocDto,
  type TrangThaiDatTruoc,
} from '../services/dat-truoc.service'
import { formatDateTime } from '../utils/money'

const { Title, Text } = Typography

/** UC13 — danh sách đơn đặt trước của chính khách đang đăng nhập. */
export function DatTruocPage() {
  const { message, modal } = App.useApp()
  const [rows, setRows] = useState<DonDatTruocDto[]>([])
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [total, setTotal] = useState(0)
  const [trangThai, setTrangThai] = useState<TrangThaiDatTruoc | undefined>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await datTruocService.list({ page, pageSize, trangThai })
      setRows(result.data)
      setTotal(result.pagination.total)
    } catch (caught) {
      setRows([])
      setTotal(0)
      setError(caught instanceof ApiError ? caught.message : 'Không tải được danh sách đơn đặt trước')
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, trangThai])

  useEffect(() => {
    void load()
  }, [load])

  const handleHuy = (row: DonDatTruocDto) => {
    modal.confirm({
      title: 'Hủy đặt trước?',
      content: (
        <div className="space-y-1">
          <div>
            Đơn <strong>{row.maDdt}</strong> — {row.tenSp} sẽ bị hủy.
          </div>
          <Text type="secondary">Hành động này không thể hoàn tác.</Text>
        </div>
      ),
      okText: 'Hủy đặt trước',
      okType: 'danger',
      cancelText: 'Giữ lại',
      onOk: async () => {
        try {
          await datTruocService.huy(row.id)
          message.success('Đã hủy đặt trước')
        } catch (caught) {
          message.error(caught instanceof ApiError ? caught.message : 'Không hủy được đơn đặt trước')
        } finally {
          await load()
        }
      },
    })
  }

  const columns: TableProps<DonDatTruocDto>['columns'] = [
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
    { title: 'SL', dataIndex: 'soLuong', key: 'soLuong', width: 70, align: 'right', responsive: ['sm'] },
    { title: 'Người nhận', dataIndex: 'tenNguoiNhan', key: 'tenNguoiNhan', width: 130, responsive: ['md'] },
    {
      title: 'Ngày tạo',
      dataIndex: 'ngayTao',
      key: 'ngayTao',
      width: 170,
      responsive: ['md'],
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
          <Button size="small" danger onClick={() => handleHuy(row)}>
            Hủy đặt trước
          </Button>
        ) : null,
    },
  ]

  return (
    <div className="space-y-5">
      <div>
        <Title level={2} className="!mb-1 !text-primary">
          Đơn đặt trước của tôi
        </Title>
        <Text type="secondary">Theo dõi đơn đặt trước và hủy khi bạn không còn cần.</Text>
      </div>

      <Card className="!border-line">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <Select
            allowClear
            placeholder="Lọc trạng thái"
            options={TRANG_THAI_DAT_TRUOC.map(({ value, label }) => ({ value, label }))}
            value={trangThai}
            onChange={(value) => {
              setTrangThai(value)
              setPage(1)
            }}
            className="!w-56"
          />
          {error && (
            <Button size="small" onClick={() => void load()}>
              Thử lại
            </Button>
          )}
        </div>

        {error && <Alert type="error" showIcon message={error} className="!mb-3" />}

        <Table
          rowKey="id"
          columns={columns}
          dataSource={rows}
          loading={loading}
          pagination={false}
          scroll={{ x: 820 }}
          locale={{ emptyText: 'Bạn chưa có đơn đặt trước nào.' }}
        />

        {total > 0 && (
          <div className="mt-4 flex justify-end">
            <Pagination
              current={page}
              pageSize={pageSize}
              total={total}
              showSizeChanger
              pageSizeOptions={[10, 20, 60]}
              showTotal={(count) => `Tổng ${count} đơn`}
              onChange={(nextPage, nextSize) => {
                setPage(nextSize === pageSize ? nextPage : 1)
                setPageSize(nextSize)
              }}
            />
          </div>
        )}
      </Card>
    </div>
  )
}
