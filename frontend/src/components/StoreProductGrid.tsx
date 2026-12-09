import { Alert, Button, Card, Empty } from 'antd'
import type { ReactNode } from 'react'
import type { SanPhamPublicDto } from '../services/catalog.service'
import { BookCard } from './BookCard'

const DEFAULT_GRID_CLASS = 'grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5'

interface StoreProductGridProps {
  products: SanPhamPublicDto[]
  loading: boolean
  error: string
  onRetry?: () => void
  emptyText?: string
  /** Hành động gợi ý trong empty state (ví dụ: xóa bộ lọc). */
  emptyAction?: ReactNode
  skeletonCount?: number
  /** Cho phép trang danh sách dùng lưới cột khác khi có sidebar. */
  gridClassName?: string
}

function ProductSkeleton() {
  return (
    <div className="overflow-hidden rounded-[10px] border border-line bg-white shadow-sm">
      <div className="p-3">
        <div className="aspect-[4/5] w-full animate-pulse rounded-md bg-surface" />
      </div>
      <div className="px-3 pb-3">
        <div className="h-4 w-full animate-pulse rounded bg-surface" />
        <div className="mt-2 h-4 w-2/3 animate-pulse rounded bg-surface" />
        <div className="mt-2 h-3 w-1/2 animate-pulse rounded bg-surface" />
        <div className="mt-3 h-5 w-1/3 animate-pulse rounded bg-surface" />
        <div className="mt-3 h-4 w-full animate-pulse rounded-full bg-surface" />
      </div>
    </div>
  )
}

/** Lưới sản phẩm storefront kèm đầy đủ trạng thái loading / empty / error. */
export function StoreProductGrid({
  products,
  loading,
  error,
  onRetry,
  emptyText = 'Chưa có sản phẩm trong khu vực này.',
  emptyAction,
  skeletonCount = 4,
  gridClassName = DEFAULT_GRID_CLASS,
}: StoreProductGridProps) {
  if (loading) {
    return (
      <div className={gridClassName}>
        {Array.from({ length: skeletonCount }).map((_, index) => (
          <ProductSkeleton key={`skeleton-${index}`} />
        ))}
      </div>
    )
  }

  if (error) {
    return (
      <Alert
        type="error"
        showIcon
        message={error}
        action={
          onRetry ? (
            <Button size="small" onClick={onRetry}>
              Thử lại
            </Button>
          ) : undefined
        }
      />
    )
  }

  if (products.length === 0) {
    return (
      <Card className="!border-line !rounded-[10px]">
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyText}>
          {emptyAction}
        </Empty>
      </Card>
    )
  }

  return (
    <div className={gridClassName}>
      {products.map((product) => (
        <BookCard key={product.id} product={product} />
      ))}
    </div>
  )
}
