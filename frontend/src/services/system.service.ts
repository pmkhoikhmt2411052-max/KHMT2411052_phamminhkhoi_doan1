import { apiFetch } from './api'

export interface HealthResponse {
  status: string
  uptime: number
  timestamp: string
  /** Cờ công khai từ backend; không chứa bí mật. */
  features: {
    passwordResetEmail: boolean
  }
}

export const systemService = {
  health: (): Promise<HealthResponse> => apiFetch<HealthResponse>('/api/health'),
}
