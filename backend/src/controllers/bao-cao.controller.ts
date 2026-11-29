import { baoCaoDoanhThu } from '../services/bao-cao.service'
import { doanhThuQuerySchema } from '../validators/bao-cao.validator'
import { asyncHandler } from '../utils/async-handler'

export const baoCaoController = {
  doanhThu: asyncHandler(async (req, res) => {
    const input = doanhThuQuerySchema.parse(req.query)
    res.status(200).json(await baoCaoDoanhThu(input))
  }),
}
