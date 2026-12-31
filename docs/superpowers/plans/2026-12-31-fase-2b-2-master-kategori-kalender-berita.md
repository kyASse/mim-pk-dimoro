# Fase 2B-2 — Master Kategori Dinamis untuk Kalender Akademik & Berita Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mengintegrasikan Master Kategori Dinamis (`public.master_kategori`) ke modul **Kalender Akademik** (admin, publik, cetak A4, beserta penguatan RBAC/audit log/revalidation Server Actions) dan **Berita** (admin & publik Opsi A penuh terpadu dengan arsip, Beranda, dan detail artikel) pada branch `feat/fase-2b-2-master-kategori-kalender-berita` tanpa migrasi database baru.

**Architecture:** Memperluas `getCategoryConfig` dan `getCategoryBadgeClasses` di `lib/constants/calendar.ts` dengan peta literal 13 token warna WCAG AA serta prop opsional `categories?: MasterKategoriRecord[]` yang di-fetch sekali di tiap Server Component halaman (Kalender & Berita) lalu diteruskan ke komponen anak tanpa fetch tambahan di client maupun breaking change pada test eksisting. Server Actions Kalender diamankan via `requireAdminSession(KATEGORI_ALLOWED_ROLES)`, `createAdminClient()`, `recordAuditLog(...)`, resolusi warna server-side dari `master_kategori`, dan `revalidatePath` untuk 3 rute Kalender; publik `/berita` memperluas `berita-archive.ts` dengan `?kategori=` yang aman dari wildcard SQL (`escapeIlikeExact`) serta men-scope `terbaruCount`, `arsipCount`, dan `yearStats` ke `?kategori=` aktif sembari menjaga `categoryOptions` tetap penuh.

**Tech Stack:** Next.js 15 App Router, TypeScript (strict), Tailwind CSS, Shadcn/UI, Zod, Supabase, Vitest + React Testing Library

**Spec:** [2026-12-31-fase-2b-2-master-kategori-kalender-berita-design.md](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/docs/superpowers/specs/2026-12-31-fase-2b-2-master-kategori-kalender-berita-design.md)

## Global Constraints

