import { Button, Spin } from 'antd'
import {
  LOAI_SAN_PHAM,
  type DanhMucNode,
  type LoaiSanPham,
} from '../services/catalog.service'

interface ProductFilterPanelProps {
  categories: DanhMucNode[]
  categoriesLoading: boolean
  categoriesError: string
  onRetryCategories: () => void
  danhMucId?: number
  loaiSp?: LoaiSanPham
  onCategoryChange: (id?: number) => void
  onLoaiChange: (loai?: LoaiSanPham) => void
}

interface FlatCategory {
  node: DanhMucNode
  depth: number
}

function flattenCategories(nodes: DanhMucNode[], depth = 0): FlatCategory[] {
  return nodes.flatMap((node) => [
    { node, depth },
    ...flattenCategories(node.con, depth + 1),
  ])
}

interface FilterRowProps {
  active: boolean
  label: string
  depth?: number
  onClick: () => void
}

/** Một dòng bộ lọc dạng radio nhẹ: không viền, chỉ nền và chấm chọn khi active. */
function FilterRow({ active, label, depth = 0, onClick }: FilterRowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex w-full items-center gap-2 rounded-md py-2 pr-2 text-left text-sm transition ${
        active
          ? 'bg-surface font-semibold text-primary'
          : 'text-ink hover:bg-surface/70 hover:text-primary'
      }`}
      style={{ paddingLeft: `${10 + depth * 16}px` }}
    >
      <span
        className={`grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full border ${
          active ? 'border-primary' : 'border-line'
        }`}
        aria-hidden="true"
      >
        {active && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}
      </span>
      <span className="truncate">{label}</span>
    </button>
  )
}

function SectionTitle({ children }: { children: string }) {
  return (
    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{children}</h3>
  )
}

/**
 * Bộ lọc dùng chung cho sidebar desktop và Drawer mobile.
 * Chỉ hiển thị các bộ lọc API công khai thật sự hỗ trợ: danh mục và loại sản phẩm.
 */
export function ProductFilterPanel({
  categories,
  categoriesLoading,
  categoriesError,
  onRetryCategories,
  danhMucId,
  loaiSp,
  onCategoryChange,
  onLoaiChange,
}: ProductFilterPanelProps) {
  const flatCategories = flattenCategories(categories)

  return (
    <div className="space-y-6">
      <section>
        <SectionTitle>Danh mục</SectionTitle>

        {categoriesLoading ? (
          <div className="flex items-center gap-2 px-1 py-2 text-sm text-muted">
            <Spin size="small" /> Đang tải danh mục…
          </div>
        ) : categoriesError ? (
          <div className="space-y-1 px-1 py-1">
            <p className="text-sm text-red-500">{categoriesError}</p>
            <Button type="link" size="small" className="!px-0" onClick={onRetryCategories}>
              Thử lại
            </Button>
          </div>
        ) : (
          <div className="space-y-0.5">
            <FilterRow
              active={danhMucId === undefined}
              label="Tất cả danh mục"
              onClick={() => onCategoryChange(undefined)}
            />
            {flatCategories.map(({ node, depth }) => (
              <FilterRow
                key={node.id}
                active={danhMucId === node.id}
                label={node.tenDanhMuc}
                depth={depth}
                onClick={() => onCategoryChange(node.id)}
              />
            ))}
            {flatCategories.length === 0 && (
              <p className="px-1 py-2 text-sm text-muted">Chưa có danh mục.</p>
            )}
          </div>
        )}

        <p className="mt-2 px-1 text-xs text-muted">
          Chọn danh mục cha sẽ gồm cả danh mục con.
        </p>
      </section>

      <section>
        <SectionTitle>Loại sản phẩm</SectionTitle>
        <div className="space-y-0.5">
          <FilterRow
            active={loaiSp === undefined}
            label="Tất cả loại"
            onClick={() => onLoaiChange(undefined)}
          />
          {LOAI_SAN_PHAM.map((item) => (
            <FilterRow
              key={item.value}
              active={loaiSp === item.value}
              label={item.label}
              onClick={() => onLoaiChange(item.value)}
            />
          ))}
        </div>
      </section>
    </div>
  )
}
