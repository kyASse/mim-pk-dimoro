# Fase 3A — Reusable Bulk Import Engine & Import Data Siswa EMIS (Design Spec)

> **Tanggal:** 1 Januari 2027
> **Status:** Draf untuk Review & Persetujuan
> **Branch Target:** `feat/fase-3a-bulk-import-engine-siswa-emis` (dibuat dari `development` terbaru setelah sync PR #41)
> **Konteks:** Merujuk [ANALISA_WORKSHOP_20.md](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/docs/ANALISA_WORKSHOP_20.md) (§5, Poin #1 & #6) dan standar proyek [GEMINI.md](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/GEMINI.md).

---

## Ringkasan Konteks & Keputusan yang Sudah Dikunci

Berdasarkan sesi *brainstorming* bersama pemilik proyek:

- **Cakupan (Opsi A — Fase 3A):** Fokus membangun **Reusable Bulk Import Engine** (`lib/import/` + `components/admin/import/`) dan **Import Data Siswa (EMIS / Excel)** lengkap dengan migrasi 11 kolom EMIS pada `public.siswa` serta pembaruan UI/actions `/admin/siswa`. Adapter untuk modul lain (Kalender Akademik, Pendaftar PPDB Offline, Prestasi) dijadwalkan pada **Fase 3B** di atas engine yang sama.
- **Sampel File EMIS 4.0:** Belum tersedia saat perancangan ini dibuat. Oleh karena itu, engine dirancang tahan variasi dengan **deteksi otomatis baris header** (melewati baris kop/kosong di atas tabel), **kamus alias header EMIS 4.0 Kemenag yang luas**, **UI Column Mapper interaktif** (termasuk override nomor baris header), serta **generator Template `.xlsx` resmi**.
- **Pendekatan Teknis (Pendekatan 1):** Hapus dependency ber-CVE `xlsx@^0.18.5` di [package.json](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/package.json), ganti dengan `read-excel-file` + `write-excel-file` + parser CSV RFC 4180 internal; migrasikan 2 utilitas ekspor eksisting ([pendaftar-export.ts](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/lib/utils/pendaftar-export.ts) & [calendar-export.ts](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/lib/utils/calendar-export.ts)); lakukan parsing file di sisi client, lalu kirim baris terpetakan ke Server Action untuk **Dry-Run Validasi** dan **Chunked Batch Commit**.

---

## 1. Tujuan, Goals, Non-Goals & Anti-Goals

### Goals
1. **Eliminasi `xlsx@^0.18.5` (Remediasi Keamanan Dependency):**
   - Menghapus `xlsx` dan memasang `read-excel-file` serta `write-excel-file` (tanpa polyfill `fs`/`stream`/`buffer` di Next.js 15 Turbopack/Webpack).
   - Memigrasikan 2 utilitas ekspor eksisting (`exportToExcelEmisDapodik` & `exportAcademicYearToExcel`) beserta seluruh 3 pemanggilnya ([PendaftarTable.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/admin/PendaftarTable.tsx), [AcademicYearDownloadDialog.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/kalender/AcademicYearDownloadDialog.tsx), [PrintKalenderToolbar.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/kalender/PrintKalenderToolbar.tsx)) dan 5 file test terkait.
2. **Reusable Bulk Import Engine (`lib/import/` + `components/admin/import/`):**
   - Menyediakan kontrak generik `ImportModuleConfig`, utilitas baca/tulis spreadsheet & CSV aman, deteksi baris header & auto-mapping alias, sanitasi/normalisasi data, generator template `.xlsx` 2 sheet, serta wizard 4 langkah (`BulkImportWizard`) yang siap dipakai ulang pada Fase 3B tanpa duplikasi UI/parser.
3. **Migrasi Skema `public.siswa` (11 Kolom EMIS + `updated_at`):**
   - Menambahkan kolom `nisn`, `nik`, `nis_lokal`, `jenis_kelamin`, `tempat_lahir`, `nama_ayah`, `nama_ibu`, `nomor_telepon_ortu`, `alamat`, `status_siswa`, `tahun_masuk`, dan `updated_at` secara *backward-compatible* (nullable atau default `'aktif'`), dilengkapi index lookup/uniqueness, trigger `updated_at`, dan penguatan policy RLS admin.
4. **Import Data Siswa EMIS / Excel:**
   - Menyediakan adapter `lib/import/adapters/siswa-emis.ts`, panel `SiswaEmisImportPanel.tsx`, dan 3 Server Action di `app/admin/siswa/import-actions.ts`: `dryRunImportSiswaAction`, `prepareImportRombelsAction`, dan `commitImportSiswaBatchAction` (deduplikasi 2 tingkat, resolusi rombel belum terdaftar, progress bar per chunk, `recordAuditLog`, dan unduhan Laporan Baris Gagal `.csv`).
5. **Pembaruan `/admin/siswa`:**
   - Memperluas [page.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/app/admin/siswa/page.tsx), [actions.ts](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/app/admin/siswa/actions.ts), [KelolaSiswaClient.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/admin/siswa/KelolaSiswaClient.tsx), [SiswaTable.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/admin/siswa/SiswaTable.tsx), dan [SiswaMobileCard.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/admin/siswa/SiswaMobileCard.tsx) serta menambahkan `SiswaFormDialog.tsx` (`mode: 'create' | 'edit'`) agar data EMIS tampil, dapat dicari/difilter berdasarkan status, dapat diedit langsung, dan tersalin otomatis saat *Import dari PPDB*.

### Non-Goals
- Belum membangun adapter import untuk Kalender Akademik, Pendaftar PPDB Offline, maupun Prestasi (dijadwalkan di **Fase 3B**).
- Tidak mendukung pembacaan file biner `.xls` lawas (Excel 97–2003); sistem menolak ekstensi `.xls` dengan pesan ramah agar pengguna melakukan *Save As `.xlsx` atau `.csv`*.
- Tidak otomatis membuat akun Supabase Auth atau mengirim email recovery wali murid saat proses bulk import siswa EMIS.
- Tidak mengubah halaman maupun alur `/portal/*`.

### Anti-Goals
- **Nol sisa `xlsx`** di `package.json`, kode produksi, maupun file test setelah migrasi selesai.
- **Nol bypass RBAC:** seluruh Server Action import dan mutasi biodata siswa wajib memanggil `requireAdminSession(SISWA_IMPORT_ALLOWED_ROLES)` (`['super_admin', 'admin', 'admin_tu']`).
- **Nol *Spreadsheet Formula Injection*** saat import teks maupun ekspor `.csv`/`.xlsx` (sel berawalan karakter formula wajib dinetralkan).
- **Nol *partial silent failure* dan nol timeout serverless:** payload commit dibatasi maksimal `100` baris/chunk di server (client mengirim default `50` baris/chunk), setiap kegagalan baris terisolasi di `failedRows` dan bisa diunduh sebagai `.csv`.
- **Nol *breaking change*** pada data siswa eksisting maupun kontrak/test lama `createSiswaAction` (hanya mengirim `nama_lengkap`, `tanggal_lahir`, `rombel_id` tetap valid).
- **Nol korupsi data numerik:** nilai `NISN`, `NIK`, `NIS Lokal`, atau `No. HP` yang terdeteksi mengandung notasi ilmiah Excel (`E+`/`e+`) wajib ditolak sebagai `error` baris (tidak boleh dikonversi paksa ke angka terpotong).

---

## 2. Pendekatan yang Dipertimbangkan & Dipilih (Approaches)

| Pendekatan | Deskripsi | Trade-off | Keputusan |
| :--- | :--- | :--- | :--- |
| **Pendekatan 1: `read-excel-file` + `write-excel-file` + Parser CSV Internal (Client Parse) + Server Dry-Run & Chunked Commit** | Hapus `xlsx@^0.18.5` dan ganti dengan pasangan ringan `read-excel-file` + `write-excel-file` (native browser & Node.js tanpa polyfill Node core), migrasikan 2 ekspor eksisting, parse `.xlsx`/`.csv` di browser, lalu jalankan validasi/deduplikasi & commit per chunk via Server Actions. | Bundle ringan, nol konfigurasi Webpack/Turbopack fallback, bebas CVE npm, UX mapping & progress bar responsif, dan ekspor publik `/kalender-akademik` tetap murni client-side. Kekurangan: tidak membaca `.xls` biner 97–2003 dan styling sel `.xlsx` lebih sederhana dibanding `exceljs`. | **Dipilih** |
| **Pendekatan 2: Full Server-Side `exceljs` via Route Handlers (`/api/admin/import/*`)** | Gunakan `exceljs` khusus di server dengan endpoint `POST /api/admin/import/parse` dan `GET /api/admin/import/template`, serta pindahkan ekspor lama ke Route Handler. | Styling & data validation dropdown Excel paling kaya dan bundle client 0 KB. Kekurangan: menambah endpoint biner, rawan limit body request serverless, dan memaksa refactor ekspor publik `/kalender-akademik` menjadi panggilan API server. | Ditolak |
| **Pendekatan 3: Upgrade `xlsx` ke Tarball SheetJS CDN (`0.20.x`)** | Pertahankan API `xlsx` dengan memasang URL tarball eksternal dari CDN SheetJS tanpa memigrasikan `pendaftar-export.ts` dan `calendar-export.ts`. | Perubahan ekspor lama paling minim dan tetap mendukung `.xls` lawas. Kekurangan: bergantung pada URL tarball eksternal di luar npm registry resmi (rawan masalah di CI/CD dan tidak terpantau audit registry npm standar). | Ditolak |

---

## 3. Skema Database & Migrasi

File migrasi baru: `supabase/migrations/20270101000000_siswa_emis_fields.sql`.

### 3.1 Penambahan Kolom `public.siswa`
Seluruh kolom baru bersifat **nullable** atau memiliki nilai **default** agar 100% *backward-compatible* dengan baris siswa eksisting (mengacu pada skema awal [20260430043426_init_schema.sql](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/supabase/migrations/20260430043426_init_schema.sql) dan [20260825000000_create_master_rombel_and_parent_relations.sql](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/supabase/migrations/20260825000000_create_master_rombel_and_parent_relations.sql)):

| Kolom | Tipe & Constraint | Keterangan |
| :--- | :--- | :--- |
| `nisn` | `TEXT` (nullable) | Kunci deduplikasi prioritas 1; dilindungi partial unique index `WHERE nisn IS NOT NULL AND BTRIM(nisn) <> ''`. |
| `nik` | `TEXT` (nullable) | Kunci deduplikasi prioritas 2; index non-unique agar data legacy/placeholder NIK keluarga tidak memblokir migrasi. |
| `nis_lokal` | `TEXT` (nullable) | Nomor Induk Siswa lokal madrasah. |
| `jenis_kelamin` | `TEXT CHECK (jenis_kelamin IS NULL OR jenis_kelamin IN ('L', 'P'))` | Kode jenis kelamin ternormalisasi. |
| `tempat_lahir` | `TEXT` (nullable) | Kota/kabupaten tempat lahir siswa. |
| `nama_ayah` | `TEXT` (nullable) | Nama ayah kandung/wali. |
| `nama_ibu` | `TEXT` (nullable) | Nama ibu kandung. |
| `nomor_telepon_ortu` | `TEXT` (nullable) | Kontak cepat orang tua/wali. |
| `alamat` | `TEXT` (nullable) | Alamat domisili siswa. |
| `status_siswa` | `TEXT NOT NULL DEFAULT 'aktif' CHECK (status_siswa IN ('aktif', 'lulus', 'mutasi', 'nonaktif'))` | Membedakan siswa aktif dengan alumni/mutasi/nonaktif. |
| `tahun_masuk` | `INTEGER CHECK (tahun_masuk IS NULL OR (tahun_masuk BETWEEN 1990 AND 2100))` | Tahun masuk / angkatan siswa. |
| `updated_at` | `TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())` | Timestamp perubahan terakhir (dikelola trigger). |

### 3.2 Index & Trigger
- `idx_siswa_nisn_unique` (UNIQUE partial): `(BTRIM(nisn)) WHERE nisn IS NOT NULL AND BTRIM(nisn) <> ''`.
- `idx_siswa_nik` (non-unique partial): `(BTRIM(nik)) WHERE nik IS NOT NULL AND BTRIM(nik) <> ''`.
- `idx_siswa_status_siswa`: `(status_siswa)`.
- `idx_siswa_nama_dob_lookup`: `(LOWER(BTRIM(nama_lengkap)), tanggal_lahir)`.
- Trigger `set_siswa_updated_at` (`BEFORE UPDATE`, fungsi `public.set_siswa_updated_at()` dengan `SET search_path = public`), mengikuti pola [20261204000000_custom_rombel_crud.sql](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/supabase/migrations/20261204000000_custom_rombel_crud.sql).

### 3.3 Penguatan RLS
Merujuk pada [20261103000000_security_audit_remediation.sql](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/supabase/migrations/20261103000000_security_audit_remediation.sql):
- Pertahankan `ALTER TABLE public.siswa ENABLE ROW LEVEL SECURITY;`.
- Ganti policy `"Admin full access siswa"` agar eksplisit menyertakan `WITH CHECK`:
  ```sql
  DROP POLICY IF EXISTS "Admin full access siswa" ON public.siswa;
  CREATE POLICY "Admin full access siswa" ON public.siswa
    FOR ALL
    USING (public.is_admin((SELECT auth.uid())))
    WITH CHECK (public.is_admin((SELECT auth.uid())));
  ```
- Pertahankan policy `"Parent read own child siswa"` (`FOR SELECT USING (profile_orang_tua_id = (SELECT auth.uid()))`).

---

## 4. Migrasi Library Spreadsheet (`xlsx` → `read-excel-file` + `write-excel-file`)

### 4.1 Perubahan Dependency (`package.json`)
- **Hapus:** `xlsx` (`^0.18.5`).
- **Tambah:** `read-excel-file` dan `write-excel-file` (versi terbaru stabil di registry npm, tanpa polyfill tambahan di `next.config.*`).

### 4.2 Utilitas Spreadsheet & CSV Terpadu (`lib/import/spreadsheet.ts`)
Menyediakan antarmuka tunggal untuk membaca & menulis file spreadsheet di browser:
- **Konstanta Batas Keamanan:**
  - `MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024` (5 MB)
  - `MAX_IMPORT_ROWS = 2000`
  - Ekstensi yang diizinkan: `.xlsx`, `.csv` (validasi ekstensi case-insensitive & MIME; `.xls` ditolak eksplisit dengan pesan: *"Format .xls lama tidak didukung. Silakan buka di Excel lalu Save As sebagai .xlsx atau .csv."*).
- **Pembacaan `.xlsx`:**
  - Menggunakan `readSheetNames(file)` dan `readXlsxFile(file, { sheet })` dari `read-excel-file`.
  - Jika file memiliki >1 sheet, kembalikan daftar `sheetNames` agar UI Langkah 1/2 dapat menampilkan pemilih sheet.
  - Kembalikan matriks mentah `RawSpreadsheetCell[][]` (`string | number | boolean | Date | null`).
- **Pembacaan `.csv` (Parser RFC 4180 Internal):**
  - Menghapus UTF-8 BOM (`\uFEFF`) bila ada.
  - Deteksi otomatis delimiter `,` vs `;` berdasarkan jumlah kemunculan di baris pertama non-kosong di luar tanda kutip (mendukung CSV ekspor Excel regional Indonesia yang kerap memakai `;`).
  - Mendukung field bertanda kutip ganda (`"..."`), *multiline quoted fields*, dan *escaped quotes* (`""`).
- **Penulisan `.xlsx`:**
  - Membungkus `write-excel-file/browser` secara async (`Promise<void>`), mendukung single-sheet maupun multi-sheet (`sheets` + `data`), header tebal (`fontWeight: 'bold'`), dan lebar kolom otomatis (`columns: [{ width }]`).
  - Seluruh nilai string bebas melewati `sanitizeSpreadsheetFormulaForExport(value)` sebelum ditulis (escape prefix `'` jika diawali `=`, `+`, `-`, `@`, `\t`, `\r`, atau spasi + karakter tersebut).
- **Ekspor Laporan Baris Gagal `.csv`:**
  - Menggunakan UTF-8 BOM (`\uFEFF`) agar Excel langsung membaca karakter UTF-8 dengan benar.
  - Seluruh nilai sel di-escape RFC 4180 dan dinetralkan dengan `sanitizeSpreadsheetFormulaForExport`.

### 4.3 Migrasi 2 Utilitas Ekspor Eksisting & Pemanggilnya
| File | Perubahan Kontrak | Pemanggil yang Diperbarui |
| :--- | :--- | :--- |
| [lib/utils/pendaftar-export.ts](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/lib/utils/pendaftar-export.ts) | `exportToExcelEmisDapodik(...)` menjadi `async` mengembalikan `Promise<boolean>` (`false` jika `pendaftarList.length === 0`, `true` setelah file terunduh) memakai `write-excel-file/browser` + sanitasi formula injection pada sel teks bebas. | [components/admin/PendaftarTable.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/admin/PendaftarTable.tsx) (`async/await` + toast error bila gagal). |
| [lib/utils/calendar-export.ts](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/lib/utils/calendar-export.ts) | `exportAcademicYearToExcel(...)` menjadi `async` mengembalikan `Promise<boolean>` memakai `write-excel-file/browser`. Konstanta `ACADEMIC_YEAR_EXCEL_HEADERS`, `sanitizeExcelCell`, dan `prepareAcademicYearExcelRows` dipertahankan. | [components/kalender/AcademicYearDownloadDialog.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/kalender/AcademicYearDownloadDialog.tsx), [components/kalender/PrintKalenderToolbar.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/kalender/PrintKalenderToolbar.tsx). |

- **5 File Test yang Diperbarui:**
  - `lib/utils/__tests__/pendaftar-export.test.ts`
  - `lib/utils/__tests__/calendar-export.test.ts`
  - `components/admin/__tests__/PendaftarTable.test.tsx` (atau lokasi test aktual `PendaftarTable.test.tsx` di repo)
  - `components/kalender/__tests__/AcademicYearDownloadDialog.test.tsx`
  - `components/kalender/__tests__/KalenderPrintView.test.tsx`

---

## 5. Arsitektur Reusable Bulk Import Engine (`lib/import/` & `components/admin/import/`)

### 5.1 Modul Inti `lib/import/`

1. **`lib/import/types.ts`** — Tipe & kontrak generik:
   - `ImportFieldDefinition`: `{ key, label, required, description, aliases: string[], exampleValues: [string, string], formatHint?: string }`.
   - `ImportRowStatus`: `'valid' | 'duplicate' | 'error'`.
   - `DuplicateStrategy`: `'skip' | 'update'`.
   - `DryRunRowResult<T>`: `{ rowNumber: number; status: ImportRowStatus; data: T; duplicateKey?: string; duplicateReason?: string; existingId?: string; errors: string[]; warnings: string[]; rawSnapshot: Record<string, string> }`.
   - `DryRunResponse<T, TMeta = Record<string, unknown>>`: `{ rows: DryRunRowResult<T>[]; summary: { total: number; valid: number; duplicate: number; error: number }; meta?: TMeta }`.
   - `BatchCommitRowFailure`: `{ rowNumber: number; identifier: string; reason: string; rawSnapshot?: Record<string, string> }`.
   - `BatchCommitChunkResult`: `{ inserted: number; updated: number; skipped: number; failedRows: BatchCommitRowFailure[] }`.
   - `ImportModuleConfig<TFieldKey extends string = string>`: `{ moduleId, title, templateFilename, sheetName, guideNotes: string[], fields: ImportFieldDefinition[], maxRows?: number, chunkSize?: number }`.

2. **`lib/import/header-detection.ts`** — Deteksi baris header & pemetaan alias:
   - `normalizeHeaderToken(value: string): string` — lowercase, hapus karakter BOM/tanda baca/spasi berlebih.
   - `detectHeaderRow(matrix, fields, maxScanRows = 15): { headerRowIndex: number; confidence: number; headers: string[] }` — memindai hingga 15 baris pertama untuk melewati baris kop/judul/kosong khas ekspor EMIS; memilih baris dengan skor kecocokan alias/label tertinggi (memprioritaskan kecocokan field wajib). Admin tetap dapat meng-override indeks baris header secara manual pada Langkah 2.
   - `autoMapHeaders(headers, fields): Record<string, number | null>` — pencocokan 3 tahap: **exact normalized label** → **exact normalized alias** → **token/substring aman** (panjang token >= 3). Aturan ketat: 1 indeks kolom sumber tidak boleh dipetakan otomatis ke lebih dari 1 field target (konflik diselesaikan berdasarkan skor kecocokan tertinggi).

3. **`lib/import/sanitizers.ts`** — Normalisasi & sanitasi nilai:
   - `sanitizeImportText(value, options?: { allowLeadingPlusMinus?: boolean; emptyPlaceholders?: boolean }): string` — konversi string, trim, collapse spasi berlebih, hapus karakter kontrol ASCII (`\x00-\x1F`, `\x7F`), dan **jangan menyimpan prefix `'` literal ke database**. Jika `emptyPlaceholders !== false` dan nilai setelah trim hanya berupa placeholder kosong umum Excel Indonesia (`"-"`, `"--"`, `"---"`), kembalikan `""` (sehingga menjadi `null` pada kolom opsional dan tidak pernah menimpa data eksisting di mode `update`). Karakter awalan formula berbahaya (`=`, `@`) pada teks bebas di-*strip* dari awal string (dan `+`/`-` pada teks non-telepon juga di-*strip* setelah pengecekan placeholder); *escaping* dengan prefix `'` **hanya** dilakukan saat ekspor lewat `sanitizeSpreadsheetFormulaForExport`.
   - `normalizeNumericId(value, options?: { expectedLength?: number; label?: string; allowAlphanumeric?: boolean }): { ok: true; value: string | null } | { ok: false; error: string }` — menghapus petik tunggal depan `'`, spasi, titik, dan strip; placeholder kosong (`"-"`, `"--"`) menjadi `null`. Jika nilai string/number terdeteksi notasi ilmiah (`/\d[eE][+-]?\d/` atau `Number` > `Number.MAX_SAFE_INTEGER`), kembalikan `{ ok: false, error: '... terpotong/notasi ilmiah dari Excel. Format kolom sebagai Text sebelum menyimpan.' }`. Bila `expectedLength` ditentukan dan nilai non-empty tidak berupa tepat `expectedLength` digit angka (mis. `nisn` 10 digit atau `nik` 16 digit yang kehilangan angka `0` di depan akibat format Number Excel), kembalikan `{ ok: false, error: '...' }` dengan petunjuk memformat kolom sebagai Text — **jangan** melakukan *blind zero-padding*. Untuk `nis_lokal`, gunakan `allowAlphanumeric: true` tanpa `expectedLength` (maks 40 karakter).
   - `normalizePhoneNumber(value): { ok: true; value: string | null } | { ok: false; error: string }` — placeholder kosong (`"-"`, `"--"`) menjadi `null`; bersihkan spasi, strip, titik, tanda kurung; terima awalan `+62`, `62`, atau `08`/`0`; tolak notasi ilmiah.
   - `normalizeDateToIso(value): { ok: true; value: string | null } | { ok: false; error: string }` — mendukung objek `Date` (pakai komponen kalender lokal/UTC konsisten agar tidak bergeser hari), serial date Excel (`20000` s.d. `60000` terhadap epoch `1899-12-30`), `YYYY-MM-DD`, `DD/MM/YYYY`, `DD-MM-YYYY`, `DD.MM.YYYY`, serta format teks bulan Indonesia (`12 Januari 2018`, `12 Jan 2018`, dsb.); memvalidasi tanggal kalender nyata (menolak `31/02/2018` atau bulan 13).
   - `normalizeGender(value): { ok: true; value: 'L' | 'P' | null } | { ok: false; error: string }` — `L`, `Laki-laki`, `Laki`, `Lk`, `Pria`, `Male`, `M` → `'L'`; `P`, `Perempuan`, `Pr`, `Wanita`, `Female`, `F` → `'P'`; kosong/`-`/`--` → `null`; lainnya → error.
   - `normalizeStatusSiswa(value): { ok: true; value: 'aktif' | 'lulus' | 'mutasi' | 'nonaktif' } | { ok: false; error: string }` — kosong/`-`/`--` → `'aktif'`; kamus sinonim *case-insensitive*:
     - `'aktif'`: `aktif`, `active`, `siswa aktif`, `masih aktif`, `terdaftar`, `belajar`
     - `'lulus'`: `lulus`, `alumni`, `tamat`, `graduated`
     - `'mutasi'`: `mutasi`, `pindah`, `mutasi keluar`, `pindah keluar`, `pindah sekolah`
     - `'nonaktif'`: `nonaktif`, `non aktif`, `non-aktif`, `tidak aktif`, `keluar`, `drop out`, `do`, `mengundurkan diri`, `meninggal`, `wafat`, `dikeluarkan`
     - Nilai non-empty yang tidak dikenali → `{ ok: false, error: 'Status siswa tidak dikenali: ...' }` agar siswa lulus/keluar tidak diam-diam diklasifikasikan sebagai `'aktif'`.
   - `sanitizeSpreadsheetFormulaForExport(value): string` — **khusus jalur ekspor** `.xlsx`/`.csv`; menambahkan prefix `'` pada teks berawalan `=`, `+`, `-`, `@`, `\t`, `\r` (atau spasi diikuti karakter tersebut).

4. **`lib/import/template.ts`** — Generator Template `.xlsx`:
   - `downloadImportTemplate(config): Promise<void>` — membangun file `.xlsx` 2 sheet via `write-excel-file/browser`:
     - Sheet 1: `Template Data` (header tebal, lebar kolom otomatis, 2 baris contoh ilustratif).
     - Sheet 2: `Panduan Pengisian` (tabel `Kolom | Wajib | Format & Alias yang Dikenali | Keterangan`, ditambah `guideNotes` termasuk peringatan **format kolom NISN, NIK, NIS Lokal, dan No. HP sebagai Text di Excel** agar angka panjang tidak berubah menjadi notasi ilmiah atau kehilangan angka nol di depan).

### 5.2 Komponen UI Generik `components/admin/import/`

Mengikuti standar [GEMINI.md](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/GEMINI.md) (mobile-first `h-10 text-sm sm:h-9 sm:text-xs`, horizontal pill tabs `shrink-0 whitespace-nowrap min-w-max px-4`, dark mode semantic tokens, tidak menaruh ikon pada baris data key-value):

```text
[1. Unggah & Template] ──▶ [2. Pemetaan Kolom] ──▶ [3. Pratinjau & Validasi] ──▶ [4. Proses & Ringkasan]
```

1. **`BulkImportWizard.tsx`** — Container utama 4 langkah dengan stepper responsif, manajemen state langkah, tombol navigasi Kembali/Lanjut, serta *render slots* opsional agar modul Fase 3A/3B dapat menyuntikkan UI spesifik:
   - `renderUploadContext?: () => ReactNode` (di Langkah 1, mis. pemilih Tahun Ajaran untuk Siswa EMIS).
   - `renderPreviewMeta?: (meta: TMeta, ctx: { onResolved: () => void }) => ReactNode` (di Langkah 3, mis. panel resolusi rombel belum terdaftar).
   - `onDryRun`: callback async mengirim baris terpetakan ke Server Action dry-run.
   - `onCommitChunk`: callback async mengirim chunk baris (default `50` baris/chunk) ke Server Action commit.
   - `onComplete`: callback setelah proses selesai (mis. `router.refresh()` & opsional kembali ke tab Data Siswa).
2. **`ImportUploadStep.tsx`** — Area drag-and-drop & tombol pilih file (`.xlsx`/`.csv`), validasi ukuran (5 MB) & ekstensi (pesan ramah khusus `.xls`), pemilih sheet jika workbook memiliki >1 sheet, dan tombol **"Unduh Template (.xlsx)"**.
3. **`ImportColumnMapperStep.tsx`** — Kontrol pemilihan nomor baris header (otomatis terdeteksi + bisa diubah manual 1–15), daftar dropdown pemetaan per field target (dengan penanda `Wajib` / `Opsional` dan status kecocokan otomatis), serta tabel pratinjau 5 baris mentah pertama sesuai header terpilih. Menahan tombol Lanjut bila ada field `required` yang belum dipetakan.
4. **`ImportPreviewStep.tsx`** — Kartu ringkasan metrik (**Total**, **Valid Baru**, **Duplikat**, **Error**), tab filter horizontal pill (`Semua`, `Valid`, `Duplikat`, `Error`), pemilih strategi duplikat (**Lewati / Skip** *(default)* vs **Perbarui / Update**), slot `renderPreviewMeta` (untuk resolusi rombel), dan tabel pratinjau terpaginasi (`50` baris/halaman) yang menampilkan nomor baris file, status badge, data utama, peringatan (`warning`), dan daftar pesan error.
5. **`ImportCommitStep.tsx`** — Progress bar real-time selama eksekusi chunked commit (`chunk X / Y`), ringkasan hasil akhir (**Masuk Baru**, **Diperbarui**, **Dilewati**, **Gagal**), daftar ringkas baris gagal (bila ada), tombol **"Unduh Laporan Baris Gagal (.csv)"**, dan tombol **"Selesai & Lihat Data"**.

---

## 6. Adapter & Server Actions Import Siswa EMIS

### 6.1 Adapter `lib/import/adapters/siswa-emis.ts`
Mendefinisikan `SISWA_EMIS_IMPORT_CONFIG` dengan **14 field** (1 wajib + 13 opsional) serta kamus alias header EMIS 4.0 Kemenag:

| Field Key | Wajib | Alias Header yang Dikenali (Case-Insensitive) |
| :--- | :---: | :--- |
| `nama_lengkap` | **Ya** | `nama lengkap`, `nama siswa`, `nama peserta didik`, `nama`, `full name`, `student name` |
| `nisn` | Tidak | `nisn`, `no nisn`, `nomor nisn` |
| `nik` | Tidak | `nik`, `nik siswa`, `no nik`, `nomor nik`, `nomor induk kependudukan`, `no ktp`, `no kk/nik` |
| `nis_lokal` | Tidak | `nis lokal`, `nis`, `no induk`, `nomor induk`, `no induk lokal`, `no induk siswa` |
| `jenis_kelamin` | Tidak | `jenis kelamin`, `jk`, `l/p`, `kelamin`, `gender`, `sex` |
| `tempat_lahir` | Tidak | `tempat lahir`, `tmp lahir`, `kota lahir`, `tpt lahir` |
| `tanggal_lahir` | Tidak | `tanggal lahir`, `tgl lahir`, `dob`, `date of birth`, `lahir` |
| `rombel` | Tidak | `rombel`, `nama rombel`, `kelas`, `nama kelas`, `tingkat/rombel`, `kelompok`, `kelompok belajar` |
| `nama_ayah` | Tidak | `nama ayah`, `nama ayah kandung`, `ayah`, `ayah kandung` |
| `nama_ibu` | Tidak | `nama ibu`, `nama ibu kandung`, `ibu`, `ibu kandung` |
| `nomor_telepon_ortu` | Tidak | `no hp`, `no hp ortu`, `nomor hp`, `no telepon`, `nomor telepon`, `telepon`, `no wa`, `whatsapp`, `hp orang tua`, `no telp` |
| `alamat` | Tidak | `alamat`, `alamat lengkap`, `alamat siswa`, `alamat rumah`, `domisili`, `alamat tempat tinggal` |
| `status_siswa` | Tidak | `status`, `status siswa`, `status aktif`, `keadaan siswa`, `keterangan status` *(default `'aktif'`; lihat kamus sinonim §5.1.3)* |
| `tahun_masuk` | Tidak | `tahun masuk`, `thn masuk`, `angkatan`, `tahun ajaran masuk` |

> *Catatan:* Validasi panjang ID numerik: jika terisi, `nisn` wajib tepat **10 digit** angka dan `nik` wajib tepat **16 digit** angka (notasi ilmiah maupun panjang kurang/lebih ditolak sebagai `error` baris; tidak dilakukan *blind zero-padding*), sedangkan `nis_lokal` bersifat alfanumerik bebas hingga 40 karakter.

### 6.2 Normalisasi & Pencocokan Rombel (`matchRombelByName`)
- Normalisasi string kunci rombel: trim, lowercase, hapus prefiks `"kelas"` / `"kls"`, lalu hapus spasi/tanda hubung/underscore/titik (`"Kelas 1A"`, `"1A"`, `"1-A"`, `"1 A"` → `"1a"`).
- Hanya mencocokkan terhadap rombel aktif (`is_active = true`) pada `tahunAjaran` terpilih.
- Jika tidak ditemukan kecocokan, nama rombel unik tersebut dikumpulkan ke `meta.unresolvedRombels[]` berisi:
  - `rawName`: nama asli dari Excel
  - `normalizedKey`: kunci ternormalisasi
  - `rowCount`: jumlah baris siswa yang merujuk rombel tersebut
  - `inferredTingkat`: ekstraksi digit awal `1..6` (mis. `"Kelas 3C"` → `3`, `"Tahfidz"` → `0`)
- Opsi resolusi per nama rombel di UI Langkah 3:
  1. **`map`**: petakan ke salah satu rombel aktif eksisting di `tahunAjaran` terpilih.
  2. **`create`**: buat rombel baru otomatis (admin dapat menyesuaikan nama & tingkat `0..6` sebelum commit).
  3. **`empty`**: biarkan `rombel_id = null` dan `kelompok = null`.

### 6.3 Strategi Deduplikasi 2 Tingkat
1. **Tingkat 1 — Duplikat Internal File (*In-File Duplicate*):**
   - `nisn` (unik nasional): baris kedua dst. dengan `nisn` sama ditandai status **`error`** (*"Duplikat NISN dengan baris #X di dalam file"*).
   - `nik` (non-unique di DB, dapat terpakai bersama oleh saudara kandung/data keluarga):
     - Jika `nik` sama **dan** `LOWER(BTRIM(nama_lengkap))` sama → status **`error`** (*"Duplikat NIK & nama dengan baris #X di dalam file"*).
     - Jika `nik` sama **tetapi** `nama_lengkap` berbeda → tetap **`valid`** disertai **`warning`** (*"NIK sama dengan baris #X — pastikan bukan kesalahan input atau data saudara kandung."*).
   - Fallback `(LOWER(BTRIM(nama_lengkap)), tanggal_lahir)` (saat `nisn` & `nik` kosong serta `tanggal_lahir` terisi): baris kedua dst. ditandai status **`error`** (*"Duplikat nama & tanggal lahir dengan baris #X di dalam file"*).
2. **Tingkat 2 — Duplikat Terhadap Database (*DB Duplicate*):**
   - **Prioritas 1 — `nisn`:** kecocokan tunggal pasti (dijamin unique index `idx_siswa_nisn_unique`) → status **`duplicate`** dengan `existingId`.
   - **Prioritas 2 — `nik` (hanya jika `nisn` tidak cocok/kosong):**
     - Jika `nik` cocok ke **tepat 1 baris DB** → status **`duplicate`** dengan `existingId`.
     - Jika `nik` cocok ke **>1 baris DB (ambigu)** → coba sempitkan dengan `LOWER(BTRIM(nama_lengkap))` (dan `tanggal_lahir` bila terisi); bila masih tetap cocok tepat 1 baris, tandai **`duplicate`** dengan `existingId` tersebut; bila tetap 0 atau >1 baris, jangan auto-update/timpa — tandai **`valid`** dengan **`warning`** (*"NIK ditemukan pada lebih dari satu siswa di database; diperiksa manual agar tidak salah menimpa data."*) sehingga mode `update` tidak pernah salah menimpa saudara kandung.
   - **Prioritas 3 — Fallback `LOWER(BTRIM(nama_lengkap))` + `tanggal_lahir`:** hanya dijalankan jika `tanggal_lahir` terisi (bila cocok tepat 1 baris → **`duplicate`**; bila >1 baris → **`warning`** ambigu). Jika `tanggal_lahir` kosong dan `LOWER(BTRIM(nama_lengkap))` sama dengan data di DB (tanpa kecocokan `nisn`/`nik`), baris tetap **`valid`** disertai **`warning`** (*"Ditemukan nama sama di database, tetapi tanggal lahir kosong sehingga tidak ditandai duplikat otomatis."*).

### 6.4 Server Actions (`app/admin/siswa/import-actions.ts`)
Konstanta otorisasi: `SISWA_IMPORT_ALLOWED_ROLES: UserRole[] = ['super_admin', 'admin', 'admin_tu']` (selaras dengan `KATEGORI_ALLOWED_ROLES` pada [lib/constants/kategori.ts](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/lib/constants/kategori.ts)).
Seluruh action wajib memanggil `requireAdminSession(SISWA_IMPORT_ALLOWED_ROLES)` **sebelum** `createAdminClient()` dan menangkap error untuk mengembalikan response terstruktur `{ success: boolean; ... }`.

1. **`dryRunImportSiswaAction({ tahunAjaran, rows })`**
   - Validasi input Zod (batas `rows.length <= 2000`, `tahunAjaran` valid `YYYY/YYYY`).
   - Jalankan normalisasi & validasi Zod per baris, deduplikasi Tingkat 1 (in-file) & Tingkat 2 (query DB batch berdasarkan daftar `nisn`, `nik`, serta nama+DOB yang relevan).
   - Cocokkan rombel aktif pada `tahunAjaran` terpilih dan kembalikan `meta.unresolvedRombels` + `meta.activeRombels`.
2. **`prepareImportRombelsAction({ tahunAjaran, rombelsToCreate })`**
   - Validasi setiap rombel dengan `rombelFormSchema` dari [lib/validations/rombel.ts](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/lib/validations/rombel.ts).
   - Bersifat *idempotent*: jika rombel dengan `(LOWER(BTRIM(nama)), BTRIM(tahun_ajaran))` sudah ada dan aktif, kembalikan record eksisting tanpa error duplikat; jika sudah ada namun `is_active = false`, kembalikan pesan error jelas agar admin mengaktifkan ulang atau memetakan ke rombel lain.
   - Catat `recordAuditLog` untuk rombel baru yang dibuat dan `revalidatePath('/admin/siswa')`.
3. **`commitImportSiswaBatchAction({ tahunAjaran, duplicateStrategy, importSessionId, chunkIndex, totalChunks, rows, rombelMapping? })`**
   - Batas keamanan server: **maksimal `100` baris per chunk** (client mengirim default `50` baris/chunk).
   - Re-validasi Zod & re-check duplikat di server (tidak percaya penuh pada hasil dry-run client agar tahan terhadap race condition atau manipulasi payload).
   - Mode **`skip`**: baris duplikat dihitung ke `skipped`.
   - Mode **`update`**: hanya memperbarui kolom yang **bernilai non-empty** dari file (tidak pernah mengosongkan kolom eksisting yang kosong di Excel, dan **tidak pernah menyentuh** `profile_orang_tua_id` maupun `pendaftar_asli_id`).
   - Isolasi error per baris (mis. pelanggaran unique `23505` pada `nisn` karena race condition) masuk ke `failedRows` tanpa menggagalkan sisa baris dalam chunk.
   - Catat `recordAuditLog` (`table_name: 'siswa'`, `action: 'CUSTOM'`, metadata: `importSessionId`, `chunkIndex`, `totalChunks`, `tahunAjaran`, `duplicateStrategy`, `inserted`, `updated`, `skipped`, `failedCount`).
   - Panggil `revalidatePath('/admin/siswa')` dan `revalidatePath('/admin')` saat `chunkIndex === totalChunks` (atau jika terdapat perubahan data).

---

## 7. Pembaruan UI & Actions `/admin/siswa`

### 7.1 Validasi Form Siswa (`lib/validations/siswa.ts`)
- Definisikan `STATUS_SISWA_VALUES = ['aktif', 'lulus', 'mutasi', 'nonaktif'] as const` dan `SISWA_IMPORT_ALLOWED_ROLES`.
- Definisikan `siswaFormSchema` (validasi `nama_lengkap` wajib, plus 11 kolom EMIS opsional, `tanggal_lahir`, dan `rombel_id` nullable; seluruh string opsional kosong dinormalisasi ke `null`; `nisn` wajib tepat 10 digit angka bila terisi, `nik` wajib tepat 16 digit angka bila terisi, `nis_lokal` alfanumerik maks 40 karakter).
- Definisikan `parseSiswaFormData(formData)` untuk digunakan oleh `createSiswaAction` dan `updateSiswaAction`.

### 7.2 Server Actions ([app/admin/siswa/actions.ts](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/app/admin/siswa/actions.ts))
- **`createSiswaAction(formData)`:** diperluas menerima seluruh field EMIS opsional melalui `siswaFormSchema` dengan tetap 100% *backward-compatible* bagi caller/test lama yang hanya mengirim `nama_lengkap`, `tanggal_lahir`, `rombel_id`. Petakan error DB `23505` ke pesan ramah *"NISN sudah terdaftar pada siswa lain."*.
- **`updateSiswaAction(siswaId, formData)`:** action baru dilindungi `requireAdminSession(SISWA_IMPORT_ALLOWED_ROLES)`, validasi `siswaId` + `siswaFormSchema`, sinkronkan `rombel_id` & `kelompok` (menggunakan helper `resolveActiveRombelForAssignment` eksisting jika `rombel_id` berubah), catat `recordAuditLog` (`table_name: 'siswa'`, `action: 'UPDATE'`), dan panggil `revalidateRombelRoutes()`.
- **`importSiswaFromPendaftarAction(formData)`:** diperluas agar saat mengimpor pendaftar diterima, field EMIS yang tersedia ikut disalin:
  - `nomor_induk` → `nik` jika tepat 16 digit numerik, atau `nis_lokal` bila non-16 digit.
  - `jenis_kelamin` → dinormalisasi ke `'L' | 'P' | null`.
  - `tempat_lahir` → `tempat_lahir`.
  - `nama_ayah_kandung` → `nama_ayah`.
  - `nama_ibu_kandung` → `nama_ibu`.
  - `nomor_telepon` → `nomor_telepon_ortu`.
  - `alamat_lengkap` → `alamat`.
  - `status_siswa: 'aktif'`.

### 7.3 Halaman Server ([app/admin/siswa/page.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/app/admin/siswa/page.tsx))
- Perluas query `.select(...)` tabel `siswa` untuk memuat 11 kolom EMIS baru (`nisn`, `nik`, `nis_lokal`, `jenis_kelamin`, `tempat_lahir`, `nama_ayah`, `nama_ibu`, `nomor_telepon_ortu`, `alamat`, `status_siswa`, `tahun_masuk`).

### 7.4 Komponen Client (`components/admin/siswa/`)
- **`SiswaFormDialog.tsx` (baru):** Dialog tunggal yang mendukung `mode: 'create' | 'edit'` untuk seluruh biodata inti & EMIS siswa (disusun rapi dalam 2 bagian: *Identitas Siswa* dan *Orang Tua & Alamat*, touch targets `h-10 text-sm sm:h-9 sm:text-xs`).
- **`SiswaEmisImportPanel.tsx` (baru):** Menghubungkan `BulkImportWizard` dengan pemilih **Tahun Ajaran** (default `getDefaultTahunAjaran(rombels)`), UI **Resolusi Rombel Belum Terdaftar** (`map` / `create` / `empty` per nama rombel), serta pemanggilan 3 Server Action import.
- **[KelolaSiswaClient.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/admin/siswa/KelolaSiswaClient.tsx):**
  - Gunakan controlled tab state agar tombol shortcut **"Import EMIS"** di header toolbar dapat langsung memindahkan pengguna ke tab ke-4 **"Import Excel / EMIS"** (tab trigger memakai `shrink-0 whitespace-nowrap min-w-max px-4`).
  - Ganti dialog tambah inline lama dengan `SiswaFormDialog` mode `'create'`.
- **[SiswaTable.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/admin/siswa/SiswaTable.tsx) & [SiswaMobileCard.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/admin/siswa/SiswaMobileCard.tsx):**
  - Tampilkan informasi **NISN**, kode **L/P**, dan badge **Status Siswa** (`Aktif` hijau, `Lulus` biru/indigo, `Mutasi` amber, `Nonaktif` slate).
  - Tambahkan filter **Status Siswa** (`Semua Status`, `Aktif`, `Lulus`, `Mutasi`, `Nonaktif`).
  - Perluas pencarian teks agar juga mencocokkan `nisn`, `nik`, `nis_lokal`, `nama_ayah`, dan `nama_ibu`.
  - Tambahkan tombol aksi **"Edit Biodata"** yang membuka `SiswaFormDialog` mode `'edit'`.

---

## 8. Pengujian, Keamanan & Definition of Done (DoD)

### 8.1 Cakupan Pengujian Wajib (Vitest)
- **Migrasi Spreadsheet & Ekspor Eksisting:**
  - `lib/import/__tests__/spreadsheet.test.ts` (validasi ukuran/ekstensi termasuk penolakan `.xls`, parser CSV `,`/`;`/quoted/BOM, sanitasi formula export).
  - Pembaruan 5 test ekspor eksisting (`pendaftar-export.test.ts`, `calendar-export.test.ts`, `PendaftarTable.test.tsx`, `AcademicYearDownloadDialog.test.tsx`, `KalenderPrintView.test.tsx`).
- **Engine Generik:**
  - `lib/import/__tests__/header-detection.test.ts` (baris kop di atas tabel, alias exact/fuzzy, pencegahan mapping ganda, override baris header).
  - `lib/import/__tests__/sanitizers.test.ts` (notasi ilmiah ditolak, tanggal Excel serial/ID/ISO/invalid calendar, gender, telepon, sanitasi teks).
  - `lib/import/__tests__/template.test.ts` (struktur 2 sheet template).
  - `components/admin/import/__tests__/BulkImportWizard.test.tsx` (alur 4 langkah, validasi required field mapping, strategi skip/update, progress chunk, ekspor gagal `.csv`).
- **Adapter & Server Actions Siswa EMIS:**
  - `lib/import/adapters/__tests__/siswa-emis.test.ts` (kamus alias EMIS, normalisasi rombel, inferensi tingkat, deduplikasi in-file).
  - `lib/validations/__tests__/siswa.test.ts` (validasi `siswaFormSchema` & `parseSiswaFormData`).
  - `app/admin/siswa/__tests__/import-actions.test.ts` (RBAC, dry-run dedup NISN/NIK/nama+DOB + warning tanpa DOB, `prepareImportRombelsAction` idempotent, commit chunk max 100 baris, update non-empty only & proteksi `profile_orang_tua_id`, audit log, isolasi `failedRows`).
  - Pembaruan `__tests__/security/admin-actions-guard.test.ts` (memastikan 3 import actions + `updateSiswaAction` menolak role di luar `SISWA_IMPORT_ALLOWED_ROLES` dan unauthenticated).
- **UI `/admin/siswa`:**
  - Pembaruan `SiswaTable.test.tsx`, `SiswaMobileCard.test.tsx`, serta test baru untuk `SiswaFormDialog` dan `SiswaEmisImportPanel`.

### 8.2 Verification Gate & DoD
1. Zero referensi `xlsx` tersisa di `package.json`, `app/`, `components/`, `lib/`.
2. `npx tsc --noEmit --incremental false` — exit `0` (0 error).
3. `npm run lint` — exit `0` (0 error).
4. `npm test` — seluruh test lulus 100%.
5. `npm run build` — build produksi Next.js 15 sukses tanpa error Turbopack/Webpack/Node polyfill.
6. Seluruh Server Action baru terlindungi `requireAdminSession(SISWA_IMPORT_ALLOWED_ROLES)` dan diuji pada security test suite.

---

## 9. Yang Diserahkan kepada Builder (What's Left to the Builder)

- Penataan detail *micro-spacing*, warna semantic badge status siswa, dan tata letak responsif di dalam komponen wizard serta `SiswaFormDialog` sesuai konvensi Shadcn/UI & `GEMINI.md`.
- Pemecahan urutan task implementasi (*bite-sized TDD tasks*) di dokumen rencana (`writing-plans`).
- Pembuatan helper internal non-ekspor untuk menghindari duplikasi kode di dalam `lib/import/`, `import-actions.ts`, dan komponen UI.
- Pemilihan nama exact mock module untuk `read-excel-file` & `write-excel-file` di suite test Vitest (memastikan kompatibel dengan sub-path import `write-excel-file/browser`).