- **Target Branch:** Bekerja eksklusif di branch `feat/fase-2b-2-master-kategori-kalender-berita` (dibuat dari `development`).
- **Tanpa Migrasi DB & Dependency Baru:** Nol file migrasi SQL baru dan nol paket npm baru.
- **TDD First:** Tulis failing test Vitest dan verifikasi gagal sebelum menulis kode produksi pada setiap task.
- **Strict TypeScript:** Nol `any` baru pada kode produksi maupun interface; validasi payload mutasi secara ketat.
- **Keamanan & RBAC:** Mutasi Kalender (`createKegiatanAction`, `updateKegiatanAction`, `deleteKegiatanAction`) wajib memanggil `requireAdminSession(KATEGORI_ALLOWED_ROLES)` (`['super_admin', 'admin', 'admin_tu']`), memakai `createAdminClient()`, mencatat `recordAuditLog(...)`, dan merevalidasi `/admin/kalender`, `/kalender-akademik`, `/kalender-akademik/cetak`. Action admin (`createKegiatanAction`, `updateKegiatanAction`, `createBeritaAction`, `updateBeritaAction`) **tidak** memanggil `isValidActiveCategoryForModul` — cukup validasi string dan panjang `<= 60` karakter agar data historis dan test legacy tetap aman.
- **Standar UI & Mobile (`GEMINI.md`):** Input/select `h-10 text-sm sm:h-9 sm:text-xs`, horizontal pill tabs `shrink-0 whitespace-nowrap min-w-max px-4`, nol ikon pada baris key-value record sheet, nol kelas Tailwind dinamis (wajib literal lengkap WCAG AA).
- **Backward Compatibility:** Semua parameter/prop `categories?` / `initialCategories?` / `masterCategories?` bersifat opsional; berita lama dengan `kategori = NULL` tampil rapi tanpa badge.
- **Final Verification Gate:** `npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, `npm run build`.

## Review Focus

1. **Kategori kustom kalender dengan token non-default & hex override valid/invalid:** badge light/dark WCAG AA tetap utuh dan tidak jatuh ke `slate` bila `categories` tersedia, hex invalid jatuh ke `dotColor` token, serta fallback aman ke 13 preset legacy saat `categories` tidak dikirim — dipin di **Task 1** dan **Task 4**.
2. **Akses RBAC tidak sah pada mutasi Kalender & validasi batas input:** staf non-pengelola (`guru_mapel`, `wali_kelas`, `bendahara`, `kepala_madrasah`), `orang_tua`, atau sesi unauthenticated ditolak oleh `createKegiatanAction`, `updateKegiatanAction`, dan `deleteKegiatanAction`; input `tanggal_berakhir < tanggal` maupun `kegiatanId <= 0` ditolak sebelum menyentuh DB — dipin di **Task 2**.
3. **Edit kegiatan kalender historis yang kategorinya berstatus `is_active: false`:** `DynamicCategoryCombobox` menampilkan label `• Nonaktif`, warna dot tetap akurat dari `master_kategori`, dan submit perubahan tetap diterima server tanpa memaksa admin mengganti kategori — dipin di **Task 2** dan **Task 3**.
4. **Karakter wildcard SQL (`%`, `_`, `\`) pada `/berita?kategori=...` dan pembaruan berita tanpa field `kategori`:** `escapeIlikeExact` meng-escape ketiga karakter sehingga `.ilike` bersifat exact case-insensitive, dan `updateBeritaAction` tanpa key `kategori` tidak menghapus kategori berita yang sudah tersimpan di DB — dipin di **Task 5** dan **Task 7**.
5. **Berita lama dengan `kategori = NULL` serta interaksi filter `?kategori=` dengan hitungan tab/arsip `/berita`:** berita tanpa kategori tidak merusak `NewsCard`/`BeritaTable`/`BeritaMobileCard` dan dapat difilter melalui `"Tanpa Kategori"` di admin; di `/berita` publik, `terbaruCount`, `arsipCount`, dan `yearStats` ter-scope ke `?kategori=` aktif sementara `categoryOptions` tetap dihitung dari seluruh baris tab aktif agar pengguna tidak terjebak di halaman kosong — dipin di **Task 6** dan **Task 7**.

## File Structure

| File | Responsibility | Action |
| :--- | :--- | :--- |
| `lib/constants/calendar.ts` | Peta literal `COLOR_TOKEN_TO_STYLE`, perluasan `getCategoryConfig` & `getCategoryBadgeClasses`, serta `resolveCalendarCategoryColorHex` | Modify |
| `lib/constants/__tests__/calendar.test.ts` | Unit test resolusi token warna, hex override, fallback legacy, dan `resolveCalendarCategoryColorHex` | Create |
| `app/admin/kalender/actions.ts` | Guard RBAC `KATEGORI_ALLOWED_ROLES`, `createAdminClient()`, validasi payload/tanggal/ID, resolusi `warna` server-side dari `master_kategori`, `recordAuditLog`, revalidasi 3 rute Kalender | Modify |
| `app/admin/kalender/__tests__/actions.test.ts` | Unit test RBAC, validasi, resolusi warna server-side, audit log, dan revalidasi 3 rute | Modify |
| `__tests__/security/admin-actions-guard.test.ts` | Verifikasi guard `KATEGORI_ALLOWED_ROLES` pada mutasi Kalender | Modify |
| `app/admin/kalender/tambah/page.tsx`, `TambahKegiatanForm.tsx` | Server Component loader `categories` + `DynamicCategoryCombobox` (`showColorPicker`), quick pills dinamis, hidden `warna` & Live Preview | Modify |
| `app/admin/kalender/edit/[id]/page.tsx`, `EditKegiatanForm.tsx` | Server Component loader `categories` + `DynamicCategoryCombobox` (`showColorPicker`), dukungan kategori nonaktif | Modify |
| `app/admin/kalender/page.tsx`, `components/admin/kalender/KalenderManagement.tsx`, `KalenderTable.tsx`, `KalenderMobileList.tsx` | Loader `categories`, tab filter `mergeKategoriTabs`, badge/ikon warna dinamis | Modify |
| `app/admin/kalender/tambah/__tests__/TambahKegiatanForm.test.tsx`, `app/admin/kalender/edit/[id]/__tests__/EditKegiatanForm.test.tsx`, `components/admin/kalender/__tests__/KalenderManagement.test.tsx` | Component tests form Tambah/Edit & list admin Kalender | Modify / Create |
| `app/kalender-akademik/page.tsx`, `components/kalender/KalenderAkademik.tsx`, `CalendarHeaderBar.tsx`, `CalendarGridView.tsx`, `CalendarAgendaView.tsx`, `EventDetailModal.tsx`, `UpcomingEventsSection.tsx` | Fetch paralel `master_kategori`, urutkan chip filter publik sesuai `urutan`, teruskan `masterCategories?` untuk badge WCAG AA light/dark | Modify |
| `app/kalender-akademik/cetak/page.tsx`, `components/kalender/KalenderPrintView.tsx` | Fetch paralel `master_kategori`, urutkan & warnai legenda + baris tabel cetak | Modify |
| `app/kalender-akademik/__tests__/page.test.tsx`, `components/kalender/__tests__/KalenderAkademik.test.tsx`, `components/kalender/__tests__/KalenderPrintView.test.tsx` | Page & component tests Kalender publik & cetak A4 | Modify |
| `lib/utils/berita-archive.ts`, `lib/utils/__tests__/berita-archive.test.ts` | `MAX_KATEGORI_LENGTH`, `kategori?` di `BeritaQueryState`/`RawBeritaSearchParams`, `parseBeritaSearchParams`, `buildBeritaUrl`, `escapeIlikeExact` | Modify |
| `app/admin/berita/actions.ts`, `app/admin/berita/__tests__/actions.test.ts` | Field opsional/nullable `kategori` pada `createBeritaAction` & `updateBeritaAction` | Modify |
| `app/admin/berita/tambah/TambahBeritaForm.tsx`, `app/admin/berita/tambah/page.tsx` | Ekstraksi client form + Server Component wrapper pemuat `categories` + `DynamicCategoryCombobox` (`allowClear`) | Create / Modify |
| `app/admin/berita/edit/[id]/page.tsx`, `app/admin/berita/edit/EditForm.tsx` | Loader `categories` + field `kategori` opsional di `EditForm` | Modify |
| `app/admin/berita/page.tsx`, `components/admin/berita/BeritaTable.tsx`, `BeritaMobileCard.tsx` | Select `kategori`, dropdown filter `Semua Kategori` / kategori / `Tanpa Kategori`, badge kategori berwarna | Modify |
| `app/admin/berita/tambah/__tests__/page.test.tsx`, `app/admin/berita/edit/__tests__/EditForm.test.tsx`, `app/admin/berita/__tests__/page.test.tsx`, `components/admin/berita/__tests__/BeritaTable.test.tsx` | Component & page tests admin Berita | Modify |
| `app/berita/page.tsx`, `components/berita/BeritaArchiveNav.tsx`, `components/home/NewsSection.tsx`, `components/home/NewsCard.tsx`, `app/berita/[id]/page.tsx` | Filter `?kategori=` terpadu arsip + scoped counts + hidden input search + badge `NewsCard` (termasuk Beranda) + badge tautan detail | Modify |
| `components/berita/__tests__/BeritaArchiveNav.test.tsx`, `app/berita/__tests__/page.test.tsx`, `app/berita/[id]/__tests__/page.test.tsx`, `components/home/__tests__/NewsCard.test.tsx` | Page & component tests publik Berita & Beranda | Modify / Create |

---

### Task 1: Resolusi Warna & Utilitas Dinamis Kalender (`lib/constants/calendar.ts`)

**Files:**
- Modify: `lib/constants/calendar.ts`
- Create: `lib/constants/__tests__/calendar.test.ts`

**Interfaces:**
- Consumes: `KategoriColorToken`, `KATEGORI_COLOR_TOKEN_KEYS` from `@/lib/constants/kategori`; `MasterKategoriRecord` from `@/lib/utils/kategori`
- Produces:
  - `COLOR_TOKEN_TO_STYLE: Record<KategoriColorToken, Omit<CategoryStyleConfig, 'label'>>`
  - `getCategoryConfig(kategori?: string | null, categories?: MasterKategoriRecord[]): CategoryStyleConfig`
  - `getCategoryBadgeClasses(kategori?: string | null, categories?: MasterKategoriRecord[]): string`
  - `resolveCalendarCategoryColorHex(kategori: string, categories?: MasterKategoriRecord[]): string`
  - Existing exports preserved: `calendarCategoryConfigs`, `defaultCategoryConfig`, `categoryColors`, `availableCategories`

- [ ] **Step 1: Write failing unit tests in `lib/constants/__tests__/calendar.test.ts`**

Cover assertions for:
- `COLOR_TOKEN_TO_STYLE` defines all 13 keys in `KATEGORI_COLOR_TOKEN_KEYS` with literal `bgClass`, `borderClass`, `textClass`, `darkBgClass`, `darkBorderClass`, `darkTextClass`, and hex `dotColor`.
- `getCategoryConfig('  ujian madrasah ', customCategories)` matches case-insensitively trimmed against `categories`, returns `label: matched.nama`, token classes (e.g. `indigo`), and valid custom hex override `#4338ca`.
- `getCategoryConfig('Ujian Invalid Hex', [{ ..., color_token: 'emerald', warna: 'not-a-hex' }])` falls back to `COLOR_TOKEN_TO_STYLE.emerald.dotColor` (`#16a34a`) while keeping `emerald` classes.
- `getCategoryConfig('Kegiatan Sekolah')` (without `categories`) and `getCategoryConfig('kegiatan sekolah')` (case-insensitive) fall back to `calendarCategoryConfigs['Kegiatan Sekolah']`.
- `getCategoryConfig('Kategori Tidak Dikenal')` returns `{ ...defaultCategoryConfig, label: 'Kategori Tidak Dikenal' }`, and `null`/`undefined`/whitespace returns `defaultCategoryConfig`.
- `getCategoryBadgeClasses('Ujian Madrasah', customCategories)` includes all 6 literal light + dark Tailwind classes of `indigo`.
- `resolveCalendarCategoryColorHex('Ujian Madrasah', customCategories)` returns `'#4338ca'`, falls back to legacy preset `dotColor` when unmatched in `categories`, and returns `defaultCategoryConfig.dotColor` for unknown names.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/constants/__tests__/calendar.test.ts`
Expected: FAIL (`COLOR_TOKEN_TO_STYLE` / `resolveCalendarCategoryColorHex` not exported or `getCategoryConfig` ignores 2nd argument).

- [ ] **Step 3: Implement `COLOR_TOKEN_TO_STYLE`, extended `getCategoryConfig`, `getCategoryBadgeClasses`, and `resolveCalendarCategoryColorHex` in `lib/constants/calendar.ts`**

- Write all 13 token entries using literal Tailwind strings matching the existing palette in `calendarCategoryConfigs` (`rose`, `red`, `amber`, `emerald`, `teal`, `cyan`, `sky`, `blue`, `indigo`, `purple`, `fuchsia`, `pink`, `slate`).
- Validate hex override with `/^#[0-9a-fA-F]{6}$/`.
- Resolution priority in `getCategoryConfig(kategori, categories?)`: (1) case-insensitive trimmed match in `categories` → `COLOR_TOKEN_TO_STYLE[token]` + `label: matched.nama` + valid hex override or token `dotColor`; (2) exact then case-insensitive match in `calendarCategoryConfigs`; (3) `{ ...defaultCategoryConfig, label: trimmed }`.
- Keep `calendarCategoryConfigs`, `defaultCategoryConfig`, `categoryColors`, and `availableCategories` untouched.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/constants/__tests__/calendar.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/constants/calendar.ts lib/constants/__tests__/calendar.test.ts
git commit -m "feat(kalender): add dynamic master_kategori color token resolution helpers"
```

---

### Task 2: Penguatan RBAC, Validasi, Resolusi Warna Server & Audit Log pada Server Actions Kalender

**Files:**
- Modify: `app/admin/kalender/actions.ts`
- Modify: `app/admin/kalender/__tests__/actions.test.ts`
- Modify: `__tests__/security/admin-actions-guard.test.ts`

**Interfaces:**
- Consumes: `requireAdminSession` (`@/lib/auth/guard`), `recordAuditLog` (`@/lib/auth/guards`), `createAdminClient` (`@/lib/supabase/admin`), `KATEGORI_ALLOWED_ROLES` (`@/lib/constants/kategori`)
- Produces:
  - `createKegiatanAction(prevState: unknown, formData: FormData): Promise<{ success: boolean; message?: string }>`
  - `updateKegiatanAction(kegiatanId: number, prevState: unknown, formData: FormData): Promise<{ success: boolean; message?: string }>`
  - `deleteKegiatanAction(kegiatanId: number): Promise<{ success: boolean; message?: string }>`

- [ ] **Step 1: Write failing tests in `app/admin/kalender/__tests__/actions.test.ts` and `__tests__/security/admin-actions-guard.test.ts`**

In `app/admin/kalender/__tests__/actions.test.ts`, assert:
- Missing `judul`/`tanggal`/`kategori` returns `{ success: false, message: 'Judul, tanggal, dan kategori wajib diisi.' }`.
- `kategori.length > 60` returns `{ success: false, message: 'Nama kategori maksimal 60 karakter.' }`.
- `tanggal_berakhir < tanggal` returns `{ success: false, message: 'Tanggal berakhir tidak boleh lebih awal dari tanggal mulai.' }`.
- `kegiatanId <= 0` or non-integer on `updateKegiatanAction` and `deleteKegiatanAction` returns `{ success: false, message: 'ID kegiatan tidak valid.' }` without hitting DB.
- `createKegiatanAction` resolves `warna` from `master_kategori` (`modul = 'kalender'`) case-insensitively trimmed (even when `is_active = false`), falls back to valid hex in `formData` (or `#3b82f6` when invalid/absent), inserts via `createAdminClient()`, records `recordAuditLog` (`tableName: 'kalender_akademik'`, `action: 'INSERT'`), and calls `revalidatePath` for `'/admin/kalender'`, `'/kalender-akademik'`, and `'/kalender-akademik/cetak'`.
- `createKegiatanAction` with legacy/unregistered category `'Nasional'` still succeeds (does **not** call `isValidActiveCategoryForModul`).
- `updateKegiatanAction` succeeds when editing a record whose category is inactive (`is_active: false`), captures `oldData`/`newData` in `recordAuditLog` (`action: 'UPDATE'`), and revalidates all 3 routes.
- `deleteKegiatanAction` fetches existing record (for `oldData`), deletes via `createAdminClient()`, logs `recordAuditLog` (`action: 'DELETE'`), and revalidates all 3 routes.

