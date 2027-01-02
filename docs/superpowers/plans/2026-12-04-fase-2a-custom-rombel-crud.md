# Fase 2A — Custom Rombel CRUD Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enable full dynamic Master Rombel CRUD per academic year (create, edit, archive/restore, guarded delete) with atomic `rombel.nama` $\rightarrow$ `siswa.kelompok` synchronization, zero cross-year double-counting, and hardened admin RLS.

**Architecture:** Extend `public.rombel` via a PostgreSQL migration adding `is_active`, `urutan`, `updated_at`, `tingkat` `0..6`, case-insensitive unique `(nama, tahun_ajaran)`, an `AFTER UPDATE OF nama` sync trigger to `public.siswa.kelompok`, `ON DELETE RESTRICT` FK on `siswa.rombel_id`, and `public.is_admin((SELECT auth.uid()))` RLS. Centralize Zod schemas (`lib/validations/rombel.ts`) and pure counting/sorting/formatting helpers (`lib/utils/rombel.ts`), expose guarded Server Actions in `app/admin/siswa/actions.ts`, and wire them into `MasterRombelGrid`, `KelolaSiswaClient`, `SiswaTable`, `SiswaMobileCard`, `ImportPendaftarList`, and the main `/admin` dashboard.

**Tech Stack:** Next.js 15 App Router, TypeScript (strict), Tailwind CSS, Shadcn/UI, Zod, Supabase (PostgreSQL + RLS + Triggers), Vitest + React Testing Library

**Spec:** [2026-12-04-fase-2a-custom-rombel-crud-design.md](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/docs/superpowers/specs/2026-12-04-fase-2a-custom-rombel-crud-design.md)

## Global Constraints

