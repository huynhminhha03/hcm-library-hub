-- ============================================================================
-- MIGRATION: ONLINE SUPABASE + SINGLE ADMIN + FULL SCHEMA SYNC
-- Idempotent: safe to run on top of prior migrations OR on a fresh project.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Core updated_at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 2. Single-Admin Configuration Table (Singleton)
CREATE TABLE IF NOT EXISTS public.admin_config (
  id BOOLEAN PRIMARY KEY DEFAULT true CHECK (id = true),
  admin_user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  admin_email TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT 'Quản trị viên Phòng Hồ Chí Minh',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_admin_config_updated ON public.admin_config;
CREATE TRIGGER trg_admin_config_updated
  BEFORE UPDATE ON public.admin_config
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Helper: Check if current authenticated user is the single system admin
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_config
    WHERE id = true
      AND admin_user_id = auth.uid()
  );
$$;

-- Public helper (returns boolean only, no PII): Check if system already has its single admin
CREATE OR REPLACE FUNCTION public.has_admin_configured()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_config
    WHERE id = true
  );
$$;

-- Atomic initial-admin claim for client-side fallback when server setup API isn't used
CREATE OR REPLACE FUNCTION public.claim_initial_admin(p_display_name TEXT DEFAULT 'Quản trị viên Phòng Hồ Chí Minh')
RETURNS public.admin_config
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT := COALESCE(auth.jwt() ->> 'email', '');
  v_row public.admin_config;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: Bạn cần xác thực trước khi khởi tạo Admin.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.admin_config WHERE id = true) THEN
    RAISE EXCEPTION 'Hệ thống đã có tài khoản Admin duy nhất. Không thể tạo thêm Admin mới.';
  END IF;

  INSERT INTO public.admin_config (id, admin_user_id, admin_email, display_name)
  VALUES (true, v_uid, v_email, COALESCE(NULLIF(trim(p_display_name), ''), 'Quản trị viên Phòng Hồ Chí Minh'))
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.has_admin_configured() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_initial_admin(TEXT) TO authenticated;

GRANT SELECT, INSERT, UPDATE ON public.admin_config TO authenticated;
GRANT ALL ON public.admin_config TO service_role;

ALTER TABLE public.admin_config ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "single_admin_select" ON public.admin_config;
DROP POLICY IF EXISTS "single_admin_update" ON public.admin_config;
CREATE POLICY "single_admin_select" ON public.admin_config
  FOR SELECT TO authenticated
  USING (public.is_admin());
