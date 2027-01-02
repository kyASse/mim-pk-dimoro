# Fase 3B — Bulk Import Adapters (Kalender, Pendaftar Offline, Prestasi) & Hygiene Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Membangun 3 adapter bulk import baru (**Kalender Akademik**, **Pendaftar PPDB Offline**, **Prestasi Siswa**) beserta Shared Category Resolution dan dedicated `/import` routes di atas Bulk Import Engine Fase 3A, sekaligus menuntaskan 2 hygiene fix Fase 3A (`chunkIndex` 1-based & hardening export CSV pendaftar).

**Architecture:** Pendekatan 1 — 3 adapter murni di `lib/import/adapters/`, helper resolusi `master_kategori` terpadu (`lib/import/category-resolution.ts`, `lib/import/server-category-prepare.ts`, `CategoryResolutionCard.tsx`), Server Actions terlindungi RBAC per modul (`import-actions.ts`), dan 3 dedicated sub-route `/import` (`/admin/kalender/import`, `/admin/pendaftar/import`, `/admin/akademik/prestasi/import`). Nol migrasi SQL baru dan nol dependency npm baru.

**Tech Stack:** Next.js 15 App Router, TypeScript strict, Tailwind CSS, Shadcn/UI, Zod, Supabase (`createClient`, `createAdminClient`, `requireAdminSession`, `recordAuditLog`), `read-excel-file/browser`, `write-excel-file/browser`, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2027-01-01-fase-3b-bulk-import-adapters-design.md`

---

## Global Constraints

- Strict TypeScript — zero `any` pada kode produksi maupun interface baru.
- Nol migrasi SQL baru dan nol dependency npm baru (`xlsx` tetap tidak boleh ada di `package.json`, `app/`, `components/`, `lib/`).
- RBAC ketat: seluruh 8 Server Actions import/prepare baru wajib memanggil `requireAdminSession(allowedRoles)` dengan `['super_admin', 'admin', 'admin_tu']` (`KATEGORI_ALLOWED_ROLES` untuk Kalender & Prestasi; `PENDAFTAR_IMPORT_ALLOWED_ROLES` untuk Pendaftar Offline) sebelum `createAdminClient()`.
- `recordAuditLog` wajib memakai `action: 'CUSTOM'` (sesuai `AuditLogEntry['action']` di `lib/auth/types.ts`) dengan `newData: { event: 'BULK_IMPORT', importSessionId, chunkIndex, totalChunks, duplicateStrategy, inserted, updated, skipped, failedCount }` dan `recordId: importSessionId` (pengecualian: insert kategori baru di `server-category-prepare.ts` memakai `action: 'INSERT'` pada `tableName: 'master_kategori'`).
- Import sanitasi memakai `sanitizeImportText` (placeholder `"-"`/`"--"`/`"---"` → kosong/`null`, **tidak** pernah menyisipkan prefix apostrof `'` literal ke DB); formula neutralization `'` hanya saat **export** (`sanitizeSpreadsheetFormulaForExport`).
- Duplikat in-file ditandai `status: 'error'` saat dry-run (dan duplikat in-chunk dicatat ke `failedRows` saat commit langsung); multi-match DB (>1) ditandai `duplicate` dengan `existingId: undefined` + warning eksplisit dan wajib di-skip pada mode `update`.
- Mobile-first UI/UX (`GEMINI.md`): touch targets form/select `h-10 text-sm sm:h-9 sm:text-xs`, tanpa ikon pada baris key-value tabel pratinjau individual.
- Git hygiene: jangan pernah gunakan `git add -A` atau `git add .` (ada file untracked tidak terkait di workspace); gunakan path file eksplisit saat `git add`.

## Review Focus

1. **Atomic anti-partial-write di `prepareImportCategoriesForModul`:** Batch berisi `[kategoriBaru, kategoriArsip]` wajib gagal sebelum `INSERT` pertama sehingga 0 baris baru masuk `master_kategori` (dipin di Task 2).
2. **Roundtrip `'Akun Dibuat'` pada Pendaftar Offline:** Re-import file ekspor `EMIS_DAPODIK_HEADERS` yang memuat pendaftar berstatus `'Akun Dibuat'` tetap diizinkan sebagai status no-op (hanya memperbarui biodata non-kosong) bila record DB cocok sudah `'Akun Dibuat'`, namun ditolak sebagai error untuk INSERT baru maupun record DB dengan status lain (dipin di Task 5).
3. **Auto-map seluruh 41 header importable dari `EMIS_DAPODIK_HEADERS` lewat `detectHeaderRow` + `autoMapHeaders` (Stage 3 guard aktif):** Header ekspor (`NIK / No. Induk`, `Nama Lengkap Siswa`, `Nama Ayah Kandung`, `Nama Wali`, `No. Telepon / WhatsApp`, `Status Pendaftaran`, dst.) wajib terpetakan 100% tanpa kolisi atau terlewat (dipin di Task 5).
4. **Hardening export CSV Pendaftar (`=CMD(...)`, `+62...`, `"  -1"`, koma/kutip/newline di alamat, serta sel kosong fallback `'-'`):** Output CSV wajib berawalan UTF-8 BOM `\uFEFF`, memakai CRLF `\r\n`, menetralkan formula trigger dengan `'`, mengutip sesuai RFC 4180, dan tidak mengubah fallback kosong `'-'` menjadi `"'-"` (dipin di Task 1).
5. **Bypass / stale `categoryMapping`, proteksi `dokumentasi_url`, dan duplikat in-chunk saat commit langsung Kalender/Prestasi:** `commitImportKalenderBatchAction` menolak baris yang kategori akhirnya belum aktif di `master_kategori` ke `failedRows` (tanpa menyisipkan kategori yatim); `commitImportPrestasiBatchAction` tidak pernah menyentuh `dokumentasi_url` saat `update`; kedua commit action menangkap duplikat in-chunk ke `failedRows` (dipin di Task 3 & Task 7).

---

### Task 1: Hygiene Fixes Fase 3A — 1-Based `chunkIndex` & Hardened Pendaftar CSV Export

**Files:**
- Modify: `lib/import/spreadsheet.ts`
- Modify: `lib/utils/pendaftar-export.ts`
- Modify: `components/admin/PendaftarTable.tsx:266-313`
- Modify: `components/admin/import/BulkImportWizard.tsx`
- Modify: `components/admin/siswa/SiswaEmisImportPanel.tsx:290-309`
- Test: `lib/import/__tests__/spreadsheet.test.ts`
- Test: `lib/utils/__tests__/pendaftar-export.test.ts`
- Test: `components/admin/import/__tests__/BulkImportWizard.test.tsx`
- Test: `components/admin/siswa/__tests__/SiswaEmisImportPanel.test.tsx`