- **Target Branch:** Work exclusively on `feat/fase-2a-custom-rombel-crud` (branched from `development`).
- **TDD First:** Write the failing Vitest test and verify it fails before writing production code in every task.
- **Strict TypeScript:** Zero `any` in new or modified production code and interfaces; validate all Server Action inputs with Zod.
- **Security & Auth:** Every admin Server Action must call `requireAdminSession()` (`@/lib/auth/guard`), and `public.rombel` RLS write policies must use `public.is_admin((SELECT auth.uid()))` with `anon` `SELECT` revoked.
- **UI & Mobile Standards:** All form inputs must use `h-10 text-sm sm:h-8 sm:text-xs`; horizontal pill tabs must keep `shrink-0 whitespace-nowrap min-w-max px-4`; no icons on administrative key-value data rows.
- **Backward Compatibility:** `is_active` and `urutan` on `RombelRecord`/`RombelOption` must remain optional in TypeScript props/interfaces (defaulting to active `true` and `0` when omitted) so legacy fixtures continue to work.
- **Final Verification Gate:** Before claiming completion, run `npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, and `npm run build` and confirm all pass cleanly.

## Review Focus

1. Duplicate rombel names across different academic years (`Kelas 1A` in `2026/2027` and `2027/2028`) causing double-count for linked (`rombel_id`) or legacy unlinked (`rombel_id === null`, `kelompok = 'Kelas 1A'`) students — pinned in Task 2 (`countSiswaInRombel` and `resolveActiveRombelId` tests).
2. Case/whitespace duplicate rombel names within the same `tahun_ajaran` (e.g. `" kelas 1a "` vs `"Kelas 1A"`) and Postgres `23505` unique violation mapping — pinned in Tasks 1, 2, and 3.
3. Assigning a student to an archived (`is_active: false`) rombel via `assignSiswaRombelAction`, `createSiswaAction`, or `importSiswaFromPendaftarAction` — pinned in Task 3.
4. Existing student currently assigned to an archived rombel rendering in `SiswaTable` & `SiswaMobileCard` without silently dropping to `"Belum Ditetapkan"` — pinned in Task 5.
5. Permanent delete race condition (`23503` FK `ON DELETE RESTRICT` when a student is assigned concurrently) and non-consecutive `tahun_ajaran` (`2026/2028`, `2027/2026`) validation — pinned in Tasks 2 and 3.

## File Structure

| File | Responsibility | Action |
| :--- | :--- | :--- |
| `supabase/migrations/20261204000000_custom_rombel_crud.sql` | Schema columns, `tingkat 0..6`, case-insensitive unique index, legacy backfill, atomic rename sync trigger, `ON DELETE RESTRICT` FK, and admin RLS | Create |
| `supabase/migrations/__tests__/custom-rombel-migration.test.ts` | Contract tests verifying SQL migration clauses | Create |
| `lib/validations/rombel.ts` | Zod schemas and `FormData` parser for rombel CRUD | Create |
| `lib/validations/__tests__/rombel.test.ts` | Unit tests for rombel Zod validation and edge cases | Create |
| `lib/utils/rombel.ts` | Pure types, `tingkat` labels, deterministic sorting, double-count-free counting, active/archive option formatting, academic year helpers | Create |
| `lib/utils/__tests__/rombel.test.ts` | Unit tests for all pure rombel domain helpers | Create |
| `app/admin/siswa/actions.ts` | `createRombelAction`, `updateRombelAction`, `toggleArchiveRombelAction`, `deleteRombelAction`, plus archive guards on student assignment actions | Modify |
| `app/admin/siswa/__tests__/actions.test.ts` | Unit tests for rombel CRUD actions, error code mapping, and archive guards | Modify |
| `components/admin/siswa/RombelFormDialog.tsx` | Reusable mobile-safe Create/Edit Rombel dialog with `tingkat` `0..6` selector | Create |
| `components/admin/siswa/MasterRombelGrid.tsx` | Master Rombel toolbar (Add, Tahun Ajaran filter, Show Archived toggle), rombel cards, archive/restore & guarded delete confirmation dialogs | Modify |
| `app/admin/siswa/__tests__/MasterRombelGrid.test.tsx` | Component tests for sorting, filters, archive toggle, create/edit/archive/delete flows | Modify |
| `app/admin/siswa/page.tsx` | Typed rombel & siswa fetch using `sortRombels` and `countSiswaInRombel` | Modify |
| `components/admin/siswa/KelolaSiswaClient.tsx` | Active-only rombel metric count and active-only Add Student dropdown | Modify |
| `components/admin/siswa/SiswaTable.tsx` | Active rombel options, disabled `• Arsip` option for current archived assignment, `rombel_id`-aware filter | Modify |
| `components/admin/siswa/SiswaMobileCard.tsx` | Active rombel options + disabled `• Arsip` preservation on mobile card | Modify |
| `components/admin/siswa/ImportPendaftarList.tsx` | Active-only rombel dropdown and `diterima_di_kelas` matching | Modify |
| `app/admin/siswa/__tests__/page.test.tsx`, `SiswaTable.test.tsx`, `components/admin/siswa/__tests__/SiswaMobileCard.test.tsx` | Tests for active rombel filtering, archived label preservation, and `Rombel Aktif` count | Modify |
| `app/admin/page.tsx` | Filter active rombels (`.eq('is_active', true)`), sort, and count students without double-count | Modify |
| `components/admin/dashboard/DashboardMetricCards.tsx` | Replace hardcoded `(1A - 6B)` text with `{rombelSummary.totalRombel} Rombel Aktif` | Modify |
| `app/admin/__tests__/page.test.tsx`, `components/admin/dashboard/__tests__/DashboardMetricCards.test.tsx` | Tests for active rombel query and dynamic dashboard label | Modify |

---

### Task 1: Database Migration for Custom Rombel Schema, Atomic Sync Trigger, FK Restrict & RLS

**Files:**
- Create: `supabase/migrations/20261204000000_custom_rombel_crud.sql`
- Test: `supabase/migrations/__tests__/custom-rombel-migration.test.ts`

**Interfaces:**
- Produces (DB schema):
  - `public.rombel` columns: `is_active BOOLEAN NOT NULL DEFAULT true`, `urutan INTEGER NOT NULL DEFAULT 0`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())`
  - `CONSTRAINT rombel_tingkat_check CHECK (tingkat BETWEEN 0 AND 6)`
  - `UNIQUE INDEX idx_rombel_nama_tahun_ajaran_unique ON public.rombel (LOWER(BTRIM(nama)), BTRIM(tahun_ajaran))`
  - `INDEX idx_rombel_active_sort ON public.rombel (is_active, tingkat, urutan, nama)`
  - Trigger `sync_siswa_kelompok_on_rombel_rename` (`AFTER UPDATE OF nama ON public.rombel`) + `set_rombel_updated_at` (`BEFORE UPDATE ON public.rombel`)
  - `CONSTRAINT siswa_rombel_id_fkey FOREIGN KEY (rombel_id) REFERENCES public.rombel(id) ON DELETE RESTRICT`
  - Policies `"Authenticated read rombel"` and `"Admin manage rombel"` (`public.is_admin((SELECT auth.uid()))`) with `REVOKE SELECT ON public.rombel FROM anon`

- [ ] **Step 1: Write the failing migration contract test**

Create `supabase/migrations/__tests__/custom-rombel-migration.test.ts`:
```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run supabase/migrations/__tests__/custom-rombel-migration.test.ts`
Expected: FAIL with `ENOENT: no such file or directory` for `20261204000000_custom_rombel_crud.sql`.

- [ ] **Step 3: Write `supabase/migrations/20261204000000_custom_rombel_crud.sql`**

