# Fase 1C — Arsip Berita Admin & Publik (Design Spec)

> **Tanggal:** 3 Desember 2026
> **Status:** Disetujui untuk Perencanaan Implementasi
> **Konteks:** Fase 1C dari [ANALISA_WORKSHOP_20.md](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/docs/ANALISA_WORKSHOP_20.md) (§3.3)

---

## 1. Tujuan & Kebijakan Visibilitas

Memungkinkan admin mengarsipkan berita lama tanpa menghapus dokumentasi sekolah, serta memudahkan publik menelusuri **Arsip Berita terklasifikasi per tahun** dan menavigasi daftar berita dengan **pagination**.

**Kebijakan Status `public.berita` (Opsi 1 — Arsip Publik Terbuka):**

| Status | Beranda (`/`) & Spotlight Modal | Portal (`/portal/pengumuman`) | Tab `Berita Terbaru` (`/berita`) | Tab `Arsip Berita` (`/berita?tab=arsip`) | Detail (`/berita/[id]`) | `sitemap.xml` | RLS `SELECT` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `terbit` | Tampil (terbaru) | Tampil | Tampil | Tidak tampil | Tampil normal | Prioritas `0.6` | Publik + Admin |
| `arsip` | Tidak tampil | Tidak tampil | Tidak tampil | Tampil (diklasifikasi per tahun + sub-filter bulan) | Tampil dengan lencana **"Arsip Berita"** | Prioritas `0.4` | Publik + Admin |
| `draft` | Tidak tampil | Tidak tampil | Tidak tampil | Tidak tampil | `404` (`notFound()`) | Tidak masuk | Hanya Admin |

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
1. Memperketat RLS `public.berita`, menambah composite index `(status, tanggal_terbit DESC, id DESC)`, dan menormalisasi kolom `status` ke `'draft' | 'terbit' | 'arsip'`.
2. Menyediakan tab **Berita Terbaru** & **Arsip Berita** (klasifikasi per tahun + sub-filter bulan opsional saat 1 tahun dipilih), pencarian `?q=`, dan pagination **9 berita/halaman** di `/berita`.
3. Menambahkan manajemen status `arsip` penuh di `/admin/berita` (4 kartu metrik, 4 tab filter, opsi status di form Tambah/Edit, serta tombol cepat **Arsipkan / Terbitkan Kembali** di tabel desktop & kartu mobile) serta menyelaraskan badge status di `/admin`.
4. Memperbarui halaman detail `/berita/[id]` agar mendukung berita `arsip` beserta konteks visual ("Arsip Berita") dan tautan kembali ke `/berita?tab=arsip`.

### Non-Goals
- Tidak menambah kolom `kategori` berita pada Fase 1C (cakupan Fase 2B), namun kontrak URL dan tipe utilitas disiapkan agar mudah menampung `?kategori=` di Fase 2B.
- Tidak mengubah editor rich-text Tiptap, alur upload/kompresi gambar cover, maupun halaman Portal Wali (`/portal/pengumuman`).

### Anti-Goals
- **Nol kebocoran `draft`** ke publik melalui query maupun RLS `public.berita`.
- **Tidak memuat seluruh baris artikel sekaligus** pada halaman publik `/berita`.
- **Tidak memutus tautan lama `/berita/[id]`** (`404`) saat berita diarsipkan.
- **Tidak memecahkan backward compatibility** test maupun komponen eksisting (`NewsCard`, `BeritaTable`, nilai legacy `'published'`/`'archived'`).

---

## 3. Pendekatan yang Dipertimbangkan & Dipilih

### Pendekatan 1 — Server-Driven Query & URL SearchParams + Utilitas Murni + Migrasi RLS *(Dipilih)*
- Pagination (`.range(from, to)` + `{ count: 'exact' }`) dan filter tanggal dilakukan langsung di query Supabase pada Server Component `app/berita/page.tsx`.
- Ringkasan jumlah per tab dan klasifikasi arsip per tahun/bulan dihitung oleh utilitas murni `lib/utils/berita-archive.ts` dari query metadata ringan (`select('status, tanggal_terbit')` dengan `status IN ('terbit', 'arsip')`).
- Keamanan visibilitas dijamin di level database melalui RLS `public.berita`.
- **Kelebihan:** Payload ringan meski ratusan berita, URL shareable (`/berita?tab=arsip&tahun=2025&page=2`), siap disambungkan dengan `?kategori=` di Fase 2B, dan konsisten dengan arsitektur Server Component.

### Pendekatan 2 — Client-Side Filtering seluruh data *(Ditolak)*
- Mengirim seluruh artikel sekaligus ke browser berlawanan dengan tujuan performa pagination.

