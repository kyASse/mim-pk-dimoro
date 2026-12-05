-- ====================================================================
-- Migration: Master Kategori Dinamis, Kolom Modul, Triggers Atomik, RLS & Seed
-- Description: Creates public.master_kategori across 5 modules (kalender,
--              galeri, berita, prestasi, ruang_perspektif), adds nullable
--              kategori column to berita & prestasi, indexes all 5 module
--              tables, adds atomic rename/color sync & delete-protect
--              triggers, configures RLS using public.is_admin, and seeds
--              default + existing production categories idempotently.
-- Date: 2026-12-04
-- ====================================================================

-- 1. Create public.master_kategori table
CREATE TABLE IF NOT EXISTS public.master_kategori (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  modul TEXT NOT NULL CHECK (modul IN ('kalender', 'galeri', 'berita', 'prestasi', 'ruang_perspektif')),
  nama TEXT NOT NULL CHECK (BTRIM(nama) <> ''),
  slug TEXT NOT NULL CHECK (BTRIM(slug) <> ''),
  warna TEXT NOT NULL DEFAULT '#3b82f6',
  color_token TEXT NOT NULL DEFAULT 'slate' CHECK (
    color_token IN ('rose', 'red', 'amber', 'emerald', 'teal', 'cyan', 'sky', 'blue', 'indigo', 'purple', 'fuchsia', 'pink', 'slate')
  ),
  urutan INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_master_kategori_modul_nama_unique
  ON public.master_kategori (modul, LOWER(BTRIM(nama)));

CREATE UNIQUE INDEX IF NOT EXISTS idx_master_kategori_modul_slug_unique
  ON public.master_kategori (modul, LOWER(BTRIM(slug)));

CREATE INDEX IF NOT EXISTS idx_master_kategori_modul_active_sort
  ON public.master_kategori (modul, is_active, urutan, nama);

-- 2. Add nullable kategori columns on berita & prestasi and index all 5 module tables
ALTER TABLE public.berita ADD COLUMN IF NOT EXISTS kategori TEXT;
ALTER TABLE public.prestasi ADD COLUMN IF NOT EXISTS kategori TEXT;

CREATE INDEX IF NOT EXISTS idx_berita_kategori
  ON public.berita (LOWER(BTRIM(kategori)))
  WHERE kategori IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_prestasi_kategori
  ON public.prestasi (LOWER(BTRIM(kategori)))
  WHERE kategori IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_galeri_kategori
  ON public.galeri (LOWER(BTRIM(kategori)))
  WHERE kategori IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_opini_perspektif_kategori
  ON public.opini_perspektif (LOWER(BTRIM(kategori)))
  WHERE kategori IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_kalender_akademik_kategori
  ON public.kalender_akademik (LOWER(BTRIM(kategori)))
  WHERE kategori IS NOT NULL;

-- 3. Atomic triggers: updated_at, rename/color sync, and guarded delete
CREATE OR REPLACE FUNCTION public.set_master_kategori_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := timezone('utc'::text, now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_master_kategori_updated_at ON public.master_kategori;
CREATE TRIGGER set_master_kategori_updated_at
  BEFORE UPDATE ON public.master_kategori
  FOR EACH ROW
  EXECUTE FUNCTION public.set_master_kategori_updated_at();

CREATE OR REPLACE FUNCTION public.sync_modul_kategori_on_rename()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF LOWER(BTRIM(OLD.nama)) IS DISTINCT FROM LOWER(BTRIM(NEW.nama))
     OR OLD.nama IS DISTINCT FROM NEW.nama THEN
    IF NEW.modul = 'kalender' THEN
      UPDATE public.kalender_akademik
      SET kategori = NEW.nama, warna = NEW.warna
      WHERE LOWER(BTRIM(kategori)) = LOWER(BTRIM(OLD.nama));
    ELSIF NEW.modul = 'galeri' THEN
      UPDATE public.galeri
      SET kategori = NEW.nama
      WHERE LOWER(BTRIM(kategori)) = LOWER(BTRIM(OLD.nama));
    ELSIF NEW.modul = 'berita' THEN
      UPDATE public.berita
      SET kategori = NEW.nama
      WHERE LOWER(BTRIM(kategori)) = LOWER(BTRIM(OLD.nama));
    ELSIF NEW.modul = 'prestasi' THEN
      UPDATE public.prestasi
      SET kategori = NEW.nama
      WHERE LOWER(BTRIM(kategori)) = LOWER(BTRIM(OLD.nama));
    ELSIF NEW.modul = 'ruang_perspektif' THEN
      UPDATE public.opini_perspektif
      SET kategori = NEW.nama
      WHERE LOWER(BTRIM(kategori)) = LOWER(BTRIM(OLD.nama));
    END IF;
  ELSIF NEW.modul = 'kalender' AND OLD.warna IS DISTINCT FROM NEW.warna THEN
    UPDATE public.kalender_akademik
    SET warna = NEW.warna
    WHERE LOWER(BTRIM(kategori)) = LOWER(BTRIM(NEW.nama));
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sync_modul_kategori_on_rename ON public.master_kategori;
CREATE TRIGGER sync_modul_kategori_on_rename
  AFTER UPDATE OF nama, warna ON public.master_kategori
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_modul_kategori_on_rename();

CREATE OR REPLACE FUNCTION public.prevent_delete_used_master_kategori()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_usage_count INTEGER := 0;
BEGIN
  IF OLD.modul = 'kalender' THEN
    SELECT COUNT(*) INTO v_usage_count
    FROM public.kalender_akademik
    WHERE LOWER(BTRIM(kategori)) = LOWER(BTRIM(OLD.nama));
  ELSIF OLD.modul = 'galeri' THEN
    SELECT COUNT(*) INTO v_usage_count
    FROM public.galeri
    WHERE LOWER(BTRIM(kategori)) = LOWER(BTRIM(OLD.nama));
  ELSIF OLD.modul = 'berita' THEN
    SELECT COUNT(*) INTO v_usage_count
    FROM public.berita
    WHERE LOWER(BTRIM(kategori)) = LOWER(BTRIM(OLD.nama));
  ELSIF OLD.modul = 'prestasi' THEN
    SELECT COUNT(*) INTO v_usage_count
    FROM public.prestasi
    WHERE LOWER(BTRIM(kategori)) = LOWER(BTRIM(OLD.nama));
  ELSIF OLD.modul = 'ruang_perspektif' THEN
    SELECT COUNT(*) INTO v_usage_count
    FROM public.opini_perspektif
    WHERE LOWER(BTRIM(kategori)) = LOWER(BTRIM(OLD.nama));
  END IF;

  IF v_usage_count > 0 THEN
    RAISE EXCEPTION 'Kategori "%" masih digunakan oleh % data dan tidak dapat dihapus permanen.', OLD.nama, v_usage_count
      USING ERRCODE = '23503';
  END IF;

  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS prevent_delete_used_master_kategori ON public.master_kategori;
CREATE TRIGGER prevent_delete_used_master_kategori
  BEFORE DELETE ON public.master_kategori
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_delete_used_master_kategori();

-- 4. RLS & Permissions
ALTER TABLE public.master_kategori ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.master_kategori TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.master_kategori TO authenticated;

DROP POLICY IF EXISTS "Public read master_kategori" ON public.master_kategori;
CREATE POLICY "Public read master_kategori"
  ON public.master_kategori
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admin manage master_kategori" ON public.master_kategori;
CREATE POLICY "Admin manage master_kategori"
  ON public.master_kategori
  FOR ALL
  TO authenticated
  USING (public.is_admin((SELECT auth.uid())))
  WITH CHECK (public.is_admin((SELECT auth.uid())));

-- 5. Idempotent Seed for All 5 Modules
INSERT INTO public.master_kategori (modul, nama, slug, warna, color_token, urutan, is_active)
VALUES
  -- Kalender (13 categories from calendarCategoryConfigs)
  ('kalender', 'Libur Umum', 'libur-umum', '#e11d48', 'rose', 1, true),
  ('kalender', 'Masa Pengenalan Lingkungan Sekolah', 'masa-pengenalan-lingkungan-sekolah', '#d97706', 'amber', 2, true),
  ('kalender', 'Parenting', 'parenting', '#2563eb', 'blue', 3, true),
  ('kalender', 'Lomba HUT RI', 'lomba-hut-ri', '#dc2626', 'red', 4, true),
  ('kalender', 'Kegiatan Sekolah', 'kegiatan-sekolah', '#16a34a', 'emerald', 5, true),
  ('kalender', 'Libur Khusus Hari Guru', 'libur-khusus-hari-guru', '#0d9488', 'teal', 6, true),
  ('kalender', 'Market Day', 'market-day', '#4f46e5', 'indigo', 7, true),
  ('kalender', 'Hari Raya Nasional', 'hari-raya-nasional', '#9333ea', 'purple', 8, true),
  ('kalender', 'Libur Semester', 'libur-semester', '#0284c7', 'sky', 9, true),
  ('kalender', 'Libur Ramadhan', 'libur-ramadhan', '#db2777', 'pink', 10, true),
  ('kalender', 'Libur Hari Raya', 'libur-hari-raya', '#c026d3', 'fuchsia', 11, true),
  ('kalender', 'Penyerahan Siswa', 'penyerahan-siswa', '#0891b2', 'cyan', 12, true),
  ('kalender', 'Penerimaan LHB', 'penerimaan-lhb', '#d97706', 'amber', 13, true),

  -- Galeri (5 initial categories including Berita, without hardcoded legacy default)
  ('galeri', 'Kegiatan Belajar', 'kegiatan-belajar', '#0284c7', 'sky', 1, true),
  ('galeri', 'Seni & Kreativitas', 'seni-kreativitas', '#9333ea', 'purple', 2, true),
  ('galeri', 'Ibadah', 'ibadah', '#16a34a', 'emerald', 3, true),
  ('galeri', 'Acara Khusus', 'acara-khusus', '#d97706', 'amber', 4, true),
  ('galeri', 'Berita', 'berita', '#2563eb', 'blue', 5, true),

  -- Ruang Perspektif (5 categories from KATEGORI_OPINI_LIST)
  ('ruang_perspektif', 'Pola Asuh & Parenting', 'pola-asuh-parenting', '#2563eb', 'blue', 1, true),
  ('ruang_perspektif', 'Pendidikan & Karakter', 'pendidikan-karakter', '#16a34a', 'emerald', 2, true),
  ('ruang_perspektif', 'Inovasi Pembelajaran', 'inovasi-pembelajaran', '#4f46e5', 'indigo', 3, true),
  ('ruang_perspektif', 'Kisah Inspiratif', 'kisah-inspiratif', '#d97706', 'amber', 4, true),
  ('ruang_perspektif', 'Opini Bebas', 'opini-bebas', '#64748b', 'slate', 5, true),

  -- Berita (5 initial categories)
  ('berita', 'Pengumuman', 'pengumuman', '#d97706', 'amber', 1, true),
  ('berita', 'Kegiatan Madrasah', 'kegiatan-madrasah', '#16a34a', 'emerald', 2, true),
  ('berita', 'Prestasi', 'prestasi', '#9333ea', 'purple', 3, true),
  ('berita', 'PPDB', 'ppdb', '#2563eb', 'blue', 4, true),
  ('berita', 'Artikel Islami', 'artikel-islami', '#0d9488', 'teal', 5, true),

  -- Prestasi (5 initial categories)
  ('prestasi', 'Akademik', 'akademik', '#2563eb', 'blue', 1, true),
  ('prestasi', 'Keagamaan & Tahfidz', 'keagamaan-tahfidz', '#16a34a', 'emerald', 2, true),
  ('prestasi', 'Olahraga', 'olahraga', '#d97706', 'amber', 3, true),
  ('prestasi', 'Seni & Budaya', 'seni-budaya', '#9333ea', 'purple', 4, true),
  ('prestasi', 'Keterampilan & Ekstrakurikuler', 'keterampilan-ekstrakurikuler', '#0891b2', 'cyan', 5, true)
ON CONFLICT DO NOTHING;

-- 6. Auto-import existing distinct non-empty categories from production tables
INSERT INTO public.master_kategori (modul, nama, slug, warna, color_token, urutan, is_active)
SELECT DISTINCT
  'kalender',
  BTRIM(kategori),
  COALESCE(NULLIF(TRIM(BOTH '-' FROM regexp_replace(LOWER(BTRIM(kategori)), '[^a-z0-9]+', '-', 'g')), ''), 'kategori'),
  '#64748b',
  'slate',
  99,
  true
FROM public.kalender_akademik
WHERE kategori IS NOT NULL AND BTRIM(kategori) <> ''
ON CONFLICT DO NOTHING;

INSERT INTO public.master_kategori (modul, nama, slug, warna, color_token, urutan, is_active)
SELECT DISTINCT
  'galeri',
  BTRIM(kategori),
  COALESCE(NULLIF(TRIM(BOTH '-' FROM regexp_replace(LOWER(BTRIM(kategori)), '[^a-z0-9]+', '-', 'g')), ''), 'kategori'),
  '#64748b',
  'slate',
  99,
  true
FROM public.galeri
WHERE kategori IS NOT NULL AND BTRIM(kategori) <> ''
ON CONFLICT DO NOTHING;

INSERT INTO public.master_kategori (modul, nama, slug, warna, color_token, urutan, is_active)
SELECT DISTINCT
  'ruang_perspektif',
  BTRIM(kategori),
  COALESCE(NULLIF(TRIM(BOTH '-' FROM regexp_replace(LOWER(BTRIM(kategori)), '[^a-z0-9]+', '-', 'g')), ''), 'kategori'),
  '#64748b',
  'slate',
  99,
  true
FROM public.opini_perspektif
WHERE kategori IS NOT NULL AND BTRIM(kategori) <> ''
ON CONFLICT DO NOTHING;
