import { Col, Form, Input, InputNumber, Row, Select, TreeSelect, Typography, type FormInstance } from 'antd'
import { useMemo, type ReactNode } from 'react'
import { SanPhamImage } from './SanPhamImage'
import { LOAI_SAN_PHAM, type LoaiSanPham } from '../services/catalog.service'
import type { AdminDanhMucNode, AdminNhaCungCapDto } from '../services/admin-catalog.service'

const { Text } = Typography

export interface SanPhamFormValues {
  maSp: string
  isbn?: string
  tenSp: string
  loaiSp: LoaiSanPham
  danhMucId: number
  nhaCungCapId?: number
  tacGia?: string
  nguoiDich?: string
  tenNhaCungCap?: string
  nhaXuatBan?: string
  namXuatBan?: number
  ngonNgu?: string
  trongLuongGr?: number
  kichThuocBaoBi?: string
  soTrang?: number
  hinhThucBia?: string
  moTa?: string
  hinhAnh?: string
  giaBan: string
  nguongTonToiThieu: number
}

interface TreeNode {
  title: string
  value: number
  children?: TreeNode[]
}

function toTreeData(nodes: AdminDanhMucNode[]): TreeNode[] {
  return nodes.map((node) => ({
    title: node.trangThai === 'TAM_AN' ? `${node.tenDanhMuc} (đang ẩn)` : node.tenDanhMuc,
    value: node.id,
    children: toTreeData(node.con),
  }))
}

const giaBanRule = {
  validator: async (_rule: unknown, value: unknown) => {
    const text = String(value ?? '').trim()
    if (!/^\d+(\.\d{1,2})?$/.test(text)) {
      throw new Error('Giá bán phải là số không âm, tối đa 2 chữ số thập phân')
    }
  },
}