Include in exact order:
1. `ALTER TABLE public.rombel` adding `is_active`, `urutan`, `updated_at`.
2. `DO $$` block dropping any existing `CHECK` constraint on `public.rombel` whose `pg_get_constraintdef(oid)` references `tingkat` (plus `DROP CONSTRAINT IF EXISTS rombel_tingkat_check`), then `ADD CONSTRAINT rombel_tingkat_check CHECK (tingkat BETWEEN 0 AND 6)`.
3. `ALTER TABLE public.rombel DROP CONSTRAINT IF EXISTS rombel_nama_key;` followed by `CREATE UNIQUE INDEX IF NOT EXISTS idx_rombel_nama_tahun_ajaran_unique ON public.rombel (LOWER(BTRIM(nama)), BTRIM(tahun_ajaran));` and `CREATE INDEX IF NOT EXISTS idx_rombel_active_sort ON public.rombel (is_active, tingkat, urutan, nama);`.
4. Legacy backfill updating `public.siswa s SET rombel_id = matched.id` from a lateral/distinct subquery matching `LOWER(BTRIM(s.kelompok)) = LOWER(BTRIM(r.nama))` ordered by `r.is_active DESC, r.tahun_ajaran DESC, r.created_at DESC` `WHERE s.rombel_id IS NULL AND s.kelompok IS NOT NULL`.
5. Trigger functions `public.set_rombel_updated_at()` (`SET search_path = public`, `BEFORE UPDATE ON public.rombel`) and `public.sync_siswa_kelompok_on_rombel_rename()` (`SET search_path = public`, `AFTER UPDATE OF nama ON public.rombel` running `IF OLD.nama IS DISTINCT FROM NEW.nama THEN UPDATE public.siswa SET kelompok = NEW.nama WHERE rombel_id = NEW.id; END IF;`).
6. `DO $$` block dropping existing `FOREIGN KEY` constraint on `public.siswa` referencing `public.rombel` (`siswa_rombel_id_fkey`), then `ALTER TABLE public.siswa ADD CONSTRAINT siswa_rombel_id_fkey FOREIGN KEY (rombel_id) REFERENCES public.rombel(id) ON DELETE RESTRICT;`.
7. RLS policy replacement (`"Authenticated read rombel"`, `"Admin manage rombel"` using `public.is_admin((SELECT auth.uid()))`) and `REVOKE SELECT ON public.rombel FROM anon;`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run supabase/migrations/__tests__/custom-rombel-migration.test.ts`
Expected: PASS (4 passed).

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20261204000000_custom_rombel_crud.sql supabase/migrations/__tests__/custom-rombel-migration.test.ts
git commit -m "feat(db): add custom rombel schema, sync trigger, restrict FK, and admin RLS"
```

---

### Task 2: Rombel Zod Validation & Pure Domain Utilities

**Files:**
- Create: `lib/validations/rombel.ts`
- Create: `lib/utils/rombel.ts`
- Test: `lib/validations/__tests__/rombel.test.ts`
- Test: `lib/utils/__tests__/rombel.test.ts`

**Interfaces:**
- Produces (`lib/validations/rombel.ts`):
  - `export const rombelFormSchema`
  - `export const createRombelSchema`
  - `export const updateRombelSchema`
  - `export const toggleArchiveRombelSchema`
  - `export const deleteRombelSchema`
  - `export type RombelFormInput = z.infer<typeof rombelFormSchema>`
  - `export function parseRombelFormData(formData: FormData): Record<string, FormDataEntryValue | null>`
- Produces (`lib/utils/rombel.ts`):
  - `export interface RombelRecord { id: string; nama: string; tingkat: number; tahun_ajaran: string; wali_kelas_nama: string | null; kapasitas: number; is_active?: boolean; urutan?: number; siswaCount?: number; }`
  - `export interface RombelOption { id: string; nama: string; tahun_ajaran?: string; is_active?: boolean; tingkat?: number; urutan?: number; }`
  - `export interface SiswaRombelRef { rombel_id?: string | null; kelompok?: string | null; }`
  - `export function isRombelActive(rombel: { is_active?: boolean | null }): boolean`
  - `export function formatTingkatLabel(tingkat: number): string`
  - `export function formatTingkatShortLabel(tingkat: number): string`
  - `export function sortRombels<T extends { tingkat?: number; urutan?: number; nama: string }>(rombels: T[]): T[]`
  - `export function countSiswaInRombel(rombel: RombelOption, siswaList: SiswaRombelRef[], allRombels: RombelOption[]): number`
  - `export function resolveActiveRombelId(siswa: SiswaRombelRef, rombels: RombelOption[]): string`
  - `export function hasMultipleTahunAjaran(rombels: Array<{ tahun_ajaran?: string }>): boolean`
  - `export function formatRombelOptionLabel(rombel: RombelOption, showTahunAjaran: boolean): string`
  - `export function getAvailableTahunAjaran(rombels: Array<{ tahun_ajaran?: string }>): string[]`
  - `export function getDefaultTahunAjaran(rombels: Array<{ tahun_ajaran?: string; is_active?: boolean }>): string`

- [ ] **Step 1: Write the failing validation and utility tests**

