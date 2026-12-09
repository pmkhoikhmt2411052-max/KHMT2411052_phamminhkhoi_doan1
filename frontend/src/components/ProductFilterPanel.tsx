import { useMemo, useState } from 'react'
import {
  LOAI_SAN_PHAM,
  type DanhMucNode,
  type LoaiSanPham,
} from '../services/catalog.service'

export interface PriceRange {
  key: string
  label: string
  min?: number
  max?: number
}

export const PRICE_RANGES: PriceRange[] = [
  { key: '0-150000', label: '0đ - 150.000đ', min: 0, max: 150000 },
  { key: '150000-300000', label: '150.000đ - 300.000đ', min: 150000, max: 300000 },
  { key: '300000-500000', label: '300.000đ - 500.000đ', min: 300000, max: 500000 },
  { key: '500000-700000', label: '500.000đ - 700.000đ', min: 500000, max: 700000 },
  { key: '700000-up', label: '700.000đ - Trở lên', min: 700000, max: undefined },
]

interface ProductFilterPanelProps {
  categories: DanhMucNode[]
  categoriesLoading: boolean
  categoriesError: string
  onRetryCategories: () => void
  danhMucId?: number
  loaiSp?: LoaiSanPham
  minPrice?: number
  maxPrice?: number
  onCategoryChange: (id?: number) => void
  onLoaiChange: (loai?: LoaiSanPham) => void
  onPriceChange: (range: { minPrice?: number; maxPrice?: number }) => void
  onClearAll?: () => void
  hasFilters?: boolean
}

function SectionTitle({ children }: { children: string }) {
  return (
    <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wide text-slate-800">{children}</h3>
  )
}