**Interfaces:**
- Consumes: `sanitizeSpreadsheetFormulaForExport` & `exportFailedRowsCsv` (`lib/import/spreadsheet.ts`), `safeText` (`lib/utils/pendaftar-export.ts`).
- Produces:
  - `serializeCsvForExport(headers: string[], rows: Array<Array<string | number>>): string` (`lib/import/spreadsheet.ts`)
  - `downloadCsvFile(headers: string[], rows: Array<Array<string | number>>, filename: string): void` (`lib/import/spreadsheet.ts`)
  - `PENDAFTAR_CSV_HEADERS: string[]`, `preparePendaftarCsvRows(pendaftarList: Array<Record<string, unknown>>, regIdMap: Map<string, string>): Array<Array<string | number>>`, `exportToCsvPendaftar(pendaftarList: Array<Record<string, unknown>>, regIdMap: Map<string, string>, filenamePrefix?: string): boolean` (`lib/utils/pendaftar-export.ts`)
  - `BulkImportWizardProps.onCommitChunk` contract: `chunkIndex` is **1-based (`1..totalChunks`)**.

- [ ] **Step 1: Write failing tests in `spreadsheet.test.ts`, `pendaftar-export.test.ts`, `BulkImportWizard.test.tsx`, and `SiswaEmisImportPanel.test.tsx`**
  - In `lib/import/__tests__/spreadsheet.test.ts`:
    - `serializeCsvForExport`: asserts output starts with `\uFEFF`, uses `\r\n`, escapes `,`, `""`, `\r`, `\n` per RFC 4180, prefixes `=CMD(...)`, `+628123`, `  -1`, `@SUM(1)` with `'`, and keeps numbers unquoted numeric text (`1`, `12`).
    - `downloadCsvFile`: asserts `Blob` created with `type: 'text/csv;charset=utf-8;'`, `.csv` suffix enforced, link clicked, removed, and `URL.revokeObjectURL` called.
  - In `lib/utils/__tests__/pendaftar-export.test.ts`:
    - `PENDAFTAR_CSV_HEADERS` equals `['No', 'ID Registrasi', 'NIK', 'Nama Siswa', 'Jenis Kelamin', 'Nama Ayah', 'Nama Ibu', 'No Telepon', 'Tanggal Daftar', 'Status']`.
    - `preparePendaftarCsvRows`: maps `'L'` → `'Laki-laki'`, `'P'` → `'Perempuan'`, preserves `'Laki-laki'`/`'Perempuan'`, neutralizes `=CMD(...)`/`+628123`/`  -1`, preserves fallback `'-'` (not `"'-"`) for empty fields, preserves commas/quotes/newlines in names for RFC 4180 serialization.
    - `exportToCsvPendaftar`: returns `false` for empty list, returns `true` and invokes `downloadCsvFile` with `pendaftar_mim_pk_dimoro_YYYY-MM-DD.csv` for non-empty list.
    - Integration test combining `serializeCsvForExport(PENDAFTAR_CSV_HEADERS, preparePendaftarCsvRows(...))` covering Review Focus #4 (`\uFEFF`, CRLF, formula neutralization, RFC 4180 quoting, untouched `'-'` fallback).
  - In `components/admin/import/__tests__/BulkImportWizard.test.tsx`:
    - Update Step 4 chunking test (`65 rows -> 50 + 15`): change `if (payload.chunkIndex === 0)` to `if (payload.chunkIndex === 1)`, and assert `firstChunk.chunkIndex === 1`, `secondChunk.chunkIndex === 2`.
  - In `components/admin/siswa/__tests__/SiswaEmisImportPanel.test.tsx`:
    - Assert `commitImportSiswaBatchAction` receives `chunkIndex: 1` when `BulkImportWizard` emits 1-based `chunkIndex: 1` (no double `+ 1` producing `2`).

- [ ] **Step 2: Run tests to verify they fail**
  - Run: `npx vitest run lib/import/__tests__/spreadsheet.test.ts lib/utils/__tests__/pendaftar-export.test.ts components/admin/import/__tests__/BulkImportWizard.test.tsx components/admin/siswa/__tests__/SiswaEmisImportPanel.test.tsx`
  - Expected: FAIL (`serializeCsvForExport`, `downloadCsvFile`, `PENDAFTAR_CSV_HEADERS`, `exportToCsvPendaftar` missing; `chunkIndex` is `0` instead of `1`).

- [ ] **Step 3: Implement CSV helpers, Pendaftar CSV exporter, and 1-based `chunkIndex`**
  - `lib/import/spreadsheet.ts`: extract `serializeCsvForExport(headers, rows)` (using `escapeCsvCellForExport`, `\r\n`, and leading `\uFEFF`) and `downloadCsvFile(headers, rows, filename)` (Blob + `URL.createObjectURL` + cleanup + `URL.revokeObjectURL`). Delegate `exportFailedRowsCsv` directly to `downloadCsvFile`.
  - `lib/utils/pendaftar-export.ts`: export `PENDAFTAR_CSV_HEADERS`, `preparePendaftarCsvRows(pendaftarList, regIdMap)`, and `exportToCsvPendaftar(pendaftarList, regIdMap, filenamePrefix = 'pendaftar_mim_pk_dimoro')`.
  - `components/admin/PendaftarTable.tsx`: replace inline `handleExportCSV` body with `exportToCsvPendaftar(filteredPendaftar, regIdMap)` and toast success/empty guard (matching `handleExportExcel` pattern without touching existing Excel logic).
  - `components/admin/import/BulkImportWizard.tsx`: add JSDoc comment on `BulkImportWizardProps.onCommitChunk` documenting `chunkIndex` is **1-based (`1..totalChunks`)**, and pass `chunkIndex: chunkIndex + 1` in the commit loop.
  - `components/admin/siswa/SiswaEmisImportPanel.tsx`: pass `chunkIndex: payload.chunkIndex` directly to `commitImportSiswaBatchAction` (remove `+ 1` and outdated comment).

- [ ] **Step 4: Run tests to verify they pass**
  - Run: `npx vitest run lib/import/__tests__/spreadsheet.test.ts lib/utils/__tests__/pendaftar-export.test.ts components/admin/import/__tests__/BulkImportWizard.test.tsx components/admin/siswa/__tests__/SiswaEmisImportPanel.test.tsx`
  - Expected: PASS (all 4 test files green).

- [ ] **Step 5: Commit**
  ```bash
  git add lib/import/spreadsheet.ts lib/utils/pendaftar-export.ts components/admin/PendaftarTable.tsx components/admin/import/BulkImportWizard.tsx components/admin/siswa/SiswaEmisImportPanel.tsx lib/import/__tests__/spreadsheet.test.ts lib/utils/__tests__/pendaftar-export.test.ts components/admin/import/__tests__/BulkImportWizard.test.tsx components/admin/siswa/__tests__/SiswaEmisImportPanel.test.tsx
  git commit -m "refactor(import): unify 1-based chunkIndex and harden pendaftar CSV export"
  ```

