import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const MIGRATION_PATH = path.resolve(
  process.cwd(),
  'supabase/migrations/20270101000000_siswa_emis_fields.sql'
);

describe('Siswa EMIS fields migration (20270101000000)', () => {
  it('adds all 11 EMIS columns and updated_at with IF NOT EXISTS and CHECK constraints', () => {
    const sql = fs.readFileSync(MIGRATION_PATH, 'utf8').replace(/\s+/g, ' ');

    expect(sql).toContain('ALTER TABLE public.siswa');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS nisn TEXT');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS nik TEXT');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS nis_lokal TEXT');
    expect(sql).toContain(
      "ADD COLUMN IF NOT EXISTS jenis_kelamin TEXT CHECK (jenis_kelamin IS NULL OR jenis_kelamin IN ('L', 'P'))"
    );
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS tempat_lahir TEXT');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS nama_ayah TEXT');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS nama_ibu TEXT');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS nomor_telepon_ortu TEXT');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS alamat TEXT');
    expect(sql).toContain(
      "ADD COLUMN IF NOT EXISTS status_siswa TEXT NOT NULL DEFAULT 'aktif' CHECK (status_siswa IN ('aktif', 'lulus', 'mutasi', 'nonaktif'))"
    );
    expect(sql).toContain(
      'ADD COLUMN IF NOT EXISTS tahun_masuk INTEGER CHECK (tahun_masuk IS NULL OR (tahun_masuk BETWEEN 1990 AND 2100))'
    );
    expect(sql).toContain(
      "ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())"
    );
  });

  it('creates partial unique index on nisn and supporting lookup indexes', () => {
    const sql = fs.readFileSync(MIGRATION_PATH, 'utf8').replace(/\s+/g, ' ');

    expect(sql).toContain(
      "CREATE UNIQUE INDEX IF NOT EXISTS idx_siswa_nisn_unique ON public.siswa (BTRIM(nisn)) WHERE nisn IS NOT NULL AND BTRIM(nisn) <> ''"
    );
    expect(sql).toContain(
      "CREATE INDEX IF NOT EXISTS idx_siswa_nik ON public.siswa (BTRIM(nik)) WHERE nik IS NOT NULL AND BTRIM(nik) <> ''"
    );
    expect(sql).toContain(
      'CREATE INDEX IF NOT EXISTS idx_siswa_status_siswa ON public.siswa (status_siswa)'
    );
    expect(sql).toContain(
      'CREATE INDEX IF NOT EXISTS idx_siswa_nama_dob_lookup ON public.siswa (LOWER(BTRIM(nama_lengkap)), tanggal_lahir)'
    );
  });

  it('creates set_siswa_updated_at trigger function with search_path and BEFORE UPDATE trigger', () => {
    const sql = fs.readFileSync(MIGRATION_PATH, 'utf8').replace(/\s+/g, ' ');

    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.set_siswa_updated_at()');
    expect(sql).toContain('SET search_path = public');
    expect(sql).toContain("NEW.updated_at := timezone('utc'::text, now())");
    expect(sql).toContain('DROP TRIGGER IF EXISTS set_siswa_updated_at ON public.siswa');
    expect(sql).toContain(
      'CREATE TRIGGER set_siswa_updated_at BEFORE UPDATE ON public.siswa FOR EACH ROW EXECUTE FUNCTION public.set_siswa_updated_at()'
    );
  });

  it('enforces RLS on public.siswa with USING + WITH CHECK while preserving parent policy', () => {
    const sql = fs.readFileSync(MIGRATION_PATH, 'utf8').replace(/\s+/g, ' ');

    expect(sql).toContain('ALTER TABLE public.siswa ENABLE ROW LEVEL SECURITY');
    expect(sql).toContain('DROP POLICY IF EXISTS "Admin full access siswa" ON public.siswa');
    expect(sql).toContain(
      'CREATE POLICY "Admin full access siswa" ON public.siswa FOR ALL USING (public.is_admin((SELECT auth.uid()))) WITH CHECK (public.is_admin((SELECT auth.uid())))'
    );
    expect(sql).not.toContain('DROP POLICY IF EXISTS "Parent read own child siswa"');
  });
});
