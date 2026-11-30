import { Alert, App, Button, Card, Form, Input, InputNumber, Modal, Select, Tree, TreeSelect, Typography } from 'antd'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { ApiError } from '../services/api'
import {
  adminCatalogService,
  type AdminDanhMucDto,
  type AdminDanhMucNode,
} from '../services/admin-catalog.service'
import { idVaConChau } from '../utils/admin-catalog'
import { docLoiBieuMau } from '../utils/admin-catalog-error'

const { Text } = Typography

const FIELDS = ['slug', 'tenDanhMuc', 'danhMucChaId', 'moTa', 'thuTu', 'trangThai']

interface DanhMucFormValues {
  tenDanhMuc: string
  slug: string
  danhMucChaId?: number
  moTa?: string
  thuTu: number
  trangThai: 'HOAT_DONG' | 'TAM_AN'
}

interface TreeNode {
  key: string
  title: ReactNode
  children?: TreeNode[]
}

interface SelectNode {
  title: string
  value: number
  children?: SelectNode[]
}

function toTreeData(
  nodes: AdminDanhMucNode[],
  renderTitle: (node: AdminDanhMucNode) => ReactNode,
): TreeNode[] {
  return nodes.map((node) => ({
    key: String(node.id),
    title: renderTitle(node),
    children: toTreeData(node.con, renderTitle),
  }))
}

function locTreeData(nodes: AdminDanhMucNode[], excluded: Set<number>): SelectNode[] {
  return nodes
    .filter((node) => !excluded.has(node.id))
    .map((node) => ({
      title: node.trangThai === 'TAM_AN' ? `${node.tenDanhMuc} (đang ẩn)` : node.tenDanhMuc,
      value: node.id,
      children: locTreeData(node.con, excluded),
    }))
}