### Pendekatan 3 — Sub-rute terpisah (`/berita/arsip/[tahun]`) + RPC Postgres *(Ditolak)*
- Menduplikasi tata letak pencarian/pagination dan terlalu kompleks untuk skala berita madrasah dibandingkan satu rute `/berita` berbasis query params.

---

## 4. Kontrak Database & Utilitas Inti

### A. Migrasi Database (`supabase/migrations/20261203000000_berita_archive_rls_and_index.sql`)
- Normalisasi data eksisting sebelum menambah constraint:
  - `'published'` → `'terbit'`
  - `'archived'` → `'arsip'`
  - `NULL` atau nilai lain di luar `('draft', 'terbit', 'arsip')` → `'draft'`
- Atur `ALTER TABLE public.berita ALTER COLUMN status SET DEFAULT 'draft', ALTER COLUMN status SET NOT NULL;` dan `CHECK (status IN ('draft', 'terbit', 'arsip'))`.
- Perbarui RLS `SELECT` pada `public.berita`:
  - `"Public read published and archived berita"` (`FOR SELECT USING (status IN ('terbit', 'arsip'))`)
  - `"Admin read all berita"` (`FOR SELECT USING (public.is_admin((SELECT auth.uid())))`)
  - Pertahankan policy `INSERT`, `UPDATE`, `DELETE` admin eksisting.
- Tambah index performa: `CREATE INDEX IF NOT EXISTS idx_berita_status_tanggal_terbit ON public.berita (status, tanggal_terbit DESC, id DESC);`.

### B. Utilitas Murni (`lib/utils/berita-archive.ts`)
- **Konstanta & Tipe:**
  - `BERITA_STATUSES = ['draft', 'terbit', 'arsip'] as const`
  - `BeritaStatus = (typeof BERITA_STATUSES)[number]`
  - `BeritaTab = 'terbaru' | 'arsip'`
  - `BERITA_PAGE_SIZE = 9`
  - `ArchiveMonthStat`, `ArchiveYearStat`, `BeritaQueryState`, `RawBeritaSearchParams`, `DateRangeISO`, `PaginationMeta`
- **Fungsi:**
  - `normalizeBeritaStatus(status?: string | null): BeritaStatus`: menormalisasi `'published'` → `'terbit'`, `'archived'` → `'arsip'`, `'terbit'`/`'arsip'`/`'draft'` apa adanya, selainnya → `'draft'`.
  - `getBeritaStatusLabel(status?: string | null): string`: `'Diterbitkan'` | `'Diarsipkan'` | `'Draft'`.
  - `parseBeritaSearchParams(params: RawBeritaSearchParams): BeritaQueryState`: parsing aman untuk `tab` (`'terbaru' | 'arsip'`), `tahun` (2000–2100), `bulan` (1–12, hanya dipertahankan jika `tahun` valid), `q` (trimmed string), `page` (integer ≥ 1). Jika `tahun` valid tanpa `tab`, otomatis `tab = 'arsip'`.
  - `getDateRangeForPeriod(tahun: number, bulan?: number): DateRangeISO`: mengembalikan `{ startDate, endDate }` format ISO `YYYY-MM-DD` akurat termasuk tahun kabisat tanpa konversi UTC `Date`.
  - `buildArchiveYearStats(rows: Array<{ tanggal_terbit?: string | null }>): ArchiveYearStat[]`: mengelompokkan arsip per tahun (urut menurun) beserta rincian bulan (`bulan` 1–12, `label` Bahasa Indonesia, `count`, urut menurun). Parsing `YYYY-MM-DD` via string slicing agar bebas pergeseran timezone.
  - `clampPage(page: number, totalItems: number, pageSize?: number): PaginationMeta`: mengembalikan `{ page, totalPages, totalItems, pageSize, from, to }` untuk query `.range(from, to)`.
  - `buildBeritaUrl(state: Partial<BeritaQueryState>): string`: membentuk URL `/berita` yang ringkas dengan menghilangkan parameter default (`tab='terbaru'`, `page=1`, `q=''`).
  - `getVisiblePageNumbers(currentPage: number, totalPages: number): Array<number | 'ellipsis'>`: daftar nomor halaman ringkas untuk komponen pagination.

---

## 5. Rancangan UI & Integrasi

### A. Publik (`app/berita/page.tsx`, `app/berita/[id]/page.tsx`, `NewsCard.tsx`, `sitemap.ts`)
1. **`app/berita/page.tsx`:**
   - Query metadata ringan (`.select('status, tanggal_terbit').in('status', ['terbit', 'arsip'])`) untuk menghitung jumlah badge tab (`Berita Terbaru (N)`, `Arsip Berita (M)`) dan daftar tahun/bulan arsip via `buildArchiveYearStats`.
   - Query utama memfilter `status = 'terbit'` (tab `terbaru`) atau `status = 'arsip'` (tab `arsip`), plus filter `tanggal_terbit` (`gte`/`lte` dari `getDateRangeForPeriod` jika `tahun` aktif), `ilike('judul', ...)` jika `q` aktif, urut `tanggal_terbit DESC, id DESC`, serta `.range(from, to)` dengan `{ count: 'exact' }`. Jika `page` dari URL melebihi `totalPages` untuk hasil terfilter, lakukan re-clamp dan muat ulang halaman terakhir yang valid.
   - Form pencarian mempertahankan `tab`, `tahun`, `bulan` aktif lewat hidden input dan mereset `page` ke `1`.