function CheckRow({
  checked,
  label,
  onChange,
}: {
  checked: boolean
  label: string
  onChange: () => void
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 py-1.5 text-sm text-slate-700">
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-[#183bff] accent-[#183bff] focus:ring-[#183bff]"
      />
      <span className="leading-5">{label}</span>
    </label>
  )
}

interface CategoryItemProps {
  node: DanhMucNode
  depth: number
  activeId?: number
  expandedIds: Set<number>
  onToggle: (id: number) => void
  onSelect: (id: number) => void
}

function CategoryItem({
  node,
  depth,
  activeId,
  expandedIds,
  onToggle,
  onSelect,
}: CategoryItemProps) {
  const hasChildren = node.con.length > 0
  const expanded = expandedIds.has(node.id)
  const active = activeId === node.id

  return (
    <div>
      <div className="flex items-start gap-1" style={{ paddingLeft: `${depth * 12}px` }}>
        {hasChildren ? (
          <button
            type="button"
            onClick={() => onToggle(node.id)}
            aria-label={expanded ? `Thu gọn ${node.tenDanhMuc}` : `Mở rộng ${node.tenDanhMuc}`}
            aria-expanded={expanded}
            className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <svg viewBox="0 0 16 16" className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-90' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="m6 4 4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        ) : (
          <span className="mt-0.5 inline-block h-5 w-5 shrink-0" aria-hidden="true" />
        )}
        <button
          type="button"
          onClick={() => onSelect(node.id)}
          aria-pressed={active}
          className={`min-w-0 py-0.5 text-left text-sm leading-6 transition-colors ${
            active
              ? 'font-semibold text-[#183bff]'
              : 'text-slate-700 hover:text-[#183bff]'
          }`}
        >
          <span className="break-words">{node.tenDanhMuc}</span>
        </button>
      </div>

      {hasChildren && expanded && (
        <div className="mt-0.5 space-y-0.5">
          {node.con.map((child) => (
            <CategoryItem
              key={child.id}
              node={child}
              depth={depth + 1}
              activeId={activeId}
              expandedIds={expandedIds}
              onToggle={onToggle}
              onSelect={onSelect}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function collectAncestorIds(nodes: DanhMucNode[], targetId: number, trail: number[] = []): number[] {
  for (const node of nodes) {
    if (node.id === targetId) return trail
    const found = collectAncestorIds(node.con, targetId, [...trail, node.id])
    if (found.length > 0 || node.con.some((c) => c.id === targetId)) {
      if (node.con.some((c) => c.id === targetId)) return [...trail, node.id]
      return found
    }
  }
  return []
}

/**
 * Bộ lọc storefront kiểu Fahasa.
 * Giữ logic lọc thật (danh mục/loại/giá qua URL state). Không bịa bộ lọc không có dữ liệu.
 */
export function ProductFilterPanel({
  categories,
  categoriesLoading,
  categoriesError,
  onRetryCategories,
  danhMucId,
  loaiSp,
  minPrice,
  maxPrice,
  onCategoryChange,
  onLoaiChange,
  onPriceChange,
  onClearAll,
  hasFilters,
}: ProductFilterPanelProps) {
  const [manualExpanded, setManualExpanded] = useState<Set<number>>(new Set())
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set())
  const [showAllCategories, setShowAllCategories] = useState(false)

  const expandedIds = useMemo(() => {
    const next = new Set<number>(manualExpanded)
    // auto expand ancestors of active category
    if (danhMucId !== undefined) {
      const ancestors = collectAncestorIds(categories, danhMucId)
      ancestors.forEach((id) => next.add(id))
      // also expand the active node itself if it has children
      const find = (nodes: DanhMucNode[]): DanhMucNode | null => {
        for (const n of nodes) {
          if (n.id === danhMucId) return n
          const f = find(n.con)
          if (f) return f
        }
        return null
      }
      const active = find(categories)
      if (active && active.con.length > 0) next.add(active.id)
    } else {
      // expand top-level roots by default for usability
      categories.forEach((c) => next.add(c.id))
    }
    collapsed.forEach((id) => next.delete(id))
    return next
  }, [manualExpanded, collapsed, categories, danhMucId])

  const visibleCategories = showAllCategories ? categories : categories.slice(0, 8)
  const hasMoreCategories = categories.length > 8

  const onToggle = (id: number) => {
    setManualExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (expandedIds.has(id)) next.add(id)
      else next.delete(id)
      return next
    })
  }

  const activePriceKey = useMemo(() => {
    const found = PRICE_RANGES.find((r) => r.min === minPrice && r.max === maxPrice)
    return found?.key
  }, [minPrice, maxPrice])

  return (
    <div className="space-y-4">
      <section>
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">NHÓM SẢN PHẨM</h3>
          {hasFilters && onClearAll && (
            <button
              type="button"
              onClick={onClearAll}
              className="text-xs font-medium text-[#183bff] hover:underline"
            >
              Xóa bộ lọc
            </button>
          )}
        </div>

        {categoriesLoading ? (
          <p className="py-2 text-sm text-slate-500">Đang tải danh mục...</p>
        ) : categoriesError ? (
          <div className="space-y-2 py-1">
            <p className="text-sm text-red-500">{categoriesError}</p>
            <button type="button" onClick={onRetryCategories} className="text-sm font-medium text-[#183bff] hover:underline">
              Thử lại
            </button>
          </div>
        ) : (
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => onCategoryChange(undefined)}
              aria-pressed={danhMucId === undefined}
              className={`block w-full py-0.5 text-left text-sm leading-6 transition-colors ${
                danhMucId === undefined ? 'font-semibold text-[#183bff]' : 'text-slate-700 hover:text-[#183bff]'
              }`}
            >
              Tất cả sản phẩm
            </button>

            {visibleCategories.map((node) => (
              <CategoryItem
                key={node.id}
                node={node}
                depth={0}
                activeId={danhMucId}
                expandedIds={expandedIds}
                onToggle={onToggle}
                onSelect={(id) => onCategoryChange(id)}
              />
            ))}

            {categories.length === 0 && (
              <p className="py-2 text-sm text-slate-500">Chưa có danh mục.</p>
            )}

            {hasMoreCategories && (
              <button
                type="button"
                onClick={() => setShowAllCategories((v) => !v)}
                className="mt-1 text-sm font-medium text-[#183bff] hover:underline"
              >
                {showAllCategories ? 'Thu gọn' : 'Xem thêm'}
              </button>
            )}
          </div>
        )}
      </section>

      <section className="border-t border-slate-100 pt-4">
        <SectionTitle>GIÁ</SectionTitle>
        <div className="space-y-0.5">
          {PRICE_RANGES.map((range) => (
            <CheckRow
              key={range.key}
              checked={activePriceKey === range.key}
              label={range.label}
              onChange={() => {
                if (activePriceKey === range.key) onPriceChange({ minPrice: undefined, maxPrice: undefined })
                else onPriceChange({ minPrice: range.min, maxPrice: range.max })
              }}
            />
          ))}
        </div>
      </section>

      <section className="border-t border-slate-100 pt-4">
        <SectionTitle>LOẠI SẢN PHẨM</SectionTitle>
        <div className="space-y-0.5">
          <CheckRow
            checked={loaiSp === undefined}
            label="Tất cả"
            onChange={() => onLoaiChange(undefined)}
          />
          {LOAI_SAN_PHAM.map((item) => (
            <CheckRow
              key={item.value}
              checked={loaiSp === item.value}
              label={item.label}
              onChange={() => onLoaiChange(loaiSp === item.value ? undefined : item.value)}
            />
          ))}
        </div>
      </section>
    </div>
  )
}
