import { adminTaiKhoanService } from '../services/admin-tai-khoan.service'
import {
  createTaiKhoanSchema,
  listTaiKhoanSchema,
  taiKhoanIdSchema,
  updateTaiKhoanSchema,
} from '../validators/admin-tai-khoan.validator'
import { asyncHandler } from '../utils/async-handler'

export const adminTaiKhoanController = {
  danhSach: asyncHandler(async (req, res) => {
    const input = listTaiKhoanSchema.parse(req.query)
    res.status(200).json(await adminTaiKhoanService.list(input))
  }),

  tao: asyncHandler(async (req, res) => {
    const input = createTaiKhoanSchema.parse(req.body)
    res.status(201).json(await adminTaiKhoanService.create(input))
  }),

  sua: asyncHandler(async (req, res) => {
    const { id } = taiKhoanIdSchema.parse(req.params)
    const input = updateTaiKhoanSchema.parse(req.body)
    res.status(200).json(await adminTaiKhoanService.update(id, input))
  }),

  khoa: asyncHandler(async (req, res) => {
    const { id } = taiKhoanIdSchema.parse(req.params)
    res.status(200).json(await adminTaiKhoanService.khoa(id))
  }),

  moKhoa: asyncHandler(async (req, res) => {
    const { id } = taiKhoanIdSchema.parse(req.params)
    res.status(200).json(await adminTaiKhoanService.moKhoa(id))
  }),

  resetMatKhau: asyncHandler(async (req, res) => {
    const { id } = taiKhoanIdSchema.parse(req.params)
    res.status(200).json(await adminTaiKhoanService.resetMatKhau(id))
  }),
}
