# Fase 2B — Master Kategori Dinamis Lintas Modul (Design Spec)

> **Tanggal:** 4 Desember 2026
> **Status:** Disetujui untuk Perencanaan Implementasi
> **Konteks:** Fase 2B dari [ANALISA_WORKSHOP_20.md](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/docs/ANALISA_WORKSHOP_20.md) (§4.2)
> **Strategi Pengiriman (2 PR Bertahap — Opsi 1):**
> - **PR 2B-1 (`feat/fase-2b-1-master-kategori-fondasi`)**: Fondasi DB `public.master_kategori` + kolom `kategori` pada `berita` & `prestasi`, shared layer (konstanta, validasi Zod, utilitas, service, Server Actions), komponen UI reusable `DynamicCategoryCombobox` & `ManageKategoriDialog`, serta integrasi penuh modul **Galeri**, **Ruang Perspektif**, dan **Prestasi** (admin & publik).
> - **PR 2B-2 (`feat/fase-2b-2-master-kategori-kalender-berita`)**: Integrasi modul **Kalender Akademik** dan **Berita** di atas fondasi PR 2B-1 tanpa migrasi DB baru.

---

## 1. Tujuan & Kebijakan Operasional

Menggantikan daftar kategori statis yang saat ini di-hardcode di kode (Kalender Akademik, Galeri Foto, Ruang Perspektif) serta menambahkan dukungan kategori dinamis pada modul **Berita** dan **Prestasi**, melalui satu tabel master data terpadu `public.master_kategori` dan komponen combobox reusable `DynamicCategoryCombobox`. Admin madrasah dapat mencari, memilih, menambah kategori baru secara *inline*, mengubah nama/urutan/warna dengan sinkronisasi otomatis ke data lama, menonaktifkan kategori usang, atau menghapus kategori kosong langsung dari form modul terkait.

### Matriks Kebijakan Status & Aksi Kategori

| Kondisi / Aksi | `DynamicCategoryCombobox` (Form Admin) | Modal `"Kelola Kategori"` | Dropdown Publik (`/ruang-perspektif/kirim`) | Filter & Tampilan Publik / Admin | Data Historis di Tabel Modul |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Aktif (`is_active = true`)** | Tampil sebagai opsi yang dapat dipilih dan dicari | Tampil default; dapat diedit, dinonaktifkan, atau dihapus (bila pemakaian `0`) | Tampil sebagai opsi valid; divalidasi di server | Tampil di filter & badge | Tampil normal |
| **Nonaktif (`is_active = false`)** | Disembunyikan dari pilihan baru; bila record lama yang sedang diedit memakai kategori ini, tampil sebagai opsi *disabled* berlabel `• Nonaktif` agar nilai saat ini tetap terbaca | Tampil saat toggle *"Tampilkan Nonaktif"* aktif; dapat dipulihkan (`is_active = true`) atau dihapus (bila pemakaian `0`) | Tidak tampil & ditolak di `submitOpiniAction` | Tetap tampil di badge record lama; muncul di tab filter bila ada data historis yang masih memakainya | Tetap utuh (tidak dihapus/diubah otomatis) |
| **Rename (`nama` diubah)** | Otomatis merefresh daftar & nilai terpilih jika sedang dipilih | Menyimpan perubahan `nama`; menampilkan catatan bahwa seluruh data terkait ikut tersinkronisasi | Langsung memakai nama baru | Otomatis menampilkan nama baru tanpa label yatim | Trigger DB `AFTER UPDATE` otomatis menyinkronkan `kategori` pada seluruh baris modul terkait secara atomik |
| **Hapus Permanen** | — | Tombol hapus aktif **hanya jika `usageCount === 0`** dengan `AlertDialog` konfirmasi; jika `usageCount > 0`, diarahkan memakai **Nonaktifkan** | — | — | Ditolak oleh guard Server Action & trigger DB `BEFORE DELETE` (`ERRCODE = '23503'`) selama masih ada `>= 1` baris pemakai |
| **Akses Publik** | — | Tidak dapat diakses publik | Hanya boleh memilih kategori aktif dari DB; dilarang membuat kategori baru | Hanya membaca (`SELECT`) `master_kategori` | — |

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
1. **Fondasi Database (`20261204120000_master_kategori_dinamis.sql`)**:
   - Membuat tabel `public.master_kategori` dengan diskriminator `modul`, constraint unik *case-insensitive trimmed* per modul, token warna WCAG AA, urutan tampil, dan status `is_active`.
   - Menambahkan kolom nullable `kategori TEXT` pada `public.berita` dan `public.prestasi` beserta index pada kolom `kategori` di kelima tabel modul.
   - Memasang trigger atomik PostgreSQL untuk sinkronisasi rename (`AFTER UPDATE`) dan proteksi hapus kategori yang masih dipakai (`BEFORE DELETE`).
   - Melakukan seed idempoten kategori bawaan lintas 5 modul + auto-import `SELECT DISTINCT` kategori eksisting dari data produksi (`kalender_akademik`, `galeri`, `opini_perspektif`).
2. **Shared Layer Terpusat**:
   - Menyediakan konstanta & token warna WCAG AA (`lib/constants/kategori.ts`), utilitas murni (`lib/utils/kategori.ts`), validasi Zod (`lib/validations/kategori.ts`), service query (`lib/services/kategori.ts`), dan Server Actions CRUD (`app/admin/actions/kategori.ts`) dengan guard `requireAdminSession()` (`lib/auth/guard.ts`) dan `recordAuditLog(...)` (`lib/auth/guards.ts`).
3. **UI Reusable Admin (`DynamicCategoryCombobox` & `ManageKategoriDialog`)**:
   - Dibangun di atas primitif `components/ui/` eksisting tanpa menambah dependency npm baru (`cmdk` atau `@radix-ui/react-popover`).
   - Mendukung pencarian, tambah kategori inline (+ pemilih preset warna untuk modul `kalender`), penandaan opsi nonaktif (`• Nonaktif`), serta dialog kelola kategori per modul.
