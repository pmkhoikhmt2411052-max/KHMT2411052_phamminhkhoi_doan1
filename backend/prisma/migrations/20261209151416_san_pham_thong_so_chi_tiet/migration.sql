-- M? r?ng th?ng s? chi ti?t s?ch/s?n ph?m (Fahasa-style). Nullable ?? t??ng th?ch d? li?u c?.
ALTER TABLE "SanPham"
  ADD COLUMN "ten_nha_cung_cap" TEXT,
  ADD COLUMN "nguoi_dich" TEXT,
  ADD COLUMN "ngon_ngu" TEXT,
  ADD COLUMN "trong_luong_gr" INTEGER,
  ADD COLUMN "kich_thuoc_bao_bi" TEXT,
  ADD COLUMN "so_trang" INTEGER,
  ADD COLUMN "hinh_thuc_bia" TEXT;