Create `lib/validations/__tests__/rombel.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import {
  rombelFormSchema,
  updateRombelSchema,
  toggleArchiveRombelSchema,
  deleteRombelSchema,
  parseRombelFormData,
} from '../rombel';

describe('rombelFormSchema & parseRombelFormData', () => {
  it('accepts valid regular (1..6) and special (0) tingkat payloads and trims strings', () => {
    const regular = rombelFormSchema.safeParse({
      nama: '  Kelas 1 Abu Bakar  ',
      tingkat: '1',
      tahun_ajaran: '2026/2027',
      wali_kelas_nama: '  Ustz. Siti  ',
      kapasitas: '28',
      urutan: '2',
    });
    expect(regular.success).toBe(true);
    if (regular.success) {
      expect(regular.data).toEqual({
        nama: 'Kelas 1 Abu Bakar',
        tingkat: 1,
        tahun_ajaran: '2026/2027',
        wali_kelas_nama: 'Ustz. Siti',
        kapasitas: 28,
        urutan: 2,
      });
    }

    const special = rombelFormSchema.safeParse({
      nama: 'Program Tahfidz',
      tingkat: 0,
      tahun_ajaran: '2026/2027',
      wali_kelas_nama: '   ',
      kapasitas: 40,
      urutan: 0,
    });
    expect(special.success).toBe(true);
    if (special.success) {
      expect(special.data.tingkat).toBe(0);
      expect(special.data.wali_kelas_nama).toBeNull();
    }
  });

  it('rejects invalid tingkat (-1, 7), non-consecutive tahun_ajaran (2026/2028, 2027/2026), and out-of-bounds kapasitas', () => {
    expect(rombelFormSchema.safeParse({ nama: 'X1', tingkat: -1, tahun_ajaran: '2026/2027', kapasitas: 28, urutan: 0 }).success).toBe(false);
    expect(rombelFormSchema.safeParse({ nama: 'X1', tingkat: 7, tahun_ajaran: '2026/2027', kapasitas: 28, urutan: 0 }).success).toBe(false);
    expect(rombelFormSchema.safeParse({ nama: 'Kelas 1A', tingkat: 1, tahun_ajaran: '2026/2028', kapasitas: 28, urutan: 0 }).success).toBe(false);
    expect(rombelFormSchema.safeParse({ nama: 'Kelas 1A', tingkat: 1, tahun_ajaran: '2027/2026', kapasitas: 28, urutan: 0 }).success).toBe(false);
    expect(rombelFormSchema.safeParse({ nama: 'Kelas 1A', tingkat: 1, tahun_ajaran: '2026/2027', kapasitas: 0, urutan: 0 }).success).toBe(false);
    expect(rombelFormSchema.safeParse({ nama: 'Kelas 1A', tingkat: 1, tahun_ajaran: '2026/2027', kapasitas: 101, urutan: 0 }).success).toBe(false);
  });

  it('validates update, toggleArchive, delete schemas and FormData extraction', () => {
    const fd = new FormData();
    fd.append('nama', 'Kelas 2C');
    fd.append('tingkat', '2');
    fd.append('tahun_ajaran', '2026/2027');
    fd.append('kapasitas', '30');
    fd.append('urutan', '3');

    const parsed = parseRombelFormData(fd);
    expect(rombelFormSchema.safeParse(parsed).success).toBe(true);
    expect(updateRombelSchema.safeParse({ rombelId: 'r-1', ...parsed }).success).toBe(true);
    expect(updateRombelSchema.safeParse({ rombelId: '  ', ...parsed }).success).toBe(false);
    expect(toggleArchiveRombelSchema.safeParse({ rombelId: 'r-1', isActive: false }).success).toBe(true);
    expect(deleteRombelSchema.safeParse({ rombelId: '' }).success).toBe(false);
  });
});
```

Create `lib/utils/__tests__/rombel.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import {
  isRombelActive,
  formatTingkatLabel,
  formatTingkatShortLabel,
  sortRombels,
  countSiswaInRombel,
  resolveActiveRombelId,
  hasMultipleTahunAjaran,
  formatRombelOptionLabel,
  getAvailableTahunAjaran,
  getDefaultTahunAjaran,
  type RombelOption,
} from '../rombel';

describe('rombel pure utilities', () => {
  it('formats tingkat labels and treats undefined is_active as true', () => {
    expect(isRombelActive({})).toBe(true);
    expect(isRombelActive({ is_active: false })).toBe(false);
    expect(formatTingkatLabel(0)).toBe('Khusus / Lintas Tingkat');
    expect(formatTingkatLabel(3)).toBe('Tingkat 3 Madrasah Ibtidaiyah');
    expect(formatTingkatShortLabel(0)).toBe('Khusus');
    expect(formatTingkatShortLabel(3)).toBe('Kelas 3');
  });

  it('sorts tingkat 1..6 first, tingkat 0 last, then urutan ASC, then nama ASC', () => {
    const unsorted = [
      { id: '1', nama: 'Program Tahfidz', tingkat: 0, urutan: 1 },
      { id: '2', nama: 'Kelas 2B', tingkat: 2, urutan: 2 },
      { id: '3', nama: 'Kelas 2A', tingkat: 2, urutan: 1 },
      { id: '4', nama: 'Kelas 1A', tingkat: 1, urutan: 0 },
    ];
    expect(sortRombels(unsorted).map((r) => r.id)).toEqual(['4', '3', '2', '1']);
  });

  it('counts linked and legacy unlinked students without cross-year double-counting', () => {
    const r2026: RombelOption = { id: 'r-2026', nama: 'Kelas 1A', tahun_ajaran: '2026/2027', is_active: false, tingkat: 1 };
    const r2027: RombelOption = { id: 'r-2027', nama: 'Kelas 1A', tahun_ajaran: '2027/2028', is_active: true, tingkat: 1 };
    const allRombels = [r2026, r2027];

    const siswaList = [
      { rombel_id: 'r-2026', kelompok: 'Kelas 1A' }, // linked to archived 2026/2027
      { rombel_id: 'r-2027', kelompok: 'Kelas 1A' }, // linked to active 2027/2028
      { rombel_id: null, kelompok: ' kelas 1a ' },   // legacy unlinked -> should count ONLY on active r-2027
    ];

    expect(countSiswaInRombel(r2026, siswaList, allRombels)).toBe(1);
    expect(countSiswaInRombel(r2027, siswaList, allRombels)).toBe(2);
    expect(resolveActiveRombelId({ rombel_id: 'r-2026', kelompok: 'Kelas 1A' }, allRombels)).toBe('r-2026');
    expect(resolveActiveRombelId({ rombel_id: null, kelompok: 'Kelas 1A' }, allRombels)).toBe('r-2027');
    expect(resolveActiveRombelId({ rombel_id: null, kelompok: 'Tidak Ada' }, allRombels)).toBe('NONE');
  });

  it('formats option labels for single-year vs multi-year and archived rombels', () => {
    const rActive: RombelOption = { id: '1', nama: 'Kelas 1A', tahun_ajaran: '2026/2027', is_active: true };
    const rArchive: RombelOption = { id: '2', nama: 'Kelas 1A', tahun_ajaran: '2025/2026', is_active: false };

    expect(hasMultipleTahunAjaran([rActive])).toBe(false);
    expect(hasMultipleTahunAjaran([rActive, rArchive])).toBe(true);
    expect(formatRombelOptionLabel(rActive, false)).toBe('Kelas 1A');
    expect(formatRombelOptionLabel(rActive, true)).toBe('Kelas 1A (2026/2027)');
    expect(formatRombelOptionLabel(rArchive, true)).toBe('Kelas 1A (2025/2026) • Arsip');
  });

  it('extracts sorted tahun ajaran list and picks default from active rombel', () => {
    const list = [
      { tahun_ajaran: '2025/2026', is_active: false },
      { tahun_ajaran: '2027/2028', is_active: true },
      { tahun_ajaran: '2026/2027', is_active: true },
    ];
    expect(getAvailableTahunAjaran(list)).toEqual(['2027/2028', '2026/2027', '2025/2026']);
    expect(getDefaultTahunAjaran(list)).toBe('2027/2028');
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run lib/validations/__tests__/rombel.test.ts lib/utils/__tests__/rombel.test.ts`
Expected: FAIL with module not found errors for `../rombel`.