4. **Integrasi Penuh 3 Modul di PR 2B-1**:
   - **Galeri**: mengganti `KATEGORI_PILIHAN` & `KATEGORI_TABS` statis, mendukung tambah/edit foto dengan kategori dinamis, badge warna konsisten, serta hardcode removal di `GaleriAdminHub` & `GaleriUploadForm` / `EditImageButton`.
   - **Ruang Perspektif**: mengganti `z.enum(KATEGORI_OPINI_LIST)` menjadi validasi dinamis terhadap kategori aktif modul `'ruang_perspektif'`, mengubah `OpiniAdminEditor` ke `DynamicCategoryCombobox`, dan menambahkan filter `?kategori=` di `/ruang-perspektif` (berdampingan dengan `?peran=`).
   - **Prestasi**: mengaktifkan field `kategori` opsional/nullable pada form Tambah & Edit Prestasi, filter & badge kategori di tabel/daftar admin (`PrestasiManagement`, `PrestasiTable`, `PrestasiMobileList`), serta badge & filter kategori publik di `components/tentang-kami/Achievements.tsx`.
5. **Kontrak Lanjutan PR 2B-2**:
   - Menyiapkan pondasi yang langsung siap dipakai modul **Kalender Akademik** dan **Berita** pada PR 2B-2 tanpa migrasi database tambahan.

### Non-Goals
- **Tidak mengubah `prestasi.tingkat`**: Jenjang kejuaraan (`Internasional`, `Nasional`, `Provinsi`, `Kabupaten`, `Kecamatan`, `Internal`) tetap menggunakan `TINGKAT_PRESTASI_OPTIONS` di `lib/constants/prestasi.ts`.
- **Tidak membuat halaman/menu sidebar terpisah `/admin/kategori`**: Pengelolaan kategori dilakukan langsung dari form modul via tombol `⚙ Kelola` (`ManageKategoriDialog`), sesuai keputusan Opsi 1.
- **Tidak mengganti kolom `kategori TEXT` menjadi `kategori_id UUID` FK**: Tetap memakai `kategori TEXT` agar 100% kompatibel dengan query publik eksisting, export/import spreadsheet Fase 3, dan test eksisting.
- **Tidak menambah dependency npm baru**: Tidak menginstal `cmdk`, `@radix-ui/react-popover`, atau library UI eksternal lain.
- **Tidak mem-backfill paksa data lama `berita` & `prestasi`**: Data eksisting sebelum fitur ini tetap `kategori = NULL` dan tampil aman tanpa error.
- **Tidak mengubah modul Kalender & Berita di PR 2B-1**: Kedua modul tersebut dikerjakan pada PR 2B-2 (`feat/fase-2b-2-master-kategori-kalender-berita`), kecuali penambahan kolom `berita.kategori` di migrasi DB PR 2B-1 agar skema tuntas dalam satu migrasi.

### Anti-Goals
- **Nol kategori yatim (*orphan*) saat rename**: Perubahan `nama` pada `master_kategori` wajib menyinkronkan seluruh baris terkait di tabel modul target dalam transaksi database yang sama.
- **Nol penghapusan kategori terpakai**: Kategori yang masih direferensikan oleh `>= 1` data di modul target tidak boleh bisa dihapus permanen lewat UI, Server Action, maupun query SQL langsung.
- **Nol pembuatan kategori arbitrer oleh publik**: Pengguna publik (`/ruang-perspektif/kirim`) tidak pernah bisa menyisipkan kategori baru ke `master_kategori` atau mengirim kategori nonaktif/tidak terdaftar.
- **Nol CSS class dinamis yang rawan ter-purge Tailwind**: Seluruh badge warna harus menggunakan peta literal kelas Tailwind WCAG AA dari `KATEGORI_COLOR_TOKENS`.

---

## 3. Pendekatan yang Dipertimbangkan & Dipilih (Approaches)

### A. Arsitektur Skema Database
| Pendekatan | Deskripsi | Trade-off | Keputusan |
| :--- | :--- | :--- | :--- |
| **Single Unified Table `public.master_kategori` + `kategori TEXT`** | Satu tabel master dengan diskriminator `modul` sementara tabel modul tetap menyimpan nama kategori `TEXT`. | Rename kategori harus menyinkronkan nilai `TEXT` ke tabel anak; jauh lebih ringan, tidak memecah query/test lama, siap untuk Fase 3. | **Dipilih** |
| **Relasi FK `kategori_id UUID` di tiap tabel** | Mengganti kolom `kategori TEXT` menjadi foreign key `UUID`. | Rename otomatis tanpa update tabel anak, tetapi mematahkan banyak query, komponen, dan test eksisting. | Ditolak |
| **5 Tabel Terpisah (`kategori_galeri`, dst.)** | Satu tabel master tersendiri untuk tiap modul. | Terisolasi penuh, tetapi menduplikasi migrasi, RLS, Server Actions, dan UI admin hingga 5x. | Ditolak |

### B. Strategi Rename & Proteksi Hapus
| Pendekatan | Deskripsi | Trade-off | Keputusan |
| :--- | :--- | :--- | :--- |
| **PostgreSQL Trigger Atomik (`AFTER UPDATE` + `BEFORE DELETE`) + Guard Server Action** | Mutasi lewat `supabase.from('master_kategori')` disertai guard ramah di Server Action dan trigger atomik di DB (konsisten dengan Fase 2A). | Trigger SQL tidak berjalan pada mock test Vitest sehingga wajib diverifikasi via test kontrak migrasi SQL & uji DB lokal. | **Dipilih** |
| **Transactional RPC (`supabase.rpc`)** | Membungkus rename & hapus ke stored procedure terpisah. | Menyimpang dari pola `supabase.from(...)` di repo ini dan tidak melindungi mutasi langsung di luar RPC. | Ditolak |
| **Checkbox Opsional / Tanpa Rename Sinkron** | Membiarkan data lama tidak ikut berubah saat rename atau melarang rename. | Berisiko meninggalkan kategori yatim di filter publik atau menyulitkan perbaikan typo. | Ditolak |

