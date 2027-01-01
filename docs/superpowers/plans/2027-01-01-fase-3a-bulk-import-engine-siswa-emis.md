# Fase 3A — Reusable Bulk Import Engine & Import Data Siswa EMIS Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menghapus dependency ber-CVE `xlsx@^0.18.5` (migrasi ke `read-excel-file` + `write-excel-file` + parser CSV RFC 4180), membangun **Reusable Bulk Import Engine** (`lib/import/` + `components/admin/import/`), memigrasikan 11 kolom EMIS ke `public.siswa`, dan mengaktifkan alur penuh **Import Data Siswa EMIS / Excel** beserta edit biodata di `/admin/siswa`.

**Architecture:** Parsing `.xlsx`/`.csv`, deteksi otomatis baris header, auto-mapping alias EMIS 4.0, dan pembuatan template 2 sheet berjalan murni di client memakai `read-excel-file` & `write-excel-file` (nol polyfill Node di Next.js 15). Baris terpetakan dikirim ke 3 Server Action ber-RBAC (`dryRunImportSiswaAction`, `prepareImportRombelsAction`, `commitImportSiswaBatchAction`) untuk validasi Zod, deduplikasi 2 tingkat yang aman terhadap `nik` bersama, resolusi rombel belum terdaftar, dan commit per chunk (default 50, batas server 100 baris/chunk) dengan `recordAuditLog` dan isolasi error per baris.

**Tech Stack:** Next.js 15 App Router, TypeScript (strict), Tailwind CSS, Shadcn/UI, Zod, Supabase (Postgres + RLS), `read-excel-file`, `write-excel-file`, Vitest + React Testing Library

**Spec:** [2027-01-01-fase-3a-bulk-import-engine-siswa-emis-design.md](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/docs/superpowers/specs/2027-01-01-fase-3a-bulk-import-engine-siswa-emis-design.md)

## Global Constraints

