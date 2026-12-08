export type ReadSamplePage = {
  title: string
  /** Đường dẫn ảnh thật (public/) hoặc data URI SVG. */
  src: string
}

export type ReadSampleBook = {
  maSanPham: string
  tenSach: string
  pages: ReadSamplePage[]
}

export type ReadSampleProductInput = {
  maSp?: string | null
  tenSp?: string | null
  danhMucTen?: string | null
  moTa?: string | null
  tacGia?: string | null
  nhaXuatBan?: string | null
}

export type ReadSampleResult = {
  pages: ReadSamplePage[]
  mode: 'book' | 'stationery'
  label: string
}

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function toDataUri(svg: string): string {
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`
}

function cleanText(value: string | null | undefined): string {
  return (value ?? '').replace(/\s+/g, ' ').trim()
}

function wrapText(text: string, maxChars: number, maxLines = 99): string[] {
  const normalized = cleanText(text)
  if (!normalized) return []
  const words = normalized.split(' ')
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const next = current ? `${current} ${word}` : word
    if (next.length > maxChars && current) {
      lines.push(current)
      if (lines.length >= maxLines) return lines
      current = word
    } else {
      current = next
    }
  }
  if (current && lines.length < maxLines) lines.push(current)
  return lines
}

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

type PageOptions = {
  book: string
  kicker?: string
  title: string
  lines: string[]
  pageNum: number
  totalPages: number
  note?: string
}

function makeBookPage({ book, kicker, title, lines, pageNum, totalPages, note }: PageOptions): string {
  const safeLines = lines.slice(0, 18).map((line, index) => {
    const y = 330 + index * 34
    const isHeading = line.startsWith('## ')
    const isBullet = line.startsWith('- ')
    const text = isHeading ? line.slice(3) : line
    const weight = isHeading ? 700 : 400
    const size = isHeading ? 24 : 20
    const fill = isHeading ? '#1f2937' : '#334155'
    const indent = isBullet ? 90 : 72
    return `<text x="${indent}" y="${y}" font-family="Georgia, 'Times New Roman', serif" font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(text)}</text>`
  })

  const noteBlock = note
    ? `<text x="400" y="1015" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="14" fill="#94a3b8">${esc(note)}</text>`
    : ''

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1131" viewBox="0 0 800 1131">
  <defs>
    <linearGradient id="paper" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fffefb"/>
      <stop offset="100%" stop-color="#fbf7f1"/>
    </linearGradient>
  </defs>
  <rect width="800" height="1131" fill="url(#paper)"/>
  <rect x="44" y="44" width="712" height="1043" fill="none" stroke="#e7e0d6" stroke-width="1.5"/>
  <rect x="58" y="58" width="684" height="1015" fill="none" stroke="#efe8dd" stroke-width="1"/>
  <text x="400" y="110" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="13" letter-spacing="2" fill="#94a3b8">${esc(book.toUpperCase())}</text>
  <line x1="120" y1="132" x2="680" y2="132" stroke="#e5ddd2" stroke-width="1"/>
  ${kicker ? `<text x="400" y="190" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="15" letter-spacing="3" fill="#b45309">${esc(kicker)}</text>` : ''}
  <text x="400" y="${kicker ? 238 : 220}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="38" font-weight="700" fill="#1e293b">${esc(title)}</text>
  <line x1="300" y1="262" x2="500" y2="262" stroke="#d7cfc2" stroke-width="1.5"/>
  ${safeLines.join('\n  ')}
  ${noteBlock}
  <line x1="120" y1="1042" x2="680" y2="1042" stroke="#e5ddd2" stroke-width="1"/>
  <text x="400" y="1075" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="14" fill="#64748b">Trang đọc thử ${pageNum} / ${totalPages}</text>
</svg>`

  return toDataUri(svg)
}

function makeDropCapPage(opts: {
  book: string
  kicker?: string
  title: string
  paragraph: string
  restLines: string[]
  pageNum: number
  totalPages: number
  note?: string
}): string {
  const { book, kicker, title, paragraph, restLines, pageNum, totalPages, note } = opts
  const clean = cleanText(paragraph)
  const first = clean.charAt(0) || 'C'
  const remain = clean.slice(1)
  const firstLine = remain.slice(0, 42)
  const remainingText = remain.slice(firstLine.length).trim()
  const wrappedRemain = wrapText(remainingText, 54, 4)
  const extra = restLines.slice(0, 10)

  const bodyLines: string[] = []
  // first line after drop cap
  bodyLines.push(`<text x="150" y="360" font-family="Georgia, 'Times New Roman', serif" font-size="20" fill="#334155">${esc(firstLine)}</text>`)
  // next 2 lines indented to the right of drop cap
  wrappedRemain.slice(0, 2).forEach((line, i) => {
    bodyLines.push(`<text x="150" y="${394 + i * 34}" font-family="Georgia, 'Times New Roman', serif" font-size="20" fill="#334155">${esc(line)}</text>`)
  })
  // remaining lines full width
  const tail = wrappedRemain.slice(2)
  const combined = [...tail, ...(extra.length ? [''] : []), ...extra]
  combined.slice(0, 12).forEach((line, i) => {
    const y = 462 + i * 34
    const isHeading = line.startsWith('## ')
    const text = isHeading ? line.slice(3) : line
    bodyLines.push(`<text x="72" y="${y}" font-family="Georgia, 'Times New Roman', serif" font-size="${isHeading ? 24 : 20}" font-weight="${isHeading ? 700 : 400}" fill="${isHeading ? '#1f2937' : '#334155'}">${esc(text)}</text>`)
  })

  const noteBlock = note
    ? `<text x="400" y="1015" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="14" fill="#94a3b8">${esc(note)}</text>`
    : ''

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1131" viewBox="0 0 800 1131">
  <defs>
    <linearGradient id="paper" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fffefb"/>
      <stop offset="100%" stop-color="#fbf7f1"/>
    </linearGradient>
  </defs>
  <rect width="800" height="1131" fill="url(#paper)"/>
  <rect x="44" y="44" width="712" height="1043" fill="none" stroke="#e7e0d6" stroke-width="1.5"/>
  <rect x="58" y="58" width="684" height="1015" fill="none" stroke="#efe8dd" stroke-width="1"/>
  <text x="400" y="110" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="13" letter-spacing="2" fill="#94a3b8">${esc(book.toUpperCase())}</text>
  <line x1="120" y1="132" x2="680" y2="132" stroke="#e5ddd2" stroke-width="1"/>
  ${kicker ? `<text x="400" y="190" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="15" letter-spacing="3" fill="#b45309">${esc(kicker)}</text>` : ''}
  <text x="400" y="238" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="38" font-weight="700" fill="#1e293b">${esc(title)}</text>
  <line x1="300" y1="262" x2="500" y2="262" stroke="#d7cfc2" stroke-width="1.5"/>
  <text x="72" y="430" font-family="Georgia, 'Times New Roman', serif" font-size="96" font-weight="700" fill="#183bff">${esc(first)}</text>
  ${bodyLines.join('\n  ')}
  ${noteBlock}
  <line x1="120" y1="1042" x2="680" y2="1042" stroke="#e5ddd2" stroke-width="1"/>
  <text x="400" y="1075" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="14" fill="#64748b">Trang đọc thử ${pageNum} / ${totalPages}</text>
</svg>`

  return toDataUri(svg)
}

function makeInfoCardPage(opts: {
  brand: string
  kicker?: string
  title: string
  sections: Array<{ label: string; value: string }>
  note?: string
  pageNum: number
  totalPages: number
  accent?: string
}): string {
  const { brand, kicker, title, sections, note, pageNum, totalPages, accent = '#183bff' } = opts
  const rows = sections.slice(0, 8).map((s, i) => {
    const y = 340 + i * 78
    const valueLines = wrapText(s.value, 46, 2)
    const valueSvg = valueLines
      .map((line, li) => `<text x="120" y="${y + 34 + li * 26}" font-family="Arial, Helvetica, sans-serif" font-size="18" fill="#334155">${esc(line)}</text>`)
      .join('')
    return `
  <rect x="92" y="${y - 18}" width="616" height="68" rx="10" fill="#f8fafc" stroke="#e5e7eb"/>
  <text x="120" y="${y + 6}" font-family="Arial, Helvetica, sans-serif" font-size="13" font-weight="700" letter-spacing="1" fill="${accent}">${esc(s.label.toUpperCase())}</text>
  ${valueSvg}`
  })

  const noteBlock = note
    ? `<text x="400" y="1015" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="14" fill="#94a3b8">${esc(note)}</text>`
    : ''

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1131" viewBox="0 0 800 1131">
  <defs>
    <linearGradient id="paper" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="100%" stop-color="#f7f9fc"/>
    </linearGradient>
  </defs>
  <rect width="800" height="1131" fill="url(#paper)"/>
  <rect x="44" y="44" width="712" height="1043" rx="18" fill="none" stroke="#dbe3f0" stroke-width="1.5"/>
  <rect x="44" y="44" width="712" height="120" rx="18" fill="${accent}" opacity="0.08"/>
  <text x="400" y="102" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="13" letter-spacing="2" fill="#64748b">${esc(brand.toUpperCase())}</text>
  ${kicker ? `<text x="400" y="170" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="14" letter-spacing="3" fill="${accent}">${esc(kicker)}</text>` : ''}
  <text x="400" y="225" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="38" font-weight="700" fill="#1e293b">${esc(title)}</text>
  <line x1="280" y1="248" x2="520" y2="248" stroke="#cbd5e1" stroke-width="1.5"/>
  ${rows.join('\n')}
  ${noteBlock}
  <line x1="120" y1="1042" x2="680" y2="1042" stroke="#e2e8f0" stroke-width="1"/>
  <text x="400" y="1075" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="14" fill="#64748b">Trang xem chi tiết ${pageNum} / ${totalPages}</text>
</svg>`
  return toDataUri(svg)
}

/**
 * Tầng 1 (Ảnh thật): Khai báo ảnh thật trong `frontend/public/read-sample/` theo mã sản phẩm.
 * Ví dụ:
 * SP037: [
 *   { title: 'Mục lục', src: '/read-sample/sp037-muc-luc.png' },
 *   { title: 'Chương 1', src: '/read-sample/sp037-chuong-1.png' },
 * ]
 */
const REAL_IMAGE_SAMPLES: Record<string, ReadSamplePage[]> = {
  SP001: [
    { title: 'Ảnh xem trước 1', src: '/read-sample/sp001-2.jpg' },
    { title: 'Ảnh xem trước 2', src: '/read-sample/sp001-3.jpg' },
    { title: 'Ảnh xem trước 3', src: '/read-sample/sp001-4.jpg' },
    { title: 'Ảnh xem trước 4', src: '/read-sample/sp001-5.jpg' },
    { title: 'Ảnh xem trước 5', src: '/read-sample/sp001-6.jpg' },
    { title: 'Ảnh xem trước 6', src: '/read-sample/sp001-7.jpg' },
    { title: 'Ảnh xem trước 7', src: '/read-sample/sp001-8.jpg' },
    { title: 'Ảnh xem trước 8', src: '/read-sample/sp001-9.jpg' },
    { title: 'Ảnh xem trước 9', src: '/read-sample/sp001-10.jpg' },
    { title: 'Ảnh xem trước 10', src: '/read-sample/sp001-11.jpg' },
  ],
  SP002: [
    { title: 'Ảnh xem trước 1', src: '/read-sample/sp002-2.jpg' },
    { title: 'Ảnh xem trước 2', src: '/read-sample/sp002-3.jpg' },
    { title: 'Ảnh xem trước 3', src: '/read-sample/sp002-4.jpg' },
  ],
  SP003: [
    { title: 'Ảnh xem trước 1', src: '/read-sample/sp003-2.jpg' },
    { title: 'Ảnh xem trước 2', src: '/read-sample/sp003-4.jpg' },
    { title: 'Ảnh xem trước 3', src: '/read-sample/sp003-5.jpg' },
  ],
  SP004: [
    { title: 'Ảnh xem trước 1', src: '/read-sample/sp004-2.jpg' },
    { title: 'Ảnh xem trước 2', src: '/read-sample/sp004-3.jpg' },
    { title: 'Ảnh xem trước 3', src: '/read-sample/sp004-4.jpg' },
    { title: 'Ảnh xem trước 4', src: '/read-sample/sp004-5.jpg' },
  ],
  SP005: [
    { title: 'Ảnh xem trước 1', src: '/read-sample/sp005-2.jpg' },
    { title: 'Ảnh xem trước 2', src: '/read-sample/sp005-3.jpg' },
  ],
  SP009: [
    { title: 'Ảnh xem trước 1', src: '/read-sample/sp009-2.jpg' },
    { title: 'Ảnh xem trước 2', src: '/read-sample/sp009-3.jpg' },
    { title: 'Ảnh xem trước 3', src: '/read-sample/sp009-4.jpg' },
  ],
  SP011: [
    { title: 'Ảnh xem trước 1', src: '/read-sample/sp011-2.jpg' },
    { title: 'Ảnh xem trước 2', src: '/read-sample/sp011-3.jpg' },
    { title: 'Ảnh xem trước 3', src: '/read-sample/sp011-4.jpg' },
    { title: 'Ảnh xem trước 4', src: '/read-sample/sp011-5.jpg' },
  ],
  SP012: [
    { title: 'Ảnh xem trước 1', src: '/read-sample/sp012-2.jpg' },
    { title: 'Ảnh xem trước 2', src: '/read-sample/sp012-3.jpg' },
    { title: 'Ảnh xem trước 3', src: '/read-sample/sp012-4.jpg' },
  ],
  SP013: [
    { title: 'Ảnh xem trước 1', src: '/read-sample/SP013.jpg' },
    { title: 'Ảnh xem trước 2', src: '/read-sample/sp013-2.jpg' },
    { title: 'Ảnh xem trước 3', src: '/read-sample/sp013-3.jpg' },
    { title: 'Ảnh xem trước 4', src: '/read-sample/sp013-4.jpg' },
    { title: 'Ảnh xem trước 5', src: '/read-sample/sp013-5.jpg' },
  ],
  SP014: [
    { title: 'Ảnh xem trước 1', src: '/read-sample/sp014-2.jpg' },
    { title: 'Ảnh xem trước 2', src: '/read-sample/sp014-3.jpg' },
    { title: 'Ảnh xem trước 3', src: '/read-sample/sp014-4.jpg' },
  ],
  SP016: [
    { title: 'Ảnh xem trước 1', src: '/read-sample/sp016-2.jpg' },
    { title: 'Ảnh xem trước 2', src: '/read-sample/sp016-3.jpg' },
  ],
  SP017: [
    { title: 'Ảnh xem trước 1', src: '/read-sample/sp017-2.jpg' },
    { title: 'Ảnh xem trước 2', src: '/read-sample/sp017-3.jpg' },
  ],
  SP018: [
    { title: 'Ảnh xem trước 1', src: '/read-sample/sp018-2.jpg' },
    { title: 'Ảnh xem trước 2', src: '/read-sample/sp018-3.jpg' },
  ],
  SP019: [
    { title: 'Ảnh xem trước 1', src: '/read-sample/sp019-2.jpg' },
    { title: 'Ảnh xem trước 2', src: '/read-sample/sp019-3.jpg' },
  ],
  SP020: [
    { title: 'Ảnh xem trước 1', src: '/read-sample/sp020-2.jpg' },
    { title: 'Ảnh xem trước 2', src: '/read-sample/sp020-3.jpg' },
  ],
  SP025: [
    { title: 'Ảnh xem trước 1', src: '/read-sample/sp025-2.jpg' },
    { title: 'Ảnh xem trước 2', src: '/read-sample/sp025-3.jpg' },
    { title: 'Ảnh xem trước 3', src: '/read-sample/sp025-4.jpg' },
  ],
  SP026: [
    { title: 'Ảnh xem trước 1', src: '/read-sample/sp026-2.jpg' },
    { title: 'Ảnh xem trước 2', src: '/read-sample/sp026-3.jpg' },
  ],
  SP027: [
    { title: 'Ảnh xem trước 1', src: '/read-sample/sp027-2.jpg' },
    { title: 'Ảnh xem trước 2', src: '/read-sample/sp027-3.jpg' },
    { title: 'Ảnh xem trước 3', src: '/read-sample/sp027-4.jpg' },
  ],
  SP029: [
    { title: 'Ảnh xem trước 1', src: '/read-sample/sp029-2.jpg' },
    { title: 'Ảnh xem trước 2', src: '/read-sample/sp029-3.jpg' },
    { title: 'Ảnh xem trước 3', src: '/read-sample/sp029-4.jpg' },
    { title: 'Ảnh xem trước 4', src: '/read-sample/sp029-5.jpg' },
  ],
  SP030: [
    { title: 'Ảnh xem trước 1', src: '/read-sample/sp030-2.jpg' },
    { title: 'Ảnh xem trước 2', src: '/read-sample/sp030-3.jpg' },
  ],
  SP031: [
    { title: 'Ảnh xem trước 1', src: '/read-sample/sp031-2.jpg' },
    { title: 'Ảnh xem trước 2', src: '/read-sample/sp031-3.jpg' },
  ],
  SP032: [
    { title: 'Ảnh xem trước 1', src: '/read-sample/sp032-2.jpg' },
    { title: 'Ảnh xem trước 2', src: '/read-sample/sp032-3.jpg' },
  ],
  SP033: [
    { title: 'Ảnh xem trước 1', src: '/read-sample/sp033-2.jpg' },
    { title: 'Ảnh xem trước 2', src: '/read-sample/sp033-3.jpg' },
  ],
  SP034: [
    { title: 'Ảnh xem trước 1', src: '/read-sample/sp034-2.jpg' },
    { title: 'Ảnh xem trước 2', src: '/read-sample/sp034-3.jpg' },
    { title: 'Ảnh xem trước 3', src: '/read-sample/sp034-4.jpg' },
  ],
  SP035: [
    { title: 'Ảnh xem trước 1', src: '/read-sample/sp035-2.jpg' },
    { title: 'Ảnh xem trước 2', src: '/read-sample/sp035-3.jpg' },
    { title: 'Ảnh xem trước 3', src: '/read-sample/sp035-4.jpg' },
    { title: 'Ảnh xem trước 4', src: '/read-sample/sp035-5.jpg' },
  ],
  SP036: [
    { title: 'Ảnh xem trước 1', src: '/read-sample/sp036-2.jpg' },
    { title: 'Ảnh xem trước 2', src: '/read-sample/sp036-3.jpg' },
    { title: 'Ảnh xem trước 3', src: '/read-sample/sp036-4.jpg' },
    { title: 'Ảnh xem trước 4', src: '/read-sample/sp036-5.jpg' },
  ],
  SP037: [
    { title: 'Ảnh xem trước 1', src: '/read-sample/sp037-2.jpg' },
    { title: 'Ảnh xem trước 2', src: '/read-sample/sp037-3.jpg' },
    { title: 'Ảnh xem trước 3', src: '/read-sample/sp037-4.jpg' },
  ],
  SP038: [
    { title: 'Ảnh xem trước 1', src: '/read-sample/sp038-2.jpg' },
    { title: 'Ảnh xem trước 2', src: '/read-sample/sp038-3.jpg' },
    { title: 'Ảnh xem trước 3', src: '/read-sample/sp038-4.jpg' },
    { title: 'Ảnh xem trước 4', src: '/read-sample/sp038-5.jpg' },
    { title: 'Ảnh xem trước 5', src: '/read-sample/sp038-6.jpg' },
    { title: 'Ảnh xem trước 6', src: '/read-sample/sp038-7.jpg' },
    { title: 'Ảnh xem trước 7', src: '/read-sample/sp038-8.jpg' },
    { title: 'Ảnh xem trước 8', src: '/read-sample/sp038-9.jpg' },
  ],
}

/**
 * Tầng 2 (Cấu hình riêng theo mã/tên): giữ các đầu sách đã cấu hình chi tiết.
 * Các trang dùng SVG Data URI UTF-8 nên luôn hiển thị sắc nét, không vỡ ảnh.
 */
const SP037_PAGES: ReadSamplePage[] = [
  {
    title: 'Mục lục',
    src: makeBookPage({
      book: 'Tâm lý học tội phạm',
      kicker: 'ĐỌC THỬ',
      title: 'Mục lục',
      pageNum: 1,
      totalPages: 4,
      lines: [
        '## Phần I — Nhập môn tâm lý học tội phạm',
        '- Chương 1: Tâm lý học tội phạm là gì? ........................ 07',
        '- Chương 2: Lịch sử và phạm vi nghiên cứu .................... 23',
        '',
        '## Phần II — Phác họa chân dung kẻ phạm tội',
        '- Chương 3: Phương pháp lập hồ sơ tội phạm .................. 41',
        '- Chương 4: Dấu hiệu hành vi tại hiện trường ................. 59',
        '- Chương 5: Động cơ và mô hình hành vi ........................ 77',
        '',
        '## Phần III — Tâm lý nạn nhân và phòng ngừa',
        '- Chương 6: Tâm lý nạn nhân và sự phục hồi ................... 95',
        '- Chương 7: Đánh giá nguy cơ tái phạm ........................ 113',
      ],
      note: 'Nội dung mục lục là bản demo minh họa cho tính năng đọc thử.',
    }),
  },
  {
    title: 'Lời mở đầu',
    src: makeBookPage({
      book: 'Tâm lý học tội phạm',
      kicker: 'LỜI MỞ ĐẦU',
      title: 'Hiểu hành vi để phòng ngừa',
      pageNum: 2,
      totalPages: 4,
      lines: [
        'Tại sao một người bình thường có thể bước qua ranh giới',
        'của pháp luật? Câu hỏi ấy không chỉ dành cho điều tra viên,',
        'mà còn cho bất kỳ ai muốn hiểu sâu hơn về con người.',
        '',
        'Tâm lý học tội phạm giúp chúng ta nhìn nhận hành vi phạm tội',
        'dưới lăng kính khoa học: từ động cơ, hoàn cảnh, đến các dấu',
        'hiệu lặp lại trong cách một cá nhân suy nghĩ và hành động.',
        '',
        'Cuốn sách này không nhằm giật gân. Mục tiêu của nó là cung',
        'cấp một cách tiếp cận thận trọng, dựa trên bằng chứng, để',
        'độc giả hiểu cách các chuyên gia phân tích hồ sơ vụ án và',
        'xây dựng bức chân dung tâm lý của nghi phạm.',
      ],
      note: 'Trang demo trích nội dung giới thiệu, trình bày lại cho mục đích minh họa.',
    }),
  },
  {
    title: 'Chương 1',
    src: makeBookPage({
      book: 'Tâm lý học tội phạm',
      kicker: 'CHƯƠNG 1',
      title: 'Tâm lý học tội phạm là gì?',
      pageNum: 3,
      totalPages: 4,
      lines: [
        'Tâm lý học tội phạm là lĩnh vực nghiên cứu mối liên hệ giữa',
        'các quá trình tâm lý và hành vi phạm tội. Thay vì chỉ hỏi',
        '"ai đã làm điều đó", nhà tâm lý học còn hỏi "vì sao họ làm',
        'như vậy" và "điều gì làm tăng khả năng hành vi lặp lại".',
        '',
        'Trong thực tiễn, việc phác họa chân dung kẻ phạm tội không',
        'phải là một phép suy đoán thần bí. Đó là quá trình tổng hợp',
        'dữ liệu: hiện trường, trình tự hành vi, đặc điểm nạn nhân,',
        'và các mẫu hành vi đã được ghi nhận trong những vụ án tương tự.',
        '',
        'Một hồ sơ tâm lý tốt không đưa ra kết luận vội vàng; nó nêu',
        'ra những giả thuyết có thể kiểm chứng và giúp thu hẹp phạm vi',
        'điều tra một cách có trách nhiệm.',
      ],
    }),
  },
  {
    title: 'Chương 2 (trích đoạn)',
    src: makeBookPage({
      book: 'Tâm lý học tội phạm',
      kicker: 'CHƯƠNG 2 — TRÍCH ĐOẠN',
      title: 'Dấu hiệu hành vi tại hiện trường',
      pageNum: 4,
      totalPages: 4,
      lines: [
        'Mỗi hiện trường đều kể một câu chuyện. Cách một hành vi được',
        'thực hiện — có tổ chức hay bộc phát, có chuẩn bị hay ngẫu',
        'nhiên — thường phản ánh trạng thái tâm lý của người gây án.',
        '',
        'Các chuyên gia phân biệt giữa "chữ ký hành vi" và "modus',
        'operandi" (cách thức gây án). Cách thức có thể thay đổi khi',
        'kẻ phạm tội học hỏi, nhưng chữ ký hành vi thường bộc lộ nhu',
        'cầu tâm lý sâu hơn và khó thay đổi hơn theo thời gian.',
        '',
        'Hiểu đúng các dấu hiệu này giúp cơ quan điều tra tránh những',
        'kết luận cảm tính, đồng thời xây dựng chiến lược tiếp cận',
        'phù hợp khi thẩm vấn hoặc đánh giá mức độ nguy hiểm.',
      ],
      note: 'Bản demo phục vụ trải nghiệm đọc thử trên BookMark.',
    }),
  },
]

const SP038_PAGES: ReadSamplePage[] = [
  {
    title: 'Mục lục',
    src: makeBookPage({
      book: 'Tâm lý học 101',
      kicker: 'ĐỌC THỬ',
      title: 'Mục lục',
      pageNum: 1,
      totalPages: 3,
      lines: [
        '## Các nền tảng của tâm lý học',
        '- 1. Tâm lý học nghiên cứu điều gì? ........................ 01',
        '- 2. Hành vi và nhận thức ................................... 15',
        '- 3. Cảm xúc và động lực .................................... 31',
        '',
        '## Tâm lý học trong đời sống',
        '- 4. Trí nhớ và sự chú ý .................................... 47',
        '- 5. Ra quyết định .......................................... 63',
        '- 6. Tâm lý học xã hội ...................................... 79',
      ],
      note: 'Nội dung mục lục là bản demo minh họa cho tính năng đọc thử.',
    }),
  },
  {
    title: 'Lời mở đầu',
    src: makeBookPage({
      book: 'Tâm lý học 101',
      kicker: 'LỜI MỞ ĐẦU',
      title: 'Khám phá bộ máy tâm trí',
      pageNum: 2,
      totalPages: 3,
      lines: [
        'Tâm lý học không phải là thứ xa vời chỉ nằm trong phòng thí',
        'nghiệm. Nó hiện diện trong cách ta nhớ, cảm, quyết định và',
        'tương tác với người khác mỗi ngày.',
        '',
        'Cuốn sách này giới thiệu những khái niệm cốt lõi của tâm lý',
        'học theo cách dễ tiếp cận, giúp bạn có một bản đồ cơ bản về',
        'cách bộ não và hành vi con người vận hành.',
        '',
        'Khi hiểu được những nguyên lý nền tảng, bạn có thể quan sát',
        'bản thân rõ hơn, giao tiếp tốt hơn và đưa ra lựa chọn sáng',
        'suốt hơn trong cuộc sống.',
      ],
    }),
  },
  {
    title: 'Chương 1',
    src: makeBookPage({
      book: 'Tâm lý học 101',
      kicker: 'CHƯƠNG 1',
      title: 'Tâm lý học nghiên cứu điều gì?',
      pageNum: 3,
      totalPages: 3,
      lines: [
        'Tâm lý học là khoa học nghiên cứu hành vi và các quá trình',
        'tâm trí. "Hành vi" là những gì có thể quan sát được; "tâm trí"',
        'là những trải nghiệm bên trong như suy nghĩ, cảm xúc và ký ức.',
        '',
        'Một trong những câu hỏi lớn của tâm lý học là: điều gì khiến',
        'con người hành động theo cách họ đang hành động? Để trả lời,',
        'các nhà nghiên cứu kết hợp quan sát, thí nghiệm và phân tích',
        'dữ liệu để tìm ra quy luật đáng tin cậy.',
      ],
      note: 'Bản demo phục vụ trải nghiệm đọc thử trên BookMark.',
    }),
  },
]

const SP036_PAGES: ReadSamplePage[] = [
  {
    title: 'Mục lục',
    src: makeBookPage({
      book: 'Dế Mèn phiêu lưu ký',
      kicker: 'ĐỌC THỬ',
      title: 'Mục lục',
      pageNum: 1,
      totalPages: 3,
      lines: [
        '## Hành trình của Dế Mèn',
        '- I. Tôi sống độc lập từ thuở bé ............................ 01',
        '- II. Bài học đầu đời ....................................... 12',
        '- III. Những cuộc phiêu lưu mới ............................. 27',
        '',
        '## Bạn bè và thử thách',
        '- IV. Gặp Dế Trũi ........................................... 41',
        '- V. Qua vùng đất lạ ........................................ 56',
        '- VI. Trở về và trưởng thành ................................ 71',
      ],
      note: 'Nội dung mục lục là bản demo minh họa cho tính năng đọc thử.',
    }),
  },
  {
    title: 'Lời mở đầu',
    src: makeBookPage({
      book: 'Dế Mèn phiêu lưu ký',
      kicker: 'LỜI MỞ ĐẦU',
      title: 'Một cuộc phiêu lưu nhỏ bé',
      pageNum: 2,
      totalPages: 3,
      lines: [
        'Dế Mèn là một chú dế cường tráng, bướng bỉnh nhưng giàu lòng',
        'tự trọng. Từ một sai lầm tuổi trẻ, Mèn bắt đầu hành trình',
        'đi xa, gặp gỡ những người bạn mới và học cách trưởng thành.',
        '',
        'Câu chuyện của Tô Hoài không chỉ là chuyến phiêu lưu trong',
        'thế giới côn trùng, mà còn là bài học về tình bạn, trách',
        'nhiệm và sự can đảm nhận lỗi.',
      ],
    }),
  },
  {
    title: 'Chương 1 (trích đoạn)',
    src: makeBookPage({
      book: 'Dế Mèn phiêu lưu ký',
      kicker: 'CHƯƠNG I — TRÍCH ĐOẠN',
      title: 'Tôi sống độc lập từ thuở bé',
      pageNum: 3,
      totalPages: 3,
      lines: [
        'Tôi sống độc lập từ thuở bé. Ấy là tục lệ lâu đời trong họ',
        'nhà dế chúng tôi. Vừa ra đời, những đứa trẻ đã phải tự lo',
        'lấy thân mình, không dựa dẫm vào cha mẹ.',
        '',
        'Tôi cắt lá cỏ làm cửa, đào hang nằm ngủ ấm áp. Buổi sáng, tôi',
        'tập luyện đôi càng, chiều chiều đi dạo khắp bờ cỏ, cảm thấy',
        'mình khỏe mạnh và sung sướng lạ thường.',
        '',
        'Chính sự kiêu ngạo tuổi trẻ đã đưa tôi đến một bài học đắt giá.',
      ],
      note: 'Đoạn trích minh họa cho tính năng đọc thử (trình bày lại ngắn gọn).',
    }),
  },
]

const CUSTOM_BOOKS: ReadSampleBook[] = [
  { maSanPham: 'SP037', tenSach: 'Tâm lý học tội phạm: Phác họa chân dung kẻ phạm tội', pages: SP037_PAGES },
  { maSanPham: 'SP038', tenSach: 'Tâm lý học 101', pages: SP038_PAGES },
  { maSanPham: 'SP036', tenSach: 'Dế Mèn phiêu lưu ký', pages: SP036_PAGES },
]

function detectMode(product: ReadSampleProductInput): 'book' | 'stationery' {
  const cat = normalize(product.danhMucTen ?? '')
  const name = normalize(product.tenSp ?? '')
  const hay = `${cat} ${name}`

  const bookKeywords = [
    'sach', 'truyen', 'manga', 'tieu thuyet', 'tam ly', 'ky nang', 'van hoc', 'kinh te',
    'thieu nhi', 'giao khoa', 'ngoai ngu', 'light novel', 'tac pham', 'tieu su', 'hoi ky',
    'triet hoc', 'khoa hoc', 'lich su', 'giao trinh', 'sach giao khoa',
  ]
  if (bookKeywords.some((kw) => hay.includes(kw))) return 'book'

  const stationeryKeywords = [
    'but', 'vo', 'so tay', 'may tinh', 'balo', 'ba lo', 'dung cu', 'van phong pham',
    'qua tang', 'thuoc ke', 'hop but', 'bia', 'tui', 'binh nuoc', 'den hoc', 'phan mau',
    'muc in', 'giay in', 'sticker', 'keo dan', 'bang keo', 'cap sach', 'compa', 'tay', 'got but',
  ]
  if (stationeryKeywords.some((kw) => hay.includes(kw))) return 'stationery'

  // Mặc định coi là sách/tài liệu để ưu tiên trải nghiệm đọc thử.
  return 'book'
}

function findCustomSample(code: string, tenSp?: string | null): ReadSamplePage[] | null {
  if (code) {
    const byCode = CUSTOM_BOOKS.find((book) => book.maSanPham.toUpperCase() === code)
    if (byCode) return byCode.pages
  }
  const name = normalize(tenSp ?? '')
  if (!name) return null
  const byName = CUSTOM_BOOKS.find((book) => {
    const bookName = normalize(book.tenSach)
    return name.includes(bookName) || bookName.includes(name)
  })
  return byName?.pages ?? null
}

function generateBookPages(p: ReadSampleProductInput): ReadSamplePage[] {
  const title = cleanText(p.tenSp) || 'Sản phẩm BookMark'
  const author = cleanText(p.tacGia) || 'Đang cập nhật'
  const publisher = cleanText(p.nhaXuatBan) || 'Đang cập nhật'
  const category = cleanText(p.danhMucTen) || 'Sách'
  const code = cleanText(p.maSp) || 'Đang cập nhật'
  const desc = cleanText(p.moTa)
  const shortTitle = title.length > 42 ? `${title.slice(0, 39).trim()}…` : title

  const introBase = desc
    ? desc
    : `${title} là ấn phẩm thuộc danh mục ${category} được BookMark tuyển chọn, phù hợp cho độc giả muốn khám phá thêm kiến thức và trải nghiệm đọc chất lượng.`
  const introLines = wrapText(introBase, 54, 10)
  if (desc && desc.length < 140) {
    introLines.push('')
    introLines.push(...wrapText(`Tác phẩm mang đến góc nhìn gần gũi, nội dung mạch lạc và giá trị tham khảo thiết thực cho người đọc quan tâm đến chủ đề ${category.toLowerCase()}.`, 54, 3))
  }

  const excerptSource = desc
    ? desc
    : `${title} mở ra một hành trình khám phá đầy hứng thú. Mỗi phần nội dung được trình bày mạch lạc, giúp người đọc dễ dàng tiếp cận chủ đề và cảm nhận giá trị mà tác phẩm mang lại. Qua từng trang sách, bạn sẽ tìm thấy những ý tưởng mới mẻ, những câu chuyện gần gũi và cảm hứng để tiếp tục đọc sâu hơn.`

  const toc = [
    '## Phần I — Khởi đầu',
    '- Chương 1: Mở đầu và bối cảnh chủ đề ...................... 01',
    '- Chương 2: Những khái niệm / nhân vật chính ............... 15',
    '',
    `## Phần II — Nội dung chính (${category})`,
    '- Chương 3: Diễn biến và ý tưởng trọng tâm ................. 31',
    '- Chương 4: Điểm nhấn và tình huống tiêu biểu .............. 49',
    '- Chương 5: Bài học / thông điệp cốt lõi .................... 67',
    '',
    '## Phần III — Tổng kết',
    '- Chương 6: Ứng dụng và suy ngẫm ............................ 85',
    '- Phụ lục / Ghi chú ......................................... 99',
  ]

  return [
    {
      title: 'Thông tin xuất bản',
      src: makeBookPage({
        book: shortTitle,
        kicker: 'THÔNG TIN ẤN PHẨM',
        title: 'Trang thông tin xuất bản',
        pageNum: 1,
        totalPages: 4,
        lines: [
          `Tên sách: ${title}`,
          `Tác giả: ${author}`,
          `Nhà xuất bản / Nhà cung cấp: ${publisher}`,
          `Danh mục: ${category}`,
          `Mã ấn phẩm: ${code}`,
          '',
          '## Cam kết từ BookMark',
          '- Sản phẩm chính hãng, thông tin hiển thị rõ ràng.',
          '- Đóng gói cẩn thận, giao hàng nhanh toàn quốc.',
          '- Hỗ trợ đổi trả theo chính sách cửa hàng.',
        ],
        note: 'Thông tin được tổng hợp tự động từ dữ liệu sản phẩm BookMark.',
      }),
    },
    {
      title: 'Mục lục tổng quan',
      src: makeBookPage({
        book: shortTitle,
        kicker: 'MỤC LỤC',
        title: 'Mục lục tổng quan',
        pageNum: 2,
        totalPages: 4,
        lines: toc,
        note: 'Mục lục minh họa tự động theo thể loại sách để hỗ trợ đọc thử.',
      }),
    },
    {
      title: 'Lời giới thiệu',
      src: makeBookPage({
        book: shortTitle,
        kicker: 'LỜI GIỚI THIỆU',
        title: 'Giới thiệu nội dung',
        pageNum: 3,
        totalPages: 4,
        lines: introLines.slice(0, 16),
        note: desc ? 'Nội dung trích từ mô tả sản phẩm trên BookMark.' : 'Nội dung giới thiệu được tạo tự động từ thông tin sản phẩm.',
      }),
    },
    {
      title: 'Chương 1 — Trích đoạn đọc thử',
      src: makeDropCapPage({
        book: shortTitle,
        kicker: 'CHƯƠNG 1 — ĐỌC THỬ',
        title: 'Mở đầu câu chuyện',
        paragraph: excerptSource,
        restLines: [
          '## Gợi ý đọc',
          `- Thể loại: ${category}.`,
          author !== 'Đang cập nhật' ? `- Tác giả: ${author}.` : '- Tác phẩm được BookMark chọn lọc cho bạn đọc.',
          '- Xem tiếp nội dung đầy đủ trong bản sách chính thức.',
        ],
        pageNum: 4,
        totalPages: 4,
        note: 'Trang đọc thử minh họa bố cục sách; nội dung đầy đủ có trong ấn phẩm.',
      }),
    },
  ]
}

function generateStationeryPages(p: ReadSampleProductInput): ReadSamplePage[] {
  const title = cleanText(p.tenSp) || 'Sản phẩm BookMark'
  const category = cleanText(p.danhMucTen) || 'Văn phòng phẩm'
  const code = cleanText(p.maSp) || 'Đang cập nhật'
  const publisher = cleanText(p.nhaXuatBan) || 'BookMark / Nhà cung cấp chính hãng'
  const desc = cleanText(p.moTa)
  const shortTitle = title.length > 42 ? `${title.slice(0, 39).trim()}…` : title

  const overview = desc || `${title} là sản phẩm thuộc nhóm ${category.toLowerCase()}, được BookMark lựa chọn để đáp ứng nhu cầu học tập và làm việc hằng ngày.`
  const specs = desc
    ? desc
    : `Sản phẩm ${title} có thiết kế tiện dụng, phù hợp cho học sinh, sinh viên và dân văn phòng. Vui lòng xem thông tin chi tiết trên trang sản phẩm để biết thêm thuộc tính cụ thể.`

  return [
    {
      title: 'Tổng quan sản phẩm',
      src: makeInfoCardPage({
        brand: 'BookMark Store',
        kicker: 'XEM CHI TIẾT',
        title: 'Tổng quan sản phẩm',
        pageNum: 1,
        totalPages: 3,
        sections: [
          { label: 'Tên sản phẩm', value: title },
          { label: 'Danh mục', value: category },
          { label: 'Mã sản phẩm', value: code },
          { label: 'Nhà cung cấp', value: publisher },
        ],
        note: 'Thông tin được tổng hợp tự động từ dữ liệu sản phẩm BookMark.',
      }),
    },
    {
      title: 'Thông số & chất liệu',
      src: makeInfoCardPage({
        brand: shortTitle,
        kicker: 'THÔNG SỐ & MÔ TẢ',
        title: 'Thông số & chất liệu',
        pageNum: 2,
        totalPages: 3,
        accent: '#7c3aed',
        sections: [
          { label: 'Mô tả sản phẩm', value: overview },
          { label: 'Thông số / chất liệu', value: specs },
          { label: 'Gợi ý sử dụng', value: 'Phù hợp cho học tập, làm việc văn phòng và sử dụng hằng ngày.' },
        ],
        note: desc ? 'Nội dung trích từ mô tả sản phẩm trên BookMark.' : 'Mô tả tự động khi sản phẩm chưa có thông số chi tiết.',
      }),
    },
    {
      title: 'Bảo quản & cam kết',
      src: makeInfoCardPage({
        brand: 'BookMark Store',
        kicker: 'CAM KẾT CHÍNH HÃNG',
        title: 'Bảo quản & cam kết',
        pageNum: 3,
        totalPages: 3,
        accent: '#0f766e',
        sections: [
          { label: 'Hướng dẫn bảo quản', value: 'Bảo quản nơi khô ráo, tránh ánh nắng trực tiếp và nguồn nhiệt cao. Vệ sinh nhẹ nhàng sau khi sử dụng.' },
          { label: 'Cam kết BookMark', value: 'Sản phẩm được chọn lọc, thông tin rõ ràng, đóng gói cẩn thận và hỗ trợ đổi trả theo chính sách cửa hàng.' },
          { label: 'Hỗ trợ khách hàng', value: 'Liên hệ BookMark để được tư vấn thêm về sản phẩm và chính sách mua sỉ.' },
        ],
        note: 'BookMark cam kết mang đến trải nghiệm mua sắm an tâm.',
      }),
    },
  ]
}

export function getReadSamplePages(product: ReadSampleProductInput): ReadSampleResult {
  const code = cleanText(product.maSp).toUpperCase()
  const mode = detectMode(product)
  const label = mode === 'book' ? 'Đọc thử & Xem ảnh' : 'Xem chi tiết ảnh'

  // Tầng 1: ảnh thật khai báo sẵn trong public/read-sample/
  const real = code ? REAL_IMAGE_SAMPLES[code] : undefined
  if (real && real.length > 0) return { pages: real, mode, label }

  // Tầng 2: cấu hình riêng theo mã/tên
  const custom = findCustomSample(code, product.tenSp)
  if (custom) return { pages: custom, mode, label }

  // Tầng 3: tự động sinh cho mọi sản phẩm còn lại
  const pages = mode === 'stationery' ? generateStationeryPages(product) : generateBookPages(product)
  return { pages, mode, label }
}