### C. UX Pengelolaan Kategori
| Pendekatan | Deskripsi | Trade-off | Keputusan |
| :--- | :--- | :--- | :--- |
| **Inline `+ Tambah` di Combobox + Modal `"Kelola Kategori"` per modul (Opsi 1)** | Admin memilih, mencari, menambah cepat, dan mengelola kategori modul tanpa keluar dari form. | Tidak ada satu layar rekap lintas 5 modul sekaligus, namun paling ringkas dan tanpa menambah menu sidebar. | **Dipilih** |
| **Halaman Terpusat `/admin/kategori` saja (Opsi 2)** | Manajemen kategori dipusatkan ke halaman admin baru dengan 5 tab. | Memaksa admin pindah halaman saat merapikan kategori dan menambah item navigasi baru. | Ditolak |
| **Keduanya (Modal + Halaman Terpusat) (Opsi 3)** | Menyediakan modal per modul sekaligus halaman terpusat. | Terlalu luas untuk cakupan PR 2B-1 dan menduplikasi jalur UX yang sama. | Ditolak |

### D. Strategi Pengiriman PR
- **Dipilih (Opsi 1): 2 PR Bertahap** — PR 2B-1 menyelesaikan fondasi DB/shared/combobox + 3 modul bebas konflik (`galeri`, `ruang_perspektif`, `prestasi`), lalu PR 2B-2 mengintegrasikan `kalender` dan `berita`.
- **Ditolak:** 1 PR penuh untuk 5 modul sekaligus karena memperbesar diff secara signifikan dan meningkatkan risiko regresi lintas modul.

---

## 4. Kontrak Database (`supabase/migrations/20261204120000_master_kategori_dinamis.sql`)

### 4.1 Tabel `public.master_kategori`
```sql
CREATE TABLE IF NOT EXISTS public.master_kategori (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  modul TEXT NOT NULL CHECK (modul IN ('kalender', 'galeri', 'berita', 'prestasi', 'ruang_perspektif')),
  nama TEXT NOT NULL CHECK (BTRIM(nama) <> ''),
  slug TEXT NOT NULL CHECK (BTRIM(slug) <> ''),
  warna TEXT NOT NULL DEFAULT '#3b82f6',
  color_token TEXT NOT NULL DEFAULT 'slate' CHECK (
    color_token IN ('rose', 'red', 'amber', 'emerald', 'teal', 'cyan', 'sky', 'blue', 'indigo', 'purple', 'fuchsia', 'pink', 'slate')
  ),
  urutan INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);
```

**Indexes pada `public.master_kategori`:**
- `CREATE UNIQUE INDEX IF NOT EXISTS idx_master_kategori_modul_nama_unique ON public.master_kategori (modul, LOWER(BTRIM(nama)));`
- `CREATE UNIQUE INDEX IF NOT EXISTS idx_master_kategori_modul_slug_unique ON public.master_kategori (modul, LOWER(BTRIM(slug)));`
- `CREATE INDEX IF NOT EXISTS idx_master_kategori_modul_active_sort ON public.master_kategori (modul, is_active, urutan, nama);`

### 4.2 Penambahan Kolom & Index pada Tabel Modul
```sql
ALTER TABLE public.berita ADD COLUMN IF NOT EXISTS kategori TEXT;
ALTER TABLE public.prestasi ADD COLUMN IF NOT EXISTS kategori TEXT;

CREATE INDEX IF NOT EXISTS idx_berita_kategori ON public.berita (LOWER(BTRIM(kategori))) WHERE kategori IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_prestasi_kategori ON public.prestasi (LOWER(BTRIM(kategori))) WHERE kategori IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_galeri_kategori ON public.galeri (LOWER(BTRIM(kategori))) WHERE kategori IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_opini_perspektif_kategori ON public.opini_perspektif (LOWER(BTRIM(kategori))) WHERE kategori IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_kalender_akademik_kategori ON public.kalender_akademik (LOWER(BTRIM(kategori))) WHERE kategori IS NOT NULL;
```
*(Data eksisting `berita` dan `prestasi` tetap `NULL` — tidak dipaksa backfill).*

### 4.3 Triggers Atomik (`SET search_path = public`)
1. **`public.set_master_kategori_updated_at()`** (`BEFORE UPDATE ON public.master_kategori`):
   Mengisi `NEW.updated_at := timezone('utc'::text, now());`.
2. **`public.sync_modul_kategori_on_rename()`** (`AFTER UPDATE OF nama, warna ON public.master_kategori`, `SECURITY DEFINER`, `SET search_path = public`):
   - Apabila `LOWER(BTRIM(OLD.nama)) IS DISTINCT FROM LOWER(BTRIM(NEW.nama))` atau `OLD.nama IS DISTINCT FROM NEW.nama`:
     - `'kalender'` $\rightarrow$ `UPDATE public.kalender_akademik SET kategori = NEW.nama, warna = NEW.warna WHERE LOWER(BTRIM(kategori)) = LOWER(BTRIM(OLD.nama));`
     - `'galeri'` $\rightarrow$ `UPDATE public.galeri SET kategori = NEW.nama WHERE LOWER(BTRIM(kategori)) = LOWER(BTRIM(OLD.nama));`
     - `'berita'` $\rightarrow$ `UPDATE public.berita SET kategori = NEW.nama WHERE LOWER(BTRIM(kategori)) = LOWER(BTRIM(OLD.nama));`
     - `'prestasi'` $\rightarrow$ `UPDATE public.prestasi SET kategori = NEW.nama WHERE LOWER(BTRIM(kategori)) = LOWER(BTRIM(OLD.nama));`
     - `'ruang_perspektif'` $\rightarrow$ `UPDATE public.opini_perspektif SET kategori = NEW.nama WHERE LOWER(BTRIM(kategori)) = LOWER(BTRIM(OLD.nama));`
   - Apabila hanya `warna` berubah untuk `NEW.modul = 'kalender'`, perbarui juga `kalender_akademik.warna = NEW.warna WHERE LOWER(BTRIM(kategori)) = LOWER(BTRIM(NEW.nama))`.
