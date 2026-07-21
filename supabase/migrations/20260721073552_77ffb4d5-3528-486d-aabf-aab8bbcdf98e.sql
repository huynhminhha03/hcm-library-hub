
-- Books
CREATE TABLE public.books (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ngay_vao_so DATE NOT NULL DEFAULT CURRENT_DATE,
  stt INTEGER NOT NULL,
  tac_gia TEXT NOT NULL DEFAULT '',
  ten_sach TEXT NOT NULL,
  xuat_ban_noi TEXT,
  xuat_ban_nam INTEGER,
  so_luong_kho TEXT,
  so_luong_trang INTEGER,
  tien NUMERIC(12,2),
  ghi_chu TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.books TO authenticated;
GRANT ALL ON public.books TO service_role;
ALTER TABLE public.books ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth_all_books" ON public.books FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Vat tu
CREATE TABLE public.vat_tu (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stt INTEGER NOT NULL,
  ten_vat_tu TEXT NOT NULL,
  tinh_trang SMALLINT NOT NULL DEFAULT 1 CHECK (tinh_trang BETWEEN 1 AND 5),
  so_luong INTEGER NOT NULL DEFAULT 0,
  nam_nhan INTEGER,
  nien_han INTEGER,
  ghi_chu TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vat_tu TO authenticated;
GRANT ALL ON public.vat_tu TO service_role;
ALTER TABLE public.vat_tu ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth_all_vattu" ON public.vat_tu FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Muon tra
CREATE TABLE public.muon_tra (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stt INTEGER NOT NULL,
  ho_ten TEXT NOT NULL,
  ten_sach TEXT NOT NULL,
  thoi_gian_muon DATE,
  thoi_gian_tra DATE,
  ky_ten TEXT,
  ghi_chu TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.muon_tra TO authenticated;
GRANT ALL ON public.muon_tra TO service_role;
ALTER TABLE public.muon_tra ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth_all_muontra" ON public.muon_tra FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Hoat dong
CREATE TABLE public.hoat_dong (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stt INTEGER NOT NULL,
  thoi_gian DATE NOT NULL DEFAULT CURRENT_DATE,
  noi_dung TEXT NOT NULL,
  quan_so INTEGER,
  ket_qua TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.hoat_dong TO authenticated;
GRANT ALL ON public.hoat_dong TO service_role;
ALTER TABLE public.hoat_dong ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth_all_hoatdong" ON public.hoat_dong FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Bao (newspapers)
CREATE TABLE public.bao (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stt INTEGER NOT NULL,
  ten_bao TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bao TO authenticated;
GRANT ALL ON public.bao TO service_role;
ALTER TABLE public.bao ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth_all_bao" ON public.bao FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Cap phat bao
CREATE TABLE public.cap_phat_bao (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bao_id UUID REFERENCES public.bao(id) ON DELETE SET NULL,
  ten_bao TEXT NOT NULL,
  don_vi TEXT NOT NULL,
  ngay_dang_ky DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cap_phat_bao TO authenticated;
GRANT ALL ON public.cap_phat_bao TO service_role;
ALTER TABLE public.cap_phat_bao ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth_all_capphatbao" ON public.cap_phat_bao FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Phat thanh (audio broadcasts)
CREATE TABLE public.phat_thanh (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tieu_de TEXT NOT NULL,
  tuan SMALLINT NOT NULL CHECK (tuan BETWEEN 1 AND 5),
  thang SMALLINT NOT NULL CHECK (thang BETWEEN 1 AND 12),
  nam INTEGER NOT NULL,
  file_url TEXT NOT NULL,
  file_name TEXT,
  cloudinary_public_id TEXT,
  ghi_chu TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.phat_thanh TO authenticated;
GRANT ALL ON public.phat_thanh TO service_role;
ALTER TABLE public.phat_thanh ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth_all_phatthanh" ON public.phat_thanh FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- updated_at trigger
CREATE OR REPLACE FUNCTION public.set_updated_at() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TRIGGER trg_books_updated BEFORE UPDATE ON public.books FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_vattu_updated BEFORE UPDATE ON public.vat_tu FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_muontra_updated BEFORE UPDATE ON public.muon_tra FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_hoatdong_updated BEFORE UPDATE ON public.hoat_dong FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_bao_updated BEFORE UPDATE ON public.bao FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_cpb_updated BEFORE UPDATE ON public.cap_phat_bao FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
