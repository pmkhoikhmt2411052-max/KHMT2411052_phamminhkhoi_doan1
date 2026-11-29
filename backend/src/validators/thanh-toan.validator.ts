import { z } from 'zod'

/** Chỉ nhận donHangId; mọi số tiền/trạng thái/mã giao dịch do server chốt. */
export const taoUrlSchema = z
  .object({ donHangId: z.string().uuid('donHangId phải là UUID') })
  .strict()

/**
 * IPN/Return là server-to-server: giữ lại mọi vnp_* để tái tạo chữ ký.
 * Thiếu field bắt buộc -> 99 (không đổi trạng thái nghiệp vụ).
 */
export const vnpayCallbackSchema = z
  .object({
    vnp_TxnRef: z.string().regex(/^[A-Za-z0-9]{1,100}$/),
    vnp_Amount: z.string().regex(/^\d{1,12}$/),
    vnp_ResponseCode: z.string().regex(/^\d{2}$/),
    vnp_TransactionStatus: z.string().regex(/^\d{2}$/),
    vnp_TmnCode: z.string().min(1),
    // VNPay chỉ hỗ trợ VND và không luôn gửi vnp_CurrCode trong callback;
    // có mặt thì phải đúng VND, thiếu thì vẫn xác minh các trường còn lại.
    vnp_CurrCode: z.string().min(1).optional(),
    vnp_SecureHash: z.string().regex(/^[0-9a-fA-F]{128}$/),
  })
  .catchall(z.string())

export type VnpayCallbackInput = z.infer<typeof vnpayCallbackSchema>
