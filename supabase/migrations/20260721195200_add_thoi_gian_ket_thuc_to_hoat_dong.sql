-- Add thoi_gian_ket_thuc column to public.hoat_dong table
ALTER TABLE public.hoat_dong ADD COLUMN IF NOT EXISTS thoi_gian_ket_thuc TIMESTAMPTZ;