3. **`public.prevent_delete_used_master_kategori()`** (`BEFORE DELETE ON public.master_kategori`, `SECURITY DEFINER`, `SET search_path = public`):
   - Menghitung `v_usage_count` baris pada tabel modul sesuai `OLD.modul` dengan kondisi `LOWER(BTRIM(kategori)) = LOWER(BTRIM(OLD.nama))`.
   - Jika `v_usage_count > 0`, melempar `RAISE EXCEPTION 'Kategori "%" masih digunakan oleh % data dan tidak dapat dihapus permanen.', OLD.nama, v_usage_count USING ERRCODE = '23503';`.

### 4.4 RLS & Permissions
```sql
ALTER TABLE public.master_kategori ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.master_kategori TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.master_kategori TO authenticated;

DROP POLICY IF EXISTS "Public read master_kategori" ON public.master_kategori;
CREATE POLICY "Public read master_kategori"
  ON public.master_kategori
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admin manage master_kategori" ON public.master_kategori;
CREATE POLICY "Admin manage master_kategori"
  ON public.master_kategori
  FOR ALL
  TO authenticated
  USING (public.is_admin((SELECT auth.uid())))
  WITH CHECK (public.is_admin((SELECT auth.uid())));
```

### 4.5 Seed Idempoten & Auto-Import Data Produksi
Seluruh seed menggunakan `ON CONFLICT DO NOTHING` (berdasarkan `idx_master_kategori_modul_nama_unique` / `idx_master_kategori_modul_slug_unique`):
1. **`kalender` (13 kategori dari `calendarCategoryConfigs`):**
   `Libur Umum` (`rose`, `#e11d48`), `Masa Pengenalan Lingkungan Sekolah` (`amber`, `#d97706`), `Parenting` (`blue`, `#2563eb`), `Lomba HUT RI` (`red`, `#dc2626`), `Kegiatan Sekolah` (`emerald`, `#16a34a`), `Libur Khusus Hari Guru` (`teal`, `#0d9488`), `Market Day` (`indigo`, `#4f46e5`), `Hari Raya Nasional` (`purple`, `#9333ea`), `Libur Semester` (`sky`, `#0284c7`), `Libur Ramadhan` (`pink`, `#db2777`), `Libur Hari Raya` (`fuchsia`, `#c026d3`), `Penyerahan Siswa` (`cyan`, `#0891b2`), `Penerimaan LHB` (`amber`, `#d97706`).
2. **`galeri` (5 kategori awal, tanpa `'Bermain'` sebagai default baru, menyertakan `'Berita'` karena auto-insert dari `createBeritaAction`):**
   `Kegiatan Belajar` (`sky`, `#0284c7`), `Seni & Kreativitas` (`purple`, `#9333ea`), `Ibadah` (`emerald`, `#16a34a`), `Acara Khusus` (`amber`, `#d97706`), `Berita` (`blue`, `#2563eb`).
3. **`ruang_perspektif` (5 kategori dari `KATEGORI_OPINI_LIST`):**
   `Pola Asuh & Parenting` (`blue`, `#2563eb`), `Pendidikan & Karakter` (`emerald`, `#16a34a`), `Inovasi Pembelajaran` (`indigo`, `#4f46e5`), `Kisah Inspiratif` (`amber`, `#d97706`), `Opini Bebas` (`slate`, `#64748b`).
4. **`berita` (5 kategori awal):**
   `Pengumuman` (`amber`, `#d97706`), `Kegiatan Madrasah` (`emerald`, `#16a34a`), `Prestasi` (`purple`, `#9333ea`), `PPDB` (`blue`, `#2563eb`), `Artikel Islami` (`teal`, `#0d9488`).
5. **`prestasi` (5 kategori awal):**
   `Akademik` (`blue`, `#2563eb`), `Keagamaan & Tahfidz` (`emerald`, `#16a34a`), `Olahraga` (`amber`, `#d97706`), `Seni & Budaya` (`purple`, `#9333ea`), `Keterampilan & Ekstrakurikuler` (`cyan`, `#0891b2`).
6. **Auto-Import Data Produksi Eksisting (`ON CONFLICT DO NOTHING`):**
   - `INSERT INTO public.master_kategori (modul, nama, slug, warna, color_token, urutan, is_active)` dari `SELECT DISTINCT BTRIM(kategori)` yang non-kosong pada `kalender_akademik`, `galeri` (sehingga `'Bermain'` ikut otomatis bila memang dipakai foto lama di produksi), dan `opini_perspektif` dengan `color_token = 'slate'`, `warna = '#64748b'`, `urutan = 99`, `is_active = true`.
   - Pembuatan `slug` di SQL menggunakan ekspresi deterministik `TRIM(BOTH '-' FROM regexp_replace(LOWER(BTRIM(kategori)), '[^a-z0-9]+', '-', 'g'))` (dengan fallback `'kategori'` bila kosong).

---

## 5. Kontrak Shared Layer