- [ ] **Step 3: Implement `lib/validations/rombel.ts` and `lib/utils/rombel.ts`**

- In `lib/validations/rombel.ts`: implement `rombelFormSchema` (trim `nama`, `wali_kelas_nama`, `tahun_ajaran`; coerce `tingkat`, `kapasitas`, `urutan`; `.refine` checking `endYear === startYear + 1`; normalize blank `wali_kelas_nama` to `null`), `createRombelSchema`, `updateRombelSchema`, `toggleArchiveRombelSchema`, `deleteRombelSchema`, and `parseRombelFormData` (reading `nama`, `tingkat`, `tahun_ajaran`, `wali_kelas_nama`, `kapasitas` defaulting missing/empty to `'28'`, `urutan` defaulting missing/empty to `'0'`).
- In `lib/utils/rombel.ts`: implement all pure functions strictly typed with zero `any`. For legacy unlinked fallback matching in `countSiswaInRombel` and `resolveActiveRombelId`, normalize names via `trim().toLowerCase()` and pick a single deterministic winner per normalized name (prefer `isRombelActive(r)` first, then descending `tahun_ajaran`, then sorted order).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run lib/validations/__tests__/rombel.test.ts lib/utils/__tests__/rombel.test.ts`
Expected: PASS (all tests in both files green).

- [ ] **Step 5: Commit**

```bash
git add lib/validations/rombel.ts lib/validations/__tests__/rombel.test.ts lib/utils/rombel.ts lib/utils/__tests__/rombel.test.ts
git commit -m "feat(rombel): add Zod validation schemas and pure rombel utilities"
```

---

### Task 3: Custom Rombel CRUD Server Actions & Archived Rombel Assignment Guards

**Files:**
- Modify: `app/admin/siswa/actions.ts:1-86,271-373`
- Test: `app/admin/siswa/__tests__/actions.test.ts`

**Interfaces:**
- Consumes: `requireAdminSession` from `@/lib/auth/guard`; `createRombelSchema`, `updateRombelSchema`, `toggleArchiveRombelSchema`, `deleteRombelSchema`, `parseRombelFormData` from `@/lib/validations/rombel`.
- Produces (`app/admin/siswa/actions.ts`):
  - `export async function createRombelAction(formData: FormData): Promise<{ success: boolean; message?: string }>`
  - `export async function updateRombelAction(rombelId: string, formData: FormData): Promise<{ success: boolean; message?: string }>`
  - `export async function toggleArchiveRombelAction(rombelId: string, isActive: boolean): Promise<{ success: boolean; message?: string }>`
  - `export async function deleteRombelAction(rombelId: string): Promise<{ success: boolean; message?: string }>`
  - Guarded `assignSiswaRombelAction`, `createSiswaAction`, `importSiswaFromPendaftarAction` rejecting archived target rombels (`is_active === false`).

- [ ] **Step 1: Write the failing Server Action tests**

Update `app/admin/siswa/__tests__/actions.test.ts` to cover:
1. `createRombelAction`: inserts validated payload (`nama`, `tingkat`, `tahun_ajaran`, `wali_kelas_nama`, `kapasitas`, `urutan`, `is_active: true`), revalidates `/admin/siswa` & `/admin`; returns validation error for invalid `tahun_ajaran` (`2026/2028`); maps Postgres `error.code === '23505'` to `'Rombel dengan nama dan tahun ajaran tersebut sudah ada.'`.
2. `updateRombelAction`: updates `nama`, `tingkat`, `tahun_ajaran`, `wali_kelas_nama`, `kapasitas`, `urutan`, revalidates `/admin/siswa` & `/admin`; maps `'23505'` cleanly.
3. `toggleArchiveRombelAction`: updates `is_active` (`false` and `true`) and revalidates both paths.
4. `deleteRombelAction`: queries `siswa` `.select('id', { count: 'exact', head: true }).eq('rombel_id', rombelId)`; rejects when `count === 3` with message containing `'masih memiliki 3 siswa'` without calling `.delete()`; deletes when `count === 0` and revalidates; maps Postgres `'23503'` on race condition to friendly non-empty rombel error.
5. Archived guard tests: `assignSiswaRombelAction('siswa-1', 'rombel-arsip')`, `createSiswaAction` with `rombel_id='rombel-arsip'`, and `importSiswaFromPendaftarAction` with `rombel_id='rombel-arsip'` all return `{ success: false, message: 'Rombel sudah diarsipkan dan tidak dapat menerima siswa baru.' }` when the fetched rombel has `is_active: false`, while succeeding when `is_active: true`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run app/admin/siswa/__tests__/actions.test.ts`
Expected: FAIL (`createRombelAction`, `updateRombelAction`, `toggleArchiveRombelAction`, `deleteRombelAction` are not exported / archive guard missing).

