import { ApiError } from '../services/api'

/** Ưu tiên message validate của backend (ApiError.issues) rồi tới fallback. */
export function moTaLoi(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    const issue = error.issues[0]?.message
    return issue ? `${error.message}: ${issue}` : error.message
  }
  return fallback
}