### 5.1 Konstanta (`lib/constants/kategori.ts`)
- `KATEGORI_MODUL_LIST = ['kalender', 'galeri', 'berita', 'prestasi', 'ruang_perspektif'] as const`
- `export type KategoriModul = (typeof KATEGORI_MODUL_LIST)[number]`
- `KATEGORI_COLOR_TOKENS`: 13 preset token warna (`rose`, `red`, `amber`, `emerald`, `teal`, `cyan`, `sky`, `blue`, `indigo`, `purple`, `fuchsia`, `pink`, `slate`), masing-masing berisi:
  `{ token, label, dotColor, badgeClass }` — seluruh string Tailwind class ditulis literal lengkap (mis. `bg-sky-500/10 text-sky-700 border-sky-500/30 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/60`) agar aman dari Tailwind purging dan memenuhi kontras WCAG AA di light & dark mode.
- `MODUL_TABLE_MAP`: memetakan setiap `KategoriModul` ke `{ table: string; label: string; revalidatePaths: string[] }`:
  - `kalender`: `{ table: 'kalender_akademik', label: 'Kalender Akademik', revalidatePaths: ['/admin/kalender', '/kalender-akademik', '/kalender-akademik/cetak'] }`
  - `galeri`: `{ table: 'galeri', label: 'Galeri Foto', revalidatePaths: ['/admin/galeri', '/admin/galeri/tambah', '/galeri'] }`
  - `berita`: `{ table: 'berita', label: 'Berita & Artikel', revalidatePaths: ['/admin/berita', '/berita'] }`
  - `prestasi`: `{ table: 'prestasi', label: 'Prestasi Siswa', revalidatePaths: ['/admin/akademik/prestasi', '/admin/akademik/prestasi/tambah', '/tentang-kami'] }`
  - `ruang_perspektif`: `{ table: 'opini_perspektif', label: 'Ruang Perspektif', revalidatePaths: ['/admin/ruang-perspektif', '/ruang-perspektif', '/ruang-perspektif/kirim'] }`
- `DEFAULT_KATEGORI_BY_MODUL`: array fallback default untuk tiap modul (digunakan saat DB kosong/error atau test rendering awal).

### 5.2 Utilitas Murni (`lib/utils/kategori.ts`)
- Interface `MasterKategoriRecord`:
  `{ id: string; modul: KategoriModul; nama: string; slug: string; warna: string; color_token: KategoriColorToken; urutan: number; is_active: boolean; usageCount?: number; created_at?: string; updated_at?: string }`
- `slugifyKategori(nama: string): string`: lowercase, normalize diacritics, ganti non-alphanumerik menjadi `-`, trim `-` di tepi.
- `isKategoriActive(item: { is_active?: boolean | null }): boolean`: `item.is_active !== false`.
- `sortKategoriItems<T extends { urutan?: number; nama: string }>(items: T[]): T[]`: urutkan berdasarkan `urutan ASC` lalu `nama.localeCompare(..., 'id-ID', { sensitivity: 'base' })`.
- `getKategoriColorStyle(colorToken?: string | null, customHex?: string | null)`: mengembalikan `{ dotColor, badgeClass, label }` dari `KATEGORI_COLOR_TOKENS` dengan fallback `slate`.
- `getKategoriBadgeClasses(nama?: string | null, categories?: MasterKategoriRecord[])`: mencari match case-insensitive di `categories` untuk mengambil `badgeClass` dari token warnanya; fallback ke `slate` jika tidak ditemukan.
- `mergeKategoriTabs(categories: MasterKategoriRecord[], usedNames: Array<string | null | undefined>): string[]`: menggabungkan kategori aktif berurutan + kategori historis yang masih muncul di data (untuk tab filter admin/publik agar tidak ada data yatim yang tak terfilter).

### 5.3 Validasi Zod (`lib/validations/kategori.ts`)
- `kategoriModulSchema = z.enum(KATEGORI_MODUL_LIST)`
- `kategoriColorTokenSchema = z.enum([...13 token...]).default('slate')`
- `createKategoriSchema`: `{ modul, nama (trim 2..60 karakter), color_token, warna? (hex regex optional, otomatis diturunkan dari token jika kosong), urutan (coerce int 0..999, default 0) }`.
- `updateKategoriSchema`: `{ id (uuid/non-empty string), modul, nama (trim 2..60), color_token, warna?, urutan }`.
- `toggleKategoriActiveSchema`: `{ id, modul, is_active (boolean) }`.
- `deleteKategoriSchema`: `{ id, modul }`.

### 5.4 Service Query (`lib/services/kategori.ts`)
- `getCategoriesByModul(modul: KategoriModul, options?: { includeInactive?: boolean; withUsageCount?: boolean }): Promise<MasterKategoriRecord[]>`
  - Menggunakan `createClient()` dari `@/lib/supabase/server`.
  - Jika `withUsageCount` aktif, membaca kolom `kategori` pada tabel modul target untuk menghitung jumlah pemakaian per nama kategori secara case-insensitive trimmed (hanya satu query ringan `select('kategori')` per pemanggilan).
  - Mengembalikan array terurut via `sortKategoriItems`, dengan fallback aman ke `DEFAULT_KATEGORI_BY_MODUL[modul]` hanya bila query tabel `master_kategori` error/belum tersedia di environment mock, atau `[]` jika memang seluruh kategori dinonaktifkan.
- `getActiveCategoryNamesByModul(modul: KategoriModul): Promise<string[]>`
- `isValidActiveCategoryForModul(modul: KategoriModul, nama: string): Promise<boolean>`: mengecek langsung ke `public.master_kategori` (`eq('modul', modul).eq('is_active', true)`) dengan pencocokan `LOWER(BTRIM(nama))`.