- [ ] **Step 3: Implement CRUD actions and archive guards in `app/admin/siswa/actions.ts`**

- Replace `updateRombelWaliKelasAction` with `createRombelAction`, `updateRombelAction`, `toggleArchiveRombelAction`, `deleteRombelAction`.
- Extract shared helper `revalidateRombelRoutes()` calling `revalidatePath('/admin/siswa')` and `revalidatePath('/admin')`, and helper `mapRombelDbError(error)` handling `'23505'` and `'23503'`.
- Extract shared helper `resolveActiveRombelForAssignment(supabase, rombelId)` fetching `id, nama, is_active` from `rombel`: if `!data` return error `'Rombel tidak ditemukan.'`; if `data.is_active === false` return error `'Rombel sudah diarsipkan dan tidak dapat menerima siswa baru.'`. Use it in `assignSiswaRombelAction`, `createSiswaAction`, and `importSiswaFromPendaftarAction`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run app/admin/siswa/__tests__/actions.test.ts`
Expected: PASS (all action tests green).

- [ ] **Step 5: Commit**

```bash
git add app/admin/siswa/actions.ts app/admin/siswa/__tests__/actions.test.ts
git commit -m "feat(admin-siswa): add custom rombel CRUD server actions and archive guards"
```

---

### Task 4: Master Rombel CRUD UI (`RombelFormDialog` & `MasterRombelGrid`)

**Files:**
- Create: `components/admin/siswa/RombelFormDialog.tsx`
- Modify: `components/admin/siswa/MasterRombelGrid.tsx`
- Test: `app/admin/siswa/__tests__/MasterRombelGrid.test.tsx`

**Interfaces:**
- Consumes: `createRombelAction`, `updateRombelAction`, `toggleArchiveRombelAction`, `deleteRombelAction` from `@/app/admin/siswa/actions`; `RombelRecord`, `isRombelActive`, `formatTingkatLabel`, `sortRombels`, `getAvailableTahunAjaran`, `getDefaultTahunAjaran` from `@/lib/utils/rombel`.
- Produces:
  - `components/admin/siswa/RombelFormDialog.tsx`: `export default function RombelFormDialog(props: RombelFormDialogProps)` (`open`, `onOpenChange`, `mode: 'create' | 'edit'`, `initialRombel?: RombelItem | null`, `defaultTahunAjaran: string`, `onSuccess?: () => void`).
  - `components/admin/siswa/MasterRombelGrid.tsx`: `export type RombelItem = RombelRecord` and `export default function MasterRombelGrid({ rombels }: { rombels: RombelItem[] })`.

- [ ] **Step 1: Write the failing `MasterRombelGrid` tests**

Update `app/admin/siswa/__tests__/MasterRombelGrid.test.tsx` (mocking `createRombelAction`, `updateRombelAction`, `toggleArchiveRombelAction`, `deleteRombelAction`, and `sonner`) to assert:
1. Renders active rombels sorted via `sortRombels` with `formatTingkatLabel` (including `Tingkat 0` rendered as `'Khusus / Lintas Tingkat'`) and hides `is_active: false` rombels by default.
2. Clicking the `'Tampilkan Arsip (1)'` toggle reveals archived rombels with an `'Arsip'` badge and `'Pulihkan'` action.
3. Selecting a specific `Tahun Ajaran` filter narrows visible cards to that academic year.
4. Clicking `'+ Tambah Rombel'` opens `RombelFormDialog` in create mode and submitting calls `createRombelAction`.
5. Clicking `'Atur Rombel'` opens `RombelFormDialog` prefilled with `nama`, `tingkat`, `tahun_ajaran`, `wali_kelas_nama`, `kapasitas`, `urutan`, and submitting calls `updateRombelAction`.
6. Clicking `'Arsipkan'` on a rombel with `siswaCount = 20` shows confirmation mentioning `20 siswa` and confirming calls `toggleArchiveRombelAction('rombel-1a', false)`.
7. Delete button is disabled (with helper/title indicating non-empty rombel) when `siswaCount > 0`, and enabled when `siswaCount === 0` where confirming calls `deleteRombelAction('rombel-kosong')`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run app/admin/siswa/__tests__/MasterRombelGrid.test.tsx`
Expected: FAIL because `MasterRombelGrid` still only renders `Atur Wali Kelas` without Add, filters, archive toggle, or delete.

