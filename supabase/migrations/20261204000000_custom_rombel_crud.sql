-- ====================================================================
-- Migration: Custom Rombel CRUD Schema, Atomic Sync Trigger, FK Restrict & RLS
-- Description: Upgrades public.rombel for dynamic per-year CRUD,
--              backfills siswa.rombel_id, keeps siswa.kelompok synced on
--              rombel rename, restricts rombel deletion while referenced,
--              and hardens RLS using public.is_admin.
-- Date: 2026-12-04
-- ====================================================================

-- 1. Add ordering, active flag, and updated_at columns to public.rombel
ALTER TABLE public.rombel
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS urutan INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now());

-- 2. Replace existing tingkat CHECK constraint with 0..6 (supports Pra-MI / 0..6)
DO $$
DECLARE
  v_constraint_name TEXT;
BEGIN
  FOR v_constraint_name IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'rombel'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%tingkat%'
  LOOP
    EXECUTE format('ALTER TABLE public.rombel DROP CONSTRAINT IF EXISTS %I', v_constraint_name);
  END LOOP;
END $$;

ALTER TABLE public.rombel
  DROP CONSTRAINT IF EXISTS rombel_tingkat_check,
  ADD CONSTRAINT rombel_tingkat_check CHECK (tingkat BETWEEN 0 AND 6);

-- 3. Replace global UNIQUE(nama) with per-academic-year case-insensitive unique index & sort index
ALTER TABLE public.rombel
  DROP CONSTRAINT IF EXISTS rombel_nama_key;

CREATE UNIQUE INDEX IF NOT EXISTS idx_rombel_nama_tahun_ajaran_unique
  ON public.rombel (LOWER(BTRIM(nama)), BTRIM(tahun_ajaran));

CREATE INDEX IF NOT EXISTS idx_rombel_active_sort
  ON public.rombel (is_active, tingkat, urutan, nama);

-- 4. Backfill legacy siswa.rombel_id matching siswa.kelompok (prioritize active & latest year)
UPDATE public.siswa s
SET rombel_id = matched.id
FROM (
  SELECT DISTINCT ON (LOWER(BTRIM(r.nama)))
    r.id,
    r.nama
  FROM public.rombel r
  ORDER BY LOWER(BTRIM(r.nama)), r.is_active DESC, r.tahun_ajaran DESC, r.created_at DESC
) AS matched
WHERE s.rombel_id IS NULL
  AND s.kelompok IS NOT NULL
  AND LOWER(BTRIM(s.kelompok)) = LOWER(BTRIM(matched.nama));

-- 5. Triggers: maintain updated_at and atomically sync siswa.kelompok on rombel rename
CREATE OR REPLACE FUNCTION public.set_rombel_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := timezone('utc'::text, now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_rombel_updated_at ON public.rombel;
CREATE TRIGGER set_rombel_updated_at
  BEFORE UPDATE ON public.rombel
  FOR EACH ROW
  EXECUTE FUNCTION public.set_rombel_updated_at();

CREATE OR REPLACE FUNCTION public.sync_siswa_kelompok_on_rombel_rename()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.nama IS DISTINCT FROM NEW.nama THEN
    UPDATE public.siswa
    SET kelompok = NEW.nama
    WHERE rombel_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sync_siswa_kelompok_on_rombel_rename ON public.rombel;
CREATE TRIGGER sync_siswa_kelompok_on_rombel_rename
  AFTER UPDATE OF nama ON public.rombel
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_siswa_kelompok_on_rombel_rename();

-- 6. Enforce ON DELETE RESTRICT on siswa.rombel_id
DO $$
DECLARE
  v_fk_name TEXT;
BEGIN
  FOR v_fk_name IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    JOIN pg_class rt ON rt.oid = c.confrelid
    JOIN pg_namespace rn ON rn.oid = rt.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'siswa'
      AND c.contype = 'f'
      AND rn.nspname = 'public'
      AND rt.relname = 'rombel'
  LOOP
    EXECUTE format('ALTER TABLE public.siswa DROP CONSTRAINT IF EXISTS %I', v_fk_name);
  END LOOP;
END $$;

ALTER TABLE public.siswa
  DROP CONSTRAINT IF EXISTS siswa_rombel_id_fkey,
  ADD CONSTRAINT siswa_rombel_id_fkey FOREIGN KEY (rombel_id) REFERENCES public.rombel(id) ON DELETE RESTRICT;

-- 7. Harden RLS on public.rombel and revoke anonymous SELECT
ALTER TABLE public.rombel ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated read for rombel" ON public.rombel;
DROP POLICY IF EXISTS "Allow admin full access for rombel" ON public.rombel;
DROP POLICY IF EXISTS "Authenticated read rombel" ON public.rombel;
DROP POLICY IF EXISTS "Admin manage rombel" ON public.rombel;

CREATE POLICY "Authenticated read rombel"
  ON public.rombel
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Admin manage rombel"
  ON public.rombel
  FOR ALL
  TO authenticated
  USING (public.is_admin((SELECT auth.uid())))
  WITH CHECK (public.is_admin((SELECT auth.uid())));

REVOKE SELECT ON public.rombel FROM anon;