2. **`components/berita/BeritaArchiveNav.tsx`:**
   - Tab pill horizontal mobile-safe (`shrink-0 whitespace-nowrap min-w-max px-4`) untuk **Berita Terbaru** & **Arsip Berita**.
   - Saat tab `Arsip Berita` aktif: tampilkan bar klasifikasi **Arsip per Tahun** (`Semua Tahun (M)`, `2026 (x)`, `2025 (y)`, ...) dan sub-filter **Bulan** ketika 1 tahun dipilih.
3. **`components/berita/BeritaPagination.tsx`:**
   - Navigasi `< Sebelumnya`, nomor halaman (`getVisiblePageNumbers`), `Berikutnya >`, dan indikator rentang item (mis. *"Menampilkan 1–9 dari 24 berita"*).
4. **`components/home/NewsCard.tsx`:**
   - Tambah prop opsional `isArchived?: boolean` untuk menampilkan lencana halus **"Arsip"** di sudut kartu (tampilan Beranda tetap tidak berubah).
5. **`app/berita/[id]/page.tsx`:**
   - Query halaman dan `generateMetadata` memakai `.in('status', ['terbit', 'arsip'])`.
   - Jika `status === 'arsip'`, tampilkan lencana **"Arsip Berita"** + catatan informatif bahwa artikel berada di arsip, dan arahkan link *"Kembali ke Arsip Berita"* ke `/berita?tab=arsip`.
6. **`app/sitemap.ts`:**
   - Tambahkan rute statis `/berita` dan ubah query berita menjadi `.in('status', ['terbit', 'arsip'])` (prioritas `0.6` untuk `terbit`, `0.4` untuk `arsip`).

### B. Admin (`app/admin/berita/*` & `app/admin/page.tsx`)
1. **`app/admin/berita/actions.ts`:**
   - Tambah `updateBeritaStatusAction(beritaId: number, status: BeritaStatus)` berpelindung cek sesi & role (`super_admin`, `admin`, `admin_tu`) + validasi Zod `'draft' | 'terbit' | 'arsip'`.
   - Validasi status pada `createBeritaAction` dan `updateBeritaAction` memakai skema Zod status yang sama.
   - Buat helper `revalidateBeritaRoutes(beritaId?: number)` untuk me-revalidate `/admin/berita`, `/admin`, `/berita`, `/`, dan `/berita/${beritaId}` (plus `/admin/berita/edit/${beritaId}`).
2. **`components/admin/berita/ArchiveStatusButton.tsx`:**
   - Tombol cepat 1 klik **Arsipkan** (untuk status `terbit`/`draft`) atau **Terbitkan** (untuk status `arsip`) dengan status loading, pesan `toast.success`/`toast.error`, dan `router.refresh()`.
3. **`components/admin/berita/BeritaTable.tsx` & `BeritaMobileCard.tsx`:**
   - 4 kartu metrik (`Total Berita`, `Diterbitkan`, `Draft`, `Arsip`) dan 4 tab filter pill (`shrink-0 whitespace-nowrap min-w-max px-4`).
   - Dukungan lencana status `Arsip` (menggunakan `normalizeBeritaStatus`) serta integrasi `ArchiveStatusButton` di kolom aksi tabel desktop dan kartu mobile.
4. **`app/admin/berita/tambah/page.tsx`, `app/admin/berita/edit/EditForm.tsx`, & `app/admin/page.tsx`:**
   - Perluas `z.enum(["draft", "terbit", "arsip"])` dan tambahkan `<SelectItem value="arsip">Diarsipkan</SelectItem>` pada form Tambah & Edit.
   - Selaraskan `getNewsStatusColor` dan `getNewsStatusText` di `app/admin/page.tsx` dengan `'arsip'`.

---

## 6. Batasan & Verifikasi Wajib

- **Git Branch:** `feat/fase-1c-arsip-berita` dibuat dari `development`.
- **TDD First:** Tulis unit/component test Vitest sebelum implementasi produksi pada tiap tugas.
- **Strict TypeScript:** Tidak ada `any` pada kode produksi maupun interface baru.
- **Verifikasi Akhir:** `npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, dan `npm run build` wajib lulus tanpa error.