---

### Task 2: Shared Category Resolution (Pure Helpers, Server Prepare Helper, & Reusable UI Card)

**Files:**
- Create: `lib/import/category-resolution.ts`
- Create: `lib/import/server-category-prepare.ts`
- Create: `components/admin/import/CategoryResolutionCard.tsx`
- Test: `lib/import/__tests__/category-resolution.test.ts`
- Test: `lib/import/__tests__/server-category-prepare.test.ts`
- Test: `components/admin/import/__tests__/CategoryResolutionCard.test.tsx`

**Interfaces:**
- Consumes:
  - `KATEGORI_COLOR_TOKENS`, `KATEGORI_COLOR_TOKEN_KEYS`, `MODUL_TABLE_MAP`, `type KategoriColorToken`, `type KategoriModul` (`lib/constants/kategori.ts`)
  - `createKategoriSchema` (`lib/validations/kategori.ts`)
  - `slugifyKategori` (`lib/utils/kategori.ts`)
  - `recordAuditLog` (`lib/auth/guards.ts`)
  - `revalidatePath` (`next/cache`)
- Produces:
  - `lib/import/category-resolution.ts`:
    - `ActiveCategoryMatchCandidate`: `{ id: string; nama: string; warna: string; color_token: KategoriColorToken; is_active: boolean }`
    - `UnresolvedCategorySummary`: `{ rawName: string; normalizedKey: string; rowCount: number; isArchivedMatch: boolean; archivedName?: string }`
    - `CategoryResolutionChoice`: `{ mode: 'map'; categoryName: string } | { mode: 'create'; nama: string; color_token: KategoriColorToken } | { mode: 'empty' }`
    - `ResolvedCategoryMappingEntry`: `{ nama: string | null; warna: string | null }`
    - `normalizeCategoryMatchKey(value: string): string`
    - `matchActiveCategory(rawName: string, categories: ActiveCategoryMatchCandidate[]): ActiveCategoryMatchCandidate | null`
    - `collectUnresolvedCategories(rawNames: string[], allCategories: ActiveCategoryMatchCandidate[]): UnresolvedCategorySummary[]`
    - `isCategoryResolutionComplete(choice: CategoryResolutionChoice | undefined, activeCategories: ActiveCategoryMatchCandidate[], allowEmpty: boolean): boolean`
    - `buildCategoryLookupMap(mapping?: Record<string, ResolvedCategoryMappingEntry>): Map<string, ResolvedCategoryMappingEntry>`
  - `lib/import/server-category-prepare.ts`:
    - `CategoryToCreateInput`: `{ rawName: string; nama: string; color_token?: KategoriColorToken }`
    - `PrepareImportCategoriesResult`: `{ success: boolean; message?: string; resolvedMap?: Record<string, ResolvedCategoryMappingEntry> }`
    - `prepareImportCategoriesForModul(admin: SupabaseClient, userId: string, modul: KategoriModul, categoriesToCreate: CategoryToCreateInput[]): Promise<PrepareImportCategoriesResult>`
  - `components/admin/import/CategoryResolutionCard.tsx`:
    - Default export `CategoryResolutionCard` with props `{ modul: KategoriModul; title?: string; unresolvedCategories: UnresolvedCategorySummary[]; activeCategories: ActiveCategoryMatchCandidate[]; resolutions: Record<string, CategoryResolutionChoice>; allowEmpty: boolean; showColorPicker: boolean; disabled?: boolean; onChangeResolution: (normalizedKey: string, choice: CategoryResolutionChoice) => void }`

- [ ] **Step 1: Write failing tests for pure helpers, server prepare helper, and UI card**
  - `lib/import/__tests__/category-resolution.test.ts`:
    - `normalizeCategoryMatchKey`: trims, collapses multiple spaces, lowercases.
    - `matchActiveCategory`: matches active case-insensitively, returns `null` for archived (`is_active: false`) or unknown names.
    - `collectUnresolvedCategories`: aggregates row counts, skips empty & active matches, sets `isArchivedMatch: true` + `archivedName` when matching an inactive category.
    - `isCategoryResolutionComplete`: enforces `allowEmpty`, active membership for `map`, `2..60` chars + valid `KATEGORI_COLOR_TOKEN_KEYS` for `create`.
    - `buildCategoryLookupMap`: normalizes lookup keys cleanly.
  - `lib/import/__tests__/server-category-prepare.test.ts`:
    - **Review Focus #1 (Anti-partial-write):** batch `[{ rawName: 'Workshop', nama: 'Workshop', color_token: 'blue' }, { rawName: 'Arsip Lama', nama: 'Arsip Lama', color_token: 'slate' }]` where `'Arsip Lama'` exists with `is_active: false` → returns `success: false`, error message contains `'Arsip Lama'` and `'arsip'`, and `admin.from('master_kategori').insert` is **never called (0 calls)**.
    - Reuses active category without inserting duplicate.
    - Deduplicates two `rawName` items that share the same slug (`'Ujian Tengah'` & `'ujian-tengah'`) into a single insert, mapping both raw keys and normalized keys in `resolvedMap`.
    - Sets `warna = KATEGORI_COLOR_TOKENS[color_token].dotColor`, `urutan` continuing from `max(urutan) + 1`, `is_active: true`, records `recordAuditLog` with `tableName: 'master_kategori'`, `action: 'INSERT'`, and calls `revalidatePath` for every path in `MODUL_TABLE_MAP[modul].revalidatePaths`.
    - Handles DB error `23505` with a clear Indonesian duplicate message.
  - `components/admin/import/__tests__/CategoryResolutionCard.test.tsx`:
    - Returns `null` when `unresolvedCategories` is empty.
    - Renders raw name, row count badge, and archived conflict warning when `isArchivedMatch: true`.
    - Hides `Kosongkan` option when `allowEmpty: false`, shows it when `allowEmpty: true`.
    - Shows color token picker when `showColorPicker: true` and mode is `create`; hides it when `showColorPicker: false`.
    - Triggers `onChangeResolution` with updated choice payload; verifies touch-safe classes `h-10` and `sm:h-9` on inputs/selects.

- [ ] **Step 2: Run tests to verify they fail**
  - Run: `npx vitest run lib/import/__tests__/category-resolution.test.ts lib/import/__tests__/server-category-prepare.test.ts components/admin/import/__tests__/CategoryResolutionCard.test.tsx`
  - Expected: FAIL (modules do not exist).