In `__tests__/security/admin-actions-guard.test.ts`, add test verifying `createKegiatanAction`, `updateKegiatanAction`, and `deleteKegiatanAction` call `requireAdminSession(KATEGORI_ALLOWED_ROLES)` and reject `guru_mapel`, `wali_kelas`, `bendahara`, `kepala_madrasah`, `orang_tua`, and `UNAUTHORIZED`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run app/admin/kalender/__tests__/actions.test.ts __tests__/security/admin-actions-guard.test.ts`
Expected: FAIL (`requireAdminSession`, `createAdminClient`, `recordAuditLog`, date/ID validation, and 3-path revalidation not yet implemented).

- [ ] **Step 3: Implement hardened actions in `app/admin/kalender/actions.ts`**

- Wrap all 3 actions in `try/catch` starting with `const ctx = await requireAdminSession(KATEGORI_ALLOWED_ROLES);`.
- Use helper `revalidateKalenderRoutes()` calling `revalidatePath('/admin/kalender')`, `revalidatePath('/kalender-akademik')`, `revalidatePath('/kalender-akademik/cetak')`.
- Use helper `validateKegiatanPayload(formData)` checking required `judul`/`tanggal`/`kategori`, `kategori.length <= 60`, and `tanggal_berakhir >= tanggal` when present.
- Use helper `resolveServerKategoriWarna(admin, kategori, formWarna)` querying `master_kategori` (`select('nama, warna').eq('modul', 'kalender')`), matching `nama` case-insensitively trimmed, returning valid hex `#RRGGBB` from DB, else valid hex from `formData`, else `'#3b82f6'`.
- Insert/update/delete through `createAdminClient()`, record audit log with `recordAuditLog(admin, { userId: ctx.user.id, tableName: 'kalender_akademik', ... })`, and return exact Indonesian status messages preserving existing contract (`'Kegiatan berhasil ditambahkan.'`, `'Kegiatan berhasil diperbarui.'`, `'Kegiatan berhasil dihapus.'`).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run app/admin/kalender/__tests__/actions.test.ts __tests__/security/admin-actions-guard.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/admin/kalender/actions.ts app/admin/kalender/__tests__/actions.test.ts __tests__/security/admin-actions-guard.test.ts
git commit -m "feat(kalender): harden kalender server actions with RBAC, server color sync, and revalidation"
```

---

### Task 3: Integrasi Kategori Dinamis pada Form Tambah/Edit & Daftar Admin Kalender

**Files:**
- Modify: `app/admin/kalender/tambah/page.tsx`
- Modify: `app/admin/kalender/tambah/TambahKegiatanForm.tsx`
- Modify: `app/admin/kalender/edit/[id]/page.tsx`
- Modify: `app/admin/kalender/edit/[id]/EditKegiatanForm.tsx`
- Modify: `app/admin/kalender/page.tsx`
- Modify: `components/admin/kalender/KalenderManagement.tsx`
- Modify: `components/admin/kalender/KalenderTable.tsx`
- Modify: `components/admin/kalender/KalenderMobileList.tsx`
- Modify: `app/admin/kalender/tambah/__tests__/TambahKegiatanForm.test.tsx`
- Create: `app/admin/kalender/edit/[id]/__tests__/EditKegiatanForm.test.tsx`
- Create: `components/admin/kalender/__tests__/KalenderManagement.test.tsx`

**Interfaces:**
- Consumes: `getCategoriesByModul` (`@/lib/services/kategori`), `DynamicCategoryCombobox` (`@/components/admin/shared/DynamicCategoryCombobox`), `mergeKategoriTabs`, `sortKategoriItems`, `isKategoriActive`, `MasterKategoriRecord` (`@/lib/utils/kategori`), `getCategoryConfig`, `getCategoryBadgeClasses`, `resolveCalendarCategoryColorHex` (`@/lib/constants/calendar`)
- Produces:
  - `TambahKegiatanForm({ categories?: MasterKategoriRecord[] })`
  - `EditKegiatanForm({ kegiatan: KegiatanAkademik; categories?: MasterKategoriRecord[] })`
  - `KalenderManagement({ initialKegiatan: KegiatanAkademik[]; categories?: MasterKategoriRecord[] })`
  - `KalenderTable({ kegiatan: KegiatanAkademik[]; categories?: MasterKategoriRecord[] })`
  - `KalenderMobileList({ kegiatan: KegiatanAkademik[]; categories?: MasterKategoriRecord[] })`

- [ ] **Step 1: Write failing tests**

- Update `app/admin/kalender/tambah/__tests__/TambahKegiatanForm.test.tsx`: keep all existing tests passing and add assertions for rendering `DynamicCategoryCombobox` with `categories`, displaying up to 6 active quick category pills (excluding `is_active: false`), updating Live Preview badge/dot color and hidden `input[name="warna"]` via `resolveCalendarCategoryColorHex` when selecting a custom category.
- Create `app/admin/kalender/edit/[id]/__tests__/EditKegiatanForm.test.tsx`: verify editing an event whose category has `is_active: false` keeps the inactive value displayed (`• Nonaktif` inside combobox dropdown), preserves its custom dot color in Live Preview and hidden `input[name="warna"]`, and submits unchanged `kategori` cleanly.
- Create `components/admin/kalender/__tests__/KalenderManagement.test.tsx`: verify filter pill tabs follow `mergeKategoriTabs(categories, usedNames)` with `shrink-0 whitespace-nowrap min-w-max`, include historical used inactive category names, apply custom token classes in `KalenderTable` and `KalenderMobileList`, and filter rows properly.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run app/admin/kalender/tambah/__tests__/TambahKegiatanForm.test.tsx app/admin/kalender/edit/[id]/__tests__/EditKegiatanForm.test.tsx components/admin/kalender/__tests__/KalenderManagement.test.tsx`
Expected: FAIL (`categories` prop not handled, `DynamicCategoryCombobox` not rendered, static `<Select>` still in place).

- [ ] **Step 3: Implement dynamic category integration across admin Kalender pages and components**

- `app/admin/kalender/tambah/page.tsx`: convert to `async` Server Component calling `getCategoriesByModul('kalender', { includeInactive: true })` and passing `categories`.
- `app/admin/kalender/edit/[id]/page.tsx`: fetch `kegiatan` and `getCategoriesByModul('kalender', { includeInactive: true })` in parallel via `Promise.all` and pass `categories`.
- `TambahKegiatanForm.tsx` & `EditKegiatanForm.tsx`:
  - Accept optional `categories?: MasterKategoriRecord[]`; manage local `categoryList` state synced via `onCategoriesChange={setCategoryList}`.
  - Replace static `<Select>` with `<DynamicCategoryCombobox id="kategori-select" modul="kalender" name="kategori" showColorPicker value={selectedKategori} onChange={setSelectedKategori} categories={categoryList} onCategoriesChange={setCategoryList} placeholder="Pilih kategori kegiatan" />`.
  - Default `selectedKategori` in `TambahKegiatanForm` to first active item in `categoryList` (fallback `availableCategories[0] || 'Libur Umum'`).
  - Derive top 6 quick category pills from active sorted `categoryList` (or `availableCategories.slice(0, 6)` when `categories` prop is absent), using `getCategoryConfig(cat, categoryList)`.
  - Hidden `<input type="hidden" name="warna" value={resolveCalendarCategoryColorHex(selectedKategori, categoryList)} />`.
  - Live Preview uses `getCategoryConfig(selectedKategori, categoryList)` and `getCategoryBadgeClasses(selectedKategori, categoryList)`.
