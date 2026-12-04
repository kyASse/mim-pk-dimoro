-- ============================================================
-- Migration: Berita Archive Status Constraint, RLS Hardening & Index
-- Date: 2026-12-03
-- Description: Normalizes berita.status to ('draft', 'terbit', 'arsip'),
--              restricts public SELECT to published & archived articles,
--              grants admins SELECT on all statuses, and adds composite index
--              for archive year/month filtering and pagination.
-- ============================================================

-- 1. Normalize legacy & unexpected status values
UPDATE public.berita
SET status = 'terbit' WHERE status = 'published';

UPDATE public.berita
SET status = 'arsip' WHERE status = 'archived';

UPDATE public.berita
SET status = 'draft'
WHERE status IS NULL OR status NOT IN ('draft', 'terbit', 'arsip');

-- 2. Enforce default, NOT NULL, and CHECK constraint on berita.status
ALTER TABLE public.berita
  ALTER COLUMN status SET DEFAULT 'draft',
  ALTER COLUMN status SET NOT NULL;

ALTER TABLE public.berita
  DROP CONSTRAINT IF EXISTS berita_status_check;

ALTER TABLE public.berita
  ADD CONSTRAINT berita_status_check CHECK (status IN ('draft', 'terbit', 'arsip'));

-- 3. Harden SELECT RLS policies (preserve admin INSERT/UPDATE/DELETE policies)
ALTER TABLE public.berita ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Enable read access for all users" ON public.berita;
DROP POLICY IF EXISTS "Public read berita" ON public.berita;
DROP POLICY IF EXISTS "Public read published and archived berita" ON public.berita;
DROP POLICY IF EXISTS "Admin read all berita" ON public.berita;

CREATE POLICY "Public read published and archived berita"
  ON public.berita
  FOR SELECT
  USING (status IN ('terbit', 'arsip'));

CREATE POLICY "Admin read all berita"
  ON public.berita
  FOR SELECT
  USING (public.is_admin((SELECT auth.uid())));

-- 4. Composite index for public listing, archive period filter, and pagination
CREATE INDEX IF NOT EXISTS idx_berita_status_tanggal_terbit
  ON public.berita (status, tanggal_terbit DESC, id DESC);