- [ ] **Step 3: Implement `category-resolution.ts`, `server-category-prepare.ts`, and `CategoryResolutionCard.tsx`**
  - `lib/import/category-resolution.ts`: pure TS helpers with exact interfaces above.
  - `lib/import/server-category-prepare.ts`: validate every item with `createKategoriSchema`, deduplicate by `slugifyKategori(nama)` and `normalizeCategoryMatchKey(nama)`, fetch all `master_kategori` rows for `modul` (including inactive), execute pre-insert validation pass (fail whole batch if any collides with `is_active === false`), insert new rows sequentially or batched with `urutan` offset, call `recordAuditLog` (`action: 'INSERT'`) per inserted row, revalidate `MODUL_TABLE_MAP[modul].revalidatePaths`, return `{ success: true, resolvedMap }` keyed by both `rawName` and `normalizedKey`.
  - `components/admin/import/CategoryResolutionCard.tsx`: `'use client'` Shadcn/UI Card displaying each unresolved category, archived warning alert, resolution mode selector (`map`, `create`, optional `empty`), active category Select, create name Input + optional preset color Select with dot swatch, touch-safe `h-10 text-sm sm:h-9 sm:text-xs`.

- [ ] **Step 4: Run tests to verify they pass**
  - Run: `npx vitest run lib/import/__tests__/category-resolution.test.ts lib/import/__tests__/server-category-prepare.test.ts components/admin/import/__tests__/CategoryResolutionCard.test.tsx`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add lib/import/category-resolution.ts lib/import/server-category-prepare.ts components/admin/import/CategoryResolutionCard.tsx lib/import/__tests__/category-resolution.test.ts lib/import/__tests__/server-category-prepare.test.ts components/admin/import/__tests__/CategoryResolutionCard.test.tsx
  git commit -m "feat(import): add shared master_kategori resolution helpers and UI card"
  ```

---

### Task 3: Adapter Kalender Akademik (Pure Module, Server Actions, & RBAC Guard)

**Files:**
- Create: `lib/import/adapters/kalender.ts`
- Create: `app/admin/kalender/import-actions.ts`
- Modify: `__tests__/security/admin-actions-guard.test.ts`
- Test: `lib/import/adapters/__tests__/kalender.test.ts`
- Test: `app/admin/kalender/__tests__/import-actions.test.ts`

**Interfaces:**
- Consumes:
  - `normalizeDateToIso`, `sanitizeImportText` (`lib/import/sanitizers.ts`)
  - `ActiveCategoryMatchCandidate`, `UnresolvedCategorySummary`, `ResolvedCategoryMappingEntry`, `buildCategoryLookupMap`, `collectUnresolvedCategories`, `matchActiveCategory`, `normalizeCategoryMatchKey` (`lib/import/category-resolution.ts`)
  - `prepareImportCategoriesForModul`, `type CategoryToCreateInput`, `type PrepareImportCategoriesResult` (`lib/import/server-category-prepare.ts`)
  - `KATEGORI_ALLOWED_ROLES` (`lib/constants/kategori.ts`)
  - `requireAdminSession` (`lib/auth/guard.ts`), `recordAuditLog` (`lib/auth/guards.ts`), `createAdminClient` (`lib/supabase/admin.ts`)
- Produces:
  - `lib/import/adapters/kalender.ts`:
    - `KalenderFieldKey`, `KalenderNormalizedRow` (`{ judul: string; tanggal: string; tanggal_berakhir: string | null; kategori: string; waktu: string | null; deskripsi: string | null }`), `KalenderImportDryRunMeta` (`{ activeCategories: ActiveCategoryMatchCandidate[]; unresolvedCategories: UnresolvedCategorySummary[] }`)
    - `KALENDER_IMPORT_CONFIG`: `ImportModuleConfig<KalenderFieldKey>` (6 fields: `judul*`, `tanggal*`, `tanggal_berakhir`, `kategori*`, `waktu`, `deskripsi`; `maxRows: 2000`, `chunkSize: 50`, template `template-import-kalender-akademik.xlsx`)
    - `buildKalenderDuplicateKey(row: Pick<KalenderNormalizedRow, 'judul' | 'tanggal' | 'tanggal_berakhir'>): string`
    - `normalizeAndValidateKalenderRow(rowNumber: number, raw: Record<string, unknown>): DryRunRowResult<KalenderNormalizedRow>`
    - `applyKalenderInFileDeduplication(rows: DryRunRowResult<KalenderNormalizedRow>[]): DryRunRowResult<KalenderNormalizedRow>[]`
  - `app/admin/kalender/import-actions.ts`:
    - `dryRunImportKalenderAction(input: { rows: Array<{ rowNumber: number; raw: Record<string, unknown> }> })`
    - `prepareImportKalenderCategoriesAction(input: { categoriesToCreate: CategoryToCreateInput[] }): Promise<PrepareImportCategoriesResult>`
    - `commitImportKalenderBatchAction(input: { duplicateStrategy: DuplicateStrategy; importSessionId: string; chunkIndex: number; totalChunks: number; rows: Array<{ rowNumber: number; raw: Record<string, unknown> }>; categoryMapping?: Record<string, ResolvedCategoryMappingEntry> })`

- [ ] **Step 1: Write failing tests**
  - `lib/import/adapters/__tests__/kalender.test.ts`:
    - Validates required `judul` (≤200), `tanggal` (ISO, `DD/MM/YYYY`, Excel serial, Indonesian month), `kategori` (`2..60`).
    - Normalizes `tanggal_berakhir === tanggal` → `null`.
    - Rejects `tanggal_berakhir < tanggal` with `"Tanggal berakhir tidak boleh lebih awal dari tanggal mulai."`.
    - Normalizes placeholders `"-"`/`"--"`/`"---"` in `waktu`/`deskripsi` to `null` (no leading `'`).
    - `applyKalenderInFileDeduplication` marks 2nd duplicate row as `status: 'error'` with row reference (`"Duplikat kegiatan dengan baris #2 di dalam file."`).
    - `KALENDER_IMPORT_CONFIG` auto-maps common Indonesian/English aliases via `autoMapHeaders`.
  - `app/admin/kalender/__tests__/import-actions.test.ts`:
    - Dry-run marks unresolved/archived categories in `meta.unresolvedCategories` without marking rows as `error`.
    - Dry-run flags 1 DB match as `duplicate` with `existingId: String(id)`, and >1 DB matches as `duplicate` with `existingId: undefined` + warning.
    - `prepareImportKalenderCategoriesAction` enforces `requireAdminSession(KATEGORI_ALLOWED_ROLES)` and delegates to `prepareImportCategoriesForModul(..., 'kalender', ...)`.
    - Commit `skip` skips existing DB matches; `update` updates `kategori`, server-resolved `warna` (fallback `#3b82f6` when hex invalid), and non-empty `waktu`/`deskripsi`.
    - **Review Focus #5:** Commit rejects row whose final category is missing/inactive in `master_kategori` into `failedRows` (never inserts orphan category); catches in-chunk duplicates into `failedRows`; skips multi-match DB rows in `update` mode; records `recordAuditLog` with `tableName: 'kalender_akademik'`, `action: 'CUSTOM'`, `newData.event: 'BULK_IMPORT'`; revalidates `/admin/kalender`, `/kalender-akademik`, `/kalender-akademik/cetak`.
  - `__tests__/security/admin-actions-guard.test.ts`:
    - Add test verifying all 3 Kalender import actions reject `UNAUTHORIZED` and all 5 disallowed roles with `KATEGORI_ALLOWED_ROLES`.

