import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const MIGRATION_PATH = path.resolve(
  process.cwd(),
  'supabase/migrations/20261203000000_berita_archive_rls_and_index.sql'
);

describe('Berita archive RLS & index migration (20261203000000)', () => {
  it('normalizes legacy statuses and adds status check constraint', () => {
    const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');

    expect(sql).toContain("SET status = 'terbit' WHERE status = 'published'");
    expect(sql).toContain("SET status = 'arsip' WHERE status = 'archived'");
    expect(sql).toContain("NOT IN ('draft', 'terbit', 'arsip')");
    expect(sql).toContain("ALTER TABLE public.berita");
    expect(sql).toContain("SET DEFAULT 'draft'");
    expect(sql).toContain("SET NOT NULL");
    expect(sql).toContain("CONSTRAINT berita_status_check CHECK (status IN ('draft', 'terbit', 'arsip'))");
  });

  it('replaces public read policy to expose only terbit and arsip, and lets admin read all', () => {
    const sql = fs.readFileSync(MIGRATION_PATH, 'utf8').replace(/\s+/g, ' ');

    expect(sql).toContain('DROP POLICY IF EXISTS "Public read berita" ON public.berita');
    expect(sql).toContain('DROP POLICY IF EXISTS "Enable read access for all users" ON public.berita');
    expect(sql).toContain('CREATE POLICY "Public read published and archived berita"');
    expect(sql).toContain("FOR SELECT USING (status IN ('terbit', 'arsip'))");
    expect(sql).toContain('CREATE POLICY "Admin read all berita"');
    expect(sql).toContain('FOR SELECT USING (public.is_admin((SELECT auth.uid())))');
  });

  it('creates composite index on (status, tanggal_terbit DESC, id DESC)', () => {
    const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');

    expect(sql).toContain('CREATE INDEX IF NOT EXISTS idx_berita_status_tanggal_terbit');
    expect(sql).toContain('ON public.berita (status, tanggal_terbit DESC, id DESC)');
  });
});