- `app/admin/kalender/page.tsx`: fetch `kalender_akademik` and `getCategoriesByModul('kalender', { includeInactive: true })` in parallel and pass `categories` to `KalenderManagement`.
- `KalenderManagement.tsx`, `KalenderTable.tsx`, `KalenderMobileList.tsx`: accept optional `categories?: MasterKategoriRecord[]`; build tabs with `mergeKategoriTabs(categories, initialKegiatan.map((k) => k.kategori))` when `categories` is provided (fallback to unique event categories); render dots/badges with `getCategoryConfig(cat, categories)` and `getCategoryBadgeClasses(item.kategori, categories)`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run app/admin/kalender/tambah/__tests__/TambahKegiatanForm.test.tsx app/admin/kalender/edit/[id]/__tests__/EditKegiatanForm.test.tsx components/admin/kalender/__tests__/KalenderManagement.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/admin/kalender/tambah/page.tsx app/admin/kalender/tambah/TambahKegiatanForm.tsx app/admin/kalender/edit/\[id\]/page.tsx app/admin/kalender/edit/\[id\]/EditKegiatanForm.tsx app/admin/kalender/page.tsx components/admin/kalender/KalenderManagement.tsx components/admin/kalender/KalenderTable.tsx components/admin/kalender/KalenderMobileList.tsx app/admin/kalender/tambah/__tests__/TambahKegiatanForm.test.tsx app/admin/kalender/edit/\[id\]/__tests__/EditKegiatanForm.test.tsx components/admin/kalender/__tests__/KalenderManagement.test.tsx
git commit -m "feat(admin-kalender): integrate DynamicCategoryCombobox and dynamic category tabs"
```

---

### Task 4: Integrasi Kategori & Warna Dinamis pada Kalender Publik & Halaman Cetak A4

**Files:**
- Modify: `app/kalender-akademik/page.tsx`
- Modify: `components/kalender/KalenderAkademik.tsx`
- Modify: `components/kalender/CalendarHeaderBar.tsx`
- Modify: `components/kalender/CalendarGridView.tsx`
- Modify: `components/kalender/CalendarAgendaView.tsx`
- Modify: `components/kalender/EventDetailModal.tsx`
- Modify: `components/kalender/UpcomingEventsSection.tsx`
- Modify: `app/kalender-akademik/cetak/page.tsx`
- Modify: `components/kalender/KalenderPrintView.tsx`
- Modify: `app/kalender-akademik/__tests__/page.test.tsx`
- Modify: `components/kalender/__tests__/KalenderAkademik.test.tsx`
- Modify: `components/kalender/__tests__/KalenderPrintView.test.tsx`

**Interfaces:**
- Consumes: `getCategoriesByModul` (`@/lib/services/kategori`), `sortKategoriItems`, `isKategoriActive`, `MasterKategoriRecord` (`@/lib/utils/kategori`), `getCategoryConfig`, `getCategoryBadgeClasses` (`@/lib/constants/calendar`)
- Produces:
  - `KalenderAkademik({ initialEvents?: CalendarEvent[]; initialCategories?: MasterKategoriRecord[] })`
  - Optional prop `masterCategories?: MasterKategoriRecord[]` on `CalendarHeaderBar`, `CalendarGridView`, `CalendarAgendaView`, `EventDetailModal`, `UpcomingEventsSection`
  - `KalenderPrintView({ academicYear, events, referenceDate?, categories?: MasterKategoriRecord[] })`

- [ ] **Step 1: Write failing tests**

- In `app/kalender-akademik/__tests__/page.test.tsx`: handle `from('master_kategori')` in mock Supabase and assert `getCategoriesByModul` data flows through so a custom category badge renders with its token classes (`dark:` included) and custom dot color.
- In `components/kalender/__tests__/KalenderAkademik.test.tsx`: add test asserting (a) filter pill chips in `CalendarHeaderBar` include only categories present in `events` ordered by `master_kategori.urutan` (then Indonesian alphabetical), (b) when `events` is empty, chips fall back to active `initialCategories`, and (c) `CalendarGridView`, `CalendarAgendaView`, `EventDetailModal`, and `UpcomingEventsSection` apply `getCategoryBadgeClasses(cat, masterCategories)` (including `dark:` classes) and custom `dotColor`.
- In `components/kalender/__tests__/KalenderPrintView.test.tsx`: add test asserting custom category legend entries are ordered by `master_kategori.urutan` and render custom `dotColor` in both the legend and agenda table rows.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run app/kalender-akademik/__tests__/page.test.tsx components/kalender/__tests__/KalenderAkademik.test.tsx components/kalender/__tests__/KalenderPrintView.test.tsx`
Expected: FAIL (`initialCategories` / `masterCategories` / `categories` props ignored, legend not sorted by `urutan`, missing dark classes on badges).

- [ ] **Step 3: Implement dynamic category wiring across public calendar & print view**

- `app/kalender-akademik/page.tsx` and `app/kalender-akademik/cetak/page.tsx`: fetch `getCategoriesByModul('kalender', { includeInactive: true })` in parallel with `kalender_akademik` via `Promise.all`; pass `initialCategories` to `KalenderAkademik` and `categories` to `KalenderPrintView`.
- `KalenderAkademik.tsx`: accept `initialCategories?: MasterKategoriRecord[]`; build `categories` chip list from unique `events.map(e => e.kategori)` sorted by matching `urutan` in `initialCategories` (unmatched items sorted after via `localeCompare('id-ID')`), falling back to active sorted `initialCategories` or `availableCategories` when `events` is empty; pass `masterCategories={initialCategories}` to all 5 child components.
- `CalendarHeaderBar.tsx`, `CalendarGridView.tsx`, `CalendarAgendaView.tsx`, `EventDetailModal.tsx`, `UpcomingEventsSection.tsx`: accept `masterCategories?: MasterKategoriRecord[]`; switch inline badge class assembly to `getCategoryBadgeClasses(kategori, masterCategories)` and dot color to `getCategoryConfig(kategori, masterCategories).dotColor`.
- `KalenderPrintView.tsx`: accept `categories?: MasterKategoriRecord[]`; sort legend categories by `master_kategori.urutan` (fallback alphabetical) and resolve `dotColor` via `getCategoryConfig(cat, categories)`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run app/kalender-akademik/__tests__/page.test.tsx components/kalender/__tests__/KalenderAkademik.test.tsx components/kalender/__tests__/KalenderPrintView.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/kalender-akademik/page.tsx app/kalender-akademik/cetak/page.tsx components/kalender/KalenderAkademik.tsx components/kalender/CalendarHeaderBar.tsx components/kalender/CalendarGridView.tsx components/kalender/CalendarAgendaView.tsx components/kalender/EventDetailModal.tsx components/kalender/UpcomingEventsSection.tsx components/kalender/KalenderPrintView.tsx app/kalender-akademik/__tests__/page.test.tsx components/kalender/__tests__/KalenderAkademik.test.tsx components/kalender/__tests__/KalenderPrintView.test.tsx
git commit -m "feat(kalender): wire dynamic master_kategori styles across public calendar and A4 print view"
```

---

### Task 5: Utilitas URL/Query Kategori Berita & Server Actions Berita

**Files:**
- Modify: `lib/utils/berita-archive.ts`
- Modify: `lib/utils/__tests__/berita-archive.test.ts`
- Modify: `app/admin/berita/actions.ts`
- Modify: `app/admin/berita/__tests__/actions.test.ts`

**Interfaces:**
- Produces in `lib/utils/berita-archive.ts`:
  - `MAX_KATEGORI_LENGTH = 60`
  - `BeritaQueryState`: adds `kategori?: string`
  - `RawBeritaSearchParams`: adds `kategori?: string | string[]`
  - `escapeIlikeExact(value: string): string`
  - Updated `parseBeritaSearchParams(params: RawBeritaSearchParams): BeritaQueryState`
  - Updated `buildBeritaUrl(state: Partial<BeritaQueryState>): string`
- Produces in `app/admin/berita/actions.ts`:
  - `UpdateBeritaData`: adds `kategori?: string | null`
  - `updateBeritaAction` normalizes `""` → `null` and omits `kategori` key when `undefined`
  - `createBeritaAction` persists trimmed `kategori` (or `null` when empty), rejects length `> 60`

- [ ] **Step 1: Write failing tests in `lib/utils/__tests__/berita-archive.test.ts` and `app/admin/berita/__tests__/actions.test.ts`**

In `lib/utils/__tests__/berita-archive.test.ts`:
- `MAX_KATEGORI_LENGTH` equals `60`.
- `parseBeritaSearchParams` trims `kategori`, preserves it on both `tab: 'terbaru'` and `tab: 'arsip'`, handles array params (first item), turns empty/whitespace into `undefined`, and treats values longer than 60 characters (`length === 61`) as `undefined` to avoid unintended prefix matching.
- `buildBeritaUrl` includes `kategori` when non-empty on both tabs alongside `tahun`/`bulan`/`q`/`page`, and omits it when empty/undefined.
- `escapeIlikeExact('50%_off\\deal')` returns `'50\\%\\_off\\\\deal'`.

In `app/admin/berita/__tests__/actions.test.ts`:
- `createBeritaAction` stores trimmed `kategori` when provided, stores `null` when absent/whitespace, and rejects `kategori` > 60 chars before storage upload or DB insert.
- `updateBeritaAction` omits `kategori` from `.update(...)` payload when `dataToUpdate.kategori === undefined` (does not clear existing DB category).
- `updateBeritaAction` normalizes `kategori: '   '` or `''` to `null`, trims `'  Pengumuman  '` to `'Pengumuman'`, and rejects length `> 60` chars.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run lib/utils/__tests__/berita-archive.test.ts app/admin/berita/__tests__/actions.test.ts`
Expected: FAIL (`escapeIlikeExact` / `MAX_KATEGORI_LENGTH` missing, `kategori` stripped from `parseBeritaSearchParams`/`buildBeritaUrl`/actions).

- [ ] **Step 3: Implement category support in `lib/utils/berita-archive.ts` and `app/admin/berita/actions.ts`**