- [ ] **Step 2: Run tests to verify they fail**
  - Run: `npx vitest run lib/import/adapters/__tests__/kalender.test.ts app/admin/kalender/__tests__/import-actions.test.ts __tests__/security/admin-actions-guard.test.ts`
  - Expected: FAIL.

- [ ] **Step 3: Implement `lib/import/adapters/kalender.ts` and `app/admin/kalender/import-actions.ts`**
  - Follow spec §6 (C2–C5) verbatim: exact 6 fields + aliases, key `kalender:${normalizedJudul}|${tanggal}|${tanggal_berakhir ?? ''}`, chunked `.in('tanggal', uniqueDates)` (100/chunk), Zod input validation (`chunkIndex` min 1, `totalChunks >= chunkIndex`, `rows` 1..100 for commit, max 2000 for dry-run), server-only `warna` resolution from `master_kategori` with `HEX_COLOR_REGEX` fallback `#3b82f6`, `recordAuditLog` (`action: 'CUSTOM'`, `event: 'BULK_IMPORT'`), route revalidation.

- [ ] **Step 4: Run tests to verify they pass**
  - Run: `npx vitest run lib/import/adapters/__tests__/kalender.test.ts app/admin/kalender/__tests__/import-actions.test.ts __tests__/security/admin-actions-guard.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add lib/import/adapters/kalender.ts app/admin/kalender/import-actions.ts lib/import/adapters/__tests__/kalender.test.ts app/admin/kalender/__tests__/import-actions.test.ts __tests__/security/admin-actions-guard.test.ts
  git commit -m "feat(kalender): add bulk import adapter, server actions, and RBAC guards"
  ```

---

### Task 4: UI Import Kalender Akademik (`/admin/kalender/import` + Tombol Header)

**Files:**
- Create: `components/admin/kalender/KalenderImportPanel.tsx`
- Create: `app/admin/kalender/import/page.tsx`
- Modify: `app/admin/kalender/page.tsx:76-105`
- Test: `components/admin/kalender/__tests__/KalenderImportPanel.test.tsx`

**Interfaces:**
- Consumes: `BulkImportWizard`, `CategoryResolutionCard`, `KALENDER_IMPORT_CONFIG`, `dryRunImportKalenderAction`, `prepareImportKalenderCategoriesAction`, `commitImportKalenderBatchAction`, `isCategoryResolutionComplete`.
- Produces: `KalenderImportPanel` (`'use client'`), route `/admin/kalender/import`, and header button `Import Excel` on `/admin/kalender`.

- [ ] **Step 1: Write failing test `components/admin/kalender/__tests__/KalenderImportPanel.test.tsx`**
  - Verifies unresolved category renders `CategoryResolutionCard` with `allowEmpty: false` and `showColorPicker: true`, disabling `Mulai Import` until resolved.
  - Verifies selecting `create` with a color token calls `prepareImportKalenderCategoriesAction` before `commitImportKalenderBatchAction`, and forwards `categoryMapping` and 1-based `chunkIndex` to `commitImportKalenderBatchAction`.
  - Verifies completing import calls `router.refresh()` / navigates back to `/admin/kalender`.

- [ ] **Step 2: Run test to verify it fails**
  - Run: `npx vitest run components/admin/kalender/__tests__/KalenderImportPanel.test.tsx`
  - Expected: FAIL.

- [ ] **Step 3: Implement `KalenderImportPanel.tsx`, `/admin/kalender/import/page.tsx`, and header link in `/admin/kalender/page.tsx`**
  - `KalenderImportPanel`: wraps `BulkImportWizard<KalenderNormalizedRow, KalenderImportDryRunMeta>` with preview columns `['Judul Kegiatan', 'Tanggal', 'Kategori', 'Waktu']`, `CategoryResolutionCard` (`allowEmpty={false}`, `showColorPicker={true}`) in `renderPreviewMeta`, `canStartCommit`, `onBeforeCommit` (prepares new categories), and `onCommitChunk` (passes 1-based `payload.chunkIndex` directly).
  - `app/admin/kalender/import/page.tsx`: Server Component mirroring `app/admin/kalender/page.tsx` auth check (`redirect('/auth/login')`), breadcrumb `Dasbor > Kalender Akademik > Import Excel`, back button to `/admin/kalender`, renders `<KalenderImportPanel />`.
  - `app/admin/kalender/page.tsx`: add outline button `Import Excel` (`FileSpreadsheet` icon) linking to `/admin/kalender/import` alongside `Tambah Kegiatan`.