- **Target Branch:** Bekerja eksklusif di branch `feat/fase-3a-bulk-import-engine-siswa-emis` (dibuat dari `development` terbaru setelah `git pull` PR #41). Jangan stage/commit file untracked lama (`public/images/brosur-ppdb-2027-2028.jpg`, `scripts/workshop-guide/__pycache__/`); jangan gunakan `git add -A` atau `git add .`.
- **Eliminasi Dependency:** Hapus `xlsx@^0.18.5` sepenuhnya, pasang `read-excel-file` dan `write-excel-file`. Zero referensi `xlsx` tersisa di `package.json`, kode produksi, maupun file test.
- **TDD First:** Tulis failing test Vitest dan verifikasi gagal sebelum menulis kode produksi pada setiap task.
- **Strict TypeScript:** Nol `any` baru pada kode produksi maupun interface; seluruh payload mutasi divalidasi Zod.
- **Keamanan & RBAC:** Seluruh Server Action import (`dryRunImportSiswaAction`, `prepareImportRombelsAction`, `commitImportSiswaBatchAction`) dan `updateSiswaAction` wajib memanggil `requireAdminSession(SISWA_IMPORT_ALLOWED_ROLES)` (`['super_admin', 'admin', 'admin_tu']`) **sebelum** `createAdminClient()`, mencatat `recordAuditLog(...)`, membatasi upload `MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024` (5 MB), `MAX_IMPORT_ROWS = 2000`, dan commit maksimal `100` baris/chunk (client mengirim default `50` baris/chunk).
- **Sanitasi & Integritas Data:** Placeholder kosong Excel Indonesia (`"-"`, `"--"`, `"---"`) dinormalisasi menjadi `null` saat import. Escaping formula dengan prefix `'` (`sanitizeSpreadsheetFormulaForExport`) **hanya** diterapkan pada jalur ekspor `.xlsx`/`.csv`, tidak pernah disimpan literal di Postgres. `nisn` wajib tepat **10 digit** angka dan `nik` wajib tepat **16 digit** angka bila terisi (tolak notasi ilmiah `E+`, tanpa *blind zero-padding*); `nis_lokal` alfanumerik maks 40 karakter.
- **Standar UI & Mobile (`GEMINI.md`):** Input/select `h-10 text-sm sm:h-9 sm:text-xs`, horizontal pill tabs `shrink-0 whitespace-nowrap min-w-max px-4`, nol ikon pada baris data key-value record sheet, dark mode semantic tokens (`bg-card`, `border-border`, `text-foreground`, `text-muted-foreground`).
- **Backward Compatibility:** 11 kolom baru `public.siswa` seluruhnya nullable atau default `'aktif'`. `createSiswaAction` tetap menerima payload legacy 3 field (`nama_lengkap`, `tanggal_lahir`, `rombel_id`).
- **Final Verification Gate:** Zero `xlsx` di repo, `npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, `npm run build`.

## Review Focus

1. **Baris kop/kosong di atas tabel EMIS, CSV regional `;` dengan UTF-8 BOM & quoted multiline, serta penolakan `.xls` lawas:** `detectHeaderRow` melewati hingga 15 baris awal, `parseCsvText` menangani BOM/delimiter/quoted fields, dan `validateImportFile` menolak `.xls` dengan pesan ramah *Save As `.xlsx`/`.csv`* — dipin di **Task 2** dan **Task 3**.
2. **Korupsi angka Excel (`E+`, NISN ≠ 10 digit, NIK ≠ 16 digit) & placeholder kosong `"-"`/`"--"`:** angka notasi ilmiah dan panjang tidak standar ditolak sebagai `error` baris (tanpa *blind zero-padding*); `"-"`/`"--"` diubah ke `null` sehingga tidak menimpa data eksisting di mode `update` — dipin di **Task 3**, **Task 4**, dan **Task 5**.
3. **Deduplikasi aman pada `nik` bersama (saudara kandung) & nama sama tanpa `tanggal_lahir`:** in-file `nik` sama + nama beda = `valid` + `warning`; DB `nik` >1 match yang tetap ambigu = `valid` + `warning` (tidak pernah auto-overwrite); nama sama tanpa `tanggal_lahir` = `valid` + `warning` — dipin di **Task 4** dan **Task 5**.
4. **RBAC, batas chunk `<= 100`, update non-empty only, & isolasi error per baris:** role di luar `SISWA_IMPORT_ALLOWED_ROLES` dan unauthenticated ditolak sebelum `createAdminClient()`; chunk `>100` ditolak; mode `update` tidak pernah menyentuh `profile_orang_tua_id`/`pendaftar_asli_id` atau mengosongkan kolom eksisting; error `23505` terisolasi ke `failedRows` — dipin di **Task 5**.
5. **Formula injection escape (`=`, `+`, `-`, `@`, `\t`, `\r`) hanya pada ekspor & migrasi async 2 exporter eksisting:** 3 pemanggil UI (`PendaftarTable`, `AcademicYearDownloadDialog`, `PrintKalenderToolbar`) meng-`await` fungsi async baru tanpa regresi — dipin di **Task 2** dan **Task 3**.

## File Structure

| File | Responsibility | Action |
| :--- | :--- | :--- |
| `supabase/migrations/20270101000000_siswa_emis_fields.sql` | 11 kolom EMIS + `updated_at`, partial unique `nisn`, index `nik`/`status`/`nama+dob`, trigger `set_siswa_updated_at`, RLS `WITH CHECK` | Create |
| `supabase/migrations/__tests__/siswa-emis-migration.test.ts` | Assertion struktur SQL migrasi `public.siswa` | Create |
| `lib/validations/siswa.ts`, `lib/validations/__tests__/siswa.test.ts` | `STATUS_SISWA_VALUES`, `SISWA_IMPORT_ALLOWED_ROLES`, `siswaFormSchema`, `parseSiswaFormData` + unit test | Create |
| `package.json`, `package-lock.json` | Hapus `xlsx`, tambah `read-excel-file` & `write-excel-file` | Modify |
| `lib/import/spreadsheet.ts`, `lib/import/__tests__/spreadsheet.test.ts` | Validasi file, parser CSV RFC 4180, baca/tulis `.xlsx`, formula escape export, ekspor laporan gagal `.csv` | Create |
| `lib/utils/pendaftar-export.ts`, `lib/utils/__tests__/pendaftar-export.test.ts` | Migrasi `exportToExcelEmisDapodik` ke async `write-excel-file` + sanitasi formula | Modify |
| `lib/utils/calendar-export.ts`, `lib/utils/__tests__/calendar-export.test.ts` | Migrasi `exportAcademicYearToExcel` ke async `write-excel-file` | Modify |
| `components/admin/PendaftarTable.tsx`, `components/admin/__tests__/PendaftarTable.test.tsx` | Pemanggil async `exportToExcelEmisDapodik` + toast error | Modify |
| `components/kalender/AcademicYearDownloadDialog.tsx`, `components/kalender/__tests__/AcademicYearDownloadDialog.test.tsx` | Pemanggil async `exportAcademicYearToExcel` | Modify |
| `components/kalender/PrintKalenderToolbar.tsx`, `components/kalender/__tests__/KalenderPrintView.test.tsx` | Pemanggil async `exportAcademicYearToExcel` | Modify |
| `lib/import/types.ts` | Kontrak tipe generik `ImportModuleConfig`, `DryRunRowResult`, `BatchCommitChunkResult`, dll. | Create |
| `lib/import/sanitizers.ts`, `lib/import/__tests__/sanitizers.test.ts` | `sanitizeImportText`, `normalizeNumericId`, `normalizePhoneNumber`, `normalizeDateToIso`, `normalizeGender`, `normalizeStatusSiswa` | Create |
| `lib/import/header-detection.ts`, `lib/import/__tests__/header-detection.test.ts` | `normalizeHeaderToken`, `detectHeaderRow`, `autoMapHeaders` | Create |
| `lib/import/template.ts`, `lib/import/__tests__/template.test.ts` | `downloadImportTemplate` (`.xlsx` 2 sheet: `Template Data` & `Panduan Pengisian`) | Create |
| `lib/import/adapters/siswa-emis.ts`, `lib/import/adapters/__tests__/siswa-emis.test.ts` | `SISWA_EMIS_IMPORT_CONFIG` (14 field + alias EMIS 4.0), pencocokan rombel, validasi baris, deduplikasi in-file | Create |
| `app/admin/siswa/import-actions.ts`, `app/admin/siswa/__tests__/import-actions.test.ts` | 3 Server Actions import siswa EMIS ber-RBAC + dedup DB + chunked commit + audit log | Create |
| `__tests__/security/admin-actions-guard.test.ts` | Security test RBAC `SISWA_IMPORT_ALLOWED_ROLES` untuk 3 import actions + `updateSiswaAction` | Modify |
| `components/admin/import/BulkImportWizard.tsx`, `ImportUploadStep.tsx`, `ImportColumnMapperStep.tsx`, `ImportPreviewStep.tsx`, `ImportCommitStep.tsx`, `__tests__/BulkImportWizard.test.tsx` | Wizard generik 4 langkah siap pakai ulang Fase 3B | Create |
| `app/admin/siswa/actions.ts`, `app/admin/siswa/__tests__/actions.test.ts` | Perluas `createSiswaAction`, tambah `updateSiswaAction`, perluas `importSiswaFromPendaftarAction` | Modify |
| `app/admin/siswa/page.tsx`, `app/admin/siswa/__tests__/page.test.tsx` | Perluas query `.select(...)` 11 kolom EMIS baru | Modify |
| `components/admin/siswa/SiswaFormDialog.tsx`, `__tests__/SiswaFormDialog.test.tsx` | Dialog tunggal `mode: 'create' \| 'edit'` untuk biodata inti + EMIS | Create |
| `components/admin/siswa/SiswaEmisImportPanel.tsx`, `__tests__/SiswaEmisImportPanel.test.tsx` | Wrapper `BulkImportWizard` + pemilih Tahun Ajaran + resolusi rombel belum terdaftar | Create |
| `components/admin/siswa/KelolaSiswaClient.tsx`, `SiswaTable.tsx`, `SiswaMobileCard.tsx` | Tab ke-4 `"Import Excel / EMIS"` + shortcut header, kolom NISN/L-P/status, filter status, search luas, aksi Edit Biodata | Modify |
| `app/admin/siswa/__tests__/SiswaTable.test.tsx`, `components/admin/siswa/__tests__/SiswaMobileCard.test.tsx` | Update & tambah test kolom EMIS, filter status, search NISN/NIK/ortu, edit biodata | Modify |

---

### Task 1: Migrasi Database `public.siswa` (11 Kolom EMIS) & Skema Validasi Siswa

**Files:**
- Create: `supabase/migrations/20270101000000_siswa_emis_fields.sql`
- Create: `supabase/migrations/__tests__/siswa-emis-migration.test.ts`
- Create: `lib/validations/siswa.ts`
- Create: `lib/validations/__tests__/siswa.test.ts`

**Interfaces:**
- Consumes: `UserRole` from `@/lib/auth/types`
- Produces:
  - SQL migration menambah 11 kolom EMIS (`nisn`, `nik`, `nis_lokal`, `jenis_kelamin`, `tempat_lahir`, `nama_ayah`, `nama_ibu`, `nomor_telepon_ortu`, `alamat`, `status_siswa`, `tahun_masuk`) + `updated_at`, index `idx_siswa_nisn_unique`, `idx_siswa_nik`, `idx_siswa_status_siswa`, `idx_siswa_nama_dob_lookup`, trigger `set_siswa_updated_at`, policy `"Admin full access siswa"` (`USING` + `WITH CHECK`).
  - `STATUS_SISWA_VALUES = ['aktif', 'lulus', 'mutasi', 'nonaktif'] as const`
  - `export type StatusSiswa = (typeof STATUS_SISWA_VALUES)[number]`
  - `export const SISWA_IMPORT_ALLOWED_ROLES: UserRole[] = ['super_admin', 'admin', 'admin_tu']`
  - `export const siswaFormSchema` (Zod schema)
  - `export type SiswaFormInput = z.infer<typeof siswaFormSchema>`
  - `export function parseSiswaFormData(formData: FormData): Record<string, FormDataEntryValue | null>`

- [ ] **Step 1: Write failing tests**
  - Create `supabase/migrations/__tests__/siswa-emis-migration.test.ts` (mengikuti pola [custom-rombel-migration.test.ts](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/supabase/migrations/__tests__/custom-rombel-migration.test.ts)): verifikasi seluruh 11 kolom + `updated_at` (`ADD COLUMN IF NOT EXISTS`), CHECK `jenis_kelamin IN ('L', 'P')`, CHECK `status_siswa IN ('aktif', 'lulus', 'mutasi', 'nonaktif')` dengan `NOT NULL DEFAULT 'aktif'`, CHECK `tahun_masuk BETWEEN 1990 AND 2100`, `CREATE UNIQUE INDEX IF NOT EXISTS idx_siswa_nisn_unique` (partial `WHERE nisn IS NOT NULL AND BTRIM(nisn) <> ''`), non-unique `idx_siswa_nik`, `idx_siswa_status_siswa`, `idx_siswa_nama_dob_lookup`, trigger `set_siswa_updated_at` (`SET search_path = public`), dan RLS `"Admin full access siswa"` memakai `USING (public.is_admin((SELECT auth.uid())))` dan `WITH CHECK (public.is_admin((SELECT auth.uid())))` tanpa menghapus `"Parent read own child siswa"`.
  - Create `lib/validations/__tests__/siswa.test.ts`: uji payload minimal `{ nama_lengkap: 'Aisyah' }` (default `status_siswa: 'aktif'`, kolom opsional `null`), string kosong/spasi dinormalisasi ke `null`, `nisn` valid 10 digit vs 9 digit/huruf ditolak, `nik` valid 16 digit vs 15 digit ditolak, `nis_lokal` alfanumerik `<= 40` char diterima dan `> 40` ditolak, `jenis_kelamin` `'L' | 'P' | null`, `status_siswa` enum valid vs invalid, `tahun_masuk` 1990–2100 vs di luar rentang ditolak, serta `parseSiswaFormData` mengekstrak semua key dari `FormData`.

- [ ] **Step 2: Run tests to verify failure**
  - Run: `npx vitest run supabase/migrations/__tests__/siswa-emis-migration.test.ts lib/validations/__tests__/siswa.test.ts`
  - Expected: FAIL (files not found).

- [ ] **Step 3: Create migration SQL and `lib/validations/siswa.ts`**
  - Tulis `supabase/migrations/20270101000000_siswa_emis_fields.sql` sesuai §3.1–§3.3 spec.
  - Tulis `lib/validations/siswa.ts` mengekspor `STATUS_SISWA_VALUES`, `StatusSiswa`, `SISWA_IMPORT_ALLOWED_ROLES`, `siswaFormSchema`, `SiswaFormInput`, dan `parseSiswaFormData`.

- [ ] **Step 4: Run tests to verify pass**
  - Run: `npx vitest run supabase/migrations/__tests__/siswa-emis-migration.test.ts lib/validations/__tests__/siswa.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - Run: `git add supabase/migrations/20270101000000_siswa_emis_fields.sql supabase/migrations/__tests__/siswa-emis-migration.test.ts lib/validations/siswa.ts lib/validations/__tests__/siswa.test.ts && git commit -m "feat(siswa): add EMIS fields migration and Zod form validation schema"`

---

### Task 2: Migrasi Library Spreadsheet (`xlsx` → `read-excel-file` + `write-excel-file`), `lib/import/spreadsheet.ts`, & 2 Exporter Eksisting

**Files:**
- Modify: `package.json`, `package-lock.json`
- Create: `lib/import/spreadsheet.ts`, `lib/import/__tests__/spreadsheet.test.ts`
- Modify: `lib/utils/pendaftar-export.ts`, `lib/utils/__tests__/pendaftar-export.test.ts`
- Modify: `lib/utils/calendar-export.ts`, `lib/utils/__tests__/calendar-export.test.ts`
- Modify: `components/admin/PendaftarTable.tsx`, `components/admin/__tests__/PendaftarTable.test.tsx`
- Modify: `components/kalender/AcademicYearDownloadDialog.tsx`, `components/kalender/__tests__/AcademicYearDownloadDialog.test.tsx`
- Modify: `components/kalender/PrintKalenderToolbar.tsx`, `components/kalender/__tests__/KalenderPrintView.test.tsx`

**Interfaces:**
- Consumes: `read-excel-file` (`readXlsxFile`, `readSheetNames`), `write-excel-file/browser`
- Produces (`lib/import/spreadsheet.ts`):
  - `MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024`
  - `MAX_IMPORT_ROWS = 2000`
  - `ALLOWED_IMPORT_EXTENSIONS = ['.xlsx', '.csv'] as const`
  - `export type RawSpreadsheetCell = string | number | boolean | Date | null`
  - `export interface ParsedSpreadsheetResult { sheetNames: string[]; activeSheetName: string; matrix: RawSpreadsheetCell[][] }`
  - `export interface SpreadsheetSheetData { name: string; columns: Array<{ width: number }>; rows: Array<Array<{ value: string | number | boolean | Date | null; fontWeight?: 'bold'; type?: StringConstructor | NumberConstructor | BooleanConstructor | DateConstructor }>> }`
  - `export function sanitizeSpreadsheetFormulaForExport(value: string | null | undefined): string`
  - `export function validateImportFile(file: File): { ok: true; extension: '.xlsx' | '.csv' } | { ok: false; error: string }`
  - `export function parseCsvText(csvText: string): RawSpreadsheetCell[][]`
  - `export async function parseSpreadsheetFile(file: File, options?: { sheetName?: string }): Promise<ParsedSpreadsheetResult>`
  - `export async function writeSpreadsheetFile(sheets: SpreadsheetSheetData[], filename: string): Promise<void>`
  - `export function exportFailedRowsCsv(headers: string[], rows: Array<Array<string | number>>, filename: string): void`
- Produces (updated async exports):
  - `exportToExcelEmisDapodik(...): Promise<boolean>` (`lib/utils/pendaftar-export.ts`)
  - `exportAcademicYearToExcel(...): Promise<boolean>` (`lib/utils/calendar-export.ts`) — tetap mempertahankan `ACADEMIC_YEAR_EXCEL_HEADERS`, `sanitizeExcelCell`, dan `prepareAcademicYearExcelRows`.

- [ ] **Step 1: Swap dependencies**
  - Run: `npm uninstall xlsx && npm install read-excel-file write-excel-file`
  - Verify `package.json` no longer lists `xlsx` and now lists `read-excel-file` & `write-excel-file`. (Cek juga struktur export aktual dari `read-excel-file` dan `write-excel-file/browser` di `node_modules` agar tipe TypeScript & mock Vitest akurat.)

- [ ] **Step 2: Write failing tests**
  - Create `lib/import/__tests__/spreadsheet.test.ts` covering:
    - `validateImportFile`: terima `.xlsx` & `.csv` (case-insensitive), tolak `.xls` dengan pesan *"Format .xls lama tidak didukung"*, tolak ekstensi lain (`.pdf`/`.txt`), tolak file `> MAX_IMPORT_FILE_BYTES`.
    - `parseCsvText`: hapus UTF-8 BOM `\uFEFF`, auto-detect delimiter `,` vs `;`, tangani quoted multiline field & escaped quotes `""`, baris kosong akhir tidak rusak.
    - `sanitizeSpreadsheetFormulaForExport`: escape prefix `'` pada awalan `=`, `+`, `-`, `@`, `\t`, `\r`, maupun `" =cmd"`, biarkan teks normal `"Ahmad"` utuh.
    - `parseSpreadsheetFile`: memanggil `readSheetNames` & `readXlsxFile` untuk `.xlsx` (mendukung `options.sheetName`), dan `file.text()` → `parseCsvText` untuk `.csv`.
    - `writeSpreadsheetFile`: memanggil `write-excel-file/browser` dengan `fileName` dan sheet structure yang sesuai.
    - `exportFailedRowsCsv`: membuat Blob berawalan UTF-8 BOM `\uFEFF` dengan escaping RFC 4180 dan formula neutralization.
  - Perbarui 5 file test eksisting agar mengharapkan fungsi async (`Promise<boolean>`) dan mock `write-excel-file/browser` (mengganti semua mock `xlsx`):
    - `lib/utils/__tests__/pendaftar-export.test.ts` (termasuk assertion sanitasi formula injection pada nama/alamat).
    - `lib/utils/__tests__/calendar-export.test.ts` (async `exportAcademicYearToExcel`, return `false` saat 0 event, sheet name `<= 31` char).
    - `components/admin/__tests__/PendaftarTable.test.tsx` (klik export memicu `write-excel-file/browser` async).
    - `components/kalender/__tests__/AcademicYearDownloadDialog.test.tsx` & `components/kalender/__tests__/KalenderPrintView.test.tsx` (mock resolved `true`).

- [ ] **Step 3: Run tests to verify failure**
  - Run: `npx vitest run lib/import/__tests__/spreadsheet.test.ts lib/utils/__tests__/pendaftar-export.test.ts lib/utils/__tests__/calendar-export.test.ts components/admin/__tests__/PendaftarTable.test.tsx components/kalender/__tests__/AcademicYearDownloadDialog.test.tsx components/kalender/__tests__/KalenderPrintView.test.tsx`
  - Expected: FAIL.

- [ ] **Step 4: Implement `lib/import/spreadsheet.ts` & migrate 2 exporters + 3 UI callers**
  - Tulis `lib/import/spreadsheet.ts` (tanpa import `xlsx`, tanpa `any`).
  - Perbarui `lib/utils/pendaftar-export.ts` (`exportToExcelEmisDapodik` async memakai `writeSpreadsheetFile` + `sanitizeSpreadsheetFormulaForExport` pada sel string bebas).
  - Perbarui `lib/utils/calendar-export.ts` (`exportAcademicYearToExcel` async memakai `writeSpreadsheetFile`; `sanitizeExcelCell` mendelegasikan ke atau selaras dengan `sanitizeSpreadsheetFormulaForExport`).
  - Perbarui `PendaftarTable.tsx`, `AcademicYearDownloadDialog.tsx`, dan `PrintKalenderToolbar.tsx` menjadi handler `async` dengan `await` + `try/catch` + `toast.error(...)` (plus guard `isExporting` agar tidak double-click).

- [ ] **Step 5: Run tests & confirm zero `xlsx` references**
  - Run: `npx vitest run lib/import/__tests__/spreadsheet.test.ts lib/utils/__tests__/pendaftar-export.test.ts lib/utils/__tests__/calendar-export.test.ts components/admin/__tests__/PendaftarTable.test.tsx components/kalender/__tests__/AcademicYearDownloadDialog.test.tsx components/kalender/__tests__/KalenderPrintView.test.tsx`
  - Expected: PASS.
  - Run: `Select-String -Path (Get-ChildItem -Path app,components,lib -Recurse -Include *.ts,*.tsx) -Pattern "from ['\"]xlsx['\"]|xlsx"` (pastikan tidak ada import `xlsx` tersisa; ekstensi `.xlsx` pada string nama file/label UI tentu tetap boleh).

- [ ] **Step 6: Commit**
  - Run: `git add package.json package-lock.json lib/import/spreadsheet.ts lib/import/__tests__/spreadsheet.test.ts lib/utils/pendaftar-export.ts lib/utils/calendar-export.ts lib/utils/__tests__/pendaftar-export.test.ts lib/utils/__tests__/calendar-export.test.ts components/admin/PendaftarTable.tsx components/admin/__tests__/PendaftarTable.test.tsx components/kalender/AcademicYearDownloadDialog.tsx components/kalender/PrintKalenderToolbar.tsx components/kalender/__tests__/AcademicYearDownloadDialog.test.tsx components/kalender/__tests__/KalenderPrintView.test.tsx && git commit -m "refactor(spreadsheet): replace xlsx with read-excel-file and write-excel-file"`

---

### Task 3: Core Reusable Bulk Import Engine (`types`, `sanitizers`, `header-detection`, `template`)

**Files:**
- Create: `lib/import/types.ts`
- Create: `lib/import/sanitizers.ts`, `lib/import/__tests__/sanitizers.test.ts`
- Create: `lib/import/header-detection.ts`, `lib/import/__tests__/header-detection.test.ts`
- Create: `lib/import/template.ts`, `lib/import/__tests__/template.test.ts`

**Interfaces:**
- Consumes: `StatusSiswa` from `@/lib/validations/siswa`; `RawSpreadsheetCell`, `SpreadsheetSheetData`, `writeSpreadsheetFile` from `@/lib/import/spreadsheet`
- Produces:
  - `lib/import/types.ts`: `ImportFieldDefinition`, `ImportRowStatus` (`'valid' | 'duplicate' | 'error'`), `DuplicateStrategy` (`'skip' | 'update'`), `DryRunRowResult<T>`, `DryRunResponse<T, TMeta>`, `BatchCommitRowFailure`, `BatchCommitChunkResult`, `ImportModuleConfig<TFieldKey extends string = string>`
  - `lib/import/sanitizers.ts`:
    - `sanitizeImportText(value: unknown, options?: { allowLeadingPlusMinus?: boolean; emptyPlaceholders?: boolean }): string`
    - `normalizeNumericId(value: unknown, options?: { expectedLength?: number; label?: string; allowAlphanumeric?: boolean; maxLength?: number }): { ok: true; value: string | null } | { ok: false; error: string }`
    - `normalizePhoneNumber(value: unknown): { ok: true; value: string | null } | { ok: false; error: string }`
    - `normalizeDateToIso(value: unknown): { ok: true; value: string | null } | { ok: false; error: string }`
    - `normalizeGender(value: unknown): { ok: true; value: 'L' | 'P' | null } | { ok: false; error: string }`
    - `normalizeStatusSiswa(value: unknown): { ok: true; value: StatusSiswa } | { ok: false; error: string }`
  - `lib/import/header-detection.ts`:
    - `normalizeHeaderToken(value: string): string`
    - `detectHeaderRow(matrix: RawSpreadsheetCell[][], fields: ImportFieldDefinition[], maxScanRows?: number): { headerRowIndex: number; confidence: number; headers: string[] }`
    - `autoMapHeaders(headers: string[], fields: ImportFieldDefinition[]): Record<string, number | null>`
  - `lib/import/template.ts`:
    - `buildImportTemplateSheets(config: ImportModuleConfig): SpreadsheetSheetData[]`
    - `downloadImportTemplate(config: ImportModuleConfig): Promise<void>`

- [ ] **Step 1: Write failing tests**
  - `lib/import/__tests__/sanitizers.test.ts`:
    - `sanitizeImportText`: trim + collapse spasi + hapus kontrol ASCII; `"-"` / `"--"` / `"---"` → `""` (kecuali `emptyPlaceholders: false`); strip awalan `=`, `@` (dan `+`/`-` jika `!allowLeadingPlusMinus`); **tidak** menambah prefix `'` literal.
    - `normalizeNumericId`: `'0012345678` (strip petik tunggal depan) → `'0012345678'`; `"-"`/`"--"` → `null`; notasi ilmiah `'3.57E+15'` atau angka `> MAX_SAFE_INTEGER` → `{ ok: false }`; `nisn` 9 digit dengan `expectedLength: 10` → `{ ok: false }` (tanpa zero-padding); `nik` 16 digit valid vs 15 digit gagal; `nis_lokal` dengan `allowAlphanumeric: true` menerima `'2026-A01'`, tolak `> 40` char.
    - `normalizePhoneNumber`: `'0812-3456-7890'` → `'081234567890'`, `'+62 812 3456'` → `'+628123456'`, `"-"` → `null`, notasi ilmiah ditolak.
    - `normalizeDateToIso`: objek `Date`, serial Excel (mis. `43112` → `'2018-01-12'`), `'2018-01-12'`, `'12/01/2018'`, `'12-01-2018'`, `'12.01.2018'`, `'12 Januari 2018'`, `'12 Jan 2018'`; tolak `'31/02/2018'` & `'2018-13-01'`.
    - `normalizeGender`: seluruh sinonim `'L'` & `'P'`, `"-"` → `null`, `'X'` → error.
    - `normalizeStatusSiswa`: kosong/`"-"` → `'aktif'`; seluruh sinonim (`pindah`/`mutasi keluar` → `'mutasi'`, `alumni`/`tamat` → `'lulus'`, `keluar`/`do`/`drop out`/`mengundurkan diri`/`meninggal`/`wafat`/`tidak aktif` → `'nonaktif'`, `terdaftar`/`active` → `'aktif'`); `'Tidak Jelas'` → error.
  - `lib/import/__tests__/header-detection.test.ts`:
    - Matriks dengan 3 baris kop/kosong di atas header EMIS → `detectHeaderRow` memilih indeks `3` dengan `confidence > 0`.
    - `autoMapHeaders`: prioritas exact label → exact alias → substring aman (panjang token `>= 3`); **tidak ada** 2 field target yang memetakan ke indeks kolom sumber yang sama.
  - `lib/import/__tests__/template.test.ts`:
    - `buildImportTemplateSheets` menghasilkan 2 sheet (`Template Data` dengan header bold + 2 baris contoh, dan `Panduan Pengisian` berisi tabel kolom + `guideNotes`); `downloadImportTemplate` memanggil `writeSpreadsheetFile` dengan nama file template.

- [ ] **Step 2: Run tests to verify failure**
  - Run: `npx vitest run lib/import/__tests__/sanitizers.test.ts lib/import/__tests__/header-detection.test.ts lib/import/__tests__/template.test.ts`
  - Expected: FAIL.

- [ ] **Step 3: Implement `types.ts`, `sanitizers.ts`, `header-detection.ts`, and `template.ts`**
  - Implementasi tepat sesuai §5.1 spec tanpa `any`.

- [ ] **Step 4: Run tests to verify pass**
  - Run: `npx vitest run lib/import/__tests__/sanitizers.test.ts lib/import/__tests__/header-detection.test.ts lib/import/__tests__/template.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - Run: `git add lib/import/types.ts lib/import/sanitizers.ts lib/import/header-detection.ts lib/import/template.ts lib/import/__tests__/sanitizers.test.ts lib/import/__tests__/header-detection.test.ts lib/import/__tests__/template.test.ts && git commit -m "feat(import): add reusable bulk import core engine, sanitizers, header detector, and template generator"`

---

### Task 4: Adapter Import Siswa EMIS (`lib/import/adapters/siswa-emis.ts`)

**Files:**
- Create: `lib/import/adapters/siswa-emis.ts`
- Create: `lib/import/adapters/__tests__/siswa-emis.test.ts`

**Interfaces:**
- Consumes: `StatusSiswa` (`@/lib/validations/siswa`); `ImportModuleConfig`, `DryRunRowResult` (`@/lib/import/types`); seluruh sanitizer (`@/lib/import/sanitizers`)
- Produces:
  - `export type SiswaEmisFieldKey = 'nama_lengkap' | 'nisn' | 'nik' | 'nis_lokal' | 'jenis_kelamin' | 'tempat_lahir' | 'tanggal_lahir' | 'rombel' | 'nama_ayah' | 'nama_ibu' | 'nomor_telepon_ortu' | 'alamat' | 'status_siswa' | 'tahun_masuk'`
  - `export interface SiswaEmisNormalizedRow { nama_lengkap: string; nisn: string | null; nik: string | null; nis_lokal: string | null; jenis_kelamin: 'L' | 'P' | null; tempat_lahir: string | null; tanggal_lahir: string | null; rombel_raw: string | null; rombel_id: string | null; rombel_nama: string | null; nama_ayah: string | null; nama_ibu: string | null; nomor_telepon_ortu: string | null; alamat: string | null; status_siswa: StatusSiswa; tahun_masuk: number | null }`
  - `export interface ActiveRombelMatchCandidate { id: string; nama: string; tingkat: number; tahun_ajaran: string }`
  - `export interface UnresolvedRombelSummary { rawName: string; normalizedKey: string; rowCount: number; inferredTingkat: number }`
  - `export type RombelResolutionChoice = { mode: 'map'; rombelId: string } | { mode: 'create'; nama: string; tingkat: number } | { mode: 'empty' }`
  - `export interface SiswaImportDryRunMeta { tahunAjaran: string; activeRombels: ActiveRombelMatchCandidate[]; unresolvedRombels: UnresolvedRombelSummary[] }`
  - `export const SISWA_EMIS_IMPORT_CONFIG: ImportModuleConfig<SiswaEmisFieldKey>` (14 field + kamus alias EMIS 4.0 Kemenag §6.1 spec + `guideNotes` peringatan format Text untuk NISN/NIK/NIS Lokal/No. HP)
  - `export function normalizeRombelMatchKey(raw: string): string`
  - `export function inferTingkatFromRombelName(raw: string): number`
  - `export function matchRombelByName(rawRombel: string | null | undefined, activeRombels: ActiveRombelMatchCandidate[]): ActiveRombelMatchCandidate | null`
  - `export function normalizeAndValidateSiswaRow(rawRecord: Record<string, unknown>, rowNumber: number): { data: SiswaEmisNormalizedRow; errors: string[]; warnings: string[]; rawSnapshot: Record<string, string> }`
  - `export function applyInFileDeduplication(rows: DryRunRowResult<SiswaEmisNormalizedRow>[]): DryRunRowResult<SiswaEmisNormalizedRow>[]`

- [ ] **Step 1: Write failing tests in `lib/import/adapters/__tests__/siswa-emis.test.ts`**
  - `SISWA_EMIS_IMPORT_CONFIG.fields` berisi tepat 14 field (hanya `nama_lengkap` `required: true`), seluruh alias sesuai §6.1 spec.
  - `normalizeRombelMatchKey`: `'Kelas 1A'`, `'1A'`, `'1-A'`, `'kls 1 a'` → `'1a'`.
  - `inferTingkatFromRombelName`: `'Kelas 3C'` → `3`, `'6-B'` → `6`, `'Tahfidz'` → `0`, `'Kelas 7A'` → `0`.
  - `matchRombelByName`: cocok ke rombel aktif tanpa terpengaruh spasi/strip/prefiks `Kelas`.
  - `normalizeAndValidateSiswaRow`: validasi nama wajib, `nisn` 10 digit / tolak 9 digit & notasi ilmiah, `nik` 16 digit / tolak 15 digit, `"-"` pada ayah/ibu/alamat → `null`, `status_siswa` `'Mutasi Keluar'` → `'mutasi'`, status tak dikenal → `errors` terisi, `tahun_masuk` di luar 1990–2100 → error.
  - `applyInFileDeduplication`:
    - Duplikat `nisn` di dalam file → baris ke-2 berstatus `'error'`.
    - Duplikat `nik` + **nama sama** → baris ke-2 `'error'`.
    - Duplikat `nik` + **nama beda** (saudara kandung) → baris ke-2 tetap `'valid'` dengan `warnings` terisi.
    - Fallback nama + `tanggal_lahir` sama (saat `nisn` & `nik` kosong) → baris ke-2 `'error'`.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npx vitest run lib/import/adapters/__tests__/siswa-emis.test.ts`
  - Expected: FAIL.

- [ ] **Step 3: Implement `lib/import/adapters/siswa-emis.ts`**
  - Tulis adapter sesuai interface & aturan §6.1–§6.3 spec.

- [ ] **Step 4: Run test to verify pass**
  - Run: `npx vitest run lib/import/adapters/__tests__/siswa-emis.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - Run: `git add lib/import/adapters/siswa-emis.ts lib/import/adapters/__tests__/siswa-emis.test.ts && git commit -m "feat(import): add EMIS student import adapter with rombel matching and in-file dedup"`

---

### Task 5: Server Actions Import Siswa EMIS (`app/admin/siswa/import-actions.ts`) & Security Guard

**Files:**
- Create: `app/admin/siswa/import-actions.ts`
- Create: `app/admin/siswa/__tests__/import-actions.test.ts`
- Modify: `__tests__/security/admin-actions-guard.test.ts`

**Interfaces:**
- Consumes: `SISWA_IMPORT_ALLOWED_ROLES` (`@/lib/validations/siswa`), `rombelFormSchema` (`@/lib/validations/rombel`), semua helper `@/lib/import/adapters/siswa-emis`, `requireAdminSession` (`@/lib/auth/guard`), `createAdminClient` (`@/lib/supabase/admin`), `recordAuditLog` (`@/lib/auth/guards`)
- Produces:
  - `export async function dryRunImportSiswaAction(input: { tahunAjaran: string; rows: Array<{ rowNumber: number; raw: Record<string, unknown> }> }): Promise<{ success: boolean; message?: string; result?: DryRunResponse<SiswaEmisNormalizedRow, SiswaImportDryRunMeta> }>`
  - `export async function prepareImportRombelsAction(input: { tahunAjaran: string; rombelsToCreate: Array<{ rawName: string; nama: string; tingkat: number }> }): Promise<{ success: boolean; message?: string; resolvedMap?: Record<string, { id: string; nama: string }> }>`
  - `export async function commitImportSiswaBatchAction(input: { tahunAjaran: string; duplicateStrategy: DuplicateStrategy; importSessionId: string; chunkIndex: number; totalChunks: number; rows: Array<{ rowNumber: number; raw: Record<string, unknown> }>; rombelMapping?: Record<string, { rombelId: string | null; rombelNama: string | null }> }): Promise<{ success: boolean; message?: string; result?: BatchCommitChunkResult }>`

- [ ] **Step 1: Write failing tests**
  - Create `app/admin/siswa/__tests__/import-actions.test.ts`:
    - `dryRunImportSiswaAction`: tolak `rows.length > 2000`, tolak `tahunAjaran` invalid, jalankan in-file dedup + DB dedup (prioritas `nisn` → `nik` tunggal → `nik` ambigu dipersempit nama/DOB → tetap ambigu jadi `'valid'` + `warning` → fallback nama+DOB → nama sama tanpa DOB jadi `'valid'` + `warning`), serta kumpulkan `unresolvedRombels` hanya terhadap rombel aktif pada `tahunAjaran`.
    - `prepareImportRombelsAction`: validasi `rombelFormSchema`, idempotent jika rombel aktif dengan `(LOWER(BTRIM(nama)), BTRIM(tahun_ajaran))` sudah ada, return error jelas jika sudah ada namun `is_active = false`, catat `recordAuditLog` untuk rombel baru, panggil `revalidatePath('/admin/siswa')`.
    - `commitImportSiswaBatchAction`: tolak `rows.length > 100`, re-validasi & re-check duplikat di server; mode `'skip'` menghitung duplikat ke `skipped`; mode `'update'` **hanya** mengirim kolom non-empty dari file ke `.update(...)` dan **tidak pernah** menyertakan `profile_orang_tua_id` / `pendaftar_asli_id` / kolom `null` untuk menimpa nilai lama; isolasi error DB `23505` ke `failedRows` tanpa menggagalkan baris valid lain dalam chunk; panggil `recordAuditLog` (`table_name: 'siswa'`, `action: 'CUSTOM'`); panggil `revalidatePath('/admin/siswa')` & `revalidatePath('/admin')` saat `chunkIndex === totalChunks`.
  - Modify `__tests__/security/admin-actions-guard.test.ts`: pastikan ketiga import action menolak seluruh role di luar `SISWA_IMPORT_ALLOWED_ROLES` (`guru_mapel`, `wali_kelas`, `bendahara`, `kepala_madrasah`, `orang_tua`) dan sesi unauthenticated, serta memanggil `requireAdminSession(SISWA_IMPORT_ALLOWED_ROLES)`.

- [ ] **Step 2: Run tests to verify failure**
  - Run: `npx vitest run app/admin/siswa/__tests__/import-actions.test.ts __tests__/security/admin-actions-guard.test.ts`
  - Expected: FAIL.

- [ ] **Step 3: Implement `app/admin/siswa/import-actions.ts`**
  - Pastikan `requireAdminSession(SISWA_IMPORT_ALLOWED_ROLES)` selalu dipanggil **sebelum** `createAdminClient()`. Gunakan helper bersama untuk fetch kandidat DB duplikat (`nisn`, `nik`, nama+DOB) dan pencocokan 1 baris agar dry-run & commit berbagi satu logika yang konsisten.

- [ ] **Step 4: Run tests to verify pass**
  - Run: `npx vitest run app/admin/siswa/__tests__/import-actions.test.ts __tests__/security/admin-actions-guard.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - Run: `git add app/admin/siswa/import-actions.ts app/admin/siswa/__tests__/import-actions.test.ts __tests__/security/admin-actions-guard.test.ts && git commit -m "feat(siswa): add RBAC-guarded dry-run, rombel prep, and chunked import server actions"`

---

### Task 6: Komponen UI Wizard Import Generik (`components/admin/import/*`)

**Files:**
- Create: `components/admin/import/BulkImportWizard.tsx`
- Create: `components/admin/import/ImportUploadStep.tsx`
- Create: `components/admin/import/ImportColumnMapperStep.tsx`
- Create: `components/admin/import/ImportPreviewStep.tsx`
- Create: `components/admin/import/ImportCommitStep.tsx`
- Create: `components/admin/import/__tests__/BulkImportWizard.test.tsx`

**Interfaces:**
- Consumes: `lib/import/types.ts`, `lib/import/spreadsheet.ts`, `lib/import/header-detection.ts`, `lib/import/template.ts`
- Produces:
  - `export interface BulkImportWizardProps<TRow, TMeta = Record<string, unknown>>`:
    - `config: ImportModuleConfig`
    - `renderUploadContext?: () => React.ReactNode`
    - `renderPreviewMeta?: (meta: TMeta, ctx: { disabled: boolean; onRevalidate: () => Promise<void> }) => React.ReactNode`
    - `canProceedUpload?: boolean`
    - `canStartCommit?: (dryRun: DryRunResponse<TRow, TMeta>) => boolean`
    - `onDryRun: (rows: Array<{ rowNumber: number; raw: Record<string, unknown> }>) => Promise<{ success: boolean; message?: string; result?: DryRunResponse<TRow, TMeta> }>`
    - `onBeforeCommit?: (dryRun: DryRunResponse<TRow, TMeta>) => Promise<{ success: boolean; message?: string }>`
    - `onCommitChunk: (payload: { duplicateStrategy: DuplicateStrategy; importSessionId: string; chunkIndex: number; totalChunks: number; rows: Array<{ rowNumber: number; raw: Record<string, unknown> }> }) => Promise<{ success: boolean; message?: string; result?: BatchCommitChunkResult }>`
    - `renderPreviewRowCells: (row: DryRunRowResult<TRow>) => React.ReactNode`
    - `previewColumns: string[]`
    - `onComplete?: () => void`
  - `export default function BulkImportWizard<TRow, TMeta = Record<string, unknown>>(props: BulkImportWizardProps<TRow, TMeta>)`

- [ ] **Step 1: Write failing component test in `components/admin/import/__tests__/BulkImportWizard.test.tsx`**
  - Alur 4 langkah lengkap (mock `parseSpreadsheetFile`, `downloadImportTemplate`, `exportFailedRowsCsv`):
    - Langkah 1: klik **"Unduh Template (.xlsx)"** memanggil `downloadImportTemplate`; sheet selector muncul jika `sheetNames.length > 1`.
    - Langkah 2: auto-map header terdeteksi; tombol Lanjut **disabled** bila field `required` belum dipetakan; override baris header memperbarui daftar header & preview 5 baris.
    - Langkah 3: metrik Total/Valid/Duplikat/Error tampil, horizontal pill tabs (`shrink-0 whitespace-nowrap min-w-max px-4`) memfilter baris, default strategi duplikat adalah `'skip'` dan bisa diubah ke `'update'`.
    - Langkah 4: chunking default `50` baris/chunk (uji 65 baris mengirim 2 chunk: 50 + 15), progress bar tampil, ringkasan Masuk/Diperbarui/Dilewati/Gagal akurat, tombol **"Unduh Laporan Baris Gagal (.csv)"** muncul bila `failedRows.length > 0` dan memanggil `exportFailedRowsCsv`.

- [ ] **Step 2: Run test to verify failure**
  - Run: `npx vitest run components/admin/import/__tests__/BulkImportWizard.test.tsx`
  - Expected: FAIL.

- [ ] **Step 3: Implement 5 wizard components**
  - Gunakan komponen Shadcn/UI eksisting (`Button`, `Card`, `Badge`, `Select`, `Tabs`, `Input`, `Label`, dll.), semantic color tokens light/dark, input/select `h-10 text-sm sm:h-9 sm:text-xs`, horizontal pill tabs `shrink-0 whitespace-nowrap min-w-max px-4`, dan pagination 50 baris/halaman pada `ImportPreviewStep`.

- [ ] **Step 4: Run test to verify pass**
  - Run: `npx vitest run components/admin/import/__tests__/BulkImportWizard.test.tsx`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - Run: `git add components/admin/import/BulkImportWizard.tsx components/admin/import/ImportUploadStep.tsx components/admin/import/ImportColumnMapperStep.tsx components/admin/import/ImportPreviewStep.tsx components/admin/import/ImportCommitStep.tsx components/admin/import/__tests__/BulkImportWizard.test.tsx && git commit -m "feat(import): add reusable 4-step BulkImportWizard UI components"`

---

### Task 7: Pembaruan Server Actions & Page Data `/admin/siswa`

**Files:**
- Modify: `app/admin/siswa/actions.ts`
- Modify: `app/admin/siswa/page.tsx`
- Modify: `app/admin/siswa/__tests__/actions.test.ts`
- Modify: `app/admin/siswa/__tests__/page.test.tsx`
- Modify: `__tests__/security/admin-actions-guard.test.ts`

**Interfaces:**
- Consumes: `siswaFormSchema`, `parseSiswaFormData`, `SISWA_IMPORT_ALLOWED_ROLES`, `StatusSiswa` (`@/lib/validations/siswa`); `normalizeGender` (`@/lib/import/sanitizers`); `recordAuditLog` (`@/lib/auth/guards`)
- Produces:
  - Extended `createSiswaAction(formData)` (backward-compatible untuk payload 3 field lama, menerima 11 kolom EMIS opsional, petakan error `23505` ke `"NISN sudah terdaftar pada siswa lain."`)
  - New `updateSiswaAction(siswaId: string, formData: FormData): Promise<{ success: boolean; message?: string }>` (`requireAdminSession(SISWA_IMPORT_ALLOWED_ROLES)`, sinkronkan `rombel_id` & `kelompok`, catat `recordAuditLog`, panggil `revalidateRombelRoutes()`)
  - Extended `importSiswaFromPendaftarAction(formData)` (salin `nomor_induk` → `nik` jika tepat 16 digit atau `nis_lokal` jika non-16 digit, `jenis_kelamin` ternormalisasi `'L'|'P'|null`, `tempat_lahir`, `nama_ayah_kandung` → `nama_ayah`, `nama_ibu_kandung` → `nama_ibu`, `nomor_telepon` → `nomor_telepon_ortu`, `alamat_lengkap` → `alamat`, `status_siswa: 'aktif'`)
  - Extended `app/admin/siswa/page.tsx` select query memuat 11 kolom EMIS baru.

- [ ] **Step 1: Write failing tests**
  - Tambah test di `app/admin/siswa/__tests__/actions.test.ts`:
    - `createSiswaAction` dengan field EMIS lengkap menyimpan seluruh kolom, dengan 3 field legacy tetap lulus, dan error `23505` mengembalikan `"NISN sudah terdaftar pada siswa lain."`.
    - `updateSiswaAction` memanggil `requireAdminSession(SISWA_IMPORT_ALLOWED_ROLES)`, menyinkronkan `kelompok` dari rombel aktif saat `rombel_id` berubah, mencatat `recordAuditLog` (`action: 'UPDATE'`), menolak rombel arsip, dan merevalidasi `/admin/siswa` & `/admin`.
    - `importSiswaFromPendaftarAction`: menyalin field EMIS dari `pendaftar` (`nomor_induk` 16 digit ke `nik`, non-16 digit ke `nis_lokal`, `jenis_kelamin` `'Laki-laki'` → `'L'`, dll.).
  - Tambah guard check `updateSiswaAction` di `__tests__/security/admin-actions-guard.test.ts`.
  - Cek/tambahkan assertion pada `app/admin/siswa/__tests__/page.test.tsx` untuk memastikan prop siswa memuat field EMIS (tanpa mematahkan test eksisting).

- [ ] **Step 2: Run tests to verify failure**
  - Run: `npx vitest run app/admin/siswa/__tests__/actions.test.ts app/admin/siswa/__tests__/page.test.tsx __tests__/security/admin-actions-guard.test.ts`
  - Expected: FAIL.

- [ ] **Step 3: Update `app/admin/siswa/actions.ts` and `app/admin/siswa/page.tsx`**
  - Implementasi tepat sesuai §7.2–§7.3 spec. Jangan ubah perilaku `createRombelAction`, `updateRombelAction`, `toggleArchiveRombelAction`, `deleteRombelAction`, atau parent-linking actions.

- [ ] **Step 4: Run tests to verify pass**
  - Run: `npx vitest run app/admin/siswa/__tests__/actions.test.ts app/admin/siswa/__tests__/page.test.tsx __tests__/security/admin-actions-guard.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - Run: `git add app/admin/siswa/actions.ts app/admin/siswa/page.tsx app/admin/siswa/__tests__/actions.test.ts app/admin/siswa/__tests__/page.test.tsx __tests__/security/admin-actions-guard.test.ts && git commit -m "feat(siswa): extend CRUD and PPDB import actions with EMIS fields and updateSiswaAction"`

---

### Task 8: Pembaruan UI `/admin/siswa` (`SiswaFormDialog`, `SiswaEmisImportPanel`, `KelolaSiswaClient`, `SiswaTable`, `SiswaMobileCard`)

**Files:**
- Create: `components/admin/siswa/SiswaFormDialog.tsx`, `components/admin/siswa/__tests__/SiswaFormDialog.test.tsx`
- Create: `components/admin/siswa/SiswaEmisImportPanel.tsx`, `components/admin/siswa/__tests__/SiswaEmisImportPanel.test.tsx`
- Modify: `components/admin/siswa/KelolaSiswaClient.tsx`
- Modify: `components/admin/siswa/SiswaTable.tsx`, `app/admin/siswa/__tests__/SiswaTable.test.tsx`
- Modify: `components/admin/siswa/SiswaMobileCard.tsx`, `components/admin/siswa/__tests__/SiswaMobileCard.test.tsx`

**Interfaces:**
- Consumes: `BulkImportWizard` (Task 6); `SISWA_EMIS_IMPORT_CONFIG`, types rombel resolution (Task 4); 3 import Server Actions (Task 5); `createSiswaAction`, `updateSiswaAction` (Task 7); `StatusSiswa`, `STATUS_SISWA_VALUES` (Task 1)
- Produces:
  - `SiswaFormDialog` (`mode: 'create' | 'edit'`, `open`, `onOpenChange`, `rombels`, `initialSiswa?`, `onSuccess?`)
  - `SiswaEmisImportPanel` (`rombels`, `onComplete?`)
  - Perluasan `SiswaItem` dengan 11 kolom EMIS opsional (`nisn?`, `nik?`, `nis_lokal?`, `jenis_kelamin?`, `tempat_lahir?`, `nama_ayah?`, `nama_ibu?`, `nomor_telepon_ortu?`, `alamat?`, `status_siswa?`, `tahun_masuk?`)
  - `KelolaSiswaClient`: controlled tab state, tab ke-4 `"Import Excel / EMIS"` (`shrink-0 whitespace-nowrap min-w-max px-4`), tombol shortcut **"Import EMIS"** di header toolbar, ganti dialog tambah inline dengan `SiswaFormDialog` mode `'create'`.
  - `SiswaTable` & `SiswaMobileCard`: tampilkan NISN, L/P, dan badge `status_siswa`, filter **Status Siswa** (`ALL | aktif | lulus | mutasi | nonaktif`), perluas search (`nama_lengkap`, `nisn`, `nik`, `nis_lokal`, `nama_ayah`, `nama_ibu`, parent nama/email), dan tombol **"Edit Biodata"** membuka `SiswaFormDialog` mode `'edit'`.

- [ ] **Step 1: Write failing tests**
  - `components/admin/siswa/__tests__/SiswaFormDialog.test.tsx`: submit mode `'create'` memanggil `createSiswaAction`, submit mode `'edit'` memanggil `updateSiswaAction(id, formData)` dengan nilai EMIS pre-filled.
  - `components/admin/siswa/__tests__/SiswaEmisImportPanel.test.tsx`: render pemilih Tahun Ajaran, panel resolusi `unresolvedRombels` (`map`/`create`/`empty`), memanggil `prepareImportRombelsAction` sebelum `commitImportSiswaBatchAction` saat ada rombel bertipe `'create'`.
  - Perbarui `app/admin/siswa/__tests__/SiswaTable.test.tsx` & `components/admin/siswa/__tests__/SiswaMobileCard.test.tsx`: tampilkan NISN, L/P, badge status siswa, filter status (`aktif`/`lulus`/`mutasi`/`nonaktif`), pencarian berdasarkan `nisn`/`nik`/`nama_ayah`, dan tombol Edit Biodata membuka `SiswaFormDialog` mode `'edit'`.

- [ ] **Step 2: Run tests to verify failure**
  - Run: `npx vitest run components/admin/siswa/__tests__/SiswaFormDialog.test.tsx components/admin/siswa/__tests__/SiswaEmisImportPanel.test.tsx app/admin/siswa/__tests__/SiswaTable.test.tsx components/admin/siswa/__tests__/SiswaMobileCard.test.tsx app/admin/siswa/__tests__/page.test.tsx`
  - Expected: FAIL.

- [ ] **Step 3: Implement `SiswaFormDialog`, `SiswaEmisImportPanel`, and update `KelolaSiswaClient`, `SiswaTable`, `SiswaMobileCard`**
  - Patuhi standar `GEMINI.md`: touch target `h-10 text-sm sm:h-9 sm:text-xs`, horizontal pill tabs `shrink-0 whitespace-nowrap min-w-max px-4`, nol ikon pada baris key-value record sheet, semantic light/dark classes.

- [ ] **Step 4: Run tests to verify pass**
  - Run: `npx vitest run components/admin/siswa/__tests__/SiswaFormDialog.test.tsx components/admin/siswa/__tests__/SiswaEmisImportPanel.test.tsx app/admin/siswa/__tests__/SiswaTable.test.tsx components/admin/siswa/__tests__/SiswaMobileCard.test.tsx app/admin/siswa/__tests__/page.test.tsx`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - Run: `git add components/admin/siswa/SiswaFormDialog.tsx components/admin/siswa/SiswaEmisImportPanel.tsx components/admin/siswa/KelolaSiswaClient.tsx components/admin/siswa/SiswaTable.tsx components/admin/siswa/SiswaMobileCard.tsx components/admin/siswa/__tests__/SiswaFormDialog.test.tsx components/admin/siswa/__tests__/SiswaEmisImportPanel.test.tsx app/admin/siswa/__tests__/SiswaTable.test.tsx components/admin/siswa/__tests__/SiswaMobileCard.test.tsx && git commit -m "feat(siswa): add EMIS import tab, SiswaFormDialog, status filter, and extended table/card views"`

---

## Final Verification Gate

Setelah Task 1–8 selesai:

- [ ] Pastikan zero import/dependency `xlsx` tersisa:
  - Cek `package.json` tidak memuat `"xlsx"`.
  - Run: `Select-String -Path (Get-ChildItem -Path app,components,lib -Recurse -Include *.ts,*.tsx) -Pattern "from ['\"]xlsx['\"]|vi\.mock\(['\"]xlsx['\"]"` → hasil kosong.
- [ ] Run: `npx tsc --noEmit --incremental false` → exit `0` (0 errors).
- [ ] Run: `npm run lint` → exit `0` (0 errors).
- [ ] Run: `npm test` → seluruh test suite lulus 100%.
- [ ] Run: `npm run build` → build produksi Next.js 15 sukses tanpa error Turbopack/Webpack/Node polyfill.
- [ ] Pastikan `git status` bersih dari file sampah dan file untracked lama tidak ikut ter-commit.
