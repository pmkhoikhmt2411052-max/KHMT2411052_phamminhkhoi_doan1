import { getTestDatabaseUrl } from './support/test-db-url'

// Chạy TRƯỚC khi test file import src/app: Prisma sẽ dùng CSDL test, không phải .env.
process.env.NODE_ENV = 'test'
process.env.DATABASE_URL = getTestDatabaseUrl()
process.env.JWT_SECRET ??= 'test-only-jwt-secret-1234567890'
process.env.JWT_EXPIRES_IN ??= '1h'

// UC14 bước 2 — khóa VNPay CHỈ dùng trong test, tự ký locally; không gọi sandbox.
process.env.VNPAY_TMN_CODE ??= 'TESTVN01'
process.env.VNPAY_HASH_SECRET ??= 'test-only-vnpay-secret-1234567890'
process.env.VNPAY_RETURN_URL ??= 'http://localhost:3000/api/thanh-toan/vnpay/return'
process.env.FRONTEND_URL ??= 'http://localhost:5173'
// Luôn dùng chế độ log trong test để không gửi thư thật, kể cả khi .env có SMTP.
process.env.MAIL_TRANSPORT = 'log'
// Test mặc định bật email đặt lại; test riêng sẽ stub env thành "false" khi cần.
process.env.PASSWORD_RESET_EMAIL_ENABLED = 'true'