/** Các ô dùng chung cho biểu mẫu sản phẩm và combo/bộ truyện. Không có ô số lượng tồn. */
export function AdminSanPhamFormFields({
  form,
  categories,
  suppliers,
  disabled = false,
  giaBanExtra,
}: {
  form: FormInstance<SanPhamFormValues>
  categories: AdminDanhMucNode[]
  suppliers: AdminNhaCungCapDto[]
  disabled?: boolean
  giaBanExtra?: ReactNode
}) {
  const treeData = useMemo(() => toTreeData(categories), [categories])
  const hinhAnh = Form.useWatch('hinhAnh', form)

  return (
    <div className="space-y-1">
      <Row gutter={16}>
        <Col xs={24} sm={12}>
          <Form.Item name="maSp" label="Mã sản phẩm" rules={[{ required: true, message: 'Nhập mã sản phẩm' }, { max: 50, message: 'Tối đa 50 ký tự' }]}>
            <Input placeholder="VD: SACH-001" disabled={disabled} />
          </Form.Item>
        </Col>
        <Col xs={24} sm={12}>
          <Form.Item name="isbn" label="ISBN" rules={[{ max: 20, message: 'ISBN tối đa 20 ký tự' }]}>
            <Input placeholder="978..." disabled={disabled} />
          </Form.Item>
        </Col>
      </Row>

      <Form.Item name="tenSp" label="Tên sản phẩm" rules={[{ required: true, message: 'Nhập tên sản phẩm' }, { max: 200, message: 'Tối đa 200 ký tự' }]}>
        <Input placeholder="Tên sách / combo" disabled={disabled} />
      </Form.Item>

      <Row gutter={16}>
        <Col xs={24} sm={12}>
          <Form.Item name="loaiSp" label="Loại" rules={[{ required: true, message: 'Chọn loại sản phẩm' }]}>
            <Select options={LOAI_SAN_PHAM} disabled={disabled} />
          </Form.Item>
        </Col>
        <Col xs={24} sm={12}>
          <Form.Item name="danhMucId" label="Nhóm hàng" rules={[{ required: true, message: 'Chọn nhóm hàng' }]}>
            <TreeSelect
              treeData={treeData}
              treeNodeFilterProp="title"
              showSearch
              allowClear
              placeholder="Chọn nhóm hàng"
              className="w-full"
              disabled={disabled}
            />
          </Form.Item>
        </Col>
      </Row>

      <Row gutter={16}>
        <Col xs={24} sm={12}>
          <Form.Item name="nhaCungCapId" label="Nhà cung cấp (hệ thống)">
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder="Không chọn"
              options={suppliers.map((item) => ({
                value: item.id,
                label: `${item.tenNhaCungCap} (${item.maNcc})${item.trangThai === 'HOAT_DONG' ? '' : ' - ngừng hợp tác'}`,
              }))}
              disabled={disabled}
            />
          </Form.Item>
        </Col>
        <Col xs={24} sm={12}>
          <Form.Item name="tacGia" label="Tác giả" rules={[{ max: 200, message: 'Tối đa 200 ký tự' }]}>
            <Input placeholder="Tên tác giả" disabled={disabled} />
          </Form.Item>
        </Col>
      </Row>

      <div className="pt-1">
        <p className="mb-2 text-sm font-semibold text-slate-800">Thông tin xuất bản &amp; quy cách (tùy chọn)</p>
        <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2 lg:grid-cols-3">
          <Form.Item name="tenNhaCungCap" label="Tên nhà cung cấp" rules={[{ max: 200, message: 'Tối đa 200 ký tự' }]}>
            <Input placeholder="VD: NXB Kim Đồng, 1980 Books" disabled={disabled} />
          </Form.Item>
          <Form.Item name="nhaXuatBan" label="Nhà xuất bản" rules={[{ max: 200, message: 'Tối đa 200 ký tự' }]}>
            <Input placeholder="VD: Kim Đồng, Công Thương" disabled={disabled} />
          </Form.Item>
          <Form.Item
            name="namXuatBan"
            label="Năm xuất bản"
            rules={[{ type: 'integer', min: 0, max: new Date().getFullYear() + 1, message: 'Năm xuất bản không hợp lệ' }]}
          >
            <InputNumber className="w-full" min={0} max={new Date().getFullYear() + 1} precision={0} placeholder="VD: 2026" disabled={disabled} />
          </Form.Item>
          <Form.Item name="nguoiDich" label="Người dịch" rules={[{ max: 200, message: 'Tối đa 200 ký tự' }]}>
            <Input placeholder="Để trống nếu sách tiếng Việt" disabled={disabled} />
          </Form.Item>
          <Form.Item name="ngonNgu" label="Ngôn ngữ" rules={[{ max: 100, message: 'Tối đa 100 ký tự' }]}>
            <Input placeholder="VD: Tiếng Việt" disabled={disabled} />
          </Form.Item>
          <Form.Item name="trongLuongGr" label="Trọng lượng (gr)" rules={[{ type: 'integer', min: 0, message: 'Trọng lượng không hợp lệ' }]}>
            <InputNumber className="w-full" min={0} precision={0} placeholder="VD: 480" disabled={disabled} />
          </Form.Item>
          <Form.Item name="kichThuocBaoBi" label="Kích thước bao bì" rules={[{ max: 100, message: 'Tối đa 100 ký tự' }]}>
            <Input placeholder="VD: 20.5 x 13 x 2.3 cm" disabled={disabled} />
          </Form.Item>
          <Form.Item name="soTrang" label="Số trang" rules={[{ type: 'integer', min: 0, message: 'Số trang không hợp lệ' }]}>
            <InputNumber className="w-full" min={0} precision={0} placeholder="VD: 464" disabled={disabled} />
          </Form.Item>
          <Form.Item name="hinhThucBia" label="Hình thức bìa" rules={[{ max: 100, message: 'Tối đa 100 ký tự' }]}>
            <Input placeholder="VD: Bìa Mềm" disabled={disabled} />
          </Form.Item>
        </div>
      </div>

      <Row gutter={16}>
        <Col xs={24} sm={12}>
          <Form.Item
            name="giaBan"
            label="Giá bán"
            extra={giaBanExtra}
            rules={[{ required: true, message: 'Nhập giá bán' }, giaBanRule]}
          >
            <Input prefix="₫" placeholder="0.00" disabled={disabled} />
          </Form.Item>
        </Col>
        <Col xs={24} sm={12}>
          <Form.Item
            name="nguongTonToiThieu"
            label="Ngưỡng tồn tối thiểu"
            rules={[{ type: 'integer', min: 0, message: 'Ngưỡng tồn phải là số không âm' }]}
            initialValue={0}
          >
            <InputNumber className="w-full" min={0} precision={0} disabled={disabled} />
          </Form.Item>
        </Col>
      </Row>

      <Form.Item name="hinhAnh" label="Đường dẫn ảnh bìa" rules={[{ max: 500, message: 'Tối đa 500 ký tự' }]}>
        <Input placeholder="https://... hoặc /images/..." disabled={disabled} />
      </Form.Item>
      {hinhAnh && (
        <div className="mb-3 flex items-center gap-3">
          <SanPhamImage src={hinhAnh} alt="Xem trước ảnh bìa" className="h-14 w-20 rounded border border-line" />
          <Text type="secondary" className="!text-xs">Xem trước ảnh bìa</Text>
        </div>
      )}

      <Form.Item name="moTa" label="Mô tả" rules={[{ max: 2000, message: 'Tối đa 2000 ký tự' }]}>
        <Input.TextArea rows={3} disabled={disabled} />
      </Form.Item>
    </div>
  )
}

/** Chuyển giá trị form sang payload API; chuỗi rỗng được đổi thành null/undefined. */
export function toSanPhamPayload(values: SanPhamFormValues) {
  const text = (value?: string) => {
    const trimmed = value?.trim() ?? ''
    return trimmed === '' ? null : trimmed
  }
  return {
    maSp: values.maSp.trim(),
    isbn: text(values.isbn),
    tenSp: values.tenSp.trim(),
    loaiSp: values.loaiSp,
    danhMucId: values.danhMucId,
    nhaCungCapId: values.nhaCungCapId ?? null,
    tacGia: text(values.tacGia),
    nguoiDich: text(values.nguoiDich),
    tenNhaCungCap: text(values.tenNhaCungCap),
    nhaXuatBan: text(values.nhaXuatBan),
    namXuatBan: values.namXuatBan ?? null,
    ngonNgu: text(values.ngonNgu),
    trongLuongGr: values.trongLuongGr ?? null,
    kichThuocBaoBi: text(values.kichThuocBaoBi),
    soTrang: values.soTrang ?? null,
    hinhThucBia: text(values.hinhThucBia),
    moTa: text(values.moTa),
    hinhAnh: text(values.hinhAnh),
    giaBan: values.giaBan.trim(),
    nguongTonToiThieu: values.nguongTonToiThieu ?? 0,
  }
}