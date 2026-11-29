/** Minh họa SVG nội bộ cho trang đăng nhập: sách mở, chồng sách và ánh sáng tri thức. */
export function AuthIllustration() {
  return (
    <svg
      viewBox="0 0 520 420"
      className="pointer-events-none absolute bottom-2 left-1/2 h-[62%] w-[92%] max-w-lg -translate-x-1/2"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="260" cy="220" r="156" stroke="white" strokeOpacity="0.16" strokeWidth="1.5" />
      <circle cx="260" cy="220" r="118" stroke="white" strokeOpacity="0.12" strokeWidth="1.5" strokeDasharray="5 9" />

      {/* Ánh sáng tri thức */}
      <path
        d="M260 84a34 34 0 0 1 19 62v12h-38v-12a34 34 0 0 1 19-62Z"
        stroke="white"
        strokeOpacity="0.7"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M249 174h22M253 184h14" stroke="white" strokeOpacity="0.5" strokeWidth="2" strokeLinecap="round" />
      <path d="M92 118v24M80 130h24" stroke="white" strokeOpacity="0.45" strokeWidth="2" strokeLinecap="round" />
      <path d="M428 126v18M419 135h18" stroke="white" strokeOpacity="0.4" strokeWidth="2" strokeLinecap="round" />
      <circle cx="416" cy="212" r="3" fill="white" fillOpacity="0.5" />
      <circle cx="104" cy="196" r="3" fill="white" fillOpacity="0.45" />

      {/* Sách mở ở trung tâm */}
      <path
        d="M260 246c-45-29-99-35-150-17v116c51-18 105-12 150 17 45-29 99-35 150-17V229c-51-18-105-12-150 17Z"
        fill="white"
        fillOpacity="0.1"
        stroke="white"
        strokeOpacity="0.78"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M260 246v116" stroke="white" strokeOpacity="0.62" strokeWidth="2" />
      <path
        d="M140 262c32-8 66-3 92 13M140 290c32-8 66-3 92 13M288 275c26-16 60-21 92-13M288 303c26-16 60-21 92-13"
        stroke="white"
        strokeOpacity="0.42"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Chồng sách nhỏ hai bên */}
      <g stroke="white" strokeOpacity="0.55" strokeWidth="2" strokeLinejoin="round">
        <rect x="46" y="330" width="124" height="14" rx="4" fill="white" fillOpacity="0.14" />
        <rect x="54" y="348" width="110" height="13" rx="4" fill="white" fillOpacity="0.1" />
        <rect x="350" y="336" width="124" height="14" rx="4" fill="white" fillOpacity="0.14" />
        <rect x="358" y="354" width="108" height="13" rx="4" fill="white" fillOpacity="0.1" />
      </g>
    </svg>
  )
}
