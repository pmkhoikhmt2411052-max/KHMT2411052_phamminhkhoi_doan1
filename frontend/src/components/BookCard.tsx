import { Link } from 'react-router-dom'
import type { SanPhamPublicDto } from '../services/catalog.service'
import { formatMoneyWhole } from '../utils/money'
import { SanPhamImage } from './SanPhamImage'

interface BookCardProps {
  product: SanPhamPublicDto
}

/**
 * Thẻ sản phẩm storefront.
 * Chỉ hiển thị dữ liệu công khai có thật; không bịa đánh giá, số đã bán hay giá gốc.
 */
export function BookCard({ product }: BookCardProps) {
  const detailPath = `/san-pham/${product.id}`

  return (
    <Link
      to={detailPath}
      className="group flex h-full flex-col overflow-hidden rounded-lg bg-white transition-shadow duration-200 hover:shadow-[0_4px_20px_rgba(0,0,0,0.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      aria-label={product.tenSp}
    >
      <div className="p-3 pb-2">
        <div className="flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded-md bg-white">
          <SanPhamImage
            src={product.hinhAnh}
            alt={product.tenSp}
            fit="contain"
            className="h-full w-full object-contain"
          />
        </div>
      </div>

      <div className="flex flex-1 flex-col px-3 pb-3">
        <p
          className="line-clamp-2 min-h-[2.5rem] text-[13.5px] font-medium leading-snug text-slate-800 transition-colors group-hover:text-[#183bff]"
          title={product.tenSp}
        >
          {product.tenSp}
        </p>

        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <span className="text-base font-bold leading-none text-[#dc2626]">
            {formatMoneyWhole(product.giaBan)}
          </span>
        </div>

        {!product.conHang && (
          <div className="mt-auto pt-2">
            <span className="text-[11px] font-medium text-slate-400">Hết hàng</span>
          </div>
        )}
      </div>
    </Link>
  )
}
