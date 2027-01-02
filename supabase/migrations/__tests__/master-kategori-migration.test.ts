import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const MIGRATION_PATH = path.resolve(
  process.cwd(),
  'supabase/migrations/20261204120000_master_kategori_dinamis.sql'
);

const readNormalizedSql = () =>
  fs.readFileSync(MIGRATION_PATH, 'utf8').replace(/\s+/g, ' ');

describe('Master Kategori Dinamis migration (20261204120000)', () => {
  it('creates public.master_kategori table with modul, nama, slug, and 13 color_token checks', () => {
    const sql = readNormalizedSql();

    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.master_kategori');
    expect(sql).toContain(
      "modul TEXT NOT NULL CHECK (modul IN ('kalender', 'galeri', 'berita', 'prestasi', 'ruang_perspektif'))"
    );
    expect(sql).toContain("nama TEXT NOT NULL CHECK (BTRIM(nama) <> '')");
    expect(sql).toContain("slug TEXT NOT NULL CHECK (BTRIM(slug) <> '')");
    expect(sql).toContain("warna TEXT NOT NULL DEFAULT '#3b82f6'");
    expect(sql).toContain(
      "color_token TEXT NOT NULL DEFAULT 'slate' CHECK ( color_token IN ('rose', 'red', 'amber', 'emerald', 'teal', 'cyan', 'sky', 'blue', 'indigo', 'purple', 'fuchsia', 'pink', 'slate') )"
    );
    expect(sql).toContain('urutan INTEGER NOT NULL DEFAULT 0');
    expect(sql).toContain('is_active BOOLEAN NOT NULL DEFAULT true');
  });

  it('creates case-insensitive trimmed unique indexes for (modul, nama) and (modul, slug) plus active sort index', () => {
    const sql = readNormalizedSql();

    expect(sql).toContain(
      'CREATE UNIQUE INDEX IF NOT EXISTS idx_master_kategori_modul_nama_unique ON public.master_kategori (modul, LOWER(BTRIM(nama)))'
    );
    expect(sql).toContain(
      'CREATE UNIQUE INDEX IF NOT EXISTS idx_master_kategori_modul_slug_unique ON public.master_kategori (modul, LOWER(BTRIM(slug)))'
    );
    expect(sql).toContain(
      'CREATE INDEX IF NOT EXISTS idx_master_kategori_modul_active_sort ON public.master_kategori (modul, is_active, urutan, nama)'
    );
  });

  it('adds nullable kategori columns to berita and prestasi and indexes all 5 module tables', () => {
    const sql = readNormalizedSql();

    expect(sql).toContain('ALTER TABLE public.berita ADD COLUMN IF NOT EXISTS kategori TEXT');
    expect(sql).toContain('ALTER TABLE public.prestasi ADD COLUMN IF NOT EXISTS kategori TEXT');

    expect(sql).toContain(
      'CREATE INDEX IF NOT EXISTS idx_berita_kategori ON public.berita (LOWER(BTRIM(kategori))) WHERE kategori IS NOT NULL'
    );
    expect(sql).toContain(
      'CREATE INDEX IF NOT EXISTS idx_prestasi_kategori ON public.prestasi (LOWER(BTRIM(kategori))) WHERE kategori IS NOT NULL'
    );
    expect(sql).toContain(
      'CREATE INDEX IF NOT EXISTS idx_galeri_kategori ON public.galeri (LOWER(BTRIM(kategori))) WHERE kategori IS NOT NULL'
    );
    expect(sql).toContain(
      'CREATE INDEX IF NOT EXISTS idx_opini_perspektif_kategori ON public.opini_perspektif (LOWER(BTRIM(kategori))) WHERE kategori IS NOT NULL'
    );
    expect(sql).toContain(
      'CREATE INDEX IF NOT EXISTS idx_kalender_akademik_kategori ON public.kalender_akademik (LOWER(BTRIM(kategori))) WHERE kategori IS NOT NULL'
    );
  });

  it('defines updated_at, atomic rename/color sync across 5 tables, and BEFORE DELETE ERRCODE 23503 triggers with SET search_path = public', () => {
    const sql = readNormalizedSql();

    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.set_master_kategori_updated_at()');
    expect(sql).toContain('BEFORE UPDATE ON public.master_kategori');

    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.sync_modul_kategori_on_rename()');
    expect(sql).toContain('SECURITY DEFINER SET search_path = public');
    expect(sql).toContain('AFTER UPDATE OF nama, warna ON public.master_kategori');
    expect(sql).toContain('UPDATE public.kalender_akademik SET kategori = NEW.nama, warna = NEW.warna');
    expect(sql).toContain('UPDATE public.galeri SET kategori = NEW.nama');
    expect(sql).toContain('UPDATE public.berita SET kategori = NEW.nama');
    expect(sql).toContain('UPDATE public.prestasi SET kategori = NEW.nama');
    expect(sql).toContain('UPDATE public.opini_perspektif SET kategori = NEW.nama');
    expect(sql).toContain('UPDATE public.kalender_akademik SET warna = NEW.warna');

    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.prevent_delete_used_master_kategori()');
    expect(sql).toContain('BEFORE DELETE ON public.master_kategori');
    expect(sql).toContain("USING ERRCODE = '23503'");
  });

  it('configures RLS, grants, public read policy, and admin policy using public.is_admin((SELECT auth.uid()))', () => {
    const sql = readNormalizedSql();

    expect(sql).toContain('ALTER TABLE public.master_kategori ENABLE ROW LEVEL SECURITY');
    expect(sql).toContain('GRANT SELECT ON public.master_kategori TO anon, authenticated');
    expect(sql).toContain('GRANT INSERT, UPDATE, DELETE ON public.master_kategori TO authenticated');
    expect(sql).toContain('DROP POLICY IF EXISTS "Public read master_kategori" ON public.master_kategori');
    expect(sql).toContain(
      'CREATE POLICY "Public read master_kategori" ON public.master_kategori FOR SELECT USING (true)'
    );
    expect(sql).toContain('DROP POLICY IF EXISTS "Admin manage master_kategori" ON public.master_kategori');
    expect(sql).toContain(
      'CREATE POLICY "Admin manage master_kategori" ON public.master_kategori FOR ALL TO authenticated USING (public.is_admin((SELECT auth.uid()))) WITH CHECK (public.is_admin((SELECT auth.uid())))'
    );
  });

  it('seeds all 5 modules idempotently and auto-imports existing distinct categories without hardcoding Bermain', () => {
    const sql = readNormalizedSql();

    expect(sql).toContain('ON CONFLICT DO NOTHING');

    // Kalender (13 categories)
    const kalenderCategories = [
      'Libur Umum',
      'Masa Pengenalan Lingkungan Sekolah',
      'Parenting',
      'Lomba HUT RI',
      'Kegiatan Sekolah',
      'Libur Khusus Hari Guru',
      'Market Day',
      'Hari Raya Nasional',
      'Libur Semester',
      'Libur Ramadhan',
      'Libur Hari Raya',
      'Penyerahan Siswa',
      'Penerimaan LHB',
    ];
    for (const name of kalenderCategories) {
      expect(sql).toContain(`'${name}'`);
    }

    // Galeri (5 categories including Berita, without hardcoded Bermain)
    const galeriCategories = [
      'Kegiatan Belajar',
      'Seni & Kreativitas',
      'Ibadah',
      'Acara Khusus',
      'Berita',
    ];
    for (const name of galeriCategories) {
      expect(sql).toContain(`'${name}'`);
    }
    expect(sql).not.toContain("'Bermain'");

    // Ruang Perspektif (5 categories)
    const perspektifCategories = [
      'Pola Asuh & Parenting',
      'Pendidikan & Karakter',
      'Inovasi Pembelajaran',
      'Kisah Inspiratif',
      'Opini Bebas',
    ];
    for (const name of perspektifCategories) {
      expect(sql).toContain(`'${name}'`);
    }

    // Berita (5 categories)
    const beritaCategories = [
      'Pengumuman',
      'Kegiatan Madrasah',
      'Prestasi',
      'PPDB',
      'Artikel Islami',
    ];
    for (const name of beritaCategories) {
      expect(sql).toContain(`'${name}'`);
    }

    // Prestasi (5 categories)
    const prestasiCategories = [
      'Akademik',
      'Keagamaan & Tahfidz',
      'Olahraga',
      'Seni & Budaya',
      'Keterampilan & Ekstrakurikuler',
    ];
    for (const name of prestasiCategories) {
      expect(sql).toContain(`'${name}'`);
    }

    // Auto-import from kalender_akademik, galeri, opini_perspektif
    expect(sql).toContain('FROM public.kalender_akademik');
    expect(sql).toContain('FROM public.galeri');
    expect(sql).toContain('FROM public.opini_perspektif');
    expect(sql).toContain("WHERE kategori IS NOT NULL AND BTRIM(kategori) <> ''");
    expect(sql).toContain('SELECT DISTINCT');
    expect(sql).toContain('BTRIM(kategori)');
  });
});
