import { readFile } from 'node:fs/promises'
import { describe, expect, it, vi } from 'vitest'
import { MAIL_LOG_PATH, MailService } from '../src/services/mail.service'

const TOKEN = 'token-bi-mat-1234567890abcdef'
const PASSWORD = 'MatKhauMoi@456'

describe('MailService', () => {
  it('chế độ log giữ người nhận/tiêu đề nhưng ẩn token, URL và mật khẩu', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    try {
      await new MailService().sendMail({
        to: 'khach@example.com',
        subject: 'BookMark — Hướng dẫn đặt lại mật khẩu',
        text: `Mở https://bookmark.test/dat-lai-mat-khau?token=${TOKEN} trong 15 phút. matKhauMoi=${PASSWORD}`,
      })

      const file = await readFile(MAIL_LOG_PATH, 'utf8')
      const consoleText = logSpy.mock.calls.flat().map(String).join('\n')

      expect(file).toContain('To: khach@example.com')
      expect(file).toContain('Subject: BookMark — Hướng dẫn đặt lại mật khẩu')
      for (const output of [file, consoleText]) {
        expect(output).not.toContain(TOKEN)
        expect(output).not.toContain(`token=${TOKEN}`)
        expect(output).not.toContain('/dat-lai-mat-khau?token=')
        expect(output).not.toContain(PASSWORD)
      }
    } finally {
      logSpy.mockRestore()
    }
  })

  it('mailer giả lập nhận đúng nội dung thư và lỗi được lan truyền', async () => {
    const seen: Array<{ to: string; subject: string; text: string }> = []
    const ok = new MailService(async (message) => {
      seen.push({ to: message.to, subject: message.subject, text: message.text })
    })
    await ok.sendMail({ to: 'a@example.com', subject: 'Tiêu đề', text: 'Nội dung tiếng Việt' })
    expect(seen[0]).toMatchObject({ to: 'a@example.com', subject: 'Tiêu đề', text: 'Nội dung tiếng Việt' })

    const failing = new MailService(async () => {
      throw new Error('smtp-down')
    })
    await expect(
      failing.sendMail({ to: 'a@example.com', subject: 'Tiêu đề', text: 'Nội dung' }),
    ).rejects.toThrow('smtp-down')
  })
})