### 5.5 Server Actions (`app/admin/actions/kategori.ts`)
- Definisikan `KATEGORI_ALLOWED_ROLES: UserRole[] = ['super_admin', 'admin', 'admin_tu']` (selaras 100% dengan helper RLS database `public.is_admin()` dan modul `berita`/`galeri`/`prestasi`/`kalender_akademik`).
- Seluruh action mutasi wajib memanggil `await requireAdminSession(KATEGORI_ALLOWED_ROLES)` (`lib/auth/guard.ts`), memakai `createAdminClient()`, dan mencatat `recordAuditLog(...)` (`lib/auth/guards.ts`), sehingga peran staf lain (`guru_mapel`, `wali_kelas`, `bendahara`, `kepala_madrasah`) maupun `orang_tua` tidak dapat mem-bypass RLS melalui `createAdminClient()`.
- `listCategoriesAction(modul, options?)`: `await requireAdminSession()` (read-only untuk semua role admin) lalu kembalikan `{ success, data }`.
- `createCategoryAction(input)`:
  - Validasi via `createKategoriSchema`.
  - Generate `slug = slugifyKategori(nama)` + cek konflik slug/nama (`23505` $\rightarrow$ pesan ramah *"Kategori dengan nama tersebut sudah ada pada modul ini."*).
  - Insert `is_active: true`, catat audit log (`INSERT`), `revalidatePath` untuk semua rute modul terkait, kembalikan `{ success: true, data }`.
- `updateCategoryAction(input)`:
  - Validasi via `updateKategoriSchema`.
  - Fetch record lama (pastikan ada dan `modul` cocok), update `nama`, `slug`, `color_token`, `warna`, `urutan`.
  - Trigger DB otomatis menyinkronkan rename ke tabel modul terkait.
  - Tangkap `23505`, catat audit log (`UPDATE`), `revalidatePath` semua rute modul terkait, kembalikan `{ success: true, data }`.
- `toggleCategoryActiveAction(input)`:
  - Validasi via `toggleKategoriActiveSchema`.
  - Update `is_active`, catat audit log, `revalidatePath`, kembalikan `{ success: true, data }`.
- `deleteCategoryAction(input)`:
  - Validasi via `deleteKategoriSchema`.
  - Fetch record lama; hitung pemakaian aktual di tabel target (`MODUL_TABLE_MAP[modul].table`) menggunakan filter case-insensitive/trimmed.
  - Jika `usageCount > 0`, tolak dengan `{ success: false, message: \`Kategori "${old.nama}" masih dipakai oleh ${usageCount} data. Nonaktifkan saja agar data lama tetap aman.\` }`.
  - Lakukan `.delete().eq('id', id)`, tangkap fallback `23503` dengan pesan ramah yang sama, catat audit log (`DELETE`), `revalidatePath`, kembalikan `{ success: true }`.

---

## 6. Kontrak Komponen UI Reusable (`components/admin/shared/`)

### 6.1 `DynamicCategoryCombobox.tsx`
- Dibangun menggunakan `Dialog`/`DropdownMenu`/`Input`/`Button`/`Badge` eksisting (tanpa `cmdk`/`popover` baru) agar konsisten dengan tema shadcn/ui dan aman sentuh mobile (`h-10 text-sm sm:h-9 sm:text-xs`).
- **Props utama:**
  - `modul: KategoriModul`
  - `value: string` (string kosong `''` jika tidak dipilih saat `allowClear`)
  - `onChange: (value: string) => void`
  - `categories: MasterKategoriRecord[]` (initial/controlled list dari server atau state parent)
  - `onCategoriesChange?: (next: MasterKategoriRecord[]) => void` (agar saat user tambah/rename/toggle lewat combobox atau modal kelola, list parent & nilai terpilih ikut sinkron tanpa reload halaman)
  - `showColorPicker?: boolean` (default `false`; `true` untuk `modul === 'kalender'`)
  - `allowClear?: boolean` (default `false`; `true` untuk modul opsional seperti `prestasi`)
  - `placeholder?: string`
  - `disabled?: boolean`
  - `name?: string` (jika dipakai dalam `<form action={...}>`, otomatis merender `<input type="hidden" name={name} value={value} />`)
  - `id?: string`
- **Perilaku UX:**
  - Trigger tombol menampilkan dot warna + label kategori terpilih (atau placeholder).
  - Panel pilihan memuat kotak pencarian (*filter case-insensitive*), daftar kategori aktif, opsi `"Tanpa Kategori"` bila `allowClear`, serta jika `value` saat ini menunjuk kategori berstatus `is_active === false` (atau kategori historis tidak terdaftar), menampilkan opsi tersebut sebagai item *disabled* berlabel `• Nonaktif` agar data lama tetap terlihat.
  - Bagian bawah panel menyediakan form ringkas **"+ Tambah Kategori Baru"** (input nama + pemilih 13 preset dot warna bila `showColorPicker`). Saat submit, memanggil `createCategoryAction`, menambahkan kategori baru ke state, dan langsung memilihnya sebagai `value`.
  - Di samping atau header field terdapat tombol **`⚙ Kelola`** yang membuka `ManageKategoriDialog` untuk `modul` bersangkutan.
  - Jika terjadi rename pada kategori yang sedang dipilih di dalam `ManageKategoriDialog`, combobox otomatis memperbarui `value` ke nama barunya melalui callback `onRenameCategory(oldName, newName)`.

### 6.2 `ManageKategoriDialog.tsx`
- Dibuka dari tombol `⚙ Kelola` pada `DynamicCategoryCombobox` (dapat menerima `open`, `onOpenChange`, `modul`, `showColorPicker`, `onCategoriesUpdated`, `onCategoryRenamed`).
- Saat dibuka, memanggil `listCategoriesAction(modul, { includeInactive: true, withUsageCount: true })` agar `usageCount` dan item nonaktif selalu mutakhir.
- Menyediakan:
  - Toggle *"Tampilkan Nonaktif (N)"* dan filter pencarian singkat.
  - Setiap baris menampilkan dot warna, nama, badge jumlah pemakaian (`N dipakai`), status `Nonaktif`, serta tombol **Edit** (ubah nama, urutan, dan token warna — dengan peringatan halus *"Mengubah nama akan otomatis memperbarui N data terkait"* bila `usageCount > 0`), **Nonaktifkan / Aktifkan**, dan **Hapus** (tombol nonaktif / tooltip penjelasan jika `usageCount > 0`; membuka `AlertDialog` konfirmasi jika `usageCount === 0`).