- [ ] **Step 4: Run test to verify it passes**
  - Run: `npx vitest run components/admin/kalender/__tests__/KalenderImportPanel.test.tsx`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add components/admin/kalender/KalenderImportPanel.tsx app/admin/kalender/import/page.tsx app/admin/kalender/page.tsx components/admin/kalender/__tests__/KalenderImportPanel.test.tsx
  git commit -m "feat(kalender): add dedicated /admin/kalender/import page and wizard panel"
  ```

---

### Task 5: Adapter Pendaftar PPDB Offline (Pure Module, Server Actions, & RBAC Guard)

**Files:**
- Create: `lib/import/adapters/pendaftar-offline.ts`
- Create: `app/admin/pendaftar/import-actions.ts`
- Modify: `__tests__/security/admin-actions-guard.test.ts`
- Test: `lib/import/adapters/__tests__/pendaftar-offline.test.ts`
- Test: `app/admin/pendaftar/__tests__/import-actions.test.ts`

**Interfaces:**
- Consumes:
  - `normalizeDateToIso`, `normalizeGender`, `normalizeNumericId`, `normalizePhoneNumber`, `sanitizeImportText` (`lib/import/sanitizers.ts`)
  - `detectHeaderRow`, `autoMapHeaders` (`lib/import/header-detection.ts` — tested in roundtrip)
  - `EMIS_DAPODIK_HEADERS` (`lib/utils/pendaftar-export.ts` — imported by test for roundtrip)
  - `requireAdminSession`, `recordAuditLog`, `createAdminClient`, `UserRole`
- Produces:
  - `lib/import/adapters/pendaftar-offline.ts`:
    - `PENDAFTAR_IMPORT_ALLOWED_ROLES: UserRole[] = ['super_admin', 'admin', 'admin_tu']`
    - `PendaftarOfflineFieldKey` (all 43 writable fields matching spec §7 D3)
    - `PendaftarStatusPendaftaran = 'Menunggu Konfirmasi' | 'Diterima' | 'Revisi' | 'Ditolak' | 'Akun Dibuat'`
    - `PendaftarOfflineNormalizedRow` (including `hasExplicitJalur: boolean`, `hasExplicitStatus: boolean`, `hasExplicitKebutuhanKhusus: boolean`, `memiliki_kebutuhan_khusus: boolean | null`, `jenis_kebutuhan_khusus: string[] | null`)
    - `PENDAFTAR_OFFLINE_IMPORT_CONFIG: ImportModuleConfig<PendaftarOfflineFieldKey>` (`maxRows: 2000`, `chunkSize: 50`, template `template-import-pendaftar-ppdb-offline.xlsx`)
    - `buildPendaftarNikKey(nik: string): string`
    - `buildPendaftarNameDobKey(nama: string, tanggalLahir: string): string`
    - `normalizeAndValidatePendaftarOfflineRow(rowNumber: number, raw: Record<string, unknown>): DryRunRowResult<PendaftarOfflineNormalizedRow>`
    - `applyPendaftarInFileDeduplication(rows: DryRunRowResult<PendaftarOfflineNormalizedRow>[]): DryRunRowResult<PendaftarOfflineNormalizedRow>[]`
  - `app/admin/pendaftar/import-actions.ts`:
    - `dryRunImportPendaftarAction(input: { rows: Array<{ rowNumber: number; raw: Record<string, unknown> }> })`
    - `commitImportPendaftarBatchAction(input: { duplicateStrategy: DuplicateStrategy; importSessionId: string; chunkIndex: number; totalChunks: number; rows: Array<{ rowNumber: number; raw: Record<string, unknown> }> })`

- [ ] **Step 1: Write failing tests**
  - `lib/import/adapters/__tests__/pendaftar-offline.test.ts`:
    - **Review Focus #3 (`EMIS_DAPODIK_HEADERS` roundtrip auto-map):** runs `detectHeaderRow([EMIS_DAPODIK_HEADERS, sampleRow], PENDAFTAR_OFFLINE_IMPORT_CONFIG.fields)` + `autoMapHeaders(...)` and asserts all **41 importable headers** from `EMIS_DAPODIK_HEADERS` (excluding only `No`, `ID Registrasi`, `Tanggal Pendaftaran`) map cleanly to their exact distinct field keys with zero collisions and zero unmapped columns.
    - NIK validation via `normalizeNumericId({ expectedLength: 16, label: 'NIK' })` (rejects scientific notation and length ≠ 16 without zero-padding).
    - Gender canonical mapping: `'L'`/`'Laki-laki'` → `'Laki-laki'`, `'P'`/`'Perempuan'` → `'Perempuan'`.
    - Integer bounds: `anak_ke` (`1..20`), `jumlah_saudara_kandung` (`0..20`), `berat_badan` (`5..150`), `tinggi_badan` (`40..220`).
    - Defaults & flags: `agama` default `'Islam'`, `kewarganegaraan` default `'WNI'`, `jalur_pendaftaran` default `'Offline'` with `hasExplicitJalur: false` when blank, `status_pendaftaran` default `'Menunggu Konfirmasi'` with `hasExplicitStatus: false` when blank.
    - `status_pendaftaran` normalizes `'Akun Dibuat'` with `hasExplicitStatus: true` (stateless parser allows it for DB-aware check in server action), maps `'Menunggu Persetujuan'` → `'Menunggu Konfirmasi'`, `'Validasi Ulang'` → `'Revisi'`, rejects unknown non-empty values.
    - `kebutuhan_khusus`: `'Tidak Ada'` → `memiliki_kebutuhan_khusus: false, jenis_kebutuhan_khusus: []`, `'Ada (Belum dirinci)'` → `true, []`, `'Speech Delay, ADHD'` → `true, ['Speech Delay', 'ADHD']`.
    - In-file dedup marks 2nd duplicate (`nik:...` or fallback `name_dob:...`) as `status: 'error'`; warns when both `nomor_induk` and `tanggal_lahir` are empty.
  - `app/admin/pendaftar/__tests__/import-actions.test.ts`:
    - **Review Focus #2 (DB-aware `'Akun Dibuat'` roundtrip):**
      - Dry-run & commit allow `'Akun Dibuat'` as status no-op (with warning) **when matched DB record already has `status_pendaftaran === 'Akun Dibuat'`**, updating non-empty biodata while preserving status.
      - Dry-run marks `'Akun Dibuat'` as `status: 'error'` and commit pushes to `failedRows` when **no DB match (INSERT)** or **matched DB record has status !== `'Akun Dibuat'`**.
    - Priority 1 NIK match, Priority 2 fallback `(LOWER(TRIM(nama_lengkap)), tanggal_lahir)` via `.in('tanggal_lahir', uniqueDobs)` + lowercase exact compare in memory; multi-match (>1) sets `existingId: undefined` + warning and is skipped in `update` mode.
    - Non-empty update guard: blank spreadsheet cells never overwrite existing DB values; `!hasExplicitJalur` preserves existing `jalur_pendaftaran`; `!hasExplicitStatus` preserves existing `status_pendaftaran`; existing DB `'Akun Dibuat'` status is never downgraded even if spreadsheet says `'Diterima'`/`'Revisi'`.
    - In-chunk duplicate recorded to `failedRows`; audit log recorded with `tableName: 'pendaftar'`, `action: 'CUSTOM'`, `newData.event: 'BULK_IMPORT'`; revalidates `/admin/pendaftar`.
  - `__tests__/security/admin-actions-guard.test.ts`:
    - Add test verifying both Pendaftar import actions reject `UNAUTHORIZED` and all 5 disallowed roles with `PENDAFTAR_IMPORT_ALLOWED_ROLES`.

- [ ] **Step 2: Run tests to verify they fail**
  - Run: `npx vitest run lib/import/adapters/__tests__/pendaftar-offline.test.ts app/admin/pendaftar/__tests__/import-actions.test.ts __tests__/security/admin-actions-guard.test.ts`
  - Expected: FAIL.

- [ ] **Step 3: Implement `lib/import/adapters/pendaftar-offline.ts` and `app/admin/pendaftar/import-actions.ts`**
  - Follow spec §7 (D2–D5) verbatim with exact 43 field definitions and exact Stage 2 aliases matching `EMIS_DAPODIK_HEADERS` (double-check none collides with generic tokens).
  - Double-check `agama` / `kewarganegaraan` / `jalur_pendaftaran` / `status_pendaftaran` defaults apply only on `INSERT`, never clobbering existing DB fields on `UPDATE` when the spreadsheet cell was empty.

- [ ] **Step 4: Run tests to verify they pass**
  - Run: `npx vitest run lib/import/adapters/__tests__/pendaftar-offline.test.ts app/admin/pendaftar/__tests__/import-actions.test.ts __tests__/security/admin-actions-guard.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add lib/import/adapters/pendaftar-offline.ts app/admin/pendaftar/import-actions.ts lib/import/adapters/__tests__/pendaftar-offline.test.ts app/admin/pendaftar/__tests__/import-actions.test.ts __tests__/security/admin-actions-guard.test.ts
  git commit -m "feat(pendaftar): add PPDB offline bulk import adapter, actions, and RBAC guards"
  ```

---

### Task 6: UI Import Pendaftar PPDB Offline (`/admin/pendaftar/import` + Tombol Header)

**Files:**
- Create: `components/admin/pendaftar/PendaftarOfflineImportPanel.tsx`
- Create: `app/admin/pendaftar/import/page.tsx`
- Modify: `app/admin/pendaftar/page.tsx:78-86`
- Test: `components/admin/pendaftar/__tests__/PendaftarOfflineImportPanel.test.tsx`

**Interfaces:**
- Consumes: `BulkImportWizard`, `PENDAFTAR_OFFLINE_IMPORT_CONFIG`, `dryRunImportPendaftarAction`, `commitImportPendaftarBatchAction`.
- Produces: `PendaftarOfflineImportPanel` (`'use client'`), route `/admin/pendaftar/import`, and header button `Import Offline` on `/admin/pendaftar`.

- [ ] **Step 1: Write failing test `components/admin/pendaftar/__tests__/PendaftarOfflineImportPanel.test.tsx`**
  - Renders `BulkImportWizard` with `PENDAFTAR_OFFLINE_IMPORT_CONFIG`, verifies dry-run calls `dryRunImportPendaftarAction`, commit passes 1-based `chunkIndex` to `commitImportPendaftarBatchAction`, and completion refreshes/navigates to `/admin/pendaftar`.

- [ ] **Step 2: Run test to verify it fails**
  - Run: `npx vitest run components/admin/pendaftar/__tests__/PendaftarOfflineImportPanel.test.tsx`
  - Expected: FAIL.

- [ ] **Step 3: Implement `PendaftarOfflineImportPanel.tsx`, `/admin/pendaftar/import/page.tsx`, and header link in `/admin/pendaftar/page.tsx`**
  - Preview columns: `['Nama Siswa', 'NIK', 'JK / Tgl Lahir', 'Orang Tua / HP', 'Jalur / Status']`.
  - Include concise note in `renderUploadContext` explaining default `jalur_pendaftaran = Offline` and `status_pendaftaran = Menunggu Konfirmasi`, plus compatibility with `Export Excel` (`EMIS_DAPODIK_HEADERS`).
  - `app/admin/pendaftar/page.tsx`: add outline button `Import Offline` (`FileSpreadsheet` icon) linking to `/admin/pendaftar/import`.

- [ ] **Step 4: Run test to verify it passes**
  - Run: `npx vitest run components/admin/pendaftar/__tests__/PendaftarOfflineImportPanel.test.tsx`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add components/admin/pendaftar/PendaftarOfflineImportPanel.tsx app/admin/pendaftar/import/page.tsx app/admin/pendaftar/page.tsx components/admin/pendaftar/__tests__/PendaftarOfflineImportPanel.test.tsx
  git commit -m "feat(pendaftar): add dedicated /admin/pendaftar/import page and wizard panel"
  ```