- [ ] **Step 3: Implement `RombelFormDialog.tsx` and update `MasterRombelGrid.tsx`**

- In `components/admin/siswa/RombelFormDialog.tsx`: form with inputs `Nama Rombel`, `Tingkat` (`Select` with `1..6` and `0` = `Khusus / Lintas Tingkat`), `Tahun Ajaran`, `Nama Guru Wali Kelas`, `Kapasitas` (`min=1`, `max=100`), `Urutan` (`min=0`, `max=999`), using `h-10 text-sm sm:h-8 sm:text-xs` on inputs/buttons. Calls `createRombelAction` or `updateRombelAction` inside `useTransition` with `toast.success` / `toast.error` and `router.refresh()`.
- In `components/admin/siswa/MasterRombelGrid.tsx`:
  - Remove hardcoded `"Daftar 12 rombel aktif (Kelas 1A s.d. 6B)"` copy; replace with dynamic description.
  - Toolbar with `"+ Tambah Rombel"`, `Select` filter Tahun Ajaran (`ALL` + `getAvailableTahunAjaran(rombels)`), and toggle button `"Tampilkan Arsip (N)"`.
  - Cards sorted with `sortRombels`, showing `Arsip` badge when archived, `formatTingkatLabel(rombel.tingkat)`, capacity progress bar, and action row (`Atur Rombel`, `Arsipkan`/`Pulihkan` with `AlertDialog` showing `siswaCount` warning when archiving non-empty rombel, and `Hapus` disabled when `(rombel.siswaCount || 0) > 0` or opening `AlertDialog` calling `deleteRombelAction` when `0`).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run app/admin/siswa/__tests__/MasterRombelGrid.test.tsx`
Expected: PASS (all 7 scenarios green).

- [ ] **Step 5: Commit**

```bash
git add components/admin/siswa/RombelFormDialog.tsx components/admin/siswa/MasterRombelGrid.tsx app/admin/siswa/__tests__/MasterRombelGrid.test.tsx
git commit -m "feat(admin-siswa): build custom rombel CRUD grid, filters, and dialogs"
```

---

### Task 5: Kelola Siswa Integration (Active-Only Assignment, Archived Student Preservation & Multi-Year Labels)

**Files:**
- Modify: `app/admin/siswa/page.tsx`
- Modify: `components/admin/siswa/KelolaSiswaClient.tsx`
- Modify: `components/admin/siswa/SiswaTable.tsx`
- Modify: `components/admin/siswa/SiswaMobileCard.tsx`
- Modify: `components/admin/siswa/ImportPendaftarList.tsx`
- Test: `app/admin/siswa/__tests__/page.test.tsx`
- Test: `app/admin/siswa/__tests__/SiswaTable.test.tsx`
- Test: `components/admin/siswa/__tests__/SiswaMobileCard.test.tsx`

**Interfaces:**
- Consumes: `RombelRecord`, `RombelOption`, `isRombelActive`, `sortRombels`, `countSiswaInRombel`, `resolveActiveRombelId`, `hasMultipleTahunAjaran`, `formatRombelOptionLabel` from `@/lib/utils/rombel`.
- Updates:
  - `KelolaSiswaClientProps.rombels`: `RombelItem[]` (`RombelRecord[]`)
  - `SiswaTableProps.rombels` & `SiswaMobileCardProps.rombels` & `ImportPendaftarListProps.rombels`: `RombelOption[]` (keeps `id` & `nama` required, `tahun_ajaran`/`is_active` optional for backward compatibility).

- [ ] **Step 1: Write the failing component tests**

Update `app/admin/siswa/__tests__/page.test.tsx`, `app/admin/siswa/__tests__/SiswaTable.test.tsx`, and `components/admin/siswa/__tests__/SiswaMobileCard.test.tsx`:
- In `page.test.tsx`: add an archived rombel (`is_active: false`) to `mockRombels`; assert `Rombel Aktif` card & `Master Rombel` tab metric reflect active rombel count (`2`, not `3`), and opening `"Tambah Siswa Baru"` does not offer the archived rombel as an active selection.
- In `SiswaTable.test.tsx`: add an archived rombel (`id: 'rombel-arsip'`, `nama: 'Kelas 1 Lama'`, `is_active: false`) assigned to a student; assert the archived rombel name (`Kelas 1 Lama`) is still displayed/selected (not `"Belum Ditetapkan"`), and filtering by `rombel_id` matches accurately without matching another year's rombel with the same name.
- In `SiswaMobileCard.test.tsx`: test a student assigned to an archived rombel (`is_active: false`) and assert the archived rombel option (`Kelas 1 Lama • Arsip`) stays selected instead of falling back to `"Belum Ditetapkan"`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run app/admin/siswa/__tests__/page.test.tsx app/admin/siswa/__tests__/SiswaTable.test.tsx components/admin/siswa/__tests__/SiswaMobileCard.test.tsx`
Expected: FAIL on archived rombel metric count / missing `• Arsip` label preservation.

- [ ] **Step 3: Update `app/admin/siswa/page.tsx` and client components**

