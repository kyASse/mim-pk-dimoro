import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const MIGRATION_PATH = path.resolve(
  process.cwd(),
  'supabase/migrations/20261204000000_custom_rombel_crud.sql'
);

describe('Custom Rombel CRUD migration (20261204000000)', () => {
  it('adds is_active, urutan, updated_at and expands tingkat check to 0..6', () => {
    const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');

    expect(sql).toContain('ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS urutan INTEGER NOT NULL DEFAULT 0');
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())");
    expect(sql).toContain('CONSTRAINT rombel_tingkat_check CHECK (tingkat BETWEEN 0 AND 6)');
  });

  it('replaces global unique(nama) with case-insensitive unique index on (nama, tahun_ajaran)', () => {
    const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');

    expect(sql).toContain('DROP CONSTRAINT IF EXISTS rombel_nama_key');
    expect(sql).toContain('CREATE UNIQUE INDEX IF NOT EXISTS idx_rombel_nama_tahun_ajaran_unique');
    expect(sql).toContain('ON public.rombel (LOWER(BTRIM(nama)), BTRIM(tahun_ajaran))');
    expect(sql).toContain('CREATE INDEX IF NOT EXISTS idx_rombel_active_sort');
  });

  it('backfills siswa.rombel_id, adds atomic rename sync trigger, and enforces ON DELETE RESTRICT', () => {
    const sql = fs.readFileSync(MIGRATION_PATH, 'utf8').replace(/\s+/g, ' ');

    expect(sql).toContain('UPDATE public.siswa s');
    expect(sql).toContain('WHERE s.rombel_id IS NULL');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.sync_siswa_kelompok_on_rombel_rename()');
    expect(sql).toContain('AFTER UPDATE OF nama ON public.rombel');
    expect(sql).toContain('OLD.nama IS DISTINCT FROM NEW.nama');
    expect(sql).toContain('UPDATE public.siswa SET kelompok = NEW.nama WHERE rombel_id = NEW.id');
    expect(sql).toContain('FOREIGN KEY (rombel_id) REFERENCES public.rombel(id) ON DELETE RESTRICT');
  });

  it('hardens RLS with public.is_admin((SELECT auth.uid())) and revokes anon select', () => {
    const sql = fs.readFileSync(MIGRATION_PATH, 'utf8').replace(/\s+/g, ' ');

    expect(sql).toContain('DROP POLICY IF EXISTS "Allow authenticated read for rombel" ON public.rombel');
    expect(sql).toContain('DROP POLICY IF EXISTS "Allow admin full access for rombel" ON public.rombel');
    expect(sql).toContain('CREATE POLICY "Authenticated read rombel" ON public.rombel FOR SELECT TO authenticated USING (true)');
    expect(sql).toContain('CREATE POLICY "Admin manage rombel" ON public.rombel FOR ALL TO authenticated USING (public.is_admin((SELECT auth.uid()))) WITH CHECK (public.is_admin((SELECT auth.uid())))');
    expect(sql).toContain('REVOKE SELECT ON public.rombel FROM anon');
  });
});
