import { Button, Card } from 'antd'
import { Link } from 'react-router-dom'
import type { SanPhamPublicDto } from '../services/catalog.service'
import { formatMoneyWhole } from '../utils/money'
import { DatTruocButton } from './DatTruocButton'
import { Icon } from './Icon'
import { SanPhamImage } from './SanPhamImage'
import { ThemVaoGio } from './ThemVaoGio'

interface BookCardProps {
  product: SanPhamPublicDto
}

/**
 * Card sách dùng chung cho storefront. Chỉ hiển thị dữ liệu công khai có thật:
 * không số bán, không đánh giá sao, không giá gạch ngang khi API chưa hỗ trợ.
 */
export function BookCard({ product }: BookCardProps) {
  const detailPath = `/san-pham/${product.id}`

  return (
    <Card
      hoverable
      className="group flex h-full flex-col overflow-hidden !border-line transition hover:!border-primary/40 hover:!shadow-lg"
      styles={{
        body: {
          display: 'flex',
          flex: 1,
          flexDirection: 'column',
          padding: '12px 14px 14px',
        },
      }}
      cover={
        <Link to={detailPath} className="block bg-gradient-to-b from-surface/70 to-white px-3 pt-3">
          <div className="overflow-hidden rounded-lg bg-white shadow-sm ring-1 ring-line/70">
            <SanPhamImage
              src={product.hinhAnh}
              alt={product.tenSp}
              fit="contain"
              className="aspect-[2/3] w-full"
            />
          </div>
        </Link>
      }
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[11px] font-medium uppercase tracking-wide text-muted">
          {product.danhMuc.tenDanhMuc}
        </span>
        <span
          className={`inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold ${
            product.conHang ? 'text-emerald-600' : 'text-red-500'
          }`}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-current" />
          {product.conHang ? 'Còn hàng' : 'Hết hàng'}
        </span>
      </div>

      <Link
        to={detailPath}
        className="mt-1 line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-snug text-ink transition hover:text-primary"
        title={product.tenSp}
      >
        {product.tenSp}
      </Link>

      <p className="mt-1 line-clamp-1 text-xs text-muted">
        {product.tacGia ? product.tacGia : product.maSp}
      </p>

      <div className="mt-2 text-lg font-bold text-primary">{formatMoneyWhole(product.giaBan)}</div>

      <div className="mt-auto space-y-2 pt-3">
        <div className="[&_.ant-btn]:w-full">
          <ThemVaoGio sanPhamId={product.id} disabled={!product.conHang} size="small" />
        </div>
        {/* Hết hàng: xếp dọc trên mobile để hai nút không tràn ngang. */}
        <div className={`flex gap-2 ${product.conHang ? '' : 'max-sm:flex-col'}`}>
          <Link to={detailPath} className="flex-1">
            <Button size="small" block icon={<Icon name="bookOpen" size={14} />}>
              Chi tiết
            </Button>
          </Link>
          <DatTruocButton sanPhamId={product.id} conHang={product.conHang} size="small" />
        </div>
      </div>
    </Card>
  )
}