---

## 7. Kontrak Integrasi 3 Modul (PR 2B-1)

### 7.1 Modul Galeri Foto
- **`app/admin/galeri/tambah/page.tsx` & `components/admin/galeri/GaleriUploadForm.tsx`:**
  - `TambahGaleriPage` menjadi async Server Component yang mengambil `getCategoriesByModul('galeri', { includeInactive: true })` dan meneruskannya ke `GaleriUploadForm` (`initialCategories?` opsional dengan fallback default agar unit test eksisting tetap kompatibel).
  - Ganti `<Select>` statis `KATEGORI_PILIHAN` dengan `<DynamicCategoryCombobox modul="galeri" ... />`.
- **`app/admin/galeri/EditImageButton.tsx` & `components/admin/galeri/GaleriAdminHub.tsx` & `GaleriCard.tsx`:**
  - `app/admin/galeri/page.tsx` mengambil `categories = await getCategoriesByModul('galeri', { includeInactive: true })` dan meneruskannya ke `GaleriAdminHub`.
  - `GaleriAdminHub` membangun tab filter secara dinamis via `mergeKategoriTabs(categories, items.map(i => i.kategori))`, menggunakan class `shrink-0 whitespace-nowrap min-w-max px-3 sm:px-4`. Kartu metrik *"Acara & Kreativitas"* tetap menghitung item non-`Kegiatan Belajar` & non-`Ibadah` (atau sesuai kategori yang ada) tanpa mengunci nama `'Bermain'`.
  - `EditImageButton` menerima `categories?` dan memakai `<DynamicCategoryCombobox modul="galeri" ... />` menggantikan array statis `kategoriPilihan`.
  - `GaleriCard.tsx` menggunakan `getKategoriBadgeClasses(item.kategori, categories)` (mempertahankan fallback `Bermain` untuk data legacy).
- **`app/admin/galeri/actions.ts`:**
  - Menambahkan `requireAdminSession(['super_admin', 'admin', 'admin_tu'])` (selaras dengan RLS `public.is_admin()` pada tabel `galeri`) pada `deleteGaleriAction` dan `updateGaleriAction`, memvalidasi `kategori` non-kosong pada update, serta me-`revalidatePath('/galeri')` selain `/admin/galeri`.
- **Publik (`app/galeri/page.tsx`):** Sudah dinamis membaca `DISTINCT` kategori dari `galeri`; diperkaya optional dengan warna badge konsisten dari `master_kategori` bila diperlukan.

### 7.2 Modul Ruang Perspektif
- **Tipe & Validasi (`lib/types/ruang-perspektif.ts`, `lib/validations/ruang-perspektif.ts`):**
  - `export type KategoriOpini = string;` (mempertahankan `KATEGORI_OPINI_LIST` sebagai konstanta fallback).
  - Pada `opiniSubmissionSchema` dan `opiniAdminUpdateSchema`, ubah `kategori` dari `z.enum(KATEGORI_OPINI_LIST)` menjadi `z.string().trim().min(2, "Pilih kategori opini yang valid").max(60, "Nama kategori maksimal 60 karakter")`.
- **Publik Submit (`app/ruang-perspektif/kirim/page.tsx`, `components/ruang-perspektif/OpiniSubmissionForm.tsx`, `app/ruang-perspektif/actions.ts`):**
  - `KirimOpiniPage` mengambil daftar nama kategori aktif via `getActiveCategoryNamesByModul('ruang_perspektif')` dan meneruskannya sebagai prop `categories?: string[]` (fallback `KATEGORI_OPINI_LIST`) ke `OpiniSubmissionForm`.
  - `OpiniSubmissionForm` tetap menggunakan dropdown `<select>` standar (publik **tidak** mendapat fitur tambah/kelola kategori).
  - `submitOpiniAction` memvalidasi `await isValidActiveCategoryForModul('ruang_perspektif', validated.data.kategori)`; bila tidak terdaftar atau nonaktif, tolak dengan `{ success: false, error: "Kategori opini tidak valid atau sudah tidak aktif." }`.
- **Admin Editor (`app/admin/ruang-perspektif/[id]/page.tsx`, `components/admin/ruang-perspektif/OpiniAdminEditor.tsx`, `app/admin/ruang-perspektif/actions.ts`):**
  - `AdminOpiniDetailPage` mengambil `categories = await getCategoriesByModul('ruang_perspektif', { includeInactive: true })` dan meneruskannya ke `OpiniAdminEditor`.
  - `OpiniAdminEditor` mengganti `<select>` statis dengan `<DynamicCategoryCombobox modul="ruang_perspektif" ... />`.
  - `app/admin/ruang-perspektif/actions.ts` menambahkan `requireAdminSession(['super_admin', 'admin', 'admin_tu'])` pada seluruh action admin serta validasi string kategori pada `updateOpiniContentAction`.
- **Publik Hub & Filter (`app/ruang-perspektif/page.tsx`, `components/ruang-perspektif/OpiniFilterTabs.tsx`):**
  - `RuangPerspektifPage` membaca `searchParams` `{ peran?: string; kategori?: string; search?: string }`, mengambil `categories = await getCategoriesByModul('ruang_perspektif')`, dan meneruskan `kategori` ke `getPublicOpinions({ peran, kategori, search })` (fungsi service sudah mendukung filter `kategori`).
  - `OpiniFilterTabs` menampilkan filter **Peran** dan filter pill **Kategori** dinamis (`Semua Kategori` + kategori aktif/terpakai) yang menjaga parameter URL lain saat berpindah tab, dengan class tab `shrink-0 whitespace-nowrap min-w-max px-4`.