- In `lib/utils/berita-archive.ts`: add `MAX_KATEGORI_LENGTH = 60`, `escapeIlikeExact(value)` (`value.replace(/[\\%_]/g, '\\$&')`), `kategori?` on `BeritaQueryState` and `RawBeritaSearchParams`, parse `kategori` (trimmed; `undefined` when empty or `length > MAX_KATEGORI_LENGTH`) preserving it in both tabs, and emit `kategori` in `buildBeritaUrl` when non-empty.
- In `app/admin/berita/actions.ts`: add `kategori: z.string().trim().max(60, "Nama kategori maksimal 60 karakter").nullable().optional()` to `updateBeritaSchema` and `UpdateBeritaData`; in `updateBeritaAction`, map `kategori: parsedData.data.kategori === '' ? null : parsedData.data.kategori` only when `dataToUpdate.kategori !== undefined`; in `createBeritaAction`, trim `formData.get('kategori')` to `string | null`, reject `> 60` chars before uploading image, and insert `kategori`. Do **not** call `isValidActiveCategoryForModul`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run lib/utils/__tests__/berita-archive.test.ts app/admin/berita/__tests__/actions.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/utils/berita-archive.ts lib/utils/__tests__/berita-archive.test.ts app/admin/berita/actions.ts app/admin/berita/__tests__/actions.test.ts
git commit -m "feat(berita): add category URL query utilities, ilike escaping, and optional category persistence"
```

---

### Task 6: Integrasi Kategori Dinamis pada Form Tambah/Edit & Daftar Admin Berita

**Files:**
- Create: `app/admin/berita/tambah/TambahBeritaForm.tsx`
- Modify: `app/admin/berita/tambah/page.tsx`
- Modify: `app/admin/berita/edit/[id]/page.tsx`
- Modify: `app/admin/berita/edit/EditForm.tsx`
- Modify: `app/admin/berita/page.tsx`
- Modify: `components/admin/berita/BeritaTable.tsx`
- Modify: `components/admin/berita/BeritaMobileCard.tsx`
- Modify: `app/admin/berita/tambah/__tests__/page.test.tsx`
- Modify: `app/admin/berita/edit/__tests__/EditForm.test.tsx`
- Modify: `app/admin/berita/__tests__/page.test.tsx`
- Modify: `components/admin/berita/__tests__/BeritaTable.test.tsx`

**Interfaces:**
- Consumes: `getCategoriesByModul('berita', { includeInactive: true })`, `DynamicCategoryCombobox`, `mergeKategoriTabs`, `getKategoriBadgeClasses`, `MasterKategoriRecord`
- Produces:
  - `TambahBeritaForm({ categories?: MasterKategoriRecord[] })`
  - `EditForm({ berita: BeritaData; categories?: MasterKategoriRecord[] })` (`BeritaData` adds `kategori?: string | null`)
  - `BeritaItem` adds `kategori?: string | null`
  - `BeritaTable({ berita: BeritaItem[]; categories?: MasterKategoriRecord[] })`
  - `BeritaMobileCard({ item: BeritaItem; index: number; categories?: MasterKategoriRecord[] })`

- [ ] **Step 1: Write failing tests**

- `app/admin/berita/tambah/__tests__/page.test.tsx`: import `TambahBeritaForm` (and test it renders `DynamicCategoryCombobox` with `allowClear`), update Status selector query from generic `getByRole('combobox')` to `getByLabelText(/Status Publikasi/i)` (since Status and Kategori are both comboboxes), and assert submitting sends `fd.get('kategori')` (both empty `""` and selected category).
- `app/admin/berita/edit/__tests__/EditForm.test.tsx`: update Status selector query to `getByLabelText(/Status/i)`, verify `kategori` initializes from `berita.kategori` (and `null` → `""`), verify `updateBeritaAction` receives `kategori: null` when cleared or trimmed string when set, and verify inactive historical category renders safely (`• Nonaktif`).
- `app/admin/berita/__tests__/page.test.tsx`: mock `master_kategori` / `getCategoriesByModul` and verify `.select` requests `kategori` column and passes `categories` to `BeritaTable`.
- `components/admin/berita/__tests__/BeritaTable.test.tsx`: add items with `kategori: 'Pengumuman'`, `'PPDB'`, and `null`; verify category badges render only when non-null with custom token classes, verify dropdown filter supports `Semua Kategori`, dynamic category options, and `Tanpa Kategori` (only shown when null items exist), and verify search matches `item.kategori`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run app/admin/berita/tambah/__tests__/page.test.tsx app/admin/berita/edit/__tests__/EditForm.test.tsx app/admin/berita/__tests__/page.test.tsx components/admin/berita/__tests__/BeritaTable.test.tsx`
Expected: FAIL (`TambahBeritaForm` missing, `kategori` field/filter/badges not yet implemented).

- [ ] **Step 3: Implement admin Berita forms, Server Component wrappers, and table/card filters**

- Extract client logic from `app/admin/berita/tambah/page.tsx` into `app/admin/berita/tambah/TambahBeritaForm.tsx` accepting optional `categories?: MasterKategoriRecord[]`.
  - Add `kategori: z.string().max(60, "Nama kategori maksimal 60 karakter").optional()` (default `""`) inside Card **"Pengaturan Publikasi"** using `<DynamicCategoryCombobox modul="berita" allowClear placeholder="Pilih kategori berita (opsional)" value={field.value || ''} onChange={field.onChange} categories={categoryList} onCategoriesChange={setCategoryList} disabled={isSubmitting} />`.
  - Give the Status `<SelectTrigger>` an explicit `id`/`aria-label` tied to `<FormLabel>` so `getByLabelText(/Status Publikasi/i)` works cleanly.
  - Append `fd.append('kategori', data.kategori?.trim() || '')` in `onSubmit`.
- Make `app/admin/berita/tambah/page.tsx` an `async` Server Component fetching `getCategoriesByModul('berita', { includeInactive: true })` and rendering `<TambahBeritaForm categories={categories} />`.
- Update `app/admin/berita/edit/[id]/page.tsx` to fetch `berita` and `getCategoriesByModul('berita', { includeInactive: true })` in parallel and pass `categories` to `EditForm`.
- Update `EditForm.tsx` with `kategori?: string | null` on `BeritaData`, `DynamicCategoryCombobox` (`allowClear`), explicit `id`/`aria-label` on Status trigger, and send `kategori: data.kategori?.trim() || null` to `updateBeritaAction`.
- Update `app/admin/berita/page.tsx` to select `'id, judul, ringkasan, tanggal_terbit, image_url, status, kategori'`, fetch `categories` in parallel after auth check, and pass `categories` to `BeritaTable`.
- Update `BeritaMobileCard.tsx` and `BeritaTable.tsx`: add `kategori?: string | null` to `BeritaItem`, add `<Select>` category filter (`'ALL'`, dynamic `mergeKategoriTabs`, and `'NONE'` `"Tanpa Kategori"` when any item lacks category) with `h-10 text-sm sm:h-9 sm:text-xs`, match `kategoriFilter` & `searchQuery` against `item.kategori`, render colored badge (`getKategoriBadgeClasses(item.kategori, categories)`) only when `item.kategori` is non-empty, and reset `kategoriFilter` on *Reset Filter*.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run app/admin/berita/tambah/__tests__/page.test.tsx app/admin/berita/edit/__tests__/EditForm.test.tsx app/admin/berita/__tests__/page.test.tsx components/admin/berita/__tests__/BeritaTable.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/admin/berita/tambah/TambahBeritaForm.tsx app/admin/berita/tambah/page.tsx app/admin/berita/edit/\[id\]/page.tsx app/admin/berita/edit/EditForm.tsx app/admin/berita/page.tsx components/admin/berita/BeritaTable.tsx components/admin/berita/BeritaMobileCard.tsx app/admin/berita/tambah/__tests__/page.test.tsx app/admin/berita/edit/__tests__/EditForm.test.tsx app/admin/berita/__tests__/page.test.tsx components/admin/berita/__tests__/BeritaTable.test.tsx
git commit -m "feat(admin-berita): integrate DynamicCategoryCombobox in forms and category filter in BeritaTable"
```

---

### Task 7: Integrasi Kategori Berita Publik (`/berita`, `BeritaArchiveNav`, Beranda, Detail) & Full Verification Gate

**Files:**
- Modify: `app/berita/page.tsx`
- Modify: `components/berita/BeritaArchiveNav.tsx`
- Modify: `components/home/NewsSection.tsx`
- Modify: `components/home/NewsCard.tsx`
- Modify: `app/berita/[id]/page.tsx`
- Modify: `components/berita/__tests__/BeritaArchiveNav.test.tsx`
- Modify: `app/berita/__tests__/page.test.tsx`
- Modify: `app/berita/[id]/__tests__/page.test.tsx`
- Create: `components/home/__tests__/NewsCard.test.tsx`

**Interfaces:**
- Consumes: `getCategoriesByModul('berita', { includeInactive: true })`, `mergeKategoriTabs`, `getKategoriBadgeClasses`, `getKategoriColorStyle`, `MasterKategoriRecord`, `escapeIlikeExact`, `buildBeritaUrl`, `parseBeritaSearchParams`
- Produces:
  - `BeritaArchiveNav({ state, terbaruCount, arsipCount, yearStats, categories?: MasterKategoriRecord[], categoryOptions?: string[] })`
  - `NewsCard({ item: NewsItem; index: number; isArchived?: boolean; categories?: MasterKategoriRecord[] })` (`NewsItem` adds `kategori?: string | null`)

- [ ] **Step 1: Write failing tests**

- `components/berita/__tests__/BeritaArchiveNav.test.tsx`: assert category filter pills render when `categoryOptions` is non-empty with `shrink-0 whitespace-nowrap min-w-max px-4`, preserve `kategori` across `Berita Terbaru`/`Arsip Berita`, year, and month links (omitting `page`), and render dot color from `categories`.
- `app/berita/__tests__/page.test.tsx`: update mock to handle `columns === "status, tanggal_terbit, kategori"` and `from("master_kategori")`; add tests asserting:
  - `?kategori=PPDB` applies `.ilike("kategori", "PPDB")` and preserves `<input type="hidden" name="kategori" value="PPDB" />` in GET search form.
  - `?kategori=50%_off\test` passes escaped value `50\%\_off\\test` to `.ilike`.
  - When `?kategori=PPDB` is active, `terbaruCount`, `arsipCount`, and `yearStats` are scoped to `PPDB` rows while `categoryOptions` still displays other categories from the unfiltered active tab rows.
  - Empty state displays the active category name and a reset link clearing `kategori` while preserving `tab`/`tahun`/`bulan`/`q`.
- `components/home/__tests__/NewsCard.test.tsx`: verify badge renders with `getKategoriBadgeClasses` when `item.kategori` is set, and does not render any category badge when `item.kategori` is `null`/`undefined`.
- `app/berita/[id]/__tests__/page.test.tsx`: mock `from("master_kategori")`, verify clickable category badge links to `/berita?kategori=...` for published and `/berita?tab=arsip&kategori=...` for archived articles, and renders cleanly when `kategori` is `null`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run components/berita/__tests__/BeritaArchiveNav.test.tsx app/berita/__tests__/page.test.tsx app/berita/\[id\]/__tests__/page.test.tsx components/home/__tests__/NewsCard.test.tsx`
Expected: FAIL (`categoryOptions`/`kategori` props missing, `.ilike("kategori", ...)` not called, `NewsCard` & detail page missing badge).

- [ ] **Step 3: Implement public Berita category filtering and badges**

- `app/berita/page.tsx`:
  - Fetch `categories = await getCategoriesByModul('berita', { includeInactive: true })` in parallel with metadata query `.select("status, tanggal_terbit, kategori").in("status", ["terbit", "arsip"])`.
  - Compute `categoryOptions` via `mergeKategoriTabs(categories, activeTabRows.map((row) => row.kategori))` from rows **unfiltered** by `state.kategori`.
  - When `state.kategori` is set, filter `metaRows` case-insensitively trimmed before computing `terbaruCount`, `arsipCount`, and `yearStats` (leave `?q=` unscoped as before).
  - In `createFilteredQuery`, apply `.ilike("kategori", escapeIlikeExact(state.kategori))` when `state.kategori` is set; add `kategori` to `fetchPaginatedBerita` select list.
  - Preserve `<input type="hidden" name="kategori" value={state.kategori} />` inside `<form method="GET" action="/berita">`.
  - Update Empty State message and reset link for active `state.kategori`.
  - Pass `categories` and `categoryOptions` to `BeritaArchiveNav`, and `categories` to `NewsCard`.
- `BeritaArchiveNav.tsx`: preserve `kategori: state.kategori` in all tab/year/month links; render horizontal swipeable pill bar (`shrink-0 whitespace-nowrap min-w-max px-4`) for `Semua Kategori` + `categoryOptions` (with dot color from `getKategoriColorStyle`) when `categoryOptions && categoryOptions.length > 0`.
- `NewsSection.tsx`: add `kategori` to `.select(...)`, fetch `getCategoriesByModul('berita', { includeInactive: true })` in parallel, pass `categories` to `NewsCard`.
- `NewsCard.tsx`: add optional `kategori?: string | null` on `NewsItem` and `categories?: MasterKategoriRecord[]`; render `<Badge variant="outline">` using `getKategoriBadgeClasses(item.kategori, categories)` only when `item.kategori?.trim()` is non-empty.
- `app/berita/[id]/page.tsx`: fetch `categories = await getCategoriesByModul('berita', { includeInactive: true })` in parallel; render clickable category badge linking to `buildBeritaUrl({ tab: isArchived ? 'arsip' : 'terbaru', kategori: berita.kategori })` when `berita.kategori?.trim()` is non-empty.

- [ ] **Step 4: Run targeted tests to verify they pass**

Run: `npx vitest run components/berita/__tests__/BeritaArchiveNav.test.tsx app/berita/__tests__/page.test.tsx app/berita/\[id\]/__tests__/page.test.tsx components/home/__tests__/NewsCard.test.tsx`
Expected: PASS.

- [ ] **Step 5: Run full verification gate**

Run sequentially:
```bash
npx tsc --noEmit --incremental false && npm run lint && npm test && npm run build
```
Expected: All 4 commands exit with code 0 (zero TypeScript errors, zero lint errors, all Vitest tests pass, Next.js production build succeeds).

- [ ] **Step 6: Commit**

```bash
git add app/berita/page.tsx components/berita/BeritaArchiveNav.tsx components/home/NewsSection.tsx components/home/NewsCard.tsx app/berita/\[id\]/page.tsx components/berita/__tests__/BeritaArchiveNav.test.tsx app/berita/__tests__/page.test.tsx app/berita/\[id\]/__tests__/page.test.tsx components/home/__tests__/NewsCard.test.tsx
git commit -m "feat(berita): add public category filter integrated with archive, home NewsCard, and detail badge"
```
