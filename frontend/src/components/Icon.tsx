import type { ReactNode } from 'react'

export type IconName =
  | 'home'
  | 'book'
  | 'cart'
  | 'receipt'
  | 'warehouse'
  | 'settings'
  | 'logout'
  | 'search'
  | 'menu'
  | 'chart'
  | 'user'
  | 'lock'
  | 'mail'
  | 'phone'
  | 'package'
  | 'chevron'
  | 'bookOpen'
  | 'pen'
  | 'layers'
  | 'gift'
  | 'grid'
  | 'truck'
  | 'sparkles'
  | 'pencil'
  | 'eye'
  | 'eyeOff'
  | 'check'
  | 'arrowLeft'

const PATHS: Record<IconName, ReactNode> = {
  home: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  book: <path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v18H6.5A2.5 2.5 0 0 0 4 22zM4 19.5A2.5 2.5 0 0 1 6.5 17H20" />,
  cart: (
    <>
      <path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.8a2 2 0 0 0 2-1.6L21 8H6" />
      <circle cx="10" cy="20" r="1.4" />
      <circle cx="18" cy="20" r="1.4" />
    </>
  ),
  receipt: (
    <>
      <path d="M5 3h14v18l-2.5-1.5L14 21l-2-1.5L10 21l-2.5-1.5L5 21z" />
      <path d="M9 8h6M9 12h6M9 16h3" />
    </>
  ),
  warehouse: (
    <>
      <path d="M3 10 12 4l9 6v10H3z" />
      <path d="M8 20v-6h8v6M8 17h8" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4v-.2a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.6-1H3v-4h.2a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.6V3h4v.2a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4h-.2a1.7 1.7 0 0 0-1.6 1z" />
    </>
  ),
  logout: <path d="M10 17l5-5-5-5M15 12H3M12 3h7a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1h-7" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </>
  ),
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  chart: <path d="M4 20V10M10 20V4M16 20v-7M22 20V8" />,
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  lock: (
    <>
      <rect x="4" y="10" width="16" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </>
  ),
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </>
  ),
  phone: <path d="M6 3h4l2 5-2.5 1.5a12 12 0 0 0 5 5L16 12l5 2v4a2 2 0 0 1-2.2 2A17 17 0 0 1 4 5.2 2 2 0 0 1 6 3z" />,
  package: (
    <>
      <path d="m12 2 9 5-9 5-9-5zM3 7v10l9 5 9-5V7M12 12v10" />
    </>
  ),
  chevron: <path d="m9 6 6 6-6 6" />,
  bookOpen: (
    <>
      <path d="M12 6.5C9.7 4.9 6.6 4.4 3.5 5.2v13c3.1-.8 6.2-.3 8.5 1.3 2.3-1.6 5.4-2.1 8.5-1.3v-13c-3.1-.8-6.2-.3-8.5 1.3Z" />
      <path d="M12 6.5V19.5" />
    </>
  ),
  pen: (
    <>
      <path d="m4 20 4.6-1 10.2-10.2a2.1 2.1 0 0 0-3-3L5.6 16 4 20Z" />
      <path d="m14.8 6.8 2.4 2.4" />
    </>
  ),
  layers: (
    <>
      <path d="m12 3 9 5-9 5-9-5 9-5Z" />
      <path d="m3 12 9 5 9-5M3 16l9 5 9-5" />
    </>
  ),
  gift: (
    <>
      <path d="M4 10h16v10H4V10ZM3 7h18v3H3V7ZM12 7v13" />
      <path d="M12 7S9.5 3.5 7.5 4.5 9 7 12 7ZM12 7s2.5-3.5 4.5-2.5S15 7 12 7Z" />
    </>
  ),
  grid: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.2" />
      <rect x="14" y="3" width="7" height="7" rx="1.2" />
      <rect x="3" y="14" width="7" height="7" rx="1.2" />
      <rect x="14" y="14" width="7" height="7" rx="1.2" />
    </>
  ),
  truck: (
    <>
      <path d="M3 7h11v8H3zM14 10h4l3 3v2h-7v-5Z" />
      <circle cx="7.5" cy="18" r="1.7" />
      <circle cx="17.5" cy="18" r="1.7" />
    </>
  ),
  sparkles: (
    <>
      <path d="m12 3 1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3Z" />
      <path d="m19 15 .9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9.9-2.1Z" />
      <path d="m5 16 .6 1.4L7 18l-1.4.6L5 20l-.6-1.4L3 18l1.4-.6L5 16Z" />
    </>
  ),
  pencil: (
    <>
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
      <path d="m14.5 5.5 3 3" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" />
      <circle cx="12" cy="12" r="2.7" />
    </>
  ),
  eyeOff: (
    <>
      <path d="M3 3l18 18M10.6 10.7a2 2 0 1 0 2.8 2.8" />
      <path d="M9.5 5.1A11.4 11.4 0 0 1 12 4.8c6.5 0 10 7.2 10 7.2a15.6 15.6 0 0 1-3.8 4.5M6.2 6.3C2.8 8.2 1 12 1 12s3.5 7.2 11 7.2c1.8 0 3.4-.4 4.8-1" />
    </>
  ),
  check: <path d="m5 12 4.2 4.2L19 6.5" />,
  arrowLeft: <path d="M19 12H5M12 5l-7 7 7 7" />,
}

interface IconProps {
  name: IconName
  className?: string
  size?: number
  /** Nét mảnh hơn cho sidebar; mặc định giữ nguyên các icon hiện có. */
  strokeWidth?: number
}

/** Icon SVG nội bộ, dùng currentColor — không thêm thư viện icon nào. */
export function Icon({ name, className = '', size = 18, strokeWidth = 1.8 }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  )
}
