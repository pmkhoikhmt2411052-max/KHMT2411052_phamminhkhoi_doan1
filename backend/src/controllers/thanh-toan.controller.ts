import { ONLINE_CONFIG } from '../config/online'
import { thanhToanService } from '../services/thanh-toan.service'
import { asyncHandler } from '../utils/async-handler'
import { taoUrlSchema, vnpayCallbackSchema } from '../validators/thanh-toan.validator'

export const thanhToanController = {
  /** Tạo URL VNPay — tiền/tỷ giá/txnRef do server quyết định. */
  taoUrl: asyncHandler(async (req, res) => {
    const { donHangId } = taoUrlSchema.parse(req.body)
    res.status(200).json(await thanhToanService.taoUrl(req.authUser!.id, donHangId, req))
  }),

  /**
   * Return URL: chỉ xác minh chữ ký rồi redirect. Không đụng DB, không tự báo
   * thanh toán thành công; trang kết quả sẽ tự đọc trạng thái từ server.
   */
  returnUrl: asyncHandler(async (req, res) => {
    const parsed = vnpayCallbackSchema.safeParse(req.query)
    const target = new URL('/thanh-toan/ket-qua', ONLINE_CONFIG.frontendUrl)
    if (!parsed.success) {
      target.searchParams.set('loi', 'du-lieu-khong-hop-le')
    } else {
      const result = await thanhToanService.xacMinhReturn(parsed.data)
      if (result.hopLe && result.donHangId) {
        target.searchParams.set('donHangId', result.donHangId)
      } else {
        target.searchParams.set('loi', result.hopLe ? 'giao-dich-khong-ton-tai' : 'chu-ky-khong-hop-le')
      }
    }
    res.redirect(302, target.toString())
  }),

  /** IPN GET theo tài liệu VNPay; luôn trả JSON {RspCode, Message}. */
  ipn: asyncHandler(async (req, res) => {
    const parsed = vnpayCallbackSchema.safeParse(req.query)
    const result = parsed.success
      ? await thanhToanService.xuLyIpn(parsed.data)
      : { RspCode: '99', Message: 'Invalid request' }
    res.status(200).json(result)
  }),
}
