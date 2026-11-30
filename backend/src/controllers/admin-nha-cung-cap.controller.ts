import { adminNhaCungCapService } from '../services/admin-nha-cung-cap.service'
import { asyncHandler } from '../utils/async-handler'

export const adminNhaCungCapController = {
  danhSach: asyncHandler(async (_req, res) => {
    res.status(200).json(await adminNhaCungCapService.list())
  }),
}