/** UC15 — cây nhóm hàng cha-con, thêm/sửa/ẩn/hiện. */
export function AdminDanhMucTab() {
  const { message, modal } = App.useApp()
  const [form] = Form.useForm<DanhMucFormValues>()
  const [tree, setTree] = useState<AdminDanhMucNode[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<AdminDanhMucNode | null>(null)
  const [saving, setSaving] = useState(false)

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      setTree(await adminCatalogService.danhMucCay())
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Không tải được cây nhóm hàng')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const openCreate = () => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({ thuTu: 0, trangThai: 'HOAT_DONG' })
    setFormOpen(true)
  }

  const openEdit = (node: AdminDanhMucNode) => {
    setEditing(node)
    form.resetFields()
    form.setFieldsValue({
      tenDanhMuc: node.tenDanhMuc,
      slug: node.slug,
      danhMucChaId: node.danhMucChaId ?? undefined,
      moTa: node.moTa ?? '',
      thuTu: node.thuTu,
      trangThai: node.trangThai,
    })
    setFormOpen(true)
  }

  const onFinish = async (values: DanhMucFormValues) => {
    setSaving(true)
    const payload = {
      tenDanhMuc: values.tenDanhMuc.trim(),
      slug: values.slug.trim(),
      moTa: values.moTa?.trim() || null,
      thuTu: values.thuTu ?? 0,
      danhMucChaId: values.danhMucChaId ?? null,
      trangThai: values.trangThai,
    }
    try {
      if (editing) await adminCatalogService.capNhatDanhMuc(editing.id, payload)
      else await adminCatalogService.taoDanhMuc(payload)
      message.success(editing ? 'Cập nhật nhóm hàng thành công' : 'Thêm nhóm hàng thành công')
      setFormOpen(false)
      await load()
    } catch (caught) {
      const loi = docLoiBieuMau(caught, FIELDS)
      form.setFields(loi.fields as Parameters<typeof form.setFields>[0])
      message.error(loi.message)
    } finally {
      setSaving(false)
    }
  }

  const doiTrangThai = (node: AdminDanhMucNode, status: 'HOAT_DONG' | 'TAM_AN') => {
    const an = status === 'TAM_AN'
    modal.confirm({
      title: an ? 'Ẩn nhóm hàng?' : 'Hiện lại nhóm hàng?',
      content: an
        ? `Ẩn "${node.tenDanhMuc}"? Sản phẩm thuộc nhóm này cũng sẽ không hiển thị với khách.`
        : `Hiện lại "${node.tenDanhMuc}"? Sản phẩm thuộc nhóm sẽ hiển thị lại nếu đang bán.`,
      okText: an ? 'Ẩn' : 'Hiện lại',
      okButtonProps: { danger: an },
      cancelText: 'Hủy',
      onOk: async () => {
        try {
          await adminCatalogService.capNhatDanhMuc(node.id, { trangThai: status } satisfies Partial<AdminDanhMucDto>)
          message.success(an ? 'Đã ẩn nhóm hàng' : 'Đã hiện lại nhóm hàng')
          await load()
        } catch (caught) {
          message.error(caught instanceof ApiError ? caught.message : 'Thao tác không thành công')
        }
      },
    })
  }

  const excludedParentIds = useMemo(
    () => (editing ? new Set(idVaConChau(tree, editing.id)) : new Set<number>()),
    [editing, tree],
  )

  const parentTreeData = useMemo(() => locTreeData(tree, excludedParentIds), [tree, excludedParentIds])

  const treeData = useMemo(
    () =>
      toTreeData(tree, (node) => (
        <div className="flex flex-wrap items-center gap-2 py-1">
          <span className={node.trangThai === 'TAM_AN' ? 'text-muted line-through' : 'font-medium text-ink'}>
            {node.tenDanhMuc}
          </span>
          <Text type="secondary" className="!text-xs">/{node.slug}</Text>
          <span
            className={`rounded px-1.5 py-0.5 text-[11px] ${
              node.trangThai === 'HOAT_DONG' ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-600'
            }`}
          >
            {node.trangThai === 'HOAT_DONG' ? 'Hoạt động' : 'Đang ẩn'}
          </span>
          <Button
            type="link"
            size="small"
            className="!px-1"
            onClick={(event) => {
              event.stopPropagation()
              openEdit(node)
            }}
          >
            Sửa
          </Button>
          <Button
            type="link"
            size="small"
            className="!px-1"
            danger={node.trangThai === 'HOAT_DONG'}
            onClick={(event) => {
              event.stopPropagation()
              doiTrangThai(node, node.trangThai === 'HOAT_DONG' ? 'TAM_AN' : 'HOAT_DONG')
            }}
          >
            {node.trangThai === 'HOAT_DONG' ? 'Ẩn' : 'Hiện lại'}
          </Button>
        </div>
      )),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tree],
  )

  return (
    <Card className="!border-line">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-semibold text-primary">Cây nhóm hàng</div>
          <Text type="secondary" className="!text-xs">Chọn nhóm cha để sắp xếp quan hệ cha - con.</Text>
        </div>
        <Button type="primary" onClick={openCreate}>Thêm nhóm hàng</Button>
      </div>

      {error && <Alert type="error" showIcon closable message={error} className="!mb-3" onClose={() => setError('')} />}

      {tree.length === 0 && !loading ? (
        <Alert type="info" showIcon message="Chưa có nhóm hàng. Nhấn “Thêm nhóm hàng” để tạo nhóm đầu tiên." />
      ) : (
        <div className="rounded-lg border border-line bg-white px-3 py-2">
          <Tree key={tree.length} treeData={treeData} blockNode showLine defaultExpandAll className="bg-white" />
        </div>
      )}

      <Modal
        open={formOpen}
        title={editing ? `Sửa nhóm hàng: ${editing.tenDanhMuc}` : 'Thêm nhóm hàng'}
        onCancel={() => setFormOpen(false)}
        footer={null}
        width={560}
        destroyOnClose
      >
        <Form form={form} layout="vertical" requiredMark={false} onFinish={(values) => void onFinish(values)}>
          <Form.Item name="tenDanhMuc" label="Tên nhóm hàng" rules={[{ required: true, message: 'Nhập tên nhóm hàng' }, { max: 100, message: 'Tối đa 100 ký tự' }]}>
            <Input placeholder="VD: Sách giáo khoa" disabled={saving} />
          </Form.Item>
          <Form.Item
            name="slug"
            label="Slug"
            rules={[
              { required: true, message: 'Nhập slug' },
              { pattern: /^[a-z0-9-]+$/, message: 'Slug chỉ gồm chữ thường, số và dấu gạch ngang' },
            ]}
          >
            <Input placeholder="sach-giao-khoa" disabled={saving} />
          </Form.Item>
          <Form.Item name="danhMucChaId" label="Nhóm cha">
            <TreeSelect
              treeData={parentTreeData}
              treeNodeFilterProp="title"
              showSearch
              allowClear
              placeholder="Không có nhóm cha (nhóm gốc)"
              className="w-full"
              disabled={saving}
            />
          </Form.Item>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Form.Item name="thuTu" label="Thứ tự" rules={[{ type: 'integer', min: 0, message: 'Thứ tự phải là số không âm' }]}>
              <InputNumber className="w-full" min={0} precision={0} disabled={saving} />
            </Form.Item>
            <Form.Item name="trangThai" label="Trạng thái" rules={[{ required: true, message: 'Chọn trạng thái' }]}>
              <Select
                options={[
                  { value: 'HOAT_DONG', label: 'Hoạt động' },
                  { value: 'TAM_AN', label: 'Tạm ẩn' },
                ]}
                disabled={saving}
              />
            </Form.Item>
          </div>
          <Form.Item name="moTa" label="Mô tả" rules={[{ max: 500, message: 'Tối đa 500 ký tự' }]}>
            <Input.TextArea rows={3} disabled={saving} />
          </Form.Item>
          <div className="mt-2 flex justify-end gap-2">
            <Button onClick={() => setFormOpen(false)} disabled={saving}>Hủy</Button>
            <Button type="primary" htmlType="submit" loading={saving}>
              {editing ? 'Lưu thay đổi' : 'Thêm nhóm hàng'}
            </Button>
          </div>
        </Form>
      </Modal>
    </Card>
  )
}
