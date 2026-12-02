import { describe, expect, it } from 'vitest'
import { parseEnv } from '../src/config/env'

// Chỉ dùng giá trị giả trong test; không đọc .env và không kết nối database.
const baseEnv = {
  DATABASE_URL: 'postgresql://test:test@localhost:5432/bookmark_test',
  JWT_SECRET: 'test-only-jwt-secret-1234567890',
}

describe('parseEnv — cờ email đặt lại mật khẩu', () => {
  it('development mặc định bật email và dùng chế độ log', () => {
    const env = parseEnv({ ...baseEnv, NODE_ENV: 'development' })
    expect(env.PASSWORD_RESET_EMAIL_ENABLED).toBe(true)
    expect(env.MAIL_TRANSPORT).toBe('log')
  })

  it('test mặc định bật email', () => {
    const env = parseEnv({ ...baseEnv, NODE_ENV: 'test' })
    expect(env.PASSWORD_RESET_EMAIL_ENABLED).toBe(true)
  })

  it('production mặc định tắt email và không cần SMTP thật', () => {
    const env = parseEnv({ ...baseEnv, NODE_ENV: 'production' })
    expect(env.PASSWORD_RESET_EMAIL_ENABLED).toBe(false)
    expect(env.MAIL_TRANSPORT).toBe('smtp')
    expect(env.SMTP_HOST).toBe('')
  })

  it('production từ chối MAIL_TRANSPORT=log', () => {
    expect(() =>
      parseEnv({ ...baseEnv, NODE_ENV: 'production', MAIL_TRANSPORT: 'log' }),
    ).toThrow(/MAIL_TRANSPORT=log/)
  })

  it('production bật email nhưng thiếu SMTP_HOST thì báo lỗi', () => {
    expect(() =>
      parseEnv({
        ...baseEnv,
        NODE_ENV: 'production',
        PASSWORD_RESET_EMAIL_ENABLED: 'true',
        MAIL_TRANSPORT: 'smtp',
      }),
    ).toThrow(/SMTP_HOST/)
  })

  it('production bật email với SMTP thật hợp lệ', () => {
    const env = parseEnv({
      ...baseEnv,
      NODE_ENV: 'production',
      PASSWORD_RESET_EMAIL_ENABLED: 'true',
      MAIL_TRANSPORT: 'smtp',
      SMTP_HOST: 'smtp.example.com',
    })
    expect(env.PASSWORD_RESET_EMAIL_ENABLED).toBe(true)
    expect(env.MAIL_TRANSPORT).toBe('smtp')
  })

  it('production tắt email vẫn khởi động được khi không có SMTP_HOST', () => {
    const env = parseEnv({
      ...baseEnv,
      NODE_ENV: 'production',
      PASSWORD_RESET_EMAIL_ENABLED: 'false',
      MAIL_TRANSPORT: 'smtp',
    })
    expect(env.PASSWORD_RESET_EMAIL_ENABLED).toBe(false)
  })
})
