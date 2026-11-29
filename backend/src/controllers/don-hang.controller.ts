import { donHangService } from '../services/don-hang.service'
import { asyncHandler } from '../utils/async-handler'
import {
  datHangSchema,
  donHangOnlineIdSchema,
  listDonHangOnlineSchema,
} from '../validators/don-hang-online.validator'

export const donHangController = {
  datHang: asyncHandler(async (req, res) => {
    const input = datHangSchema.parse(req.body)
    res.status(201).json(await donHangService.datHang(req.authUser!.id, input))
  }),

  danhSachCuaToi: asyncHandler(async (req, res) => {
    const input = listDonHangOnlineSchema.parse(req.query)
    res.status(200).json(await donHangService.danhSachCuaToi(input, req.authUser!.id))
  }),

  chiTiet: asyncHandler(async (req, res) => {
    const { id } = donHangOnlineIdSchema.parse(req.params)
    res.status(200).json(await donHangService.chiTiet(id, req.authUser!.id))
  }),

  huy: asyncHandler(async (req, res) => {
    const { id } = donHangOnlineIdSchema.parse(req.params)
    res.status(200).json(await donHangService.huy(id, req.authUser!.id))
  }),
}
