# Fase 2B-1 — Master Kategori Dinamis (Fondasi, Galeri, Ruang Perspektif, Prestasi) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Membangun fondasi Master Kategori Dinamis terpadu (`public.master_kategori`), komponen combobox + dialog manajemen kategori reusable (`DynamicCategoryCombobox` & `ManageKategoriDialog`), serta mengintegrasikannya ke modul **Galeri**, **Ruang Perspektif**, dan **Prestasi** pada branch `feat/fase-2b-1-master-kategori-fondasi` (PR 2B-1 sebelum Kalender & Berita di PR 2B-2).

**Architecture:** Satu tabel PostgreSQL `public.master_kategori` berdiskriminator `modul` dilengkapi trigger atomik `AFTER UPDATE OF nama, warna` untuk menyinkronkan rename ke tabel anak dan trigger `BEFORE DELETE` (`ERRCODE = '23503'`) untuk mencegah penghapusan kategori yang masih dipakai, plus kolom `kategori TEXT` nullable pada `berita` dan `prestasi`. Lapisan aplikasi memusatkan konstanta token WCAG AA (`lib/constants/kategori.ts`), validasi Zod (`lib/validations/kategori.ts`), utilitas murni (`lib/utils/kategori.ts`), service query (`lib/services/kategori.ts`), Server Actions ber-RBAC (`app/admin/actions/kategori.ts`), dan UI reusable (`components/admin/shared/`) yang dipakai di Galeri, Ruang Perspektif, dan Prestasi tanpa menambah dependency npm baru.

**Tech Stack:** Next.js 15 App Router, TypeScript (strict), Tailwind CSS, Shadcn/UI, Zod, Supabase (PostgreSQL + RLS + Triggers), Vitest + React Testing Library

**Spec:** [2026-12-04-fase-2b-master-kategori-dinamis-design.md](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/docs/superpowers/specs/2026-12-04-fase-2b-master-kategori-dinamis-design.md)

## Global Constraints