CREATE POLICY "single_admin_update" ON public.admin_config
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3. Ensure all application tables & columns exist
-- 3.1 Books
CREATE TABLE IF NOT EXISTS public.books (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ngay_vao_so DATE NOT NULL DEFAULT CURRENT_DATE,
  stt INTEGER NOT NULL,
  ma_so_sach TEXT,
  barcode TEXT,
  tac_gia TEXT NOT NULL DEFAULT '',
  ten_sach TEXT NOT NULL,
  xuat_ban_noi TEXT,
  xuat_ban_nam INTEGER,
  so_luong_kho TEXT,
  so_luong_trang INTEGER,
  tien NUMERIC(12,2),
  vi_tri TEXT,
  ghi_chu TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.books ADD COLUMN IF NOT EXISTS ma_so_sach TEXT;
ALTER TABLE public.books ADD COLUMN IF NOT EXISTS barcode TEXT;
ALTER TABLE public.books ADD COLUMN IF NOT EXISTS vi_tri TEXT;

CREATE INDEX IF NOT EXISTS idx_books_ma_so_sach ON public.books (lower(trim(ma_so_sach))) WHERE ma_so_sach IS NOT NULL AND trim(ma_so_sach) <> '';
CREATE INDEX IF NOT EXISTS idx_books_barcode ON public.books (lower(trim(barcode))) WHERE barcode IS NOT NULL AND trim(barcode) <> '';

-- 3.2 Vat tu
CREATE TABLE IF NOT EXISTS public.vat_tu (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stt INTEGER NOT NULL,
  ten_vat_tu TEXT NOT NULL,
  so_the_tai_san TEXT,
  tinh_trang SMALLINT NOT NULL DEFAULT 1 CHECK (tinh_trang BETWEEN 1 AND 5),
  so_luong INTEGER NOT NULL DEFAULT 0,
  nam_nhan INTEGER,
  nien_han INTEGER,
  don_vi_nhan TEXT,
  danh_sach_cap_phat JSONB DEFAULT '[]'::jsonb,
  lich_su_cap_phat JSONB DEFAULT '[]'::jsonb,
  ghi_chu TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.vat_tu ADD COLUMN IF NOT EXISTS so_the_tai_san TEXT;
ALTER TABLE public.vat_tu ADD COLUMN IF NOT EXISTS don_vi_nhan TEXT;
ALTER TABLE public.vat_tu ADD COLUMN IF NOT EXISTS danh_sach_cap_phat JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.vat_tu ADD COLUMN IF NOT EXISTS lich_su_cap_phat JSONB DEFAULT '[]'::jsonb;

-- 3.3 Muon tra
CREATE TABLE IF NOT EXISTS public.muon_tra (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stt INTEGER NOT NULL,
  ma_the TEXT,
  ho_ten TEXT NOT NULL,
  ten_sach TEXT NOT NULL,
  ma_so_sach TEXT,
  thoi_gian_muon DATE,
  thoi_gian_tra DATE,
  ky_ten TEXT,
  ghi_chu TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.muon_tra ADD COLUMN IF NOT EXISTS ma_the TEXT;
ALTER TABLE public.muon_tra ADD COLUMN IF NOT EXISTS ma_so_sach TEXT;

-- 3.4 Hoat dong
CREATE TABLE IF NOT EXISTS public.hoat_dong (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stt INTEGER NOT NULL,
  thoi_gian TIMESTAMPTZ NOT NULL DEFAULT now(),
  thoi_gian_ket_thuc TIMESTAMPTZ,
  noi_dung TEXT NOT NULL,
  quan_so INTEGER,
  ket_qua TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.hoat_dong ADD COLUMN IF NOT EXISTS thoi_gian_ket_thuc TIMESTAMPTZ;

-- 3.5 Bao
CREATE TABLE IF NOT EXISTS public.bao (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stt INTEGER NOT NULL,
  ten_bao TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.6 Cap phat bao
CREATE TABLE IF NOT EXISTS public.cap_phat_bao (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bao_id UUID REFERENCES public.bao(id) ON DELETE SET NULL,
  ten_bao TEXT NOT NULL,
  don_vi TEXT NOT NULL,
  ngay_dang_ky DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.7 Phat thanh
CREATE TABLE IF NOT EXISTS public.phat_thanh (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tieu_de TEXT NOT NULL,
  tuan SMALLINT NOT NULL CHECK (tuan BETWEEN 1 AND 5),
  thang SMALLINT NOT NULL CHECK (thang BETWEEN 1 AND 12),
  nam INTEGER NOT NULL,
  gio_phat TEXT,
  kich_hoat_tu_dong BOOLEAN DEFAULT true,
  file_url TEXT NOT NULL,
  file_name TEXT,
  storage_path TEXT,
  cloudinary_public_id TEXT,
  ghi_chu TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.phat_thanh ADD COLUMN IF NOT EXISTS gio_phat TEXT;
ALTER TABLE public.phat_thanh ADD COLUMN IF NOT EXISTS kich_hoat_tu_dong BOOLEAN DEFAULT true;
ALTER TABLE public.phat_thanh ADD COLUMN IF NOT EXISTS storage_path TEXT;
ALTER TABLE public.phat_thanh ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- 3.8 Don vi (New)
CREATE TABLE IF NOT EXISTS public.don_vi (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ten TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.9 Vi tri (New)
CREATE TABLE IF NOT EXISTS public.vi_tri (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ten TEXT NOT NULL UNIQUE,
  ghi_chu TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.10 Thuyet minh videos (New)
CREATE TABLE IF NOT EXISTS public.thuyet_minh_videos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tieu_de TEXT NOT NULL,
  mo_ta TEXT NOT NULL DEFAULT '',
  file_name TEXT NOT NULL,
  file_size BIGINT NOT NULL DEFAULT 0,
  mime_type TEXT NOT NULL DEFAULT 'video/mp4',
  storage_path TEXT NOT NULL,
  video_url TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Updated_at triggers on all tables
DROP TRIGGER IF EXISTS trg_books_updated ON public.books;
CREATE TRIGGER trg_books_updated BEFORE UPDATE ON public.books FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_vattu_updated ON public.vat_tu;
CREATE TRIGGER trg_vattu_updated BEFORE UPDATE ON public.vat_tu FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_muontra_updated ON public.muon_tra;
CREATE TRIGGER trg_muontra_updated BEFORE UPDATE ON public.muon_tra FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_hoatdong_updated ON public.hoat_dong;
CREATE TRIGGER trg_hoatdong_updated BEFORE UPDATE ON public.hoat_dong FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_bao_updated ON public.bao;
CREATE TRIGGER trg_bao_updated BEFORE UPDATE ON public.bao FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_cpb_updated ON public.cap_phat_bao;
CREATE TRIGGER trg_cpb_updated BEFORE UPDATE ON public.cap_phat_bao FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_phat_thanh_updated ON public.phat_thanh;
CREATE TRIGGER trg_phat_thanh_updated BEFORE UPDATE ON public.phat_thanh FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_don_vi_updated ON public.don_vi;
CREATE TRIGGER trg_don_vi_updated BEFORE UPDATE ON public.don_vi FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_vi_tri_updated ON public.vi_tri;
CREATE TRIGGER trg_vi_tri_updated BEFORE UPDATE ON public.vi_tri FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_thuyet_minh_videos_updated ON public.thuyet_minh_videos;
CREATE TRIGGER trg_thuyet_minh_videos_updated BEFORE UPDATE ON public.thuyet_minh_videos FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Grants & Strict Single-Admin RLS Policies across all tables
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'books',
    'vat_tu',
    'muon_tra',
    'hoat_dong',
    'bao',
    'cap_phat_bao',
    'phat_thanh',
    'don_vi',
    'vi_tri',
    'thuyet_minh_videos'
  ]
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated;', tbl);
    EXECUTE format('GRANT ALL ON public.%I TO service_role;', tbl);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "auth_all_%s" ON public.%I;', tbl, tbl);
    EXECUTE format('DROP POLICY IF EXISTS "auth_all_vattu" ON public.%I;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "auth_all_muontra" ON public.%I;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "auth_all_hoatdong" ON public.%I;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "auth_all_capphatbao" ON public.%I;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "auth_all_phatthanh" ON public.%I;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "single_admin_all_%s" ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY "single_admin_all_%s" ON public.%I FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());',
      tbl,
      tbl
    );
  END LOOP;
END $$;

-- 6. Storage Buckets for Audio & Video (Private, Single-Admin only; playback via Signed URLs)
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('phat-thanh-audio', 'phat-thanh-audio', false),
  ('thuyet-minh-videos', 'thuyet-minh-videos', false)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

DROP POLICY IF EXISTS "single_admin_storage_select" ON storage.objects;
DROP POLICY IF EXISTS "single_admin_storage_insert" ON storage.objects;
DROP POLICY IF EXISTS "single_admin_storage_update" ON storage.objects;
DROP POLICY IF EXISTS "single_admin_storage_delete" ON storage.objects;

CREATE POLICY "single_admin_storage_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id IN ('phat-thanh-audio', 'thuyet-minh-videos') AND public.is_admin());

CREATE POLICY "single_admin_storage_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id IN ('phat-thanh-audio', 'thuyet-minh-videos') AND public.is_admin());

CREATE POLICY "single_admin_storage_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id IN ('phat-thanh-audio', 'thuyet-minh-videos') AND public.is_admin())
  WITH CHECK (bucket_id IN ('phat-thanh-audio', 'thuyet-minh-videos') AND public.is_admin());

CREATE POLICY "single_admin_storage_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id IN ('phat-thanh-audio', 'thuyet-minh-videos') AND public.is_admin());