---

### Task 7: Adapter Prestasi Siswa (Pure Module, Server Actions, & RBAC Guard)

**Files:**
- Create: `lib/import/adapters/prestasi.ts`
- Create: `app/admin/akademik/prestasi/import-actions.ts`
- Modify: `__tests__/security/admin-actions-guard.test.ts`
- Test: `lib/import/adapters/__tests__/prestasi.test.ts`
- Test: `app/admin/akademik/prestasi/__tests__/import-actions.test.ts`

**Interfaces:**
- Consumes:
  - `sanitizeImportText` (`lib/import/sanitizers.ts`)
  - `ActiveCategoryMatchCandidate`, `UnresolvedCategorySummary`, `ResolvedCategoryMappingEntry`, `buildCategoryLookupMap`, `collectUnresolvedCategories`, `matchActiveCategory`, `normalizeCategoryMatchKey` (`lib/import/category-resolution.ts`)
  - `prepareImportCategoriesForModul`, `type CategoryToCreateInput`, `type PrepareImportCategoriesResult` (`lib/import/server-category-prepare.ts`)
  - `KATEGORI_ALLOWED_ROLES` (`lib/constants/kategori.ts`)
  - `requireAdminSession`, `recordAuditLog`, `createAdminClient`
- Produces:
  - `lib/import/adapters/prestasi.ts`:
    - `PrestasiFieldKey`, `PrestasiNormalizedRow` (`{ tahun: number; nama_prestasi: string; tingkat: string; nama_siswa: string; kategori: string | null; deskripsi: string | null }`), `PrestasiImportDryRunMeta` (`{ activeCategories: ActiveCategoryMatchCandidate[]; unresolvedCategories: UnresolvedCategorySummary[] }`)
    - `PRESTASI_IMPORT_CONFIG: ImportModuleConfig<PrestasiFieldKey>` (6 fields: `tahun*`, `nama_prestasi*`, `tingkat*`, `nama_siswa*`, `kategori`, `deskripsi`; `maxRows: 2000`, `chunkSize: 50`, template `template-import-prestasi-siswa.xlsx`)
    - `normalizeTingkatPrestasi(value: unknown): NormalizeResult<string>`
    - `buildPrestasiDuplicateKey(row: Pick<PrestasiNormalizedRow, 'tahun' | 'nama_prestasi' | 'nama_siswa'>): string`
    - `normalizeAndValidatePrestasiRow(rowNumber: number, raw: Record<string, unknown>, options?: { currentYear?: number }): DryRunRowResult<PrestasiNormalizedRow>`
    - `applyPrestasiInFileDeduplication(rows: DryRunRowResult<PrestasiNormalizedRow>[]): DryRunRowResult<PrestasiNormalizedRow>[]`
  - `app/admin/akademik/prestasi/import-actions.ts`:
    - `dryRunImportPrestasiAction(input: { rows: Array<{ rowNumber: number; raw: Record<string, unknown> }> })`
    - `prepareImportPrestasiCategoriesAction(input: { categoriesToCreate: CategoryToCreateInput[] }): Promise<PrepareImportCategoriesResult>`
    - `commitImportPrestasiBatchAction(input: { duplicateStrategy: DuplicateStrategy; importSessionId: string; chunkIndex: number; totalChunks: number; rows: Array<{ rowNumber: number; raw: Record<string, unknown> }>; categoryMapping?: Record<string, ResolvedCategoryMappingEntry> })`

