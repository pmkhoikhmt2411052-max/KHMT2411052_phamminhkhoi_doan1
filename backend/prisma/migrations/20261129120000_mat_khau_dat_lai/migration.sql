-- Quên/đặt lại mật khẩu cho khách hàng: lưu băm SHA-256 của token, không lưu token nguyên văn.
-- Bảng Audit/tạm nhưng thuộc dữ liệu nghiệp vụ: FK dùng RESTRICT, không xóa cứng.
CREATE TABLE "MatKhauDatLai" (
    "id" UUID NOT NULL,
    "tai_khoan_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "ngay_tao" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ngay_het_han" TIMESTAMP(3) NOT NULL,
    "ngay_su_dung" TIMESTAMP(3),

    CONSTRAINT "MatKhauDatLai_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MatKhauDatLai_token_hash_key" ON "MatKhauDatLai"("token_hash");

-- CreateIndex
CREATE INDEX "MatKhauDatLai_tai_khoan_id_ngay_tao_idx" ON "MatKhauDatLai"("tai_khoan_id", "ngay_tao");

-- AddForeignKey
ALTER TABLE "MatKhauDatLai" ADD CONSTRAINT "MatKhauDatLai_tai_khoan_id_fkey"
  FOREIGN KEY ("tai_khoan_id") REFERENCES "TaiKhoan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
