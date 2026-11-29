import { gioHangService } from '../services/gio-hang.service'
import {
  capNhatChiTietSchema,
  sanPhamIdParamSchema,
  themChiTietSchema,
} from '../validators/gio-hang.validator'
import { asyncHandler } from '../utils/async-handler'

export const gioHangController = {
  layGio: asyncHandler(async (req, res) => {
    res.status(200).json(await gioHangService.list(req.authUser!.id))
  }),

  them: asyncHandler(async (req, res) => {
    const input = themChiTietSchema.parse(req.body)
    res.status(200).json(await gioHangService.add(req.authUser!.id, input))
  }),

  capNhat: asyncHandler(async (req, res) => {
    const { sanPhamId } = sanPhamIdParamSchema.parse(req.params)
    const input = capNhatChiTietSchema.parse(req.body)
    res.status(200).json(await gioHangService.update(req.authUser!.id, sanPhamId, input))
  }),

  xoa: asyncHandler(async (req, res) => {
    const { sanPhamId } = sanPhamIdParamSchema.parse(req.params)
    res.status(200).json(await gioHangService.remove(req.authUser!.id, sanPhamId))
  }),

  lamTrong: asyncHandler(async (req, res) => {
    res.status(200).json(await gioHangService.clear(req.authUser!.id))
  }),
}