- [ ] **Step 1: Write failing tests**
  - `lib/import/adapters/__tests__/prestasi.test.ts`:
    - Validates `tahun` integer bounds `1990 .. currentYear + 1` (rejects out-of-range & non-integer).
    - `normalizeTingkatPrestasi`: maps all synonyms from spec §8 E3 to the 6 canonical values (`Internasional`, `Nasional`, `Provinsi`, `Kabupaten`, `Kecamatan`, `Internal`) and rejects unknown non-empty values.
    - Optional `kategori` validates length `2..60` when non-empty and treats `"-"`/`"--"`/`""` as `null`.
    - `applyPrestasiInFileDeduplication` marks 2nd duplicate row as `status: 'error'`.
  - `app/admin/akademik/prestasi/__tests__/import-actions.test.ts`:
    - Dry-run collects unresolved/archived non-empty categories into `meta.unresolvedCategories`; leaves empty categories valid.
    - **Review Focus #5:** Commit `update` updates `tingkat` plus non-empty `kategori`/`deskripsi` and **never includes `dokumentasi_url`** in the update payload; catches in-chunk duplicates into `failedRows`; skips multi-match DB rows; records `recordAuditLog` with `tableName: 'prestasi'`, `action: 'CUSTOM'`, `newData.event: 'BULK_IMPORT'`; revalidates `/admin/akademik`, `/admin/akademik/prestasi`, `/tentang-kami`.
  - `__tests__/security/admin-actions-guard.test.ts`:
    - Add test verifying all 3 Prestasi import actions reject `UNAUTHORIZED` and all 5 disallowed roles with `KATEGORI_ALLOWED_ROLES`.

- [ ] **Step 2: Run tests to verify they fail**
  - Run: `npx vitest run lib/import/adapters/__tests__/prestasi.test.ts app/admin/akademik/prestasi/__tests__/import-actions.test.ts __tests__/security/admin-actions-guard.test.ts`
  - Expected: FAIL.

- [ ] **Step 3: Implement `lib/import/adapters/prestasi.ts` and `app/admin/akademik/prestasi/import-actions.ts`**
  - Follow spec §8 (E2–E4) verbatim. Lookup DB via `.in('tahun', uniqueYears)` (chunk 100 years). Optional `kategori` mapped through `categoryMapping` → `master_kategori` active (`null` allowed when resolved as `empty` or blank; if a non-empty raw category remains unresolved/inactive on commit, add to `failedRows`).

- [ ] **Step 4: Run tests to verify they pass**
  - Run: `npx vitest run lib/import/adapters/__tests__/prestasi.test.ts app/admin/akademik/prestasi/__tests__/import-actions.test.ts __tests__/security/admin-actions-guard.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add lib/import/adapters/prestasi.ts app/admin/akademik/prestasi/import-actions.ts lib/import/adapters/__tests__/prestasi.test.ts app/admin/akademik/prestasi/__tests__/import-actions.test.ts __tests__/security/admin-actions-guard.test.ts
  git commit -m "feat(prestasi): add bulk import adapter, server actions, and RBAC guards"
  ```

---

### Task 8: UI Import Prestasi Siswa (`/admin/akademik/prestasi/import` + Tombol Header) & Full Verification Gate

**Files:**
- Create: `components/admin/akademik/prestasi/PrestasiImportPanel.tsx`
- Create: `app/admin/akademik/prestasi/import/page.tsx`
- Modify: `app/admin/akademik/prestasi/page.tsx:86-112`
- Test: `components/admin/akademik/prestasi/__tests__/PrestasiImportPanel.test.tsx`

**Interfaces:**
- Consumes: `BulkImportWizard`, `CategoryResolutionCard`, `PRESTASI_IMPORT_CONFIG`, `dryRunImportPrestasiAction`, `prepareImportPrestasiCategoriesAction`, `commitImportPrestasiBatchAction`, `isCategoryResolutionComplete`.
- Produces: `PrestasiImportPanel` (`'use client'`), route `/admin/akademik/prestasi/import`, and header button `Import Excel` on `/admin/akademik/prestasi`.

- [ ] **Step 1: Write failing test `components/admin/akademik/prestasi/__tests__/PrestasiImportPanel.test.tsx`**
  - Verifies unresolved category renders `CategoryResolutionCard` with `allowEmpty: true` and `showColorPicker: false`.
  - Verifies choosing `Kosongkan` enables `Mulai Import` without calling `prepareImportPrestasiCategoriesAction`, and passes `{ nama: null, warna: null }` in `categoryMapping` to `commitImportPrestasiBatchAction` (with 1-based `chunkIndex`).
  - Verifies choosing `create` calls `prepareImportPrestasiCategoriesAction` before commit.

- [ ] **Step 2: Run test to verify it fails**
  - Run: `npx vitest run components/admin/akademik/prestasi/__tests__/PrestasiImportPanel.test.tsx`
  - Expected: FAIL.

- [ ] **Step 3: Implement `PrestasiImportPanel.tsx`, `/admin/akademik/prestasi/import/page.tsx`, and header link in `/admin/akademik/prestasi/page.tsx`**
  - Preview columns: `['Tahun', 'Prestasi', 'Tingkat', 'Siswa / Tim', 'Kategori']`.
  - `CategoryResolutionCard` uses `allowEmpty={true}` and `showColorPicker={false}`.
  - `app/admin/akademik/prestasi/page.tsx`: add outline button `Import Excel` (`FileSpreadsheet` icon) linking to `/admin/akademik/prestasi/import` alongside `Tambah Prestasi`.

- [ ] **Step 4: Run component test + Full Verification Gate**
  - Run: `npx vitest run components/admin/akademik/prestasi/__tests__/PrestasiImportPanel.test.tsx`
  - Expected: PASS.
  - Run full verification gate:
    - `npx tsc --noEmit --incremental false` → exit `0`
    - `npm run lint` → exit `0` (0 errors)
    - `npm test` → all test suites PASS
    - `npm run build` → exit `0`
    - Confirm zero `xlsx` references in `package.json`, `app/`, `components/`, `lib/`.

- [ ] **Step 5: Commit**
  ```bash
  git add components/admin/akademik/prestasi/PrestasiImportPanel.tsx app/admin/akademik/prestasi/import/page.tsx app/admin/akademik/prestasi/page.tsx components/admin/akademik/prestasi/__tests__/PrestasiImportPanel.test.tsx
  git commit -m "feat(prestasi): add dedicated /admin/akademik/prestasi/import page and wizard panel"
  ```