### 7.3 Modul Prestasi Siswa
- **Server Actions (`app/admin/akademik/actions.ts`):**
  - `createPrestasiAction`: baca opsional `kategori = (formData.get('kategori') as string)?.trim() || null`, sertakan pada `insert` ke `public.prestasi`.
  - `updatePrestasiAction` (`action === 'update_text'`): baca `kategori = (formData.get('kategori') as string)?.trim() || null`, sertakan pada `update`.
  - Tambahkan `revalidatePath('/tentang-kami')` dan `requireAdminSession(['super_admin', 'admin', 'admin_tu'])` (selaras dengan RLS `public.is_admin()` pada tabel `prestasi`) pada `createPrestasiAction`, `updatePrestasiAction`, dan `deletePrestasiAction`.
- **Form Admin (`app/admin/akademik/prestasi/tambah/*`, `app/admin/akademik/prestasi/edit/[id]/*`):**
  - `TambahPrestasiPage` & `EditPrestasiPage` mengambil `categories = await getCategoriesByModul('prestasi', { includeInactive: true })` dan meneruskannya ke `TambahPrestasiForm` / `EditPrestasiForm` (prop `categories?: MasterKategoriRecord[]`).
  - Kedua form menambahkan `<DynamicCategoryCombobox modul="prestasi" allowClear placeholder="Pilih kategori prestasi (opsional)" ... />` sambil tetap mempertahankan seluruh tombol `TINGKAT_PRESTASI_OPTIONS` untuk field `tingkat`.
  - Kartu *Live Preview* di `TambahPrestasiForm` ikut menampilkan badge `kategori` bila dipilih.
- **Daftar Admin (`app/admin/akademik/prestasi/page.tsx`, `PrestasiManagement.tsx`, `PrestasiTable.tsx`, `PrestasiMobileList.tsx`):**
  - Tambah `kategori?: string | null` pada `PrestasiTableItem` & pemetaan di `AdminPrestasiPage`, serta teruskan `categories`.
  - `PrestasiManagement` menambahkan filter dropdown/pill **Kategori** (aktif bila ada kategori di master/data) berdampingan dengan filter `Tingkat`.
  - `PrestasiTable` dan `PrestasiMobileList` menampilkan badge `kategori` (jika terisi) di samping atau di bawah judul prestasi tanpa melanggar aturan UI (*tidak menaruh ikon pada baris key-value record sheet*).
- **Publik (`components/tentang-kami/Achievements.tsx`):**
  - Tambah `kategori?: string | null` pada tipe `Prestasi`.
  - Menampilkan badge kategori (jika `item.kategori` tidak null) dan pill filter kategori ringan di atas daftar tahun apabila terdapat minimal satu prestasi yang memiliki `kategori`.

---

## 8. Kontrak Lanjutan PR 2B-2 (Kalender Akademik & Berita)

Setelah PR 2B-1 selesai dan di-merge ke `development`, PR 2B-2 (`feat/fase-2b-2-master-kategori-kalender-berita`) akan mengerjakan tanpa migrasi database baru:
1. **Kalender Akademik:**
   - Menghubungkan `TambahKegiatanForm` & `EditKegiatanForm` ke `<DynamicCategoryCombobox modul="kalender" showColorPicker />` sehingga memilih/menambah kategori otomatis mengisi `warna` (hex) dari `master_kategori`.
   - Memperbarui `getCategoryConfig()` / `getCategoryBadgeClasses()` (`lib/constants/calendar.ts`), `KalenderAkademik`, `CalendarHeaderBar`, dan `KalenderPrintView` agar memakai daftar kategori & `color_token` dari DB sambil mempertahankan 13 preset `calendarCategoryConfigs` sebagai fallback.
2. **Berita:**
   - Memperbarui `app/admin/berita/tambah/page.tsx`, `app/admin/berita/edit/EditForm.tsx`, dan `app/admin/berita/actions.ts` agar menyimpan `berita.kategori` melalui `<DynamicCategoryCombobox modul="berita" allowClear />`.
   - Menambahkan badge & filter kategori pada `BeritaTable`, `BeritaMobileCard`, dan halaman publik `/berita` (`app/berita/page.tsx`) yang selaras dengan fitur Arsip & Pagination dari Fase 1C.

---

## 9. Yang Diserahkan ke Builder & Verifikasi Wajib

### Diserahkan ke Builder
- Penataan layout internal, jarak antar-baris, dan animasi transisi di dalam panel `DynamicCategoryCombobox` dan `ManageKategoriDialog` (selama mematuhi ukuran target sentuh mobile `h-10 text-sm sm:h-9 sm:text-xs` dan kontras light/dark mode).
- Strategi sinkronisasi state lokal (optimistic vs await result) di `DynamicCategoryCombobox` dan `ManageKategoriDialog` serta struktur helper mock Supabase di unit/component test.
- Urutan pemecahan task implementasi dalam `writing-plans` (disarankan: 1. Migrasi SQL + test kontrak; 2. Konstanta/Validasi/Utilitas; 3. Service & Server Actions; 4. `DynamicCategoryCombobox` & `ManageKategoriDialog`; 5. Integrasi Galeri; 6. Integrasi Ruang Perspektif; 7. Integrasi Prestasi; 8. Verifikasi menyeluruh).

### Verifikasi Wajib Sebelum Selesai
- **Git Branch:** `feat/fase-2b-1-master-kategori-fondasi` (dibuat dari `development`).
- **TDD First:** Tulis unit test, component test, security guard test (`__tests__/security/admin-actions-guard.test.ts`), dan migration contract test (`supabase/migrations/__tests__/master-kategori-migration.test.ts`) sebelum kode produksi.
- **Standar Verifikasi Akhir:**
  1. `npx tsc --noEmit --incremental false`
  2. `npm run lint`
  3. `npm test`
  4. `npm run build`
