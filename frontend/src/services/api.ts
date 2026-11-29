/**
 * Wrapper fetch duy nhất cho toàn bộ frontend.
 * - Mọi lời gọi dùng đường dẫn tương đối /api/...; Vite proxy chuyển sang http://localhost:3000.
 * - Tự gắn Authorization: Bearer <token> từ localStorage.
 * - Gặp 401 thì xóa token, ghi nhớ đường dẫn nội bộ hiện tại rồi quay về trang đăng nhập
 *   (ngoại trừ chính API đăng nhập/đăng ký để form còn hiển thị thông báo lỗi của server).
 *   Đường dẫn được LoginPage đọc giống state.from của RequireAuth, nên reload toàn trang vẫn
 *   quay lại đúng trang/kèm query string sau khi đăng nhập lại.
 * - Chuẩn hóa lỗi { error: { code, message, issues? } } thành ApiError.
 */

const TOKEN_KEY = 'bookmark_token'
const LOGIN_PATH = '/dang-nhap'
/** Lưu tạm pathname+search khi 401 gây reload toàn trang (không truyền được router state). */
const RETURN_PATH_KEY = 'bookmark_return_to'

export interface ApiIssue {
  path: string
  message: string
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly issues: ApiIssue[]
  readonly details?: Record<string, unknown>

  constructor(
    status: number,
    code: string,
    message: string,
    issues: ApiIssue[] = [],
    details?: Record<string, unknown>,
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.issues = issues
    this.details = details
  }
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function saveToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token)
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY)
}

function isAuthEndpoint(path: string): boolean {
  return path.startsWith('/api/auth/dang-nhap') || path.startsWith('/api/auth/dang-ky')
}

/**
 * Chỉ nhận đường dẫn nội bộ: chặn URL ngoài, `//`, dạng `/\evil.com` (URL chuẩn hóa
 * thành `//`) và vòng lặp `/dang-nhap`. Dùng chung cho state.from và luồng 401.
 */
export function safeReturnPath(value: unknown): string | null {
  if (typeof value !== 'string' || value === '') return null
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith(LOGIN_PATH)) return null
  try {
    const url = new URL(value, window.location.origin)
    if (url.origin !== window.location.origin) return null
    const path = url.pathname + url.search
    if (path.startsWith('//') || path.startsWith(LOGIN_PATH)) return null
    return path
  } catch {
    return null
  }
}

/** Đọc và xóa một lần; tránh quay lại đường dẫn cũ ở lần đăng nhập sau. */
export function consumeReturnPath(): string | null {
  let stored: string | null = null
  try {
    stored = sessionStorage.getItem(RETURN_PATH_KEY)
    sessionStorage.removeItem(RETURN_PATH_KEY)
  } catch {
    return null
  }
  return safeReturnPath(stored)
}

function rememberReturnPath(): void {
  const current = `${window.location.pathname}${window.location.search}`
  const safe = safeReturnPath(current)
  if (!safe) return
  try {
    sessionStorage.setItem(RETURN_PATH_KEY, safe)
  } catch {
    // Bộ nhớ phiên bị chặn: vẫn chuyển đăng nhập, chỉ mất khả năng quay lại.
  }
}

function handleUnauthorized(path: string): void {
  clearToken()
  const alreadyOnLogin = window.location.pathname === LOGIN_PATH
  if (!alreadyOnLogin && !isAuthEndpoint(path)) {
    rememberReturnPath()
    window.location.assign(LOGIN_PATH)
  }
}

export function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!path.startsWith('/api/')) {
    return Promise.reject(new ApiError(0, 'INVALID_PATH', 'Đường dẫn API phải bắt đầu bằng /api/'))
  }

  const headers = new Headers(init.headers)
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const token = getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)

  return fetch(path, { ...init, headers })
    .then(async (response) => {
      let payload: unknown = null
      const text = await response.text()
      if (text) {
        try {
          payload = JSON.parse(text) as unknown
        } catch {
          throw new ApiError(response.status, 'INVALID_JSON', 'Máy chủ trả về dữ liệu không hợp lệ')
        }
      }

      if (!response.ok) {
        const body = (payload ?? {}) as { error?: Partial<ApiError> }
        const error = body.error ?? {}
        if (response.status === 401) handleUnauthorized(path)
        throw new ApiError(
          response.status,
          error.code ?? 'HTTP_ERROR',
          error.message ?? `Yêu cầu thất bại (${response.status})`,
          Array.isArray(error.issues) ? error.issues : [],
          error.details as Record<string, unknown> | undefined,
        )
      }
      return payload as T
    })
    .catch((error: unknown) => {
      if (error instanceof ApiError) throw error
      throw new ApiError(0, 'NETWORK_ERROR', 'Không thể kết nối đến máy chủ. Kiểm tra backend và Vite proxy.')
    })
}

/** Tạo query string, bỏ qua giá trị undefined/null/rỗng. */
export function toQuery(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue
    search.set(key, String(value))
  }
  const encoded = search.toString()
  return encoded ? `?${encoded}` : ''
}