- `app/admin/siswa/page.tsx`: order `.order('tingkat', { ascending: true }).order('urutan', { ascending: true }).order('nama', { ascending: true })`, type rows cleanly without `any`, sort via `sortRombels`, and compute `siswaCount` via `countSiswaInRombel(r, siswaList, rawRombels)`.
- `components/admin/siswa/KelolaSiswaClient.tsx`: filter `activeRombels = sortRombels(rombels.filter(isRombelActive))`; set `totalRombel = activeRombels.length`; use `activeRombels` + `formatRombelOptionLabel` in the Add Student modal `Select`.
- `components/admin/siswa/SiswaTable.tsx` & `SiswaMobileCard.tsx`:
  - Compute `activeRombels = sortRombels(rombels.filter(isRombelActive))` and `showTahunAjaran = hasMultipleTahunAjaran(rombels)`.
  - Compute `activeRombelId = resolveActiveRombelId(siswa, rombels)`.
  - If `activeRombelId !== 'NONE'` and the matched rombel is archived (`!isRombelActive(matched)`), render that rombel as `<SelectItem key={matched.id} value={matched.id} disabled>{formatRombelOptionLabel(matched, showTahunAjaran)}</SelectItem>` alongside `activeRombels` so the trigger preserves its label instead of falling back to `"Belum Ditetapkan"`.
  - In `SiswaTable` filter (`filterRombel`), match `s.rombel_id === filterRombel || (!s.rombel_id && s.kelompok === filterTargetNama)` and list active rombels + any archived rombel that still contains students.
- `components/admin/siswa/ImportPendaftarList.tsx`: filter selectable/auto-matched rombels to `activeRombels = sortRombels(rombels.filter(isRombelActive))` with `formatRombelOptionLabel`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run app/admin/siswa/__tests__/page.test.tsx app/admin/siswa/__tests__/SiswaTable.test.tsx components/admin/siswa/__tests__/SiswaMobileCard.test.tsx`
Expected: PASS (all tests green).

- [ ] **Step 5: Commit**

```bash
git add app/admin/siswa/page.tsx components/admin/siswa/KelolaSiswaClient.tsx components/admin/siswa/SiswaTable.tsx components/admin/siswa/SiswaMobileCard.tsx components/admin/siswa/ImportPendaftarList.tsx app/admin/siswa/__tests__/page.test.tsx app/admin/siswa/__tests__/SiswaTable.test.tsx components/admin/siswa/__tests__/SiswaMobileCard.test.tsx
git commit -m "feat(admin-siswa): filter active rombels across student management and preserve archived display"
```

---

### Task 6: Admin Dashboard Active Rombel Sync & Final Full Verification

**Files:**
- Modify: `app/admin/page.tsx:74-131`
- Modify: `components/admin/dashboard/DashboardMetricCards.tsx:111-118`
- Test: `app/admin/__tests__/page.test.tsx`
- Test: `components/admin/dashboard/__tests__/DashboardMetricCards.test.tsx`

**Interfaces:**
- Consumes: `countSiswaInRombel`, `sortRombels` from `@/lib/utils/rombel`.

- [ ] **Step 1: Write the failing dashboard tests**

- In `app/admin/__tests__/page.test.tsx`: update the `rombel` table mock to support `.select(...).eq('is_active', true).order(...).order(...).order(...)` and assert `.eq('is_active', true)` is queried; include a legacy unlinked student check or duplicate-name safety check if applicable.
- In `components/admin/dashboard/__tests__/DashboardMetricCards.test.tsx`: assert `screen.getByText('12 Rombel Aktif')` is rendered and `12 Rombel (1A - 6B)` is gone.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run app/admin/__tests__/page.test.tsx components/admin/dashboard/__tests__/DashboardMetricCards.test.tsx`
Expected: FAIL on missing `.eq('is_active', true)` call / label still showing `(1A - 6B)`.

- [ ] **Step 3: Update `app/admin/page.tsx` and `components/admin/dashboard/DashboardMetricCards.tsx`**

- In `app/admin/page.tsx`: update `rombel` query to `.select('id, nama, tingkat, tahun_ajaran, kapasitas, wali_kelas_nama, is_active, urutan').eq('is_active', true).order('tingkat', { ascending: true }).order('urutan', { ascending: true }).order('nama', { ascending: true })`, sort via `sortRombels`, and compute `siswaCount` via `countSiswaInRombel(r, rawSiswa, rawRombels)`.
- In `components/admin/dashboard/DashboardMetricCards.tsx`: change `{rombelSummary.totalRombel} Rombel (1A - 6B)` to `{rombelSummary.totalRombel} Rombel Aktif`.

- [ ] **Step 4: Run dashboard tests and full repository verification gate**

Run:
1. `npx vitest run app/admin/__tests__/page.test.tsx components/admin/dashboard/__tests__/DashboardMetricCards.test.tsx`
2. `npx tsc --noEmit --incremental false`
3. `npm run lint`
4. `npm test`
5. `npm run build`
Expected: All unit/component tests, TypeScript check, ESLint, full Vitest suite, and Next.js production build pass with exit code 0.

- [ ] **Step 5: Commit**

```bash
git add app/admin/page.tsx components/admin/dashboard/DashboardMetricCards.tsx app/admin/__tests__/page.test.tsx components/admin/dashboard/__tests__/DashboardMetricCards.test.tsx
git commit -m "feat(admin-dashboard): filter active rombels and remove hardcoded 1A-6B label"
```
