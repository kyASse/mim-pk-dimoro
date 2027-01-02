-- ====================================================================
-- Migration: Siswa EMIS Fields, Partial Unique NISN, Lookup Indexes & RLS
-- Description: Adds 11 EMIS fields and updated_at to public.siswa,
--              creates partial unique index on NISN and supporting lookup
--              indexes, maintains updated_at via trigger, and hardens
--              admin RLS policy with USING + WITH CHECK.
-- Date: 2027-01-01
-- ====================================================================

-- 1. Add 11 EMIS columns and updated_at to public.siswa (nullable / safe defaults)
ALTER TABLE public.siswa
  ADD COLUMN IF NOT EXISTS nisn TEXT,
  ADD COLUMN IF NOT EXISTS nik TEXT,
  ADD COLUMN IF NOT EXISTS nis_lokal TEXT,
  ADD COLUMN IF NOT EXISTS jenis_kelamin TEXT CHECK (jenis_kelamin IS NULL OR jenis_kelamin IN ('L', 'P')),
  ADD COLUMN IF NOT EXISTS tempat_lahir TEXT,
  ADD COLUMN IF NOT EXISTS nama_ayah TEXT,
  ADD COLUMN IF NOT EXISTS nama_ibu TEXT,
  ADD COLUMN IF NOT EXISTS nomor_telepon_ortu TEXT,
  ADD COLUMN IF NOT EXISTS alamat TEXT,
  ADD COLUMN IF NOT EXISTS status_siswa TEXT NOT NULL DEFAULT 'aktif' CHECK (status_siswa IN ('aktif', 'lulus', 'mutasi', 'nonaktif')),
  ADD COLUMN IF NOT EXISTS tahun_masuk INTEGER CHECK (tahun_masuk IS NULL OR (tahun_masuk BETWEEN 1990 AND 2100)),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now());

-- 2. Partial unique index on NISN, non-unique index on NIK, status & name+DOB lookup indexes
CREATE UNIQUE INDEX IF NOT EXISTS idx_siswa_nisn_unique
  ON public.siswa (BTRIM(nisn))
  WHERE nisn IS NOT NULL AND BTRIM(nisn) <> '';

CREATE INDEX IF NOT EXISTS idx_siswa_nik
  ON public.siswa (BTRIM(nik))
  WHERE nik IS NOT NULL AND BTRIM(nik) <> '';

CREATE INDEX IF NOT EXISTS idx_siswa_status_siswa
  ON public.siswa (status_siswa);

CREATE INDEX IF NOT EXISTS idx_siswa_nama_dob_lookup
  ON public.siswa (LOWER(BTRIM(nama_lengkap)), tanggal_lahir);

-- 3. Trigger to maintain updated_at on public.siswa updates
CREATE OR REPLACE FUNCTION public.set_siswa_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := timezone('utc'::text, now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_siswa_updated_at ON public.siswa;
CREATE TRIGGER set_siswa_updated_at
  BEFORE UPDATE ON public.siswa
  FOR EACH ROW
  EXECUTE FUNCTION public.set_siswa_updated_at();

-- 4. Harden admin RLS policy on public.siswa (preserve "Parent read own child siswa")
ALTER TABLE public.siswa ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin full access siswa" ON public.siswa;
CREATE POLICY "Admin full access siswa"
  ON public.siswa
  FOR ALL
  USING (public.is_admin((SELECT auth.uid())))
  WITH CHECK (public.is_admin((SELECT auth.uid())));
