# Desain Teknis Fase 3B — Bulk Import Adapters (Kalender Akademik, Pendaftar PPDB Offline, Prestasi Siswa) & Hygiene Fixes Fase 3A

> **Status Dokumen:** Draft Desain (Menunggu Review Builder Check & Persetujuan User)  
> **Tanggal Penyusunan:** 1 Januari 2027  
> **Referensi Utama:**
> - [ANALISA_WORKSHOP_20.md](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/docs/ANALISA_WORKSHOP_20.md) (Poin #1 — Tambahan Fitur Import Data)
> - [2027-01-01-fase-3a-bulk-import-engine-siswa-emis-design.md](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/docs/superpowers/specs/2027-01-01-fase-3a-bulk-import-engine-siswa-emis-design.md)
> - [GEMINI.md](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/GEMINI.md)  
> **Scope Terpilih:** **Opsi A** (Kalender Akademik + Pendaftar PPDB Offline + Prestasi Siswa + 2 hygiene fix Fase 3A)  
> **Pendekatan Terpilih:** **Pendekatan 1** (Dedicated sub-route `/import` per modul + Shared Category Resolution)

---

## 1. Tujuan & Latar Belakang

Fase 3A telah membangun mesin import massal reusable (`lib/import/` dan `components/admin/import/BulkImportWizard.tsx`), mengganti library rentan `xlsx@^0.18.5` dengan `read-excel-file` + `write-excel-file`, serta mengaktifkan import data siswa dari EMIS.

Fase 3B menuntaskan seluruh roadmap **Fase 3** pada `ANALISA_WORKSHOP_20.md` dengan memasang **3 adapter modul admin tambahan** di atas engine Fase 3A tanpa menambah migrasi database baru, sekaligus membereskan **2 perbaikan hygiene ringan** sisa final review Fase 3A:

1. **Kalender Akademik (`public.kalender_akademik` — P2):** Memungkinkan TU mengimpor 30–80+ agenda satu tahun ajaran dari Excel/CSV dalam satu kali proses, lengkap dengan resolusi `master_kategori` (`modul = 'kalender'`) dan sinkronisasi warna otomatis di server.
2. **Pendaftar PPDB Offline (`public.pendaftar` — P2):** Memungkinkan panitia PPDB mengimpor rekap berkas pendaftaran jalur offline (termasuk kompatibilitas penuh dengan format file ekspor `EMIS_DAPODIK_HEADERS`).
3. **Prestasi Siswa (`public.prestasi` — P3):** Memungkinkan TU memigrasi arsip kejuaraan dan penghargaan siswa secara massal, lengkap dengan resolusi `master_kategori` (`modul = 'prestasi'`).
4. **Hygiene Fix #1:** Unifikasi kontrak `BulkImportWizardProps.onCommitChunk` `chunkIndex` menjadi **1-based (`1..totalChunks`)**.
5. **Hygiene Fix #2:** Ekstrak serializer CSV aman dan migrasikan `handleExportCSV` inline di `components/admin/PendaftarTable.tsx` ke utility teruji (`sanitizeSpreadsheetFormulaForExport` + RFC 4180 + UTF-8 BOM `\uFEFF` + `Blob` URL).

---

## 2. Goals, Non-Goals, & Anti-Goals

### Goals
- Menyediakan 3 adapter murni di `lib/import/adapters/` (`kalender.ts`, `pendaftar-offline.ts`, `prestasi.ts`) yang memakai ulang `BulkImportWizard`, `lib/import/spreadsheet.ts`, `lib/import/sanitizers.ts`, `lib/import/header-detection.ts`, dan `lib/import/template.ts`.
- Menyediakan mekanisme **Shared Category Resolution** (`lib/import/category-resolution.ts`, `lib/import/server-category-prepare.ts`, dan `components/admin/import/CategoryResolutionCard.tsx`) agar Kalender (`allowEmpty: false`, `showColorPicker: true`) dan Prestasi (`allowEmpty: true`, `showColorPicker: false`) berbagi pola resolusi `master_kategori` yang konsisten dan aman dari partial write.
- Menyediakan 3 dedicated sub-route:
  - `/admin/kalender/import` (dipicu dari tombol **Import Excel** di `/admin/kalender`)
  - `/admin/pendaftar/import` (dipicu dari tombol **Import Offline** di `/admin/pendaftar`)
  - `/admin/akademik/prestasi/import` (dipicu dari tombol **Import Excel** di `/admin/akademik/prestasi`)
- Menyatukan kontrak `chunkIndex` menjadi 1-based di `BulkImportWizard.tsx` dan `SiswaEmisImportPanel.tsx`.
- Memperkuat keamanan ekspor CSV pendaftar melalui utility bersama di `lib/import/spreadsheet.ts` dan `lib/utils/pendaftar-export.ts`.
- Melindungi seluruh Server Actions import & prepare baru dengan RBAC `requireAdminSession(...)`, validasi Zod ketat, `createAdminClient()`, dan pencatatan `recordAuditLog(...)`.

### Non-Goals
- **Tanpa migrasi SQL baru:** Seluruh tabel target (`kalender_akademik`, `pendaftar`, `prestasi`, `master_kategori`) dan kolom-kolomnya sudah tersedia di migrasi eksisting (`20260430043426_init_schema.sql`, `20260820000000_add_mim_registration_fields.sql`, `20261204120000_master_kategori_dinamis.sql`).
- Tidak membuat akun auth/portal atau mengirim email pemulihan saat mengimpor pendaftar PPDB offline (tetap eksklusif melalui alur `acceptAndCreatePortalAccountAction`).
- Tidak mengimpor file biner/dokumen/foto (`dokumentasi_url`, `dokumen_pendukung_url`) lewat spreadsheet.
- Tidak menambahkan fitur bulk import untuk modul editorial atau bervolume kecil (`berita`, `galeri`, `konten_halaman`, `testimoni`, `pesan`, `biaya_pendaftaran`).
- Tidak mengubah filter legacy gender `'L'`/`'P'` di `components/admin/PendaftarTable.tsx` maupun `lib/utils/pendaftar-filter.ts` (meskipun nilai kanonik DB yang ditulis oleh `submitPendaftaranAction`, `EditPendaftarButton`, dan adapter import ini adalah `'Laki-laki'` / `'Perempuan'`).

### Anti-Goals
- **Tidak ada blind overwrite saat multi-match:** Jika lookup DB menemukan lebih dari 1 baris yang cocok dengan kunci deduplikasi, tandai sebagai `duplicate` dengan `existingId: undefined` + `warning` eksplisit; saat commit mode `update`, baris ambigu **wajib di-skip**, bukan menimpa baris sembarangan.
- **Tidak ada duplikat in-file yang lolos ke commit:** *(Keputusan Agen — selaras Fase 3A)* Baris ke-2 dst. yang memiliki kunci deduplikasi sama di dalam 1 file ditandai `status: 'error'` pada tahap dry-run agar terblokir sebelum commit (menghindari ambiguitas *last-row-wins* lintas chunk).
- **Tidak menyisipkan apostrof `'` literal ke nilai DB saat import:** Sanitasi formula dengan awalan `'` hanya boleh terjadi saat **export** (`sanitizeSpreadsheetFormulaForExport`), sedangkan import menggunakan `sanitizeImportText` yang menormalkan placeholder `"-"`/`"--"`/`"---"` menjadi kosong/`null`.
- **Tidak ada partial write pada pembuatan kategori batch:** `prepareImportCategories` harus memvalidasi dan memeriksa bentrok terhadap seluruh baris `master_kategori` (termasuk `is_active = false`) **sebelum** menjalankan `INSERT` pertama.
- **Tidak membuka celah RBAC:** Role di luar `['super_admin', 'admin', 'admin_tu']` wajib ditolak (`FORBIDDEN`) pada seluruh Server Actions dry-run, prepare kategori, dan batch commit.
- **Tidak menimpa data non-kosong dengan sel kosong** saat commit mode `update` (non-empty update guard), dan tidak menurunkan status pendaftar `'Akun Dibuat'` atau menimpa `prestasi.dokumentasi_url`.

---

## 3. Pendekatan Arsitektur yang Dipertimbangkan

| Pendekatan | Deskripsi | Kelebihan | Trade-off | Status |
| :--- | :--- | :--- | :--- | :---: |
| **Pendekatan 1: Dedicated `/import` sub-route per modul + Shared Category Resolution** | Membuat rute `/admin/kalender/import`, `/admin/pendaftar/import`, dan `/admin/akademik/prestasi/import` yang masing-masing merender panel client berisi `BulkImportWizard`. | Konsisten dengan pola `/tambah` di Kalender & Prestasi; tidak menimbulkan *nested tabs* di Pendaftar/Prestasi; menjaga bundle halaman daftar tetap ringan; memberi ruang penuh bagi wizard 4 langkah & tabel pratinjau lebar. | Menambah 3 file `page.tsx` ringan. | **Dipilih User** |
| **Pendekatan 2: Tab Inline di Halaman Daftar** | Menambah tab level atas (`Daftar` vs `Import Excel`) di halaman utama masing-masing modul seperti `/admin/siswa`. | Tanpa rute baru. | `/admin/pendaftar` (tab status) dan `/admin/akademik/prestasi` (tab tingkat & kategori) sudah memakai bar tab sendiri — menyebabkan *nested tabs* sempit di mobile serta memperbesar bundle daftar utama. | Ditolak |
| **Pendekatan 3: Modal / Dialog Fullscreen** | Membuka `BulkImportWizard` di dalam `Dialog` dari toolbar tabel. | Tanpa navigasi halaman. | 4 langkah wizard (khususnya pemetaan kolom + pratinjau + resolusi kategori) rawan scroll ganda dan sempit di laptop kecil/mobile. | Ditolak |

---

## 4. Bagian A — Hygiene Fixes Fase 3A

### A1. Unifikasi Kontrak `chunkIndex` Menjadi 1-Based (`1..totalChunks`)

**Masalah saat ini:** `BulkImportWizard` mengirim `chunkIndex` 0-based (`0..totalChunks-1`) ke `onCommitChunk`, sementara `commitImportSiswaBatchAction` memvalidasi 1-based (`min(1)`). `SiswaEmisImportPanel` harus menjembatani dengan `payload.chunkIndex + 1` yang rawan kesalahan *off-by-one* di adapter baru.

**Perubahan:**
- `components/admin/import/BulkImportWizard.tsx`:
  - Tambahkan JSDoc eksplisit pada `BulkImportWizardProps.onCommitChunk` yang menyatakan `chunkIndex` adalah **1-based (`1..totalChunks`)**.
  - Saat memanggil `onCommitChunk`, kirim `chunkIndex: chunkIndex + 1`.
  - Nilai `currentChunk` internal tetap melacak jumlah chunk selesai/terhenti (`1..chunks.length`) untuk perhitungan progress bar di `ImportCommitStep`.
- `components/admin/siswa/SiswaEmisImportPanel.tsx`:
  - Hapus konversi `+ 1` dan teruskan `chunkIndex: payload.chunkIndex` langsung ke `commitImportSiswaBatchAction`.
- Perbarui assertion test terkait di:
  - `components/admin/import/__tests__/BulkImportWizard.test.tsx`
  - `components/admin/siswa/__tests__/SiswaEmisImportPanel.test.tsx`

### A2. Hardening Export CSV Pendaftar

**Masalah saat ini:** `handleExportCSV` inline di `components/admin/PendaftarTable.tsx` memakai `data:text/csv` URI tanpa UTF-8 BOM, tanpa `sanitizeSpreadsheetFormulaForExport`, tanpa escape RFC 4180 menyeluruh pada semua kolom, dan tidak mengutip kolom tertentu (`nomor_telepon` berpotensi terpotong/berubah di Excel).

**Perubahan:**
- `lib/import/spreadsheet.ts`:
  - Ekspor `serializeCsvForExport(headers: string[], rows: Array<Array<string | number>>): string`:
    - Menetralkan string via `sanitizeSpreadsheetFormulaForExport`.
    - Meng-escape koma, tanda kutip ganda (`""`), `\r`, dan `\n` sesuai RFC 4180.
    - Menggabungkan baris dengan `\r\n` dan awalan UTF-8 BOM `\uFEFF`.
  - Ekspor `downloadCsvFile(headers: string[], rows: Array<Array<string | number>>, filename: string): void`:
    - Membuat `Blob` (`type: 'text/csv;charset=utf-8;'`), membuat Object URL, memicu unduhan (`filename` otomatis diberi ekstensi `.csv` jika belum ada), membersihkan DOM link, lalu `URL.revokeObjectURL(url)`.
  - Ubah `exportFailedRowsCsv` agar mendelegasikan langsung ke `downloadCsvFile` (nol duplikasi kode).
- `lib/utils/pendaftar-export.ts`:
  - Ekspor `PENDAFTAR_CSV_HEADERS` (10 kolom ringkas yang sama dengan CSV eksisting: `No`, `ID Registrasi`, `NIK`, `Nama Siswa`, `Jenis Kelamin`, `Nama Ayah`, `Nama Ibu`, `No Telepon`, `Tanggal Daftar`, `Status`).
  - Ekspor `preparePendaftarCsvRows(pendaftarList, regIdMap): Array<Array<string | number>>` (dengan `safeText` / `sanitizeSpreadsheetFormulaForExport`, format tanggal `id-ID`, mapping `'L' -> 'Laki-laki'` / `'P' -> 'Perempuan'` / mempertahankan `'Laki-laki'` & `'Perempuan'`).
  - Ekspor `exportToCsvPendaftar(pendaftarList, regIdMap, filenamePrefix = 'pendaftar_mim_pk_dimoro'): boolean`.
- `components/admin/PendaftarTable.tsx`:
  - Ganti isi `handleExportCSV` memanggil `exportToCsvPendaftar(filteredPendaftar, regIdMap)`.

---

## 5. Bagian B — Shared Category Resolution

Dipakai oleh **Kalender Akademik** (`modul = 'kalender'`, kategori wajib, dengan picker preset warna WCAG AA) dan **Prestasi Siswa** (`modul = 'prestasi'`, kategori opsional, tanpa picker warna wajib).

### B1. Modul Murni `lib/import/category-resolution.ts`

```ts
import type { KategoriColorToken, KategoriModul } from '@/lib/constants/kategori';

export interface ActiveCategoryMatchCandidate {
  id: string;
  nama: string;
  warna: string;
  color_token: KategoriColorToken;
  is_active: boolean;
}

export interface UnresolvedCategorySummary {
  rawName: string;
  normalizedKey: string;
  rowCount: number;
  isArchivedMatch: boolean;
  archivedName?: string;
}

export type CategoryResolutionChoice =
  | { mode: 'map'; categoryName: string }
  | { mode: 'create'; nama: string; color_token: KategoriColorToken }
  | { mode: 'empty' };

export interface ResolvedCategoryMappingEntry {
  nama: string | null;
  warna: string | null;
}
```

Helper murni:
- `normalizeCategoryMatchKey(value: string): string` — trim, rapikan spasi ganda, lowercase.
- `matchActiveCategory(rawName: string, activeCategories: ActiveCategoryMatchCandidate[]): ActiveCategoryMatchCandidate | null` — pencocokan case-insensitive & trimmed.
- `collectUnresolvedCategories(rawNames: string[], allCategories: ActiveCategoryMatchCandidate[]): UnresolvedCategorySummary[]` — mengelompokkan nama yang tidak cocok dengan kategori **aktif**, menandai `isArchivedMatch: true` beserta `archivedName` bila cocok kategori nonaktif (`is_active === false`).
- `isCategoryResolutionComplete(choice: CategoryResolutionChoice | undefined, activeCategories: ActiveCategoryMatchCandidate[], allowEmpty: boolean): boolean`:
  - `mode === 'empty'`: valid hanya bila `allowEmpty === true`.
  - `mode === 'map'`: valid bila `categoryName` cocok dengan salah satu `activeCategories`.
  - `mode === 'create'`: valid bila `nama.trim().length >= 2 && nama.trim().length <= 60` dan `color_token` valid di `KATEGORI_COLOR_TOKEN_KEYS`.
- `buildCategoryLookupMap(entries: Array<[string, ResolvedCategoryMappingEntry]>): Map<string, ResolvedCategoryMappingEntry>`.

### B2. Server Helper `lib/import/server-category-prepare.ts`

Dipanggil oleh `prepareImportKalenderCategoriesAction` dan `prepareImportPrestasiCategoriesAction` setelah masing-masing action memverifikasi `requireAdminSession(KATEGORI_ALLOWED_ROLES)`.

**Skema Input:**
```ts
export interface CategoryToCreateInput {
  rawName: string;
  nama: string;
  color_token?: KategoriColorToken;
}

export interface PrepareImportCategoriesResult {
  success: boolean;
  message?: string;
  resolvedMap?: Record<string, ResolvedCategoryMappingEntry>;
}
```

**Alur Atomik Anti-Partial-Write:**
1. Validasi seluruh item dengan `createKategoriSchema` (`modul`, `nama` 2–60 char, `color_token` default `'slate'`, `urutan: 0`).
2. Deduplikasi item dalam batch berdasarkan `slugifyKategori(nama)` dan `normalizeCategoryMatchKey(nama)`. Bila dua `rawName` menghasilkan slug/nama yang sama, keduanya diarahkan ke 1 entry kategori baru.
3. Ambil **seluruh** baris `master_kategori` untuk `modul` terkait (`id, nama, slug, warna, color_token, urutan, is_active`).
4. **Pre-insert validation pass (wajib sebelum insert apapun):**
   - Untuk tiap item unik, cek apakah `LOWER(BTRIM(nama))` atau `LOWER(BTRIM(slug))` cocok dengan baris existing di DB:
     - Jika cocok baris **arsip (`is_active === false`)**: gagalkan **seluruh permintaan** tanpa melakukan insert apapun, dengan pesan:  
       `Kategori "${existing.nama}" sudah ada dalam status arsip. Aktifkan kembali di Kelola Kategori atau petakan ke kategori aktif lain.`
     - Jika cocok baris **aktif (`is_active === true`)**: masukkan ke `resolvedMap` (reuse, tanpa insert ganda).
     - Jika tidak cocok: masukkan ke antrean `toInsert` dengan `urutan` lanjutan (`maxUrutan + index + 1`).
5. Insert item di `toInsert` ke `master_kategori` dengan `warna = KATEGORI_COLOR_TOKENS[color_token].dotColor`, `is_active = true`. Jika DB mengembalikan error duplikat `23505` (race condition), kembalikan pesan gagal yang jelas tanpa diam-diam melanjutkan.
6. Untuk setiap baris yang benar-benar di-insert, panggil `recordAuditLog(admin, { userId: ctx.user.id, tableName: 'master_kategori', action: 'INSERT', recordId: created.id, oldData: null, newData: { ...created } })`.
7. Panggil `revalidatePath` untuk semua rute di `MODUL_TABLE_MAP[modul].revalidatePaths`.
8. Kembalikan `{ success: true, resolvedMap }` di mana key adalah `rawName` (beserta `normalizedKey`).

### B3. Komponen Reusable `components/admin/import/CategoryResolutionCard.tsx`

- **Props:**
  - `modul: KategoriModul`
  - `title?: string`
  - `unresolvedCategories: UnresolvedCategorySummary[]`
  - `activeCategories: ActiveCategoryMatchCandidate[]`
  - `resolutions: Record<string, CategoryResolutionChoice>`
  - `allowEmpty: boolean`
  - `showColorPicker: boolean`
  - `disabled?: boolean`
  - `onChangeResolution: (normalizedKey: string, choice: CategoryResolutionChoice) => void`
- **Perilaku UI:**
  - Hanya dirender bila `unresolvedCategories.length > 0`.
  - Setiap kategori menampilkan nama mentah, badge jumlah baris terdampak (`N baris`), dan peringatan kuning/merah bila `isArchivedMatch === true` (*"Cocok dengan kategori arsip '...'. Petakan ke kategori aktif atau ubah nama baru."*).
  - Pilihan mode resolusi:
    - `Petakan ke kategori aktif` (dropdown berisi `activeCategories`)
    - `Buat kategori baru` (input nama + jika `showColorPicker`, dropdown preset warna `KATEGORI_COLOR_TOKEN_KEYS` dengan dot swatch warna)
    - `Kosongkan` (hanya muncul bila `allowEmpty === true`)
  - Input dan select memakai `h-10 text-sm sm:h-9 sm:text-xs` sesuai standar mobile touch-safety `GEMINI.md`.

---

## 6. Bagian C — Adapter 1: Kalender Akademik

### C1. Daftar File
- Adapter murni: `lib/import/adapters/kalender.ts`
- Server Actions: `app/admin/kalender/import-actions.ts`
- Client Panel: `components/admin/kalender/KalenderImportPanel.tsx`
- Route Import: `app/admin/kalender/import/page.tsx`
- Modifikasi tombol header: `app/admin/kalender/page.tsx` (tambah tombol outline **Import Excel** ke `/admin/kalender/import` sejajar tombol `Tambah Kegiatan`)

### C2. Konfigurasi `KALENDER_IMPORT_CONFIG` (`maxRows: 2000`, `chunkSize: 50`)

| Key | Label | Wajib | Aliases Utama (Stage 2) | Contoh Template |
| :--- | :--- | :---: | :--- | :--- |
| `judul` | Judul Kegiatan | Ya | `judul`, `judul kegiatan`, `nama kegiatan`, `kegiatan`, `agenda`, `event`, `title`, `uraian kegiatan` | `MPLS Tahun Ajaran Baru`, `Asesmen Tengah Semester` |
| `tanggal` | Tanggal Mulai | Ya | `tanggal`, `tanggal mulai`, `tgl mulai`, `tgl`, `mulai`, `start date`, `date` | `2026-07-13`, `2026-09-21` |
| `tanggal_berakhir` | Tanggal Berakhir | Tidak | `tanggal berakhir`, `tanggal selesai`, `tgl berakhir`, `tgl selesai`, `selesai`, `sampai`, `end date` | `2026-07-15`, `` |
| `kategori` | Kategori Kegiatan | Ya | `kategori`, `kategori kegiatan`, `jenis kegiatan`, `jenis`, `category`, `tipe` | `Kegiatan Sekolah`, `Libur Umum` |
| `waktu` | Waktu / Jam | Tidak | `waktu`, `jam`, `pukul`, `time`, `jadwal waktu` | `07:00 - 11:30 WIB`, `Seharian` |
| `deskripsi` | Deskripsi / Keterangan | Tidak | `deskripsi`, `keterangan`, `catatan`, `detail`, `uraian`, `description`, `notes` | `Kegiatan pengenalan lingkungan madrasah`, `Dilaksanakan serentak` |

### C3. Normalisasi & Validasi Baris (`normalizeAndValidateKalenderRow`)
- `judul`: `sanitizeImportText`, wajib non-empty, maks. 200 karakter.
- `tanggal`: `normalizeDateToIso`, wajib non-empty & format tanggal valid (mendukung serial Excel, `DD/MM/YYYY`, `YYYY-MM-DD`, bulan Indonesia).
- `tanggal_berakhir`: `normalizeDateToIso`; opsional.
  - Jika `tanggal_berakhir < tanggal` → error (`"Tanggal berakhir tidak boleh lebih awal dari tanggal mulai."`).
  - Jika `tanggal_berakhir === tanggal` → normalkan menjadi `null` (single-day event, konsisten dengan UI kalender).
- `kategori`: `sanitizeImportText`, wajib non-empty, panjang `2..60` karakter (selaras `createKategoriSchema` & `MAX_KATEGORI_LENGTH` di `app/admin/kalender/actions.ts`).
  - Saat dry-run, dicocokkan terhadap `master_kategori` aktif (`modul = 'kalender'`). Jika belum cocok, **tidak** dianggap error — dikumpulkan ke `meta.unresolvedCategories` untuk diselesaikan di Step 3.
- `waktu`: `sanitizeImportText`, opsional, maks. 100 karakter (`null` bila kosong).
- `deskripsi`: `sanitizeImportText`, opsional, maks. 2.000 karakter (`null` bila kosong).
- `warna`: **tidak** diambil dari spreadsheet; selalu ditetapkan di server dari `master_kategori.warna` (`modul = 'kalender'`) dengan validasi `HEX_COLOR_REGEX` (`/^#[0-9a-fA-F]{6}$/`) dan fallback `#3b82f6`.

### C4. Strategi Deduplikasi & Commit
- **Kunci deduplikasi:** `kalender:${normalizeTextKey(judul)}|${tanggal}|${tanggal_berakhir ?? ''}`.
- **Dry-run:**
  - Ambil semua `master_kategori` (`modul = 'kalender'`).
  - Lookup DB `kalender_akademik` (`id, judul, tanggal, tanggal_berakhir, waktu, kategori, deskripsi, warna`) memakai `.in('tanggal', uniqueDates)` dalam chunk 100 tanggal.
  - Deteksi duplikat dalam file *(Keputusan Agen — selaras `siswa-emis.ts`)*: baris ke-2 dst. dengan kunci sama ditandai **`status: 'error'`** (`"Duplikat kegiatan dengan baris #X di dalam file."`) sehingga terblokir dari commit dan bebas risiko duplikat lintas chunk.
  - Pencocokan DB (untuk baris yang lolos validasi & dedup in-file):
    - 1 match DB → `status: 'duplicate'`, `existingId: String(match.id)`.
    - >1 match DB → `status: 'duplicate'`, `existingId: undefined`, warning `"Ditemukan lebih dari 1 kegiatan identik di database; baris ini akan dilewati saat mode Perbarui."`.
- **Commit (`commitImportKalenderBatchAction`):**
  - Validasi Zod (`duplicateStrategy`, `importSessionId`, `chunkIndex` min 1, `totalChunks` min 1, `rows` 1..100, `categoryMapping?`).
  - Selesaikan kategori tiap baris melalui `categoryMapping` (jika ada) lalu `master_kategori` aktif di server. Jika ada baris valid yang kategorinya tetap tidak terdaftar/tidak aktif di `master_kategori`, gagalkan baris tersebut di `failedRows` dengan alasan eksplisit (jangan diam-diam menyimpan kategori yatim).
  - Jaga-jaga terhadap duplikat in-chunk bila action dipanggil langsung di luar UI: baris ke-2 dengan kunci sama di dalam payload chunk dicatat ke `failedRows` (tanpa insert/update ganda).
  - Pada `duplicateStrategy === 'skip'`: skip baris yang sudah ada di DB.
  - Pada `duplicateStrategy === 'update'`:
    - Re-lookup DB pada saat commit untuk setiap baris (menjaga konsistensi lintas chunk).
    - Jika tepat 1 match DB → `UPDATE` dengan `kategori`, `warna`, serta non-empty guard untuk `waktu` dan `deskripsi`.
    - Jika >1 match DB → `skipped` (catat di ringkasan, hindari overwrite ambigu).
    - Jika 0 match DB → `INSERT` baru.
  - Catat 1 `recordAuditLog` ringkasan per chunk sesuai kontrak `AuditLogEntry['action']` di `lib/auth/types.ts` dan konvensi Fase 3A (`tableName: 'kalender_akademik'`, `action: 'CUSTOM'`, `recordId: importSessionId`, `newData: { event: 'BULK_IMPORT', importSessionId, chunkIndex, totalChunks, duplicateStrategy, inserted, updated, skipped, failedCount }`).
  - Revalidate: `/admin/kalender`, `/kalender-akademik`, `/kalender-akademik/cetak`.

### C5. RBAC Server Actions Kalender
Ketiga Server Actions (`dryRunImportKalenderAction`, `prepareImportKalenderCategoriesAction`, `commitImportKalenderBatchAction`) wajib memanggil `requireAdminSession(KATEGORI_ALLOWED_ROLES)` (`['super_admin', 'admin', 'admin_tu']`) sebelum `createAdminClient()`.

---

## 7. Bagian D — Adapter 2: Pendaftar PPDB Offline

### D1. Daftar File
- Adapter murni: `lib/import/adapters/pendaftar-offline.ts`
- Server Actions: `app/admin/pendaftar/import-actions.ts`
- Client Panel: `components/admin/pendaftar/PendaftarOfflineImportPanel.tsx`
- Route Import: `app/admin/pendaftar/import/page.tsx`
- Modifikasi tombol header: `app/admin/pendaftar/page.tsx` (tambah tombol outline **Import Offline** ke `/admin/pendaftar/import`)

### D2. RBAC Constant
Definisikan dan ekspor di `lib/import/adapters/pendaftar-offline.ts` (atau konstanta terpusat yang diimpor ke `import-actions.ts` & security guard test):
```ts
export const PENDAFTAR_IMPORT_ALLOWED_ROLES: UserRole[] = [
  'super_admin',
  'admin',
  'admin_tu',
];
```

### D3. Konfigurasi `PENDAFTAR_OFFLINE_IMPORT_CONFIG` (`maxRows: 2000`, `chunkSize: 50`)

Seluruh **43 field** selaras 1:1 dengan kolom writable `public.pendaftar` dan mencakup exact alias untuk header `EMIS_DAPODIK_HEADERS` (kolom non-impor `No`, `ID Registrasi`, `Tanggal Pendaftaran`, `dokumen_pendukung_url` diabaikan):

| Kelompok | Field Key | Wajib | Alias Utama (Stage 2, termasuk `EMIS_DAPODIK_HEADERS`) |
| :--- | :--- | :---: | :--- |
| Identitas Siswa | `nomor_induk` | Tidak | `nik / no. induk`, `nik`, `no nik`, `nomor induk`, `nik siswa` |
| | `nama_lengkap` | **Ya** | `nama lengkap siswa`, `nama lengkap`, `nama siswa`, `nama calon siswa`, `nama` |
| | `nama_panggilan` | Tidak | `nama panggilan`, `panggilan` |
| | `jenis_kelamin` | Tidak | `jenis kelamin`, `jk`, `l/p`, `gender` |
| | `tempat_lahir` | Tidak | `tempat lahir`, `tmp lahir`, `kota lahir` |
| | `tanggal_lahir` | Tidak | `tanggal lahir`, `tgl lahir`, `date of birth` |
| | `agama` | Tidak | `agama`, `religion` |
| | `kewarganegaraan` | Tidak | `kewarganegaraan`, `warga negara` |
| | `anak_ke` | Tidak | `anak ke`, `anak ke-` |
| | `jumlah_saudara_kandung` | Tidak | `jumlah saudara`, `jumlah saudara kandung`, `jml saudara` |
| | `status_anak` | Tidak | `status anak`, `status dalam keluarga` |
| | `bahasa_sehari_hari` | Tidak | `bahasa sehari-hari`, `bahasa` |
| | `berat_badan` | Tidak | `berat badan (kg)`, `berat badan`, `bb` |
| | `tinggi_badan` | Tidak | `tinggi badan (cm)`, `tinggi badan`, `tb` |
| | `golongan_darah` | Tidak | `golongan darah`, `gol darah` |
| | `tk_asal` | Tidak | `asal tk/ra`, `tk asal`, `asal sekolah`, `sekolah asal`, `ra asal` |
| | `kebutuhan_khusus` | Tidak | `kebutuhan khusus`, `jenis kebutuhan khusus` |
| | `deskripsi_kebutuhan_khusus` | Tidak | `deskripsi kebutuhan khusus`, `detail kebutuhan khusus`, `catatan kebutuhan khusus` |
| | `hobi` | Tidak | `hobi`, `hobby`, `kegemaran` |
| | `cita_cita` | Tidak | `cita-cita`, `cita cita` |
| Alamat & Kontak | `alamat_lengkap` | Tidak | `alamat lengkap siswa`, `alamat lengkap`, `alamat siswa`, `alamat` |
| | `jarak_tempat_tinggal` | Tidak | `jarak ke madrasah`, `jarak tempat tinggal`, `jarak rumah` |
| | `transportasi` | Tidak | `transportasi`, `alat transportasi`, `moda transportasi` |
| | `nomor_telepon` | Tidak | `no. telepon / whatsapp`, `no telepon`, `nomor telepon`, `no hp`, `no wa`, `whatsapp` |
| | `email` | Tidak | `email orang tua`, `email`, `e-mail`, `alamat email` |
| Orang Tua | `nama_ayah_kandung` | Tidak | `nama ayah kandung`, `nama ayah`, `ayah` |
| | `pendidikan_ayah` | Tidak | `pendidikan ayah`, `pend ayah` |
| | `pekerjaan_ayah` | Tidak | `pekerjaan ayah`, `kerja ayah` |
| | `nama_ibu_kandung` | Tidak | `nama ibu kandung`, `nama ibu`, `ibu` |
| | `pendidikan_ibu` | Tidak | `pendidikan ibu`, `pend ibu` |
| | `pekerjaan_ibu` | Tidak | `pekerjaan ibu`, `kerja ibu` |
| | `gaji_orang_tua` | Tidak | `penghasilan orang tua`, `gaji orang tua`, `penghasilan` |
| | `alamat_orang_tua` | Tidak | `alamat orang tua`, `alamat ortu` |
| Wali | `wali_nama` | Tidak | `nama wali`, `wali nama` |
| | `wali_hubungan` | Tidak | `hubungan wali`, `status wali` |
| | `wali_pendidikan` | Tidak | `pendidikan wali`, `pend wali` |
| | `wali_pekerjaan` | Tidak | `pekerjaan wali`, `kerja wali` |
| | `wali_telepon` | Tidak | `no. telepon wali`, `telepon wali`, `no hp wali`, `wali telepon` |
| | `wali_alamat` | Tidak | `alamat wali`, `wali alamat` |
| Administrasi PPDB | `jalur_pendaftaran` | Tidak | `jalur pendaftaran`, `jalur`, `sumber pendaftaran` |
| | `status_pendaftaran` | Tidak | `status pendaftaran`, `status` |
| | `diterima_di_kelas` | Tidak | `diterima di kelas`, `kelas diterima` |
| | `diterima_pada_tanggal` | Tidak | `tanggal diterima`, `tgl diterima`, `diterima pada tanggal` |

### D4. Aturan Normalisasi & Validasi Khusus
- `nomor_induk`: `normalizeNumericId({ expectedLength: 16, label: 'NIK' })` — menolak notasi ilmiah dan panjang ≠ 16 tanpa zero-padding.
- `nama_lengkap`: wajib, `sanitizeImportText`, maks. 160 karakter.
- `jenis_kelamin`: gunakan `normalizeGender` lalu konversi ke kanonik DB `pendaftar`: `'L' -> 'Laki-laki'`, `'P' -> 'Perempuan'`, `null -> null`.
- `tanggal_lahir` & `diterima_pada_tanggal`: `normalizeDateToIso`.
- `nomor_telepon` & `wali_telepon`: `normalizePhoneNumber`.
- `email`: bila non-empty, validasi format email (`z.string().email()`); bila kosong/placeholder → `null`.
- Bilangan bulat opsional dengan batas wajar:
  - `anak_ke`: `1..20`
  - `jumlah_saudara_kandung`: `0..20`
  - `berat_badan`: `5..150`
  - `tinggi_badan`: `40..220`
- `agama`: default `'Islam'` pada **INSERT** (pada **UPDATE**, hanya diisi bila eksplisit non-empty).
- `kewarganegaraan`: normalisasi sinonim ke `'WNI' | 'WNA'` (tolak nilai non-empty tak dikenal); default `'WNI'` pada **INSERT**.
- `golongan_darah`: normalisasi ke `'A' | 'B' | 'AB' | 'O' | 'Tidak Tahu'` (`'-'` → `null`, `'tidak tahu'`/`'belum tahu'` → `'Tidak Tahu'`).
- `jalur_pendaftaran`: normalisasi sinonim ke `'Offline' | 'Online'` (`'luring'`/`'tatap muka'`/`'langsung'` → `'Offline'`, `'daring'`/`'web'`/`'portal'` → `'Online'`). Simpan flag `hasExplicitJalur`: default `'Offline'` pada **INSERT**, dan pada **UPDATE** tidak menimpa jalur eksisting bila kolom kosong.
- `status_pendaftaran`: normalisasi sinonim:
  - `'menunggu konfirmasi'`, `'menunggu persetujuan'`, `'menunggu'`, `'pending'` → `'Menunggu Konfirmasi'`
  - `'diterima'`, `'lulus'`, `'accepted'` → `'Diterima'`
  - `'revisi'`, `'validasi ulang'`, `'perlu revisi'` → `'Revisi'`
  - `'ditolak'`, `'reject'`, `'tidak diterima'` → `'Ditolak'`
  - `'akun dibuat'` → dinormalkan ke `'Akun Dibuat'` (`hasExplicitStatus: true`) pada tahap parser murni agar **roundtrip file export `EMIS_DAPODIK_HEADERS` tetap berjalan** *(Keputusan Agen)*, lalu divalidasi berbasis DB pada `import-actions.ts`:
    - Jika **matched DB record sudah berstatus `'Akun Dibuat'`** → **diizinkan** sebagai no-op kolom status (warning `"Status 'Akun Dibuat' dipertahankan; hanya biodata non-kosong yang diperbarui."`).
    - Jika **INSERT baru (0 match DB)** atau **matched DB record belum berstatus `'Akun Dibuat'`** → **ERROR** (dry-run) / `failedRows` (commit): `"Status 'Akun Dibuat' tidak dapat dibuat atau diubah melalui import spreadsheet. Gunakan proses pembuatan akun portal resmi."`.
  - Nilai non-empty lain → **ERROR** validasi.
  - Simpan flag `hasExplicitStatus`: default `'Menunggu Konfirmasi'` pada **INSERT**. Pada **UPDATE**, jangan timpa bila `!hasExplicitStatus`, **DAN** jika record DB eksisting berstatus `'Akun Dibuat'`, jangan pernah turunkan statusnya (skip perubahan kolom status saja; field biodata lain tetap aman diperbarui).
- `kebutuhan_khusus`:
  - Token kosong / `'tidak ada'` / `'tidak'` / `'none'` / `'-'` → `hasExplicitKebutuhanKhusus` (jika kolom terisi `'Tidak Ada'`, pada INSERT set `memiliki_kebutuhan_khusus: false, jenis_kebutuhan_khusus: []`).
  - Jika berisi `'Ada (Belum dirinci)'` → `memiliki_kebutuhan_khusus: true, jenis_kebutuhan_khusus: []`.
  - Jika berisi daftar dipisah koma → `memiliki_kebutuhan_khusus: true, jenis_kebutuhan_khusus: items`.

### D5. Deduplikasi Aman & Commit (`app/admin/pendaftar/import-actions.ts`)
1. **Prioritas 1 — NIK (`nomor_induk`):** key `nik:${nomor_induk}`.
   - Query DB `.in('nomor_induk', uniqueNiks)` dalam chunk 100.
   - 1 match DB → `duplicate`, `existingId: match.id`.
   - >1 match DB → `duplicate`, `existingId: undefined`, warning `"Ditemukan lebih dari 1 pendaftar dengan NIK ini; baris dilewati saat mode Perbarui."`.
2. **Prioritas 2 — Fallback `(LOWER(TRIM(nama_lengkap)), tanggal_lahir)`** *(hanya jika `nomor_induk` kosong atau tidak cocok di DB, **DAN** `tanggal_lahir` terisi)*: key `name_dob:${normalizeTextKey(nama_lengkap)}|${tanggal_lahir}`.
   - Query DB menggunakan `escapePostgrestIlikeValue` / `.in('tanggal_lahir', uniqueDobs)` dalam chunk 100 lalu cocokkan lowercase exact di memori (menghindari masalah escaping nama dengan koma/tanda kutip di filter `.or()`).
   - 1 match DB → `duplicate`, `existingId: match.id`.
   - >1 match DB → `duplicate`, `existingId: undefined`, warning aman.
3. **Jika `nomor_induk === null && tanggal_lahir === null`:** status `valid` + warning `"NIK dan tanggal lahir kosong; deteksi duplikat otomatis dilewati untuk baris ini."`.
4. **In-file dedup:** *(Keputusan Agen — selaras `siswa-emis.ts`)* Jika dua baris dalam 1 file punya kunci prioritas yang sama (`nik:...` atau `name_dob:...`), baris ke-2 dst. ditandai **`status: 'error'`** (`"Duplikat pendaftar dengan baris #X di dalam file."`) sehingga terblokir sebelum commit dan tidak menimbulkan ambiguitas lintas chunk.
5. **Commit mode `update`:**
   - Re-lookup DB pada saat commit dengan aturan prioritas yang sama.
   - Skip bila multi-match (>1) di DB.
   - Validasi ulang aturan DB-aware status `'Akun Dibuat'` (hanya boleh no-op bila record DB cocok sudah `'Akun Dibuat'`; selain itu masukkan ke `failedRows`).
   - Terapkan non-empty update payload (hanya kolom yang terisi non-null/eksplisit pada baris spreadsheet; jangan menimpa `jalur_pendaftaran` bila `!hasExplicitJalur`; jangan menimpa `status_pendaftaran` bila `!hasExplicitStatus` atau bila status DB `'Akun Dibuat'`).
   - Jaga-jaga terhadap duplikat in-chunk bila action dipanggil langsung di luar UI: baris ke-2 dengan kunci prioritas sama dalam payload chunk dicatat ke `failedRows`.
6. **Audit & Revalidate:** `recordAuditLog` sesuai kontrak `AuditLogEntry['action']` (`tableName: 'pendaftar'`, `action: 'CUSTOM'`, `recordId: importSessionId`, `newData: { event: 'BULK_IMPORT', importSessionId, chunkIndex, totalChunks, duplicateStrategy, inserted, updated, skipped, failedCount }`), lalu `revalidatePath('/admin/pendaftar')`.

---

## 8. Bagian E — Adapter 3: Prestasi Siswa

### E1. Daftar File
- Adapter murni: `lib/import/adapters/prestasi.ts`
- Server Actions: `app/admin/akademik/prestasi/import-actions.ts`
- Client Panel: `components/admin/akademik/prestasi/PrestasiImportPanel.tsx`
- Route Import: `app/admin/akademik/prestasi/import/page.tsx`
- Modifikasi tombol header: `app/admin/akademik/prestasi/page.tsx` (tambah tombol outline **Import Excel** ke `/admin/akademik/prestasi/import`)

### E2. Konfigurasi `PRESTASI_IMPORT_CONFIG` (`maxRows: 2000`, `chunkSize: 50`)

| Key | Label | Wajib | Aliases Utama (Stage 2) | Contoh Template |
| :--- | :--- | :---: | :--- | :--- |
| `tahun` | Tahun | Ya | `tahun`, `tahun prestasi`, `thn`, `year` | `2026`, `2025` |
| `nama_prestasi` | Nama Prestasi / Kejuaraan | Ya | `nama prestasi`, `prestasi`, `kejuaraan`, `nama lomba`, `lomba`, `penghargaan`, `achievement` | `Juara 1 Olimpiade Matematika`, `Juara 2 MHQ Juz 30` |
| `tingkat` | Tingkat | Ya | `tingkat`, `level`, `jenjang lomba`, `skala` | `Kabupaten`, `Provinsi` |
| `nama_siswa` | Nama Siswa / Tim | Ya | `nama siswa`, `siswa`, `pemenang`, `peraih`, `peserta`, `nama pemenang`, `nama tim` | `Ahmad Fauzan`, `Tim Futsal MIM` |
| `kategori` | Kategori Prestasi | Tidak | `kategori`, `kategori prestasi`, `bidang`, `jenis prestasi`, `category` | `Akademik`, `Keagamaan & Tahfidz` |
| `deskripsi` | Deskripsi / Keterangan | Tidak | `deskripsi`, `keterangan`, `catatan`, `detail`, `description` | `Diselenggarakan oleh Kemenag Kabupaten`, `` |

### E3. Normalisasi & Validasi Baris (`normalizeAndValidatePrestasiRow`)
- `tahun`: wajib, integer dalam rentang `1990 .. currentYear + 1` (default `currentYear` diambil dari `new Date().getFullYear()` atau parameter opsional untuk determinisme unit test).
- `nama_prestasi`: wajib, `sanitizeImportText`, maks. 200 karakter.
- `nama_siswa`: wajib, `sanitizeImportText`, maks. 200 karakter.
- `tingkat`: wajib, normalisasi sinonim ke 6 nilai standar `TINGKAT_PRESTASI_OPTIONS`:
  - `'internasional'`, `'international'` → `'Internasional'`
  - `'nasional'`, `'national'` → `'Nasional'`
  - `'provinsi'`, `'propinsi'`, `'province'` → `'Provinsi'`
  - `'kabupaten'`, `'kota'`, `'kab'`, `'kabupaten/kota'`, `'kab/kota'`, `'daerah'` → `'Kabupaten'`
  - `'kecamatan'`, `'kapanewon'`, `'kec'` → `'Kecamatan'`
  - `'internal'`, `'internal madrasah'`, `'sekolah'`, `'madrasah'`, `'lokal'` → `'Internal'`
  - Nilai non-empty lain → **ERROR** validasi (`"Tingkat prestasi tidak dikenali. Gunakan: Internasional, Nasional, Provinsi, Kabupaten, Kecamatan, atau Internal."`).
- `kategori`: opsional, `sanitizeImportText`; bila non-empty panjang `2..60` karakter.
  - Saat dry-run, dicocokkan dengan `master_kategori` aktif (`modul = 'prestasi'`). Jika belum cocok, masuk ke `meta.unresolvedCategories` untuk diselesaikan di Step 3 via `CategoryResolutionCard` (`allowEmpty: true`, `showColorPicker: false`).
- `deskripsi`: opsional, `sanitizeImportText`, maks. 2.000 karakter.

### E4. Deduplikasi, Commit & RBAC
- **Kunci deduplikasi:** `prestasi:${tahun}|${normalizeTextKey(nama_prestasi)}|${normalizeTextKey(nama_siswa)}`.
- **Dry-run:** Query DB `prestasi` dengan `.in('tahun', uniqueYears)` (chunk 100 tahun) + deteksi duplikat in-file *(Keputusan Agen — selaras `siswa-emis.ts`)*: baris ke-2 dst. dengan kunci sama ditandai **`status: 'error'`** (`"Duplikat prestasi dengan baris #X di dalam file."`).
  - 1 match DB → `duplicate`, `existingId: String(match.id)`.
  - >1 match DB → `duplicate`, `existingId: undefined`, warning aman.
- **Commit (`commitImportPrestasiBatchAction`):**
  - Re-lookup DB pada saat commit.
  - Jaga-jaga terhadap duplikat in-chunk bila action dipanggil langsung di luar UI: baris ke-2 dengan kunci sama dicatat ke `failedRows`.
  - Skip bila multi-match (>1) di DB pada mode `update`.
  - Pada `update`: perbarui `tingkat`, plus non-empty guard untuk `kategori` (hanya bila hasil resolusi non-null) dan `deskripsi`. **Tidak pernah menyentuh kolom `dokumentasi_url`.**
  - Catat `recordAuditLog` sesuai kontrak `AuditLogEntry['action']` (`tableName: 'prestasi'`, `action: 'CUSTOM'`, `recordId: importSessionId`, `newData: { event: 'BULK_IMPORT', importSessionId, chunkIndex, totalChunks, duplicateStrategy, inserted, updated, skipped, failedCount }`).
  - Revalidate: `/admin/akademik`, `/admin/akademik/prestasi`, `/tentang-kami`.
- **RBAC:** Ketiga Server Actions (`dryRunImportPrestasiAction`, `prepareImportPrestasiCategoriesAction`, `commitImportPrestasiBatchAction`) wajib memanggil `requireAdminSession(KATEGORI_ALLOWED_ROLES)` (`['super_admin', 'admin', 'admin_tu']`).

---

## 9. Bagian F — Keamanan, Pengujian, & Verification Gate

### F1. Matriks Guard RBAC (8 Server Actions Baru)
Seluruh Server Actions baru di bawah ini wajib ditambahkan ke `__tests__/security/admin-actions-guard.test.ts` (menguji `UNAUTHORIZED` dan 5 role ditolak: `guru_mapel`, `wali_kelas`, `bendahara`, `kepala_madrasah`, `orang_tua`):
1. `app/admin/kalender/import-actions.ts`: `dryRunImportKalenderAction`, `prepareImportKalenderCategoriesAction`, `commitImportKalenderBatchAction` (`KATEGORI_ALLOWED_ROLES`)
2. `app/admin/pendaftar/import-actions.ts`: `dryRunImportPendaftarAction`, `commitImportPendaftarBatchAction` (`PENDAFTAR_IMPORT_ALLOWED_ROLES`)
3. `app/admin/akademik/prestasi/import-actions.ts`: `dryRunImportPrestasiAction`, `prepareImportPrestasiCategoriesAction`, `commitImportPrestasiBatchAction` (`KATEGORI_ALLOWED_ROLES`)
*(Total **8** Server Actions baru; ditambah pengujian eksisting `siswa/import-actions.ts` tetap lulus.)*

### F2. Rencana Unit & Integration Test (TDD First)
- `lib/import/__tests__/spreadsheet.test.ts` — uji `serializeCsvForExport` (BOM `\uFEFF`, CRLF, formula neutralization, RFC 4180 quote/newline) & `downloadCsvFile`.
- `lib/utils/__tests__/pendaftar-export.test.ts` — uji `PENDAFTAR_CSV_HEADERS`, `preparePendaftarCsvRows`, `exportToCsvPendaftar`.
- `lib/import/__tests__/category-resolution.test.ts` — uji match aktif/arsip, completeness check (`allowEmpty`), key normalization.
- `lib/import/__tests__/server-category-prepare.test.ts` — uji anti-partial-write saat bentrok kategori arsip, reuse aktif, deduplikasi slug dalam batch, audit log.
- `components/admin/import/__tests__/BulkImportWizard.test.tsx` — update assertion `chunkIndex` menjadi 1-based (`1, 2, ...`).
- `components/admin/siswa/__tests__/SiswaEmisImportPanel.test.tsx` — update assertion meneruskan `chunkIndex` 1-based langsung tanpa `+ 1`.
- `components/admin/import/__tests__/CategoryResolutionCard.test.tsx` — uji mode `map`/`create`/`empty`, warning arsip, color picker opsional.
- `lib/import/adapters/__tests__/kalender.test.ts` — uji normalisasi tanggal/same-day/range terbalik, alias, in-file dedup.
- `app/admin/kalender/__tests__/import-actions.test.ts` — uji dry-run, unresolved/archived kategori, commit skip/update, multi-match skip, fallback warna server.
- `lib/import/adapters/__tests__/pendaftar-offline.test.ts` — uji roundtrip header `EMIS_DAPODIK_HEADERS`, NIK 16 digit, gender kanonik `'Laki-laki'/'Perempuan'`, penolakan `'Akun Dibuat'`, kebutuhan khusus, fallback dedup.
- `app/admin/pendaftar/__tests__/import-actions.test.ts` — uji dry-run, multi-match skip, perlindungan status `'Akun Dibuat'`, non-empty update guard.
- `lib/import/adapters/__tests__/prestasi.test.ts` — uji rentang tahun, sinonim `tingkat`, kategori opsional, in-file dedup.
- `app/admin/akademik/prestasi/__tests__/import-actions.test.ts` — uji dry-run, kategori opsional/arsip, commit tidak menyentuh `dokumentasi_url`.
- Component smoke tests untuk `KalenderImportPanel`, `PendaftarOfflineImportPanel`, `PrestasiImportPanel` (serta tombol link di halaman daftar bila relevan).
- `__tests__/security/admin-actions-guard.test.ts` — verifikasi RBAC 8 Server Actions baru.

### F3. Standar UI/UX Mobile-First
- Halaman `/import` mengikuti pola breadcrumb + tombol kembali dari halaman daftar `/admin/kalender`, `/admin/pendaftar`, dan `/admin/akademik/prestasi`.
- Touch target form/select pada `CategoryResolutionCard` dan panel import: `h-10 text-sm sm:h-9 sm:text-xs`.
- Pastikan tidak ada ikon pada baris key-value tabel pratinjau individual (ikon hanya pada header kartu/section).

### F4. Verification Gate Sebelum Klaim Selesai
1. `npx tsc --noEmit --incremental false` — exit `0`
2. `npm run lint` — exit `0` (0 errors)
3. `npm test` — seluruh test lulus (termasuk test baru Fase 3B)
4. `npm run build` — exit `0`

### F5. Yang Diserahkan ke Builder
- Teks copy/label mikro Bahasa Indonesia yang tidak mengubah kontrak bisnis.
- Detail layout CSS responsif Tailwind untuk `KalenderImportPanel`, `PendaftarOfflineImportPanel`, `PrestasiImportPanel`, dan `CategoryResolutionCard` selama mematuhi standar `GEMINI.md`.
- Helper internal pemrosesan batch/chunk lookup selama tetap mengikuti kontrak deduplikasi, non-empty guard, dan RBAC pada dokumen ini.