- **Target Branch:** Bekerja eksklusif di branch `feat/fase-2b-1-master-kategori-fondasi` (dibuat dari `development`).
- **TDD First:** Tulis failing test Vitest dan verifikasi gagal sebelum menulis kode produksi pada setiap task.
- **Strict TypeScript:** Nol `any` pada kode produksi maupun interface baru; validasi seluruh input mutasi menggunakan Zod.
- **Keamanan & RBAC:** Seluruh Server Action mutasi pada `master_kategori`, `galeri`, `opini_perspektif`, dan `prestasi` wajib memanggil `requireAdminSession(['super_admin', 'admin', 'admin_tu'])` (`@/lib/auth/guard`) agar selaras 100% dengan RLS `public.is_admin((SELECT auth.uid()))`, dan mutasi `master_kategori` mencatat `recordAuditLog(...)` (`@/lib/auth/guards`). `listCategoriesAction` memanggil `requireAdminSession()` (read-only seluruh `ADMIN_ROLES`).
- **Nol Dependency Baru:** Tidak menginstal `cmdk`, `@radix-ui/react-popover`, atau paket eksternal lain; gunakan primitif `components/ui/` eksisting.
- **Standar UI & Mobile (`GEMINI.md`):** Input form menggunakan `h-10 text-sm sm:h-9 sm:text-xs` (atau `sm:h-8 sm:text-xs`); horizontal pill tabs menggunakan `shrink-0 whitespace-nowrap min-w-max px-3 sm:px-4`; dilarang menaruh ikon pada baris key-value record sheet; seluruh kelas warna badge ditulis literal lengkap pada `KATEGORI_COLOR_TOKENS` agar aman dari Tailwind purging dan memenuhi kontras WCAG AA light & dark.
- **Backward Compatibility:** Prop `initialCategories` / `categories` bersifat opsional (fallback ke `DEFAULT_KATEGORI_BY_MODUL`) agar fixture & test eksisting tetap kompatibel; data lama `berita`/`prestasi` (`kategori = NULL`) serta data historis `galeri` (mis. `'Bermain'`) dan record berkategori nonaktif tetap tampil aman.
- **Final Verification Gate:** Sebelum klaim selesai, jalankan `npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, dan `npm run build` dan pastikan seluruhnya lulus.

## Review Focus

1. Duplikasi nama atau slug kategori secara *case-insensitive* dan spasi tepi dalam satu modul (`"  ibadah "` vs `"Ibadah"`, atau bentrok slug `"Seni & Budaya"` vs `"Seni - Budaya"`) serta pemetaan error Postgres `23505` ke pesan Bahasa Indonesia yang ramah — dipin di Task 1, Task 2, dan Task 3.
2. Race condition atau percobaan hapus permanen kategori yang masih dipakai (`usageCount > 0` atau error Postgres `23503` dari trigger `BEFORE DELETE`) — dipin di Task 1 dan Task 3.
3. Upaya staf non-pengelola (`guru_mapel`, `wali_kelas`, `bendahara`, `kepala_madrasah`) atau `orang_tua` memanggil Server Action mutasi `master_kategori`, `galeri`, `opini_perspektif`, atau `prestasi` — dipin di Task 3, Task 5, Task 6, dan Task 7.
4. Upaya pengirim publik mengirim nilai `kategori` arbitrer atau kategori berstatus `is_active: false` ke `submitOpiniAction` — dipin di Task 6.
5. Record historis yang memakai kategori nonaktif (`is_active: false`) atau `kategori: null` (`prestasi` lama) saat dibuka di form Edit admin, filter tab, maupun tampilan publik — dipin di Task 4, Task 5, Task 6, dan Task 7.

## File Structure

| File | Responsibility | Action |
| :--- | :--- | :--- |
| `supabase/migrations/20261204120000_master_kategori_dinamis.sql` | Tabel `master_kategori`, kolom `kategori` di `berita` & `prestasi`, indexes, triggers atomik rename/delete, RLS `is_admin`, seed 5 modul + auto-import data produksi | Create |
| `supabase/migrations/__tests__/master-kategori-migration.test.ts` | Contract test klausul migrasi SQL | Create |
| `lib/constants/kategori.ts` | `KATEGORI_MODUL_LIST`, `KATEGORI_ALLOWED_ROLES`, 13 token warna WCAG AA, `MODUL_TABLE_MAP`, `DEFAULT_KATEGORI_BY_MODUL` | Create |
| `lib/utils/kategori.ts` | Tipe `MasterKategoriRecord`, `slugifyKategori`, `sortKategoriItems`, `getKategoriColorStyle`, `getKategoriBadgeClasses`, `mergeKategoriTabs` | Create |
| `lib/validations/kategori.ts` | Skema Zod CRUD & toggle aktif kategori | Create |
| `lib/utils/__tests__/kategori.test.ts`, `lib/validations/__tests__/kategori.test.ts` | Unit test utilitas & validasi Zod kategori | Create |
| `lib/services/kategori.ts` | Query SSR `getCategoriesByModul`, `getActiveCategoryNamesByModul`, `isValidActiveCategoryForModul` | Create |
| `app/admin/actions/kategori.ts` | Server Actions `listCategoriesAction`, `createCategoryAction`, `updateCategoryAction`, `toggleCategoryActiveAction`, `deleteCategoryAction` | Create |
| `lib/services/__tests__/kategori.test.ts`, `app/admin/actions/__tests__/kategori.test.ts` | Unit test service & Server Actions kategori | Create |
| `__tests__/security/admin-actions-guard.test.ts` | Verifikasi guard role `['super_admin', 'admin', 'admin_tu']` pada mutasi kategori & modul terkait | Modify |
| `components/admin/shared/DynamicCategoryCombobox.tsx` | Combobox kategori reusable (search, inline add, disabled `• Nonaktif`, `allowClear`, hidden input `name`) | Create |
| `components/admin/shared/ManageKategoriDialog.tsx` | Modal CRUD kategori per modul (toggle nonaktif, edit nama/urutan/warna, guarded delete) | Create |
| `components/admin/shared/__tests__/DynamicCategoryCombobox.test.tsx`, `ManageKategoriDialog.test.tsx` | Component test combobox & modal kelola kategori | Create |
| `app/admin/galeri/page.tsx`, `tambah/page.tsx`, `actions.ts`, `EditImageButton.tsx` | Integrasi kategori dinamis & guard RBAC di server/form Galeri | Modify |
| `components/admin/galeri/GaleriUploadForm.tsx`, `GaleriAdminHub.tsx`, `GaleriCard.tsx` | Ganti `KATEGORI_PILIHAN` & `KATEGORI_TABS` statis dengan `DynamicCategoryCombobox` & tab dinamis | Modify |
| `app/admin/galeri/__tests__/*`, `components/admin/galeri/__tests__/*` | Pembaruan & penambahan test Galeri | Modify |
| `lib/types/ruang-perspektif.ts`, `lib/validations/ruang-perspektif.ts`, `app/ruang-perspektif/actions.ts` | Tipe string dinamis & validasi server terhadap kategori aktif DB | Modify |
| `app/ruang-perspektif/kirim/page.tsx`, `OpiniSubmissionForm.tsx`, `app/ruang-perspektif/page.tsx`, `OpiniFilterTabs.tsx` | Dropdown publik dinamis & filter `?kategori=` berdampingan dengan `?peran=` | Modify |
| `app/admin/ruang-perspektif/[id]/page.tsx`, `OpiniAdminEditor.tsx`, `app/admin/ruang-perspektif/actions.ts` | Combobox dinamis di editor admin & guard `KATEGORI_ALLOWED_ROLES` | Modify |
| `app/ruang-perspektif/__tests__/*`, `app/admin/ruang-perspektif/__tests__/actions.test.ts`, `components/ruang-perspektif/__tests__/OpiniSubmissionForm.test.tsx` | Pembaruan & penambahan test Ruang Perspektif | Modify |
| `app/admin/akademik/actions.ts`, `app/admin/akademik/prestasi/**`, `components/admin/akademik/prestasi/**` | Field `kategori` opsional di form/actions/tabel/filter Prestasi Admin + guard RBAC | Modify |
| `components/tentang-kami/Achievements.tsx` | Tampilan badge & filter pill kategori publik di halaman Tentang Kami | Modify |
| `app/admin/akademik/__tests__/actions.test.ts`, `TambahPrestasiForm.test.tsx`, `PrestasiManagement.test.tsx` | Pembaruan & penambahan test Prestasi | Modify |

---

### Task 1: Database Migration `public.master_kategori`, Kolom Modul, Triggers Atomik, RLS & Seed Idempoten

**Files:**
- Create: `supabase/migrations/20261204120000_master_kategori_dinamis.sql`
- Test: `supabase/migrations/__tests__/master-kategori-migration.test.ts`

**Interfaces:**
- Produces (DB schema):
  - `public.master_kategori` (`id`, `modul`, `nama`, `slug`, `warna`, `color_token`, `urutan`, `is_active`, `created_at`, `updated_at`)
  - Unique indexes `idx_master_kategori_modul_nama_unique` `(modul, LOWER(BTRIM(nama)))` & `idx_master_kategori_modul_slug_unique` `(modul, LOWER(BTRIM(slug)))`, sort index `idx_master_kategori_modul_active_sort`
  - `public.berita.kategori TEXT` (nullable) & `public.prestasi.kategori TEXT` (nullable) + indexes pada 5 tabel modul
  - Triggers `set_master_kategori_updated_at`, `sync_modul_kategori_on_rename`, `prevent_delete_used_master_kategori` (`ERRCODE = '23503'`)
  - Policies `"Public read master_kategori"` (`USING (true)`) & `"Admin manage master_kategori"` (`public.is_admin((SELECT auth.uid()))`)

- [ ] **Step 1: Write the failing migration contract test**

Create `supabase/migrations/__tests__/master-kategori-migration.test.ts` asserting:
- Tabel `public.master_kategori` memiliki check `modul IN ('kalender', 'galeri', 'berita', 'prestasi', 'ruang_perspektif')`, 13 `color_token`, `BTRIM(nama) <> ''`, dan `BTRIM(slug) <> ''`.
- Unique indexes `idx_master_kategori_modul_nama_unique` dan `idx_master_kategori_modul_slug_unique` menggunakan `LOWER(BTRIM(...))` serta sort index `idx_master_kategori_modul_active_sort`.
- `ALTER TABLE public.berita ADD COLUMN IF NOT EXISTS kategori TEXT;` dan `ALTER TABLE public.prestasi ADD COLUMN IF NOT EXISTS kategori TEXT;` beserta 5 index `kategori`.
- Trigger functions `set_master_kategori_updated_at()`, `sync_modul_kategori_on_rename()` (`AFTER UPDATE OF nama, warna` menyinkronkan ke 5 tabel modul + `kalender_akademik.warna`), dan `prevent_delete_used_master_kategori()` (`BEFORE DELETE`, `ERRCODE = '23503'`).
- RLS enabled, `GRANT SELECT ... TO anon, authenticated`, `GRANT INSERT, UPDATE, DELETE ... TO authenticated`, policy `"Public read master_kategori"` dan `"Admin manage master_kategori"` memakai `public.is_admin((SELECT auth.uid()))`.
- Seed idempoten (`ON CONFLICT DO NOTHING`) mencakup 13 kategori kalender, 5 kategori galeri termasuk `'Berita'` (tanpa `'Bermain'` sebagai default baru), 5 kategori ruang perspektif, 5 kategori berita, 5 kategori prestasi, serta auto-import `SELECT DISTINCT BTRIM(kategori)` dari `kalender_akademik`, `galeri`, dan `opini_perspektif`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run supabase/migrations/__tests__/master-kategori-migration.test.ts`
Expected: FAIL (`ENOENT: no such file or directory ... 20261204120000_master_kategori_dinamis.sql`).

- [ ] **Step 3: Write `supabase/migrations/20261204120000_master_kategori_dinamis.sql`**

Implementasikan kontrak SQL §4 dari dokumen desain secara lengkap dan idempoten (`IF NOT EXISTS`, `DROP POLICY IF EXISTS`, `DROP TRIGGER IF EXISTS`, `SET search_path = public`, `ON CONFLICT DO NOTHING`). Pastikan blok auto-import produksi hanya mengambil nilai non-kosong `WHERE kategori IS NOT NULL AND BTRIM(kategori) <> ''`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run supabase/migrations/__tests__/master-kategori-migration.test.ts`
Expected: PASS (semua assertions lulus).

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20261204120000_master_kategori_dinamis.sql supabase/migrations/__tests__/master-kategori-migration.test.ts
git commit -m "feat(db): add master_kategori table, sync/delete triggers, and module seeds"
```

---

### Task 2: Shared Constants, Pure Utilities & Zod Validation Schemas

**Files:**
- Create: `lib/constants/kategori.ts`
- Create: `lib/utils/kategori.ts`
- Create: `lib/validations/kategori.ts`
- Test: `lib/utils/__tests__/kategori.test.ts`
- Test: `lib/validations/__tests__/kategori.test.ts`

**Interfaces:**
- Consumes: `UserRole` (`@/lib/auth/types`)
- Produces:
  - `lib/constants/kategori.ts`: `KATEGORI_MODUL_LIST`, `KategoriModul`, `KATEGORI_ALLOWED_ROLES: UserRole[]`, `KATEGORI_COLOR_TOKEN_KEYS`, `KategoriColorToken`, `KATEGORI_COLOR_TOKENS`, `MODUL_TABLE_MAP`, `DEFAULT_KATEGORI_BY_MODUL`
  - `lib/utils/kategori.ts`: `MasterKategoriRecord`, `slugifyKategori(nama: string): string`, `isKategoriActive(item: { is_active?: boolean | null }): boolean`, `sortKategoriItems<T extends { urutan?: number; nama: string }>(items: T[]): T[]`, `getKategoriColorStyle(colorToken?: string | null, customHex?: string | null)`, `getKategoriBadgeClasses(nama?: string | null, categories?: MasterKategoriRecord[]): string`, `mergeKategoriTabs(categories: MasterKategoriRecord[], usedNames: Array<string | null | undefined>): string[]`
  - `lib/validations/kategori.ts`: `kategoriModulSchema`, `kategoriColorTokenSchema`, `createKategoriSchema`, `updateKategoriSchema`, `toggleKategoriActiveSchema`, `deleteKategoriSchema`

- [ ] **Step 1: Write failing unit tests for utils & validations**

Create `lib/utils/__tests__/kategori.test.ts` dan `lib/validations/__tests__/kategori.test.ts` menguji:
- `slugifyKategori`: `'Seni & Kreativitas'` -> `'seni-kreativitas'`, `'  Keagamaan   &  Tahfidz '` -> `'keagamaan-tahfidz'`, simbol saja -> fallback `'kategori'`.
- `sortKategoriItems`: mengurutkan `urutan ASC` lalu `nama ASC` (`id-ID`).
- `getKategoriColorStyle` & `getKategoriBadgeClasses`: mengembalikan literal class Tailwind WCAG AA untuk token valid dan fallback `slate` jika nama/token tidak ditemukan; mencocokkan nama secara *case-insensitive trimmed* termasuk legacy `'Bermain'`.
- `mergeKategoriTabs`: menggabungkan kategori aktif sesuai urutan + kategori historis nonaktif yang masih dipakai item (tanpa duplikasi *case-insensitive*, tanpa nilai kosong/`null`).
- `createKategoriSchema` / `updateKategoriSchema`: trim spasi, tolak nama `< 2` atau `> 60` karakter, validasi hex opsional, coerce `urutan` `0..999`, default `color_token` `'slate'`.
- `KATEGORI_ALLOWED_ROLES`: tepat `['super_admin', 'admin', 'admin_tu']`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run lib/utils/__tests__/kategori.test.ts lib/validations/__tests__/kategori.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `lib/constants/kategori.ts`, `lib/utils/kategori.ts`, and `lib/validations/kategori.ts`**

- Di `lib/constants/kategori.ts`: tulis 13 preset `KATEGORI_COLOR_TOKENS` dengan string literal class Tailwind lengkap (`bg-... text-... border-... dark:bg-... dark:text-... dark:border-...`) beserta `dotColor` hex, `MODUL_TABLE_MAP` untuk 5 modul, `KATEGORI_ALLOWED_ROLES = ['super_admin', 'admin', 'admin_tu']`, dan `DEFAULT_KATEGORI_BY_MODUL` sesuai seed SQL di Task 1 (untuk `galeri`, sertakan `'Kegiatan Belajar'`, `'Seni & Kreativitas'`, `'Ibadah'`, `'Acara Khusus'`, `'Berita'` — tanpa `'Bermain'` sebagai default baru).
- Di `lib/utils/kategori.ts`: implementasikan tipe dan helper murni tanpa `any`; pada `getKategoriBadgeClasses` sertakan peta fallback legacy untuk `'Bermain'` (`orange`/`amber`) bila belum ada record `categories` yang cocok.
- Di `lib/validations/kategori.ts`: implementasikan seluruh skema Zod §5.3.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run lib/utils/__tests__/kategori.test.ts lib/validations/__tests__/kategori.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/constants/kategori.ts lib/utils/kategori.ts lib/validations/kategori.ts lib/utils/__tests__/kategori.test.ts lib/validations/__tests__/kategori.test.ts
git commit -m "feat(kategori): add color tokens, pure utilities, and Zod validation schemas"
```

---

### Task 3: Category Query Service, Guarded Server Actions & Security Guard Tests

**Files:**
- Create: `lib/services/kategori.ts`
- Create: `app/admin/actions/kategori.ts`
- Test: `lib/services/__tests__/kategori.test.ts`
- Test: `app/admin/actions/__tests__/kategori.test.ts`
- Modify: `__tests__/security/admin-actions-guard.test.ts`

**Interfaces:**
- Consumes: Task 2 exports, `createClient` (`@/lib/supabase/server`), `createAdminClient` (`@/lib/supabase/admin`), `requireAdminSession` (`@/lib/auth/guard`), `recordAuditLog` (`@/lib/auth/guards`)
- Produces:
  - `lib/services/kategori.ts`:
    - `getCategoriesByModul(modul: KategoriModul, options?: { includeInactive?: boolean; withUsageCount?: boolean }): Promise<MasterKategoriRecord[]>`
    - `getActiveCategoryNamesByModul(modul: KategoriModul): Promise<string[]>`
    - `isValidActiveCategoryForModul(modul: KategoriModul, nama: string): Promise<boolean>`
  - `app/admin/actions/kategori.ts`:
    - `listCategoriesAction(modul: KategoriModul, options?: { includeInactive?: boolean; withUsageCount?: boolean }): Promise<{ success: boolean; data?: MasterKategoriRecord[]; message?: string }>`
    - `createCategoryAction(input: { modul: KategoriModul; nama: string; color_token?: KategoriColorToken; warna?: string; urutan?: number }): Promise<{ success: boolean; data?: MasterKategoriRecord; message?: string }>`
    - `updateCategoryAction(input: { id: string; modul: KategoriModul; nama: string; color_token?: KategoriColorToken; warna?: string; urutan?: number }): Promise<{ success: boolean; data?: MasterKategoriRecord; message?: string }>`
    - `toggleCategoryActiveAction(input: { id: string; modul: KategoriModul; is_active: boolean }): Promise<{ success: boolean; data?: MasterKategoriRecord; message?: string }>`
    - `deleteCategoryAction(input: { id: string; modul: KategoriModul }): Promise<{ success: boolean; message?: string }>`

- [ ] **Step 1: Write failing tests for service, Server Actions, and RBAC security guard**

- `lib/services/__tests__/kategori.test.ts`:
  - Memfilter kategori aktif vs `includeInactive: true`.
  - Menghitung `usageCount` case-insensitive trimmed dari tabel target saat `withUsageCount: true`.
  - Mengembalikan fallback `DEFAULT_KATEGORI_BY_MODUL[modul]` hanya ketika query DB gagal/error, dan `[]` jika DB mengembalikan `[]` sukses.
  - `isValidActiveCategoryForModul`: `true` untuk nama aktif cocok (case-insensitive trimmed), `false` untuk kategori nonaktif atau tidak ada.
- `app/admin/actions/__tests__/kategori.test.ts`:
  - `listCategoriesAction`: memanggil `requireAdminSession()` (tanpa restriksi 3 role).
  - `createCategoryAction`, `updateCategoryAction`, `toggleCategoryActiveAction`, `deleteCategoryAction`: memanggil `requireAdminSession(KATEGORI_ALLOWED_ROLES)`, memanggil `recordAuditLog`, dan memanggil `revalidatePath` untuk semua path modul terkait.
  - Memetakan error Postgres `23505` ke *"Kategori dengan nama tersebut sudah ada pada modul ini."* (termasuk saat bentrok slug *case-insensitive*).
  - `deleteCategoryAction`: menolak jika `usageCount > 0` dengan pesan ramah *"Kategori ... masih dipakai oleh N data..."*, menangkap fallback `23503`, dan mengizinkan delete jika `usageCount === 0`.
- `__tests__/security/admin-actions-guard.test.ts`:
  - Tambahkan test memverifikasi `createCategoryAction`, `updateCategoryAction`, `toggleCategoryActiveAction`, dan `deleteCategoryAction` menolak jika `requireAdminSession` melempar `FORBIDDEN`/`UNAUTHORIZED`, serta memverifikasi dipanggil dengan `KATEGORI_ALLOWED_ROLES` (`['super_admin', 'admin', 'admin_tu']`).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run lib/services/__tests__/kategori.test.ts app/admin/actions/__tests__/kategori.test.ts __tests__/security/admin-actions-guard.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `lib/services/kategori.ts` and `app/admin/actions/kategori.ts`**

- Pastikan seluruh action di `app/admin/actions/kategori.ts` membungkus `requireAdminSession(...)` dalam `try/catch` sehingga error auth mengembalikan `{ success: false, message }` (tidak unhandled throw).
- Di `createCategoryAction` / `updateCategoryAction`: bila `warna` tidak diisi, turunkan otomatis dari `KATEGORI_COLOR_TOKENS[color_token].dotColor`.
- Di `deleteCategoryAction`: lakukan pengecekan usage count pada `MODUL_TABLE_MAP[modul].table` (case-insensitive trimmed) sebelum `.delete().eq('id', id)`, serta tangani Postgres error `'23503'`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run lib/services/__tests__/kategori.test.ts app/admin/actions/__tests__/kategori.test.ts __tests__/security/admin-actions-guard.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/services/kategori.ts app/admin/actions/kategori.ts lib/services/__tests__/kategori.test.ts app/admin/actions/__tests__/kategori.test.ts __tests__/security/admin-actions-guard.test.ts
git commit -m "feat(kategori): add category query service and RBAC-guarded CRUD actions"
```

---

### Task 4: Reusable UI Components (`DynamicCategoryCombobox` & `ManageKategoriDialog`)

**Files:**
- Create: `components/admin/shared/DynamicCategoryCombobox.tsx`
- Create: `components/admin/shared/ManageKategoriDialog.tsx`
- Test: `components/admin/shared/__tests__/DynamicCategoryCombobox.test.tsx`
- Test: `components/admin/shared/__tests__/ManageKategoriDialog.test.tsx`

**Interfaces:**
- Consumes: Task 2 & Task 3 exports (`MasterKategoriRecord`, `KategoriModul`, `KATEGORI_COLOR_TOKENS`, `listCategoriesAction`, `createCategoryAction`, `updateCategoryAction`, `toggleCategoryActiveAction`, `deleteCategoryAction`) and existing `components/ui/*` (`Button`, `Input`, `Badge`, `Dialog`, `AlertDialog`, `Label`)
- Produces:
  - `DynamicCategoryCombobox`:
    Props: `{ modul: KategoriModul; value: string; onChange: (value: string) => void; categories?: MasterKategoriRecord[]; onCategoriesChange?: (next: MasterKategoriRecord[]) => void; showColorPicker?: boolean; allowClear?: boolean; placeholder?: string; disabled?: boolean; name?: string; id?: string; showManageButton?: boolean }`
  - `ManageKategoriDialog`:
    Props: `{ open: boolean; onOpenChange: (open: boolean) => void; modul: KategoriModul; initialCategories?: MasterKategoriRecord[]; showColorPicker?: boolean; onCategoriesUpdated?: (next: MasterKategoriRecord[]) => void; onCategoryRenamed?: (oldName: string, newName: string) => void }`

- [ ] **Step 1: Write failing component tests for `DynamicCategoryCombobox` & `ManageKategoriDialog`**

- `DynamicCategoryCombobox.test.tsx`:
  - Menampilkan kategori aktif, memfilter daftar saat mengetik di kotak pencarian, dan memilih kategori memanggil `onChange`.
  - Merender `<input type="hidden" name={name} value={value} />` saat prop `name` diberikan; mendukung `allowClear` (*Tanpa Kategori*).
  - Ketika `value` mengarah ke kategori dengan `is_active: false` (atau tidak ada di master), tetap menampilkan opsi terpilih berlabel `• Nonaktif` (disabled) tanpa mengosongkan `value`.
  - Form inline **"+ Tambah Kategori Baru"** memanggil `createCategoryAction`, menambahkan item ke state/parent (`onCategoriesChange`), dan memilih kategori baru tersebut; bila `showColorPicker={true}`, menampilkan pilihan preset warna token.
  - Tombol `⚙ Kelola` membuka `ManageKategoriDialog`.
- `ManageKategoriDialog.test.tsx`:
  - Memuat data terbaru via `listCategoriesAction(modul, { includeInactive: true, withUsageCount: true })` saat dibuka.
  - Menampilkan badge `N dipakai`, menyembunyikan item nonaktif hingga toggle *"Tampilkan Nonaktif"* diklik.
  - Aksi Edit mengubah nama & memanggil `updateCategoryAction`, menampilkan catatan sinkronisasi jika `usageCount > 0`, serta memicu `onCategoryRenamed(oldName, newName)` dan `onCategoriesUpdated`.
  - Tombol Hapus disabled ketika `usageCount > 0`; ketika `usageCount === 0`, membuka `AlertDialog` konfirmasi dan memanggil `deleteCategoryAction`.
  - Input mematuhi kelas ukuran sentuh `h-10 text-sm sm:h-9 sm:text-xs`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run components/admin/shared/__tests__/DynamicCategoryCombobox.test.tsx components/admin/shared/__tests__/ManageKategoriDialog.test.tsx`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `ManageKategoriDialog.tsx` and `DynamicCategoryCombobox.tsx`**

- Gunakan primitif `components/ui/dialog`, `components/ui/alert-dialog`, `components/ui/button`, `components/ui/input`, `components/ui/badge` (tanpa menambah dependency npm).
- Untuk dropdown panel pada `DynamicCategoryCombobox`, gunakan container terkontrol (`useState(open)` + escape/outside-click handler) atau `Dialog` responsif, pastikan tombol & input mudah disentuh di mobile (`h-10 text-sm sm:h-9 sm:text-xs`) dan aman di dark mode.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run components/admin/shared/__tests__/DynamicCategoryCombobox.test.tsx components/admin/shared/__tests__/ManageKategoriDialog.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add components/admin/shared/DynamicCategoryCombobox.tsx components/admin/shared/ManageKategoriDialog.tsx components/admin/shared/__tests__/DynamicCategoryCombobox.test.tsx components/admin/shared/__tests__/ManageKategoriDialog.test.tsx
git commit -m "feat(ui): add reusable DynamicCategoryCombobox and ManageKategoriDialog"
```

---

### Task 5: Integrasi Modul Galeri Foto

**Files:**
- Modify: `app/admin/galeri/page.tsx`
- Modify: `app/admin/galeri/tambah/page.tsx`
- Modify: `app/admin/galeri/actions.ts`
- Modify: `app/admin/galeri/EditImageButton.tsx`
- Modify: `components/admin/galeri/GaleriUploadForm.tsx`
- Modify: `components/admin/galeri/GaleriAdminHub.tsx`
- Modify: `components/admin/galeri/GaleriCard.tsx`
- Modify: `app/admin/galeri/__tests__/actions.test.ts`
- Modify: `app/admin/galeri/__tests__/page.test.tsx`
- Modify: `app/admin/galeri/tambah/__tests__/page.test.tsx`
- Modify: `components/admin/galeri/__tests__/GaleriAdminHub.test.tsx`
- Modify: `components/admin/galeri/__tests__/GaleriUploadForm.test.tsx`
- Modify: `components/admin/galeri/__tests__/GaleriCard.test.tsx`

**Interfaces:**
- Consumes: Task 2, 3, 4 (`getCategoriesByModul`, `DEFAULT_KATEGORI_BY_MODUL`, `mergeKategoriTabs`, `getKategoriBadgeClasses`, `DynamicCategoryCombobox`, `KATEGORI_ALLOWED_ROLES`, `requireAdminSession`)

- [ ] **Step 1: Update & write failing tests for Galeri module**

- `app/admin/galeri/__tests__/actions.test.ts`: mock `@/lib/auth/guard`, tambahkan test penolakan `deleteGaleriAction` & `updateGaleriAction` saat `requireAdminSession` reject, validasi `kategori` wajib non-kosong pada update, dan assertion `revalidatePath('/galeri')`.
- `app/admin/galeri/__tests__/page.test.tsx` & `tambah/__tests__/page.test.tsx`: mock `@/lib/services/kategori` (`getCategoriesByModul`) dan perbarui test `TambahGaleriPage` agar mendukung `async` Server Component (`render(await TambahGaleriPage())`).
- `GaleriUploadForm.test.tsx` & `GaleriAdminHub.test.tsx` & `GaleriCard.test.tsx`:
  - Verifikasi `GaleriUploadForm` merender `DynamicCategoryCombobox` dan menerima kategori kustom dari prop `initialCategories`.
  - Verifikasi `GaleriAdminHub` membangun tab filter dinamis (termasuk kategori baru seperti `'Pramuka'` atau legacy `'Bermain'` bila ada di `items`, serta tab tetap memiliki `shrink-0 whitespace-nowrap min-w-max`).
  - Verifikasi `GaleriCard` menggunakan warna token kategori dinamis (termasuk fallback `'Bermain'`).

- [ ] **Step 2: Run Galeri tests to verify they fail**

Run: `npx vitest run app/admin/galeri/__tests__ app/admin/galeri/tambah/__tests__ components/admin/galeri/__tests__`
Expected: FAIL pada assertion baru / async Server Component.

- [ ] **Step 3: Implement Galeri integration**

- `app/admin/galeri/actions.ts`: panggil `await requireAdminSession(KATEGORI_ALLOWED_ROLES)` di awal `deleteGaleriAction` dan `updateGaleriAction`, tolak `kategori.trim() === ''` di `updateGaleriAction`, dan panggil `revalidatePath('/galeri')` di keduanya.
- `app/admin/galeri/page.tsx` & `app/admin/galeri/tambah/page.tsx`: `await getCategoriesByModul('galeri', { includeInactive: true })` dan teruskan ke `GaleriAdminHub` / `GaleriUploadForm`.
- `components/admin/galeri/GaleriUploadForm.tsx`: ganti `<Select>` + `KATEGORI_PILIHAN` dengan `<DynamicCategoryCombobox modul="galeri" ... />` (`initialCategories?: MasterKategoriRecord[]` opsional dengan fallback `DEFAULT_KATEGORI_BY_MODUL.galeri`); hapus `'Bermain'` dari fallback default.
- `app/admin/galeri/EditImageButton.tsx`: terima `categories?: MasterKategoriRecord[]`, ganti `<Select>` + array statis `kategoriPilihan` dengan `<DynamicCategoryCombobox modul="galeri" ... />`.
- `components/admin/galeri/GaleriAdminHub.tsx`: terima `initialCategories?: MasterKategoriRecord[]`, hitung tab dengan `['Semua', ...mergeKategoriTabs(categories, items.map((i) => i.kategori))]`, teruskan `categories` ke `GaleriCard` dan `EditImageButton`, serta hitung kartu metrik ke-4 untuk seluruh kategori selain `'Kegiatan Belajar'` dan `'Ibadah'` (tanpa hardcode `'Bermain'`).
- `components/admin/galeri/GaleriCard.tsx`: gunakan `getKategoriBadgeClasses(item.kategori, categories)` di `getCategoryBadgeClass`.

- [ ] **Step 4: Run Galeri tests to verify they pass**

Run: `npx vitest run app/admin/galeri/__tests__ app/admin/galeri/tambah/__tests__ components/admin/galeri/__tests__`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/admin/galeri components/admin/galeri
git commit -m "feat(galeri): integrate dynamic categories and RBAC guards"
```

---

### Task 6: Integrasi Modul Ruang Perspektif (Publik & Admin)

**Files:**
- Modify: `lib/types/ruang-perspektif.ts`
- Modify: `lib/validations/ruang-perspektif.ts`
- Modify: `app/ruang-perspektif/actions.ts`
- Modify: `app/ruang-perspektif/kirim/page.tsx`
- Modify: `components/ruang-perspektif/OpiniSubmissionForm.tsx`
- Modify: `app/ruang-perspektif/page.tsx`
- Modify: `components/ruang-perspektif/OpiniFilterTabs.tsx`
- Modify: `app/admin/ruang-perspektif/[id]/page.tsx`
- Modify: `components/admin/ruang-perspektif/OpiniAdminEditor.tsx`
- Modify: `app/admin/ruang-perspektif/actions.ts`
- Modify: `app/ruang-perspektif/__tests__/actions.test.ts`
- Modify: `app/ruang-perspektif/__tests__/page.test.tsx`
- Modify: `app/ruang-perspektif/kirim/__tests__/page.test.tsx`
- Modify: `app/admin/ruang-perspektif/__tests__/actions.test.ts`
- Modify: `components/ruang-perspektif/__tests__/OpiniSubmissionForm.test.tsx`

**Interfaces:**
- Consumes: Task 2, 3, 4 (`getCategoriesByModul`, `getActiveCategoryNamesByModul`, `isValidActiveCategoryForModul`, `DynamicCategoryCombobox`, `KATEGORI_ALLOWED_ROLES`, `requireAdminSession`)

- [ ] **Step 1: Write failing tests for Ruang Perspektif public & admin**

- `app/ruang-perspektif/__tests__/actions.test.ts`: mock `@/lib/services/kategori` (`isValidActiveCategoryForModul`), verifikasi `submitOpiniAction` menerima kategori dinamis baru (mis. `'Teknologi Pendidikan'`) saat valid di DB, dan menolak kategori arbitrer atau nonaktif (`"Kategori opini tidak valid atau sudah tidak aktif."`).
- `app/ruang-perspektif/kirim/__tests__/page.test.tsx`: ubah menjadi `async`, mock `getActiveCategoryNamesByModul`, verifikasi kategori aktif diteruskan ke `OpiniSubmissionForm`.
- `components/ruang-perspektif/__tests__/OpiniSubmissionForm.test.tsx`: verifikasi `<select name="kategori">` merender prop `categories` dinamis (tanpa tombol tambah/kelola).
- `app/ruang-perspektif/__tests__/page.test.tsx`: mock `getCategoriesByModul`, verifikasi `searchParams` `kategori` diteruskan ke `getPublicOpinions({ peran, kategori, search })` dan filter pill kategori tampil di `OpiniFilterTabs` tanpa menghilangkan param `peran`.
- `app/admin/ruang-perspektif/__tests__/actions.test.ts`: mock `@/lib/auth/guard`, verifikasi keempat action admin menolak saat non-admin (`FORBIDDEN`/`UNAUTHORIZED`) dan `updateOpiniContentAction` menerima kategori dinamis baru.

- [ ] **Step 2: Run Ruang Perspektif tests to verify they fail**

Run: `npx vitest run app/ruang-perspektif/__tests__ app/ruang-perspektif/kirim/__tests__ app/admin/ruang-perspektif/__tests__ components/ruang-perspektif/__tests__`
Expected: FAIL.

- [ ] **Step 3: Implement Ruang Perspektif integration**

- `lib/types/ruang-perspektif.ts`: `export type KategoriOpini = string;`
- `lib/validations/ruang-perspektif.ts`: ubah `kategori` di `opiniSubmissionSchema` dan `opiniAdminUpdateSchema` menjadi `z.string().trim().min(2, "Pilih kategori opini yang valid").max(60, "Nama kategori maksimal 60 karakter")` sambil mempertahankan `KATEGORI_OPINI_LIST` sebagai konstanta fallback.
- `app/ruang-perspektif/actions.ts`: setelah validasi Zod, cek `await isValidActiveCategoryForModul("ruang_perspektif", validated.data.kategori)`.
- `app/ruang-perspektif/kirim/page.tsx` & `OpiniSubmissionForm.tsx`: ambil `getActiveCategoryNamesByModul("ruang_perspektif")` dan teruskan sebagai prop opsional `categories?: string[]` ke `OpiniSubmissionForm` (fallback `KATEGORI_OPINI_LIST`).
- `app/ruang-perspektif/page.tsx` & `OpiniFilterTabs.tsx`: dukung `searchParams.kategori`, ambil `getCategoriesByModul("ruang_perspektif")`, teruskan `kategoriList` opsional ke `OpiniFilterTabs` agar pill filter peran + kategori tampil rapi dengan `shrink-0 whitespace-nowrap min-w-max px-4` dan saling mempertahankan query param.
- `app/admin/ruang-perspektif/[id]/page.tsx`, `OpiniAdminEditor.tsx`, `app/admin/ruang-perspektif/actions.ts`: pasang `await requireAdminSession(KATEGORI_ALLOWED_ROLES)` di keempat action admin, validasi kategori tidak kosong di `updateOpiniContentAction`, dan ganti `<select>` di `OpiniAdminEditor` dengan `<DynamicCategoryCombobox modul="ruang_perspektif" ... />`.

- [ ] **Step 4: Run Ruang Perspektif tests to verify they pass**

Run: `npx vitest run app/ruang-perspektif/__tests__ app/ruang-perspektif/kirim/__tests__ app/admin/ruang-perspektif/__tests__ components/ruang-perspektif/__tests__`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/types/ruang-perspektif.ts lib/validations/ruang-perspektif.ts app/ruang-perspektif app/admin/ruang-perspektif components/ruang-perspektif
git commit -m "feat(ruang-perspektif): wire dynamic categories, server validation, and RBAC guards"
```

---

### Task 7: Integrasi Modul Prestasi (Admin & Publik Tentang Kami)

**Files:**
- Modify: `app/admin/akademik/actions.ts`
- Modify: `app/admin/akademik/prestasi/tambah/page.tsx`
- Modify: `app/admin/akademik/prestasi/tambah/TambahPrestasiForm.tsx`
- Modify: `app/admin/akademik/prestasi/edit/[id]/page.tsx`
- Modify: `app/admin/akademik/prestasi/edit/[id]/EditPrestasiForm.tsx`
- Modify: `app/admin/akademik/prestasi/page.tsx`
- Modify: `components/admin/akademik/prestasi/PrestasiManagement.tsx`
- Modify: `components/admin/akademik/prestasi/PrestasiTable.tsx`
- Modify: `components/admin/akademik/prestasi/PrestasiMobileList.tsx`
- Modify: `components/tentang-kami/Achievements.tsx`
- Modify: `app/admin/akademik/__tests__/actions.test.ts`
- Modify: `app/admin/akademik/prestasi/tambah/__tests__/TambahPrestasiForm.test.tsx`
- Modify: `components/admin/akademik/prestasi/__tests__/PrestasiManagement.test.tsx`

**Interfaces:**
- Consumes: Task 2, 3, 4 (`getCategoriesByModul`, `getKategoriBadgeClasses`, `mergeKategoriTabs`, `DynamicCategoryCombobox`, `KATEGORI_ALLOWED_ROLES`, `requireAdminSession`)

- [ ] **Step 1: Write failing tests for Prestasi actions, forms, management & public cards**

- `app/admin/akademik/__tests__/actions.test.ts`: mock `@/lib/auth/guard`, verifikasi `createPrestasiAction`, `updatePrestasiAction`, dan `deletePrestasiAction` menolak saat `requireAdminSession` reject; verifikasi `kategori` opsional tersimpan (`null` saat kosong, nilai string saat diisi) dan `revalidatePath('/tentang-kami')` dipanggil.
- `TambahPrestasiForm.test.tsx`: verifikasi `DynamicCategoryCombobox` tampil berdampingan dengan pil `tingkat` (`TINGKAT_PRESTASI_OPTIONS` tetap utuh) dan badge `kategori` tampil di `prestasi-live-preview` saat dipilih.
- `PrestasiManagement.test.tsx`: tambahkan test item berkategori `null` dan item berkategori `'Akademik'`/`'Tahfidz'` tampil tanpa crash, serta filter kategori memfilter tabel & daftar mobile dengan benar.

- [ ] **Step 2: Run Prestasi tests to verify they fail**

Run: `npx vitest run app/admin/akademik/__tests__/actions.test.ts app/admin/akademik/prestasi/tambah/__tests__/TambahPrestasiForm.test.tsx components/admin/akademik/prestasi/__tests__/PrestasiManagement.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement Prestasi integration**

- `app/admin/akademik/actions.ts`: tambahkan `await requireAdminSession(KATEGORI_ALLOWED_ROLES)` di `createPrestasiAction`, `updatePrestasiAction`, `deletePrestasiAction`; simpan `kategori` opsional/nullable; panggil `revalidatePath('/tentang-kami')`.
- `app/admin/akademik/prestasi/tambah/page.tsx` & `edit/[id]/page.tsx` & `prestasi/page.tsx`: fetch `getCategoriesByModul('prestasi', { includeInactive: true })`, sertakan `kategori: row.kategori ?? null` pada pemetaan `items` di `AdminPrestasiPage`, dan teruskan sebagai prop opsional `categories`.
- `TambahPrestasiForm.tsx` & `EditPrestasiForm.tsx`: tambah `kategori?: string | null` pada tipe `Prestasi` di `EditPrestasiForm`, tambahkan `<DynamicCategoryCombobox modul="prestasi" name="kategori" allowClear placeholder="Pilih kategori prestasi (opsional)" ... />` (merender hidden input `name="kategori"`), dan tampilkan badge `kategori` di live preview `TambahPrestasiForm`.
- `PrestasiManagement.tsx`, `PrestasiTable.tsx`, `PrestasiMobileList.tsx`: tambah `kategori?: string | null` pada `PrestasiTableItem`, tambahkan pill filter kategori dinamis (`shrink-0 whitespace-nowrap min-w-max px-3`), dan render badge `kategori` (jika ada) tanpa menaruh ikon di baris data key-value.
- `components/tentang-kami/Achievements.tsx`: tambah `kategori?: string | null` pada tipe `Prestasi`, tampilkan badge kategori bila ada, dan tampilkan pill filter kategori publik di atas daftar tahun ketika minimal ada 1 data berkategori.

- [ ] **Step 4: Run Prestasi tests to verify they pass**

Run: `npx vitest run app/admin/akademik/__tests__/actions.test.ts app/admin/akademik/prestasi/tambah/__tests__/TambahPrestasiForm.test.tsx components/admin/akademik/prestasi/__tests__/PrestasiManagement.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/admin/akademik components/admin/akademik/prestasi components/tentang-kami/Achievements.tsx
git commit -m "feat(prestasi): add dynamic optional categories across admin and public views"
```

---

### Task 8: Final Verification Gate

**Files:**
- Verify: seluruh workspace pada `feat/fase-2b-1-master-kategori-fondasi`

- [ ] **Step 1: Run strict TypeScript typecheck**

Run: `npx tsc --noEmit --incremental false`
Expected: Exit code `0`, zero errors.

- [ ] **Step 2: Run ESLint**

Run: `npm run lint`
Expected: Exit code `0`, zero lint errors.

- [ ] **Step 3: Run full Vitest suite**

Run: `npm test`
Expected: Seluruh test suite PASS (`0` failed).

- [ ] **Step 4: Run production Next.js build**

Run: `npm run build`
Expected: Build berhasil penuh tanpa error kompilasi maupun Server/Client boundary error.

- [ ] **Step 5: Commit docs/final polish if needed & verify `git status`**

```bash
git add -f docs/superpowers/specs/2026-12-04-fase-2b-master-kategori-dinamis-design.md docs/superpowers/plans/2026-12-04-fase-2b-1-master-kategori-fondasi.md
git status -s
```
*(Pastikan PR 2B-1 hanya berisi migrasi DB + shared layer + Galeri + Ruang Perspektif + Prestasi tanpa file untracked tak terkait).*
