-- Update thoi_gian column in hoat_dong table from DATE to TIMESTAMPTZ to allow storing hours & minutes
ALTER TABLE public.hoat_dong ALTER COLUMN thoi_gian TYPE TIMESTAMPTZ USING thoi_gian::TIMESTAMPTZ;
