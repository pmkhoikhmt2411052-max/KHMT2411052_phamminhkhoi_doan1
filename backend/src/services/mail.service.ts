import { appendFile, mkdir } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import nodemailer, { type SendMailOptions, type Transporter } from 'nodemailer'
import { env } from '../config/env'

/**
 * Tệp nhật ký thư ở chế độ `log` (backend/tmp/mail.log).
 * Đường dẫn được export để kiểm thử; nội dung nhạy cảm bị xóa trước khi ghi.
 */
export const MAIL_LOG_PATH = resolve(__dirname, '..', '..', 'tmp', 'mail.log')

export interface MailMessage {
  to: string
  subject: string
  text: string
  html?: string
}

type PreparedMail = MailMessage & { from: string }
type MailSender = (message: PreparedMail) => Promise<void>

/** Ẩn token/reset URL/mật khẩu trước khi đưa vào console hoặc tệp nhật ký. */
function redactForLog(text: string): string {
  return text
    .replace(
      /https?:\/\/[^\s"'<>]*[?&]token=[^\s"'<>]*/gi,
      '[LIÊN KẾT ĐẶT LẠI MẬT KHẨU ĐÃ ẨN]',
    )
    .replace(/(?:\?|&)token=[^\s&"'<>]+/gi, '?token=[REDACTED]')
    .replace(
      /(?:token|matKhauMoi|mat_khau_moi|password|mật khẩu)\s*[:=]\s*[^\s&"'<>]+/gi,
      '[DỮ LIỆU NHẠY CẢM ĐÃ ẨN]',
    )
}

function formatMail(message: PreparedMail): string {
  const lines = [
    `[${new Date().toISOString()}] MailService [${env.MAIL_TRANSPORT}]`,
    `From: ${message.from}`,
    `To: ${message.to}`,
    `Subject: ${message.subject}`,
    '',
    redactForLog(message.text),
  ]

  if (message.html) {
    lines.push('', '[HTML]', redactForLog(message.html))
  }

  return `${lines.join('\n')}\n`
}

/** Dịch vụ gửi thư: `log` ghi nội dung đã ẩn ra console + tệp tạm, `smtp` dùng nodemailer. */
export class MailService {
  private transporter?: Transporter

  /** `sender` cho phép test dùng mailer giả lập (in-memory) thay vì ghi file/gửi thật. */
  constructor(private readonly sender?: MailSender) {}

  async sendMail(message: MailMessage): Promise<void> {
    const prepared: PreparedMail = { from: env.MAIL_FROM, ...message }

    if (this.sender) {
      await this.sender(prepared)
      return
    }

    if (env.MAIL_TRANSPORT === 'log') {
      const entry = formatMail(prepared)
      console.log(entry)
      await mkdir(dirname(MAIL_LOG_PATH), { recursive: true })
      await appendFile(MAIL_LOG_PATH, entry, 'utf8')
      return
    }

    await this.getTransporter().sendMail(prepared satisfies SendMailOptions)
  }

  private getTransporter(): Transporter {
    if (!this.transporter) {
      this.transporter = nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_PORT === 465,
        auth: env.SMTP_USER
          ? { user: env.SMTP_USER, pass: env.SMTP_PASS }
          : undefined,
      })
    }
    return this.transporter
  }
}

export const mailService = new MailService()
