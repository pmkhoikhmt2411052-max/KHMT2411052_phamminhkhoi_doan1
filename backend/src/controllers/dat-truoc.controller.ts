import { donDatTruocService } from '../services/dat-truoc.service'
import {
  donDatTruocIdSchema,
  listDonDatTruocSchema,
  taoDonDatTruocSchema,
} from '../validators/dat-truoc.validator'
import { asyncHandler } from '../utils/async-handler'

export const datTruocController = {
  tao: asyncHandler(async (req, res) => {
    const input = taoDonDatTruocSchema.parse(req.body)
    res.status(201).json(await donDatTruocService.create(req.authUser!.id, input))
  }),

  danhSach: asyncHandler(async (req, res) => {
    const input = listDonDatTruocSchema.parse(req.query)
    res.status(200).json(await donDatTruocService.list(req.authUser!.id, req.authUser!.vaiTro, input))
  }),

  huy: asyncHandler(async (req, res) => {
    const { id } = donDatTruocIdSchema.parse(req.params)
    res.status(200).json(await donDatTruocService.huy(id, req.authUser!.id))
  }),

  coHang: asyncHandler(async (req, res) => {
    const { id } = donDatTruocIdSchema.parse(req.params)
    res.status(200).json(await donDatTruocService.danhDauCoHang(id))
  }),
}
