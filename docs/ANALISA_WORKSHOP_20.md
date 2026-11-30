# Analisa Teknis Catatan Workshop (Jumat, Tanggal 20)

> **Status Dokumen:** Dokumen Analisa & Roadmap Pra-Implementasi  
> **Tanggal Penyusunan:** 29 November 2026  
> **Target Pembaca:** Developer & AI Agents (sebagai *Single Source of Truth* sebelum menyusun `writing-plans` per fase)  
> **Cakupan:** 11 poin catatan hasil workshop hari Jumat tanggal 20 pada sistem **MIM PK Dimoro**  
> **Dokumen Terkait:** [GEMINI.md](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/GEMINI.md), [PRD_MIM_PK_DIMORO_MASTER.md](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/docs/PRD_MIM_PK_DIMORO_MASTER.md), [database_schema.md](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/docs/database_schema.md)

---

## Aturan Main Eksekusi untuk Developer & AI Agents

Dokumen ini **bukan** rencana implementasi kode baris-per-baris. Saat mengeksekusi salah satu fase di bawah ini, developer atau AI agent wajib mengikuti alur kerja proyek:

1. **Ambil satu fase atau satu modul terisolasi per siklus**, lalu jalankan skill `writing-plans` sebelum menyentuh kode produksi.
2. **Selesaikan prasyarat terbuka** yang tercatat pada tiap bagian (misalnya: konfirmasi kebijakan arsip berita atau sampel file Excel EMIS dari operator TU) sebelum implementasi dimulai.
3. **Patuhi standar teknis di `GEMINI.md`**:
   - **TDD First**: tulis atau perbarui unit/integration test di `__tests__/` atau `*.test.ts(x)` dengan Vitest sebelum implementasi.
   - **Strict TypeScript**: hindari `any`; definisikan `interface` atau `type` eksplisit beserta validasi `zod`.
   - **Server Components by default**: gunakan `'use client'` hanya untuk interaktivitas/hooks; gunakan `lib/supabase/server.ts` di Server Components/Actions dan `lib/supabase/client.ts` di Client Components.
   - **Keamanan & RLS**: seluruh Server Action admin wajib memanggil `requireAdminSession()` (`lib/auth/guard.ts`), dan setiap tabel baru wajib mengaktifkan RLS dengan helper `public.is_admin((SELECT auth.uid()))` (mengacu pada `supabase/migrations/20261103000000_security_audit_remediation.sql`).
   - **Admin & Mobile-First UI/UX**: tidak menaruh ikon pada baris key-value record sheet, gunakan Sticky Bottom Action Dock (`fixed bottom-0 lg:hidden`) pada layout 2 kolom, terapkan `shrink-0 whitespace-nowrap min-w-max px-4` pada horizontal pill tabs, dan `h-10 text-sm sm:h-8 sm:text-xs` untuk input form mobile.
4. **Verifikasi wajib sebelum klaim selesai**: jalankan `npm test`, `npm run lint`, dan `npm run build` (plus E2E Playwright jika relevan, khususnya untuk print media & upload/import).

---

## 1. Pemetaan 11 Poin Workshop & Peta Dependensi

### 1.1 Matriks Pemetaan Poin Catatan Workshop

| No | Catatan Workshop (Asli) | Klaster / Fase | Kondisi Aktual di Repo | Tipe Pekerjaan | Kompleksitas | Prioritas |
| :-: | :--- | :--- | :--- | :--- | :---: | :---: |
| 1 | **Tambahan Fitur Import data** | Fase 3 — Bulk Import Engine | Belum ada fitur import spreadsheet; baru ada ekspor Excel PPDB di `lib/utils/pendaftar-export.ts` | New Feature (Reusable Engine) | Tinggi | P2 |
| 2 | **Cetak formulir resmi** *(preview muncul 2 halaman kosong sebelum formulir)* | Fase 0 — Quick Bugfix | `components/admin/CetakFormulirButton.tsx` dirender di dalam `PendaftarInspectorSidebar` memakai `visibility: hidden` + `position: absolute`, menyebabkan halaman 1–2 kosong saat print preview | Bugfix | Rendah | **P0** |
| 3 | **Informasi rekening pembayaran siswa baru di portal PPDB (pada alur verifikasi pendaftar melalui WhatsApp)** | Fase 1 — Penguatan PPDB | `app/pendaftaran/page.tsx` hanya memuat `biaya_pendaftaran` & `catatan-spp`; `PendaftarWhatsAppModal.tsx` & `WhatsAppButton.tsx` belum menyertakan info rekening | Enhancement | Rendah–Sedang | **P1** |
| 4 | **Buat portal wali** | Fase Terpisah — Future Initiative | Rute `/portal/*` baru berupa prototipe dengan placeholder/dummy (*lorem ipsum*, data sisa jenjang TK, tagihan placeholder) | New Project (Ditunda) | Tinggi | **Future** |
| 5 | **Costum rombel** | Fase 2 — Master Data Dinamis | Tabel `public.rombel` sudah ada, tetapi `MasterRombelGrid.tsx` & `app/admin/siswa/actions.ts` mengunci 12 kelas seed (`Kelas 1A`–`6B`) tanpa CRUD tambah/rename/hapus | Enhancement | Sedang | P2 |
| 6 | **Import data siswa dari Emis** | Fase 3 — Bulk Import Engine | `app/admin/siswa` baru mendukung tambah manual & impor dari `pendaftar`; tabel `siswa` belum punya `nisn`, `nik`, `jenis_kelamin`, `alamat`, dll. | New Feature | Tinggi | P2 |
| 7 | **Kategori kegiatan dibuat sendiri agar admin bisa menginput sendiri sesuai jenis kegiatannya** | Fase 2 — Master Kategori Dinamis | 13 kategori kalender di-hardcode pada `lib/constants/calendar.ts` (`calendarCategoryConfigs`, `availableCategories`) | Enhancement | Sedang | P2 |
| 8 | **Fitur unduh agenda satu tahun kalender akademik** | Fase 1 — Kalender Akademik | `components/kalender/KalenderAkademik.tsx` & `lib/utils/calendar-export.ts` hanya mendukung ekspor `.ics`, belum ada unduhan agenda 1 tahun ajaran (PDF/cetak/Excel) | Enhancement | Sedang | **P1** |
| 9 | **Dibuat Arsip Berita** | Fase 1 — Pengelolaan Berita | `berita.status` baru memakai `draft` dan `terbit` di form admin; `app/berita/page.tsx` belum memiliki navigasi arsip periode (tahun/bulan) maupun pagination | Enhancement | Rendah–Sedang | **P1** |
| 10 | **Kategori Foto dapat dibuat mandiri** | Fase 2 — Master Kategori Dinamis | 5 kategori galeri di-hardcode di `components/admin/galeri/GaleriUploadForm.tsx` dan `app/admin/galeri/EditImageButton.tsx`; publik `app/galeri/page.tsx` sudah dinamis membaca DB | Enhancement | Sedang | P2 |
| 11 | **Beberapa fitur kategori yang ada pada setiap fitur itu dibuat dinamis (bisa menambahkan kategori sendiri)** | Fase 2 — Master Kategori Dinamis | Kategori masih hardcoded di Kalender, Galeri, Ruang Perspektif (`lib/validations/ruang-perspektif.ts`), sedangkan Berita & Prestasi belum memiliki kolom `kategori` | Architecture + Enhancement | Sedang–Tinggi | P2 |

### 1.2 Peta Ketergantungan & Urutan Eksekusi

```mermaid
flowchart LR
    F0["Fase 0: Fix Cetak Formulir Resmi"] --> F1A["Fase 1A: Info Rekening PPDB dan WA"]
    F1A --> F1B["Fase 1B: Unduh Agenda 1 Tahun Kalender"]
    F1B --> F1C["Fase 1C: Arsip Berita Admin dan Publik"]
    F1C --> F2A["Fase 2A: Custom Rombel CRUD"]
    F1C --> F2B["Fase 2B: Master Kategori Dinamis Lintas Modul"]
    F2A --> F3["Fase 3: Reusable Bulk Import Engine dan Import EMIS"]
    F2B --> F3
    F2A --> F4["Fase Terpisah Future: Portal Wali Murid"]
    F3 --> F4
```

**Alasan urutan fase:**
- **Fase 0** memperbaiki bug operasional paling mendesak pada proses PPDB yang sedang berjalan, berdiri sendiri tanpa perubahan skema database.
- **Fase 1** memberi dampak langsung bagi wali murid dan panitia PPDB/TU dengan risiko migrasi minimal.
- **Fase 2** membangun dua fondasi master data dinamis (`rombel` fleksibel dan `master_kategori` terpadu) yang menjadi prasyarat langsung bagi validasi & pemetaan data pada **Fase 3** (misalnya: import siswa EMIS harus memetakan kolom kelas ke rombel yang bisa dibuat dinamis, dan import kalender harus memvalidasi kategori dari `master_kategori`).
- **Portal Wali** diposisikan sebagai **fase/proyek terpisah** setelah data siswa (Fase 3) dan rombel (Fase 2) mapan serta hasil *discovery* bersama madrasah disepakati.

---

## 2. Fase 0 — Quick Bugfix: Cetak Formulir Resmi (2 Halaman Kosong di Print Preview)

**Cakupan:** Poin 2 (*"Cetak formulir resmi — pada saat preview untuk cetak formulir nya, itu terdapat 2 halaman kosong terlebih dahulu baru formulirnya"*).

### 2.1 Analisis Akar Masalah (Verified dari Kode)

Berdasarkan pembacaan `components/admin/CetakFormulirButton.tsx`, `components/admin/pendaftar-detail/DetailPendaftarClient.tsx`, dan `components/admin/pendaftar-detail/PendaftarInspectorSidebar.tsx`:

1. **Penempatan DOM di dalam layout 2 kolom:**  
   `CetakFormulirButton` dirender di dalam `PendaftarInspectorSidebar` (kolom kanan `lg:col-span-4`) yang bersebelahan dengan `PendaftarDossierCanvas` (kolom kiri `lg:col-span-8`) pada `DetailPendaftarClient.tsx`.
2. **Penggunaan `visibility: hidden` pada `body`:**  
   Aturan `@media print` di `CetakFormulirButton.tsx` (baris 114–143) menyembunyikan seluruh halaman dengan `body { visibility: hidden !important; }` lalu memunculkan `#print-formulir-mim` dengan `position: absolute !important; left: 0 !important; top: 0 !important;`.
3. **Mengapa muncul 2 halaman kosong di awal:**
   - Properti CSS `visibility: hidden` **tetap mempertahankan ukuran kotak dan tinggi aliran dokumen (*layout flow*)** dari seluruh elemen di halaman, termasuk `PendaftarDossierHeader` dan `PendaftarDossierCanvas` yang tingginya setara ~2 halaman A4.
   - Ukuran kertas A4 portrait pada 96 DPI (~794px) berada di bawah breakpoint `lg` (1024px) Tailwind CSS. Saat masuk mode cetak, grid `lg:grid-cols-12` kolaps menjadi 1 kolom vertikal sehingga `PendaftarInspectorSidebar` (tempat `.print-only-container` berada) terdorong ke bagian paling bawah setelah seluruh dossier.
   - Akibatnya, `position: absolute; top: 0` tidak selalu menempel ke halaman 1 karena ancestor di dalam layout admin atau tinggi `body` yang terlanjur memesan halaman 1–2 tetap dipaginasi oleh browser print engine sebagai halaman kosong, dan blok formulir baru mulai dicetak pada halaman ke-3.
   - Selain itu, penggunaan `<style jsx global>` di komponen client App Router rawan bermasalah jika style di-scope atau tertimpa utility class lain.

### 2.2 Opsi Solusi & Rekomendasi

| Opsi | Deskripsi Teknis | Kelebihan | Kekurangan / Trade-off | Rekomendasi |
| :--- | :--- | :--- | :--- | :---: |
| **Opsi A: Dedicated Print Route** | Buat rute khusus `/admin/pendaftar/detail/[id]/cetak` (Server Component yang mem-fetch data pendaftar + menampilkan blangko A4 bersih tanpa sidebar/navbar admin, plus auto/manual `window.print()` dan tombol kembali). `CetakFormulirButton` membuka rute ini (`<Link>` atau `window.open`). | Nol konflik CSS layout admin; halaman 1 dijamin mulai dari kop surat; mudah diuji secara deterministik lewat Playwright; hasil "Save as PDF" rapi & dapat dibagikan URL cetaknya ke admin terautentikasi. | Membuka tab/halaman baru saat klik cetak. | **Direkomendasikan** |
| **Opsi B: React `createPortal` ke `document.body`** | Render `#print-formulir-mim` via `createPortal(..., document.body)` dan tambahkan class `print:hidden` pada wrapper utama aplikasi (atau aturan `@media print` global di `app/globals.css` yang memakai `display: none` pada non-print root). | Tetap satu klik tanpa pindah halaman. | Harus memastikan tidak ada elemen wrapper lain di `app/layout.tsx` atau `app/admin/layout.tsx` yang tetap memiliki tinggi/margin saat print. | Alternatif baik |
| **Opsi C: Hidden Print `iframe`** | Suntikkan HTML formulir ke `iframe` tersembunyi lalu panggil `iframe.contentWindow.print()`. | Nol navigasi, nol gangguan layout parent. | Harus menyalin atau me-maintain stylesheet print terpisah di dalam string/dokumen `iframe`. | Tidak disarankan |

### 2.3 File Terdampak & Definition of Done (DoD)

- **File terdampak (Opsi A):**
  - `components/admin/CetakFormulirButton.tsx` (ubah menjadi trigger link/tombol ke halaman cetak, atau ekstrak komponen presentasional blangko `FormulirResmiPrintView.tsx` agar dapat di-unit test terpisah).
  - `app/admin/pendaftar/detail/[id]/cetak/page.tsx` (route baru Server Component terlindungi `requireAdminSession()` / auth guard).
  - `app/admin/layout.tsx` (pastikan sidebar/header admin memiliki `print:hidden` jika masih terbungkus layout admin, atau letakkan tanpa chrome sidebar).
- **DoD & Verifikasi:**
  - Print preview browser (`Ctrl+P` / Playwright `page.emulateMedia({ media: 'print' })`) langsung menampilkan **KOP SURAT MIM DIMORO** pada bagian atas **halaman 1**.
  - **0 halaman kosong** di awal maupun di akhir cetakan; jarak margin dan tanda tangan tidak terpotong janggal antar halaman (`break-inside: avoid` pada blok tanda tangan dan tabel bagian A/B/C/D).
  - Unit test untuk formatting data blangko + E2E test Playwright memverifikasi tinggi/posisi halaman pertama saat emulasi media `print`.

---

## 3. Fase 1 — Penguatan PPDB, Unduh Kalender 1 Tahun & Arsip Berita

Fase ini berisi 3 *enhancement* yang saling independen dan berprioritas tinggi (P1).

### 3.1 Informasi Rekening Pembayaran Siswa Baru (Portal PPDB & Verifikasi WhatsApp)

**Cakupan:** Poin 3 (*"Informasi rekening pembayaran siswa baru di portal PPDB (pada alur verifikasi pendaftar melalui whatsapp)"*).

#### Kondisi Eksisting
- **Portal PPDB Publik (`app/pendaftaran/page.tsx`):** Menampilkan tab Persyaratan (termasuk tabel `biaya_pendaftaran` & `catatan-spp`), tab Alur Pendaftaran (`getPPDBFlowContent()` dari `lib/services/public-content.ts`), dan tab Formulir Pendaftaran (`PendaftaranForm`). Belum ada informasi nomor rekening pembayaran sama sekali.
- **Alur Verifikasi WhatsApp Admin:**
  - `components/admin/PendaftarWhatsAppModal.tsx` memiliki 3 template: `observasi`, `berkas`, dan `kelulusan`. Template `kelulusan` saat ini berbunyi *"Rincian administrasi dapat diakses melalui portal wali murid"* tanpa nomor rekening, nominal, atau instruksi konfirmasi transfer.
  - `app/admin/pendaftar/detail/[id]/WhatsAppButton.tsx` hanya mengirim template konfirmasi penerimaan data awal tanpa opsi menyertakan rekening.
- **Pengelolaan Biaya Admin (`app/admin/akademik/edit-biaya/page.tsx`):** Sudah mengelola tabel `biaya_pendaftaran` sekaligus slug `catatan-spp` di tabel `konten_halaman`.

#### Opsi Penyimpanan Data & Rekomendasi

| Opsi | Skema Penyimpanan | Kelebihan | Trade-off | Rekomendasi |
| :--- | :--- | :--- | :--- | :---: |
| **Opsi A: Slug terstruktur di `konten_halaman`** | Tambah `slug = 'rekening-ppdb'` di `public.konten_halaman` menyimpan JSON tervalidasi Zod (`accounts[]`, `catatan_pembayaran`, `wa_konfirmasi_bendahara`). | Tanpa migrasi tabel baru; konsisten dengan pola `catatan-spp`, `persyaratan-pendaftaran`, `jadwal-pendaftaran`, dan `alur-pendaftaran` di `app/admin/konten/edit/[slug]/utils.ts`. | Tidak relasional jika nanti dibutuhkan referensi foreign key ke tabel transaksi/tagihan. | **Direkomendasikan untuk Fase 1** |
| **Opsi B: Tabel baru `rekening_pembayaran`** | Tabel relasional khusus rekening bank sekolah. | Siap dipakai lintas modul keuangan di masa depan. | Menambah migrasi tabel & RLS untuk data yang saat ini hanya berisi 1–3 rekening aktif. | Opsional (jika Portal Wali nanti butuh multi-rekening per jenis tagihan) |

**Struktur JSON Usulan (`slug = 'rekening-ppdb'`):**
```ts
export interface RekeningPpdbItem {
  id: string;
  nama_bank: string;       // mis. "BSI (Bank Syariah Indonesia)" / "BRI"
  kode_bank?: string;
  nomor_rekening: string;
  atas_nama: string;       // mis. "MIM PK Dimoro"
  keterangan?: string;     // mis. "Pembayaran Daftar Ulang & Infaq PPDB"
  is_active: boolean;
}

export interface RekeningPpdbContent {
  accounts: RekeningPpdbItem[];
  catatan_pembayaran: string;
  wa_konfirmasi?: string;
}
```

#### Rencana Perubahan UI & Alur
1. **Admin (`app/admin/akademik/edit-biaya/` & `components/admin/akademik/`):**  
   Tambahkan bagian/tab **Rekening Pembayaran PPDB** agar admin/TU dapat menambah, mengedit, dan mengaktifkan/menonaktifkan rekening transfer tanpa menyentuh kode.
2. **Portal PPDB Publik (`app/pendaftaran/page.tsx`):**  
   Tampilkan kartu **Informasi Rekening Pembayaran Resmi** di bawah tabel `Biaya Pendaftaran` (tab Persyaratan) dan ringkasan di tab `Alur Pendaftaran`, dilengkapi tombol **"Salin No. Rekening"** satu klik. Jika belum ada rekening aktif yang diisi admin, tampilkan instruksi menghubungi admin/bendahara tanpa menampilkan data palsu.
3. **Alur Verifikasi WhatsApp (`components/admin/PendaftarWhatsAppModal.tsx` & `app/admin/pendaftar/detail/[id]/DetailPendaftarClient.tsx`):**
   - Ambil data `rekening-ppdb` dari server dan teruskan sebagai prop ke `PendaftarWhatsAppModal`.
   - Tambahkan template ke-4: `"verifikasi_pembayaran"` (Konfirmasi Verifikasi & Info Rekening Pembayaran Daftar Ulang) serta checkbox opsional **"Sertakan informasi rekening pembayaran"** pada template `kelulusan`.
   - Otomatis menyisipkan daftar rekening aktif, estimasi total biaya sesuai jenis kelamin pendaftar (`totalPutra` / `totalPutri` jika diinginkan), serta instruksi kirim bukti transfer.

#### File Terdampak & DoD
- `app/admin/konten/edit/[slug]/utils.ts` (tambah `parseRekeningPpdb` & skema Zod).
- `app/admin/akademik/edit-biaya/page.tsx`, `EditBiayaClient.tsx`, serta action simpan rekening.
- `app/pendaftaran/page.tsx` (komponen tampilan rekening + copy button).
- `app/admin/pendaftar/detail/[id]/page.tsx`, `DetailPendaftarClient.tsx`, `components/admin/PendaftarWhatsAppModal.tsx`.
- **DoD:** Admin dapat mengubah rekening dari dashboard; halaman `/pendaftaran` menampilkan rekening aktif terbaru dengan tombol salin; pesan WhatsApp verifikasi/kelulusan otomatis memuat nomor rekening yang benar tanpa hardcode.

---

### 3.2 Fitur Unduh Agenda Satu Tahun Kalender Akademik

**Cakupan:** Poin 8 (*"Fitur unduh agenda satu tahun kalender akademik"*).

#### Kondisi Eksisting
- Halaman publik `app/kalender-akademik/page.tsx` mengambil seluruh event dari `kalender_akademik` dan merender `components/kalender/KalenderAkademik.tsx`.
- `components/kalender/CalendarHeaderBar.tsx` dan `lib/utils/calendar-export.ts` hanya memiliki fungsi `downloadICalFile()` untuk menghasilkan file `.ics` (sinkronisasi kalender HP/Google Calendar).
- Belum ada cara untuk mengunduh **dokumen agenda satu tahun ajaran penuh** yang mudah dibaca, dicetak, atau ditempel orang tua/guru (format PDF/cetak atau Excel).

#### Analisis Kebutuhan & Opsi Implementasi
Dalam konteks madrasah di Indonesia, "satu tahun kalender akademik" bermakna **Tahun Ajaran (Juli tahun $N$ s.d. Juni tahun $N+1$)**, bukan hanya Januari–Desember.

| Opsi Format Unduhan | Mekanisme Teknis | Kelebihan | Trade-off | Rekomendasi |
| :--- | :--- | :--- | :--- | :---: |
| **1. Cetak / Simpan PDF 1 Tahun Ajaran** | Dedicated print route `/kalender-akademik/cetak?tahunAjaran=2026-2027` (atau generate PDF via browser `window.print()`). Menampilkan kop madrasah, legenda warna kategori, serta tabel agenda terkelompok per bulan (Juli–Juni) untuk 1 tahun ajaran. | Zero dependency baru; tipografi & layout tabel 12 bulan paling rapi; mendukung *Save as PDF* di desktop maupun mobile. | Di browser HP beberapa pengguna perlu memilih "Simpan sebagai PDF" pada dialog cetak. | **Direkomendasikan (Utama)** |
| **2. Direct Download `.xlsx` (Excel)** | Memanfaatkan library `xlsx` yang sudah terpasang di `package.json` untuk mengekspor rekap tabel agenda 1 tahun ajaran. | Langsung terunduh jadi 1 file tanpa dialog print; mudah diedit ulang oleh guru/TU. | Kurang ramah baca untuk wali murid di HP dibanding PDF. | **Direkomendasikan (Pendamping)** |
| **3. Direct Download `.pdf` Client-Side** | Menambah dependency `jspdf` + `jspdf-autotable`. | Satu klik langsung turun file `.pdf`. | Menambah bundle size & kompleksitas styling tabel/kop surat secara programatik. | Opsional bila cetak PDF browser dirasa kurang praktis oleh wali |
| **4. `.ics` 1 Tahun Ajaran** | Memfilter `events` ke rentang 1 tahun ajaran terpilih lalu memanggil `downloadICalFile()`. | Sudah ada di `lib/utils/calendar-export.ts`. | Hanya berguna untuk import ke aplikasi kalender digital. | Pertahankan sebagai opsi |

#### Rencana Teknis
1. **Helper Tahun Ajaran (`lib/utils/calendar-query.ts` & `lib/utils/calendar-export.ts`):**
   - Tambah fungsi `getAcademicYearRange(academicYear: string)` (mis. `'2026/2027'` $\rightarrow$ `2026-07-01` s.d. `2027-06-30`) dan `getAvailableAcademicYears(events)` untuk mendeteksi tahun ajaran yang tersedia dari data.
   - Tambah fungsi `filterEventsByAcademicYear(events, academicYear)` yang menangani event multi-hari (`tanggal` s.d. `tanggal_berakhir`).
2. **UI Publik (`components/kalender/CalendarHeaderBar.tsx` & `KalenderAkademik.tsx`):**
   - Ganti/perluas tombol tunggal `.ics` menjadi tombol/dropdown **"Unduh Agenda 1 Tahun"** dengan pilihan:
     - *Unduh / Cetak PDF 1 Tahun Ajaran* (`/kalender-akademik/cetak?tahun=...`)
     - *Unduh Excel (.xlsx)*
     - *Sinkron ke Kalender HP (.ics)*
   - Tambahkan dropdown pemilih Tahun Ajaran agar pengguna bisa mengunduh agenda tahun ajaran aktif maupun tahun ajaran berikutnya yang sudah diinput admin.
3. **Admin (`app/admin/kalender/page.tsx`):** Beri akses tombol unduh yang sama agar admin TU bisa mengecek hasil rekap 1 tahun sebelum dibagikan.

#### File Terdampak & DoD
- `lib/utils/calendar-query.ts`, `lib/utils/calendar-export.ts` (plus unit test di `lib/utils/__tests__/calendar-export.test.ts`).
- `components/kalender/CalendarHeaderBar.tsx`, `components/kalender/KalenderAkademik.tsx`.
- `app/kalender-akademik/cetak/page.tsx` (halaman rekap cetak 1 tahun ajaran).
- **DoD:** Pengguna dapat memilih Tahun Ajaran, mengunduh/mencetak agenda lengkap Juli–Juni dalam format siap cetak (PDF) maupun `.xlsx`/`.ics`, dan seluruh event rentang multi-tanggal tampil akurat tanpa terpotong di pergantian bulan.

---

### 3.3 Arsip Berita (Admin & Publik)

**Cakupan:** Poin 9 (*"Dibuat Arsip Berita"*).

#### Kondisi Eksisting
- **Skema Database (`supabase/migrations/20260430043426_init_schema.sql`):** Tabel `public.berita` memiliki kolom `status TEXT DEFAULT 'draft'` (tanpa CHECK constraint) dan `tanggal_terbit DATE`.
- **Admin (`app/admin/berita/tambah/page.tsx`, `app/admin/berita/edit/EditForm.tsx`, `components/admin/berita/BeritaTable.tsx`):**
  - Form validasi membatasi `z.enum(["draft", "terbit"])`.
  - `BeritaTable.tsx` hanya memiliki tab filter `ALL`, `terbit`, `draft`. Belum ada status `arsip` maupun tombol aksi arsip/pulihkan.
- **Publik (`app/berita/page.tsx`):**
  - Hanya melakukan query `.eq("status", "terbit").order("tanggal_terbit", { ascending: false })` tanpa `limit`/pagination, sehingga semua berita lama terus dimuat sekaligus.
  - Hanya menyediakan pencarian judul (`?q=`); belum ada filter tahun/bulan arsip atau halaman/panel Arsip Berita.
- **Pembanding di Repo:** Modul `opini_perspektif` (`supabase/migrations/20261019000000_create_opini_perspektif.sql`) sudah menggunakan 4 status (`'menunggu_kurasi' | 'terbit' | 'ditolak' | 'arsip'`).

#### Desain Target (2 Dimensi yang Saling Melengkapi)

1. **Dimensi Pengelolaan Admin (Status `arsip`):**
   - Perluas status berita menjadi `'draft' | 'terbit' | 'arsip'` pada form Tambah/Edit Berita, `BeritaTable.tsx`, dan `BeritaMobileCard.tsx`.
   - Tambahkan tab filter `Arsip` di `BeritaTable.tsx` (pastikan tab bar menggunakan `shrink-0 whitespace-nowrap min-w-max px-4`) serta tombol cepat **Arsipkan** / **Terbitkan Kembali**.
   - **Keputusan Terbuka untuk Konfirmasi Sebelum Fase 1:** Apakah berita dengan `status = 'arsip'` diperlakukan sebagai:
     - *(Opsi 1 — Direkomendasikan)* **Tetap tampil di halaman Arsip Publik (`/berita?arsip=...` atau sub-bagian Arsip Tahun/Bulan)** tetapi tidak lagi masuk berita terbaru di Beranda (`/`), **ATAU**
     - *(Opsi 2)* **Disembunyikan total dari publik** (seperti soft-unpublish pada `opini_perspektif`), sementara arsip publik dibangun murni dari pengelompokan tahun/bulan berita `terbit`.
2. **Dimensi Navigasi Publik (`app/berita/page.tsx`):**
   - Tambahkan filter arsip berdasarkan **Tahun & Bulan** (`?tahun=2026&bulan=11`) dan sidebar/drawer atau pill bar **Arsip Periode** yang menghitung jumlah berita per tahun/bulan.
   - Tambahkan **Pagination** (mis. 9–12 berita per halaman via `?page=`) agar performa halaman `/berita` tetap cepat seiring bertambahnya ratusan berita.
   - Sinkronkan dengan **Kategori Berita** saat Fase 2 diaktifkan (`?kategori=...`).

#### File Terdampak & DoD
- `app/admin/berita/tambah/page.tsx`, `app/admin/berita/edit/EditForm.tsx`, `app/admin/berita/actions.ts`.
- `components/admin/berita/BeritaTable.tsx`, `components/admin/berita/BeritaMobileCard.tsx`.
- `app/berita/page.tsx` (serta query helper statistik arsip per tahun/bulan + pagination).
- **DoD:** Admin dapat mengarsipkan dan memulihkan berita; halaman `/berita` mendukung filter arsip berdasarkan tahun/bulan dan pagination tanpa error, serta kebijakan visibilitas berita berstatus `arsip` terdokumentasi jelas di query & RLS.

---

## 4. Fase 2 — Fondasi Master Data Dinamis (Custom Rombel & Master Kategori)

Fase ini mengubah struktur data statis yang selama ini terkunci di kode menjadi master data dinamis di database.

### 4.1 Custom Rombel

**Cakupan:** Poin 5 (*"Costum rombel"*).

#### Kondisi Eksisting & Celah
- Tabel `public.rombel` (`supabase/migrations/20260825000000_create_master_rombel_and_parent_relations.sql`) memiliki kolom:
  - `id UUID PK`, `nama TEXT NOT NULL UNIQUE`, `tingkat INTEGER NOT NULL CHECK (tingkat BETWEEN 1 AND 6)`, `tahun_ajaran TEXT NOT NULL DEFAULT '2026/2027'`, `wali_kelas_nama TEXT`, `wali_kelas_id UUID`, `kapasitas INTEGER DEFAULT 28`.
- **Masalah saat ini:**
  1. `components/admin/siswa/MasterRombelGrid.tsx` dan `app/admin/siswa/actions.ts` hanya menyediakan `updateRombelWaliKelasAction` (hanya mengubah `wali_kelas_nama`, `tahun_ajaran`, `kapasitas`) untuk 12 kelas seed statis (`Kelas 1A` s.d. `6B`). Admin tidak bisa menambah rombel baru (mis. `Kelas 1C`, `Kelas 1 Abu Bakar`, `Program Tahfidz`), mengubah nama rombel, atau menghapus/mengarsipkan rombel.
  2. Constraint `nama TEXT NOT NULL UNIQUE` di tabel `rombel` menghalangi adanya `Kelas 1A` untuk tahun ajaran `2026/2027` dan `Kelas 1A` untuk tahun ajaran `2027/2028` secara bersamaan.
  3. Tabel `siswa` menyimpan kolom legacy `kelompok TEXT` di samping `rombel_id UUID`. Jika `rombel.nama` diubah, `siswa.kelompok` bisa menjadi tidak sinkron.

#### Rancangan Skema & Perubahan Teknis
1. **Migrasi Database (`rombel`):**
   - Hapus constraint `UNIQUE (nama)` dan ganti menjadi `UNIQUE (nama, tahun_ajaran)`.
   - Tambah kolom:
     - `is_active BOOLEAN NOT NULL DEFAULT true` (untuk mengarsipkan rombel tahun ajaran lalu tanpa menghapus riwayat siswa).
     - `urutan INTEGER NOT NULL DEFAULT 0` (agar urutan tampil rombel custom bisa diatur rapi).
   - Evaluasi constraint `tingkat`: pertahankan `BETWEEN 1 AND 6` untuk jenjang MI, atau tambahkan opsional `tingkat INTEGER CHECK (tingkat BETWEEN 0 AND 6)` jika sekolah memerlukan rombel khusus lintas tingkat (mis. `0` = Khusus/Tahfidz).
   - Perbarui RLS policy pada `public.rombel` menggunakan `public.is_admin((SELECT auth.uid()))` agar konsisten dengan standar keamanan terbaru di `20261103000000_security_audit_remediation.sql`.
2. **Server Actions (`app/admin/siswa/actions.ts`):**
   - `createRombelAction(formData)`: validasi Zod (`nama`, `tingkat`, `tahun_ajaran`, `wali_kelas_nama`, `kapasitas`, `urutan`), cek duplikasi `(nama, tahun_ajaran)` dengan pesan error yang ramah.
   - `updateRombelAction(rombelId, formData)`: izinkan edit `nama`, `tingkat`, `tahun_ajaran`, `wali_kelas_nama`, `kapasitas`, `is_active`, **dan sinkronkan otomatis `siswa.kelompok = nama` pada semua baris `siswa` dengan `rombel_id = rombelId`**.
   - `toggleArchiveRombelAction(rombelId, isActive)`: arsip/aktifkan kembali rombel.
   - `deleteRombelAction(rombelId)`: lakukan guard; **tolak penghapusan permanen** jika masih ada siswa dengan `rombel_id = rombelId` (arahkan admin untuk memindahkan siswa atau mengarsipkan rombel).
3. **UI Admin (`components/admin/siswa/MasterRombelGrid.tsx` & `KelolaSiswaClient.tsx`):**
   - Tambah tombol **"+ Tambah Rombel"** dan filter **Tahun Ajaran** + toggle tampilkan rombel arsip.
   - Ubah dialog edit rombel agar mendukung edit nama & tingkat kelas, arsip, serta hapus (jika kosong).
   - Pada dropdown penetapan rombel di form Tambah Siswa, Import Pendaftar, dan Import EMIS (Fase 3), hanya tampilkan rombel dengan `is_active = true`.

#### DoD
- Admin dapat membuat rombel dengan penamaan bebas per tahun ajaran, mengubah nama/kapasitas/wali kelas dengan sinkronisasi otomatis ke `siswa.kelompok`, mengarsipkan rombel lama, dan terproteksi dari penghapusan rombel yang masih memiliki siswa.

---

### 4.2 Master Kategori Dinamis Lintas Modul

**Cakupan:**
- Poin 7 (*"Kategori kegiatan dibuat sendiri agar admin bisa menginput sendiri sesuai jenis kegiatannya"*)
- Poin 10 (*"Kategori Foto dapat dibuat mandiri"*)
- Poin 11 (*"beberapa fitur kategori yang ada pada setiap fitur itu dibuat dinamis (bisa menambahkan katergori sendiri)"*)

#### Audit Kondisi Kategori di Seluruh Modul Saat Ini

| Modul | Tabel & Kolom DB | Kondisi Saat Ini | Lokasi Hardcode | Perubahan yang Dibutuhkan |
| :--- | :--- | :--- | :--- | :--- |
| **Kalender Akademik** | `kalender_akademik.kategori` (`TEXT`), `warna` (`TEXT`) | 13 kategori hardcoded + palet warna Tailwind WCAG AA | `lib/constants/calendar.ts`, `app/admin/kalender/tambah/TambahKegiatanForm.tsx`, `EditKegiatanForm.tsx` | Ambil daftar kategori + warna dari DB; pertahankan fallback styling WCAG AA untuk kategori lama/baru |
| **Galeri Foto** | `galeri.kategori` (`TEXT`) | 5 kategori hardcoded (`Kegiatan Belajar`, `Bermain`, `Seni & Kreativitas`, `Ibadah`, `Acara Khusus`) — terdapat sisa label TK `"Bermain"` | `components/admin/galeri/GaleriUploadForm.tsx`, `app/admin/galeri/EditImageButton.tsx` (publik `app/galeri/page.tsx` sudah dinamis dari DB) | Ganti pilihan statis dengan master kategori modul `'galeri'` + input tambah mandiri |
| **Berita** | `berita` (**belum ada kolom `kategori`**) | Tidak memiliki kategori sama sekali | `app/admin/berita/tambah/page.tsx`, `EditForm.tsx`, `BeritaTable.tsx`, `app/berita/page.tsx` | Tambah kolom `kategori TEXT` pada `public.berita` + filter kategori di admin & publik |
| **Ruang Perspektif** | `opini_perspektif.kategori` (`TEXT`) | 5 kategori hardcoded dalam `z.enum(...)` | `lib/types/ruang-perspektif.ts`, `lib/validations/ruang-perspektif.ts` | Ubah validasi dari `z.enum` statis menjadi validasi dinamis terhadap kategori aktif modul `'ruang_perspektif'` (untuk form publik pakai pilihan dari DB agar tidak bebas spam teks acak) |
| **Prestasi** | `prestasi` (punya `tingkat TEXT`, **belum ada `kategori`**) | `tingkat` hardcoded di `lib/constants/prestasi.ts` (`Internasional` s.d. `Internal`) | `lib/constants/prestasi.ts`, `app/admin/akademik/prestasi/tambah/TambahPrestasiForm.tsx` | Tambah kolom `kategori TEXT` (mis. `Akademik`, `Tahfidz`, `Olahraga`, `Seni`) yang dikelola dinamis; `tingkat` disarankan tetap standar berjenjang |

#### Opsi Arsitektur & Rekomendasi

| Opsi | Desain Skema | Kelebihan | Trade-off | Rekomendasi |
| :--- | :--- | :--- | :--- | :---: |
| **Opsi A: Single Unified Table `public.master_kategori`** | Satu tabel master dengan diskriminator `modul` (`'kalender' \| 'galeri' \| 'berita' \| 'prestasi' \| 'ruang_perspektif'`) + satu komponen UI reusable `DynamicCategoryCombobox`. | Tidak menduplikasi 5 tabel & 5 CRUD action; konsisten di seluruh dashboard; mudah menambah modul baru; mendukung warna & status aktif. | Rename kategori di `master_kategori` harus melakukan `UPDATE` ke kolom `kategori` pada tabel target (atau menggunakan relasi). | **Direkomendasikan** |
| **Opsi B: Relasi `kategori_id` (FK) di tiap tabel** | Membuat tabel kategori dan mengganti kolom `kategori TEXT` menjadi `kategori_id UUID`. | Normalisasi ketat (rename otomatis tanpa update tabel anak). | Berisiko mematahkan query publik/komponen lama, test eksisting, dan import Excel/CSV jika belum ter-migrasi penuh. | Tidak direkomendasikan untuk tahap ini |
| **Opsi C: Tabel terpisah per modul** | `kategori_kalender`, `kategori_galeri`, `kategori_berita`, dst. | Terisolasi per modul. | Duplikasi migrasi, RLS, Server Actions, dan UI admin hingga 5 kali. | Tidak direkomendasikan |

#### Rancangan Detail `public.master_kategori` (Opsi A)

```sql
CREATE TABLE public.master_kategori (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  modul TEXT NOT NULL CHECK (modul IN ('kalender', 'galeri', 'berita', 'prestasi', 'ruang_perspektif')),
  nama TEXT NOT NULL,
  slug TEXT NOT NULL,
  warna TEXT DEFAULT '#3b82f6',
  color_token TEXT DEFAULT 'slate', -- token preset WCAG AA (rose, amber, blue, emerald, purple, cyan, slate, dll.)
  urutan INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  UNIQUE (modul, slug),
  UNIQUE (modul, nama)
);
```

- **RLS Policy:**
  - `SELECT`: publik (`USING (true)`), agar halaman publik `/kalender-akademik`, `/galeri`, `/berita`, `/ruang-perspektif` bisa memuat daftar kategori dan warnanya.
  - `INSERT`, `UPDATE`, `DELETE`: hanya admin terautentikasi (`public.is_admin((SELECT auth.uid()))`).
- **Migrasi Seed & Backward Compatibility:**
  - Saat migrasi dijalankan, otomatis lakukan `INSERT ... ON CONFLICT DO NOTHING` untuk memindahkan seluruh kategori hardcoded dari `calendarCategoryConfigs`, `KATEGORI_PILIHAN` galeri, `KATEGORI_OPINI_LIST`, serta `SELECT DISTINCT kategori` yang sudah terlanjur ada di tabel produksi (`kalender_akademik`, `galeri`, `opini_perspektif`).
  - Untuk tabel `berita` dan `prestasi`, tambahkan `ALTER TABLE ... ADD COLUMN IF NOT EXISTS kategori TEXT;` dan seed kategori awal yang relevan (mis. Berita: `Pengumuman`, `Kegiatan Madrasah`, `Prestasi`, `PPDB`, `Artikel Islami`; Prestasi: `Akademik`, `Keagamaan & Tahfidz`, `Olahraga`, `Seni & Budaya`).
- **Pola UX & Komponen Reusable:**
  - Buat Server Actions terpusat (mis. `app/admin/actions/kategori.ts` atau `lib/services/kategori.ts`) untuk `listCategoriesByModul`, `createCategoryAction`, `updateCategoryAction` (termasuk opsi sinkronisasi rename ke tabel modul terkait), dan `toggleCategoryActiveAction`.
  - Buat komponen UI `components/admin/shared/DynamicCategoryCombobox.tsx`:
    - Menampilkan daftar kategori aktif milik `modul` tertentu dalam dropdown/combobox pencarian.
    - Tombol **"+ Tambah Kategori Baru"** langsung secara *inline* di dalam form (admin tidak perlu keluar dari halaman Tambah Foto/Kegiatan/Berita), termasuk pemilih *preset* warna WCAG AA jika `modul === 'kalender'`.
    - Menyertakan modal/drawer **"Kelola Kategori"** untuk mengedit nama, warna, urutan, atau menonaktifkan (`is_active = false`) kategori yang tidak lagi dipakai (soft-disable agar data historis di kalender/galeri tetap utuh).
- **Penanganan Styling Warna Dinamis (`lib/constants/calendar.ts`):**
  - Pertahankan `calendarCategoryConfigs` sebagai preset token warna yang dijamin lolos kontras WCAG AA (light & dark mode).
  - Saat admin membuat kategori kalender baru, admin memilih salah satu **preset tema warna** (`color_token`: Rose, Amber, Emerald, Blue, Indigo, Purple, Pink, Cyan, Teal, Slate) sehingga `getCategoryConfig()` dan `getCategoryBadgeClasses()` tetap aman di light & dark mode tanpa CSS dinamis yang rawan gagal purging Tailwind.

#### Pitfall yang Harus Dihindari
- **Kasus rename kategori:** Jika admin mengubah nama kategori `"Acara Khusus"` menjadi `"Event Madrasah"`, pastikan Server Action meng-update baris terkait di tabel modul (`UPDATE galeri SET kategori = $baru WHERE kategori = $lama`) dalam satu alur agar foto lama tidak menjadi kategori yatim (*orphan*).
- **Form Publik `Ruang Perspektif` (`/ruang-perspektif/kirim`):** Publik **tidak boleh** bebas membuat kategori baru di `master_kategori` (hanya memilih dari daftar kategori aktif yang diset admin). Hanya admin yang bisa menambah kategori baru.

---

## 5. Fase 3 — Reusable Bulk Import Engine & Import Data Siswa dari EMIS

**Cakupan:**
- Poin 1 (*"Tambahan Fitur Import data — untuk fitur yang perlu input tambah data manual yang sekiranya perlu diadakan fitur import data dikarenakan banyaknya data, untuk memudahkan admin"*)
- Poin 6 (*"Import data siswa dari Emis"*)

### 5.1 Audit Modul Admin: Modul Mana yang Membutuhkan Import Massal?

| Modul Admin | Tabel Target | Volume Data Tipikal | Prioritas Import | Alasan & Catatan |
| :--- | :--- | :---: | :---: | :--- |
| **Data Siswa (EMIS / Excel)** | `public.siswa` (+ relasi `rombel`) | Ratusan siswa (12+ rombel) | **P1 (Wajib)** | Input manual satu-per-satu sangat berat saat tahun ajaran baru atau migrasi data EMIS 4.0 |
| **Kalender Akademik** | `public.kalender_akademik` | 30–80 agenda per tahun ajaran | **P2 (Tinggi)** | Awal tahun ajaran TU biasa sudah memiliki jadwal tahunan di Excel/Word; sangat membantu pengisian agenda 1 tahun |
| **Pendaftar PPDB (Offline)** | `public.pendaftar` | Puluhan–ratusan berkas fisik | **P2 (Sedang–Tinggi)** | Panitia sering merekap pendaftar jalur offline di Excel; sudah ada referensi skema kolom `EMIS_DAPODIK_HEADERS` di `lib/utils/pendaftar-export.ts` |
| **Prestasi Siswa** | `public.prestasi` | Puluhan record historis | **P3 (Opsional)** | Bermanfaat untuk migrasi arsip prestasi tahun-tahun sebelumnya (tanpa foto wajib) |
| **Biaya Pendaftaran** | `public.biaya_pendaftaran` | 5–15 komponen biaya | **P4 (Rendah)** | Komponen biaya sedikit dan jarang berubah massal; edit inline di `edit-biaya` lebih cepat |
| **Berita, Galeri, Konten, Testimoni, Pesan** | `berita`, `galeri`, `konten_halaman`, `testimoni` | Konten editorial / biner | **Tidak Perlu** | Berita memakai editor rich-text Tiptap, Galeri berbasis unggah file gambar (bukan spreadsheet) |

### 5.2 Arsitektur Reusable Bulk Import Engine

Alih-alih menulis parser dan UI upload secara terpisah di tiap modul, bangun **1 mesin import generik (`lib/import/` + `components/admin/import/`)** dengan pipeline 4 langkah:

```mermaid
flowchart LR
    S1["1. Unduh Template Excel atau CSV"] --> S2["2. Unggah dan Auto-Map Header Kolom"]
    S2 --> S3["3. Dry-Run Validasi Zod dan Deteksi Duplikat"]
    S3 --> S4["4. Batch Commit Server Action dan Ringkasan Hasil"]
```

1. **Tahap 1 — Generator Template Dinamis:**  
   Menghasilkan file `.xlsx` resmi per modul lengkap dengan baris contoh dan keterangan format kolom (mis. format tanggal `YYYY-MM-DD`, nilai `L`/`P`).
2. **Tahap 2 — Client/Server Parsing & Header Mapping:**  
   Membaca sheet pertama file `.xlsx`/`.csv`, mencocokkan header secara otomatis (*case-insensitive* + daftar alias header EMIS), dan menyediakan UI *Column Mapper* jika admin mengunggah file Excel dengan nama kolom sedikit berbeda.
3. **Tahap 3 — Dry-Run Validation & Preview Table:**  
   Setiap baris divalidasi menggunakan skema `zod` modul terkait sebelum menyentuh database. Tampilkan tabel pratinjau dengan status per baris:
   - **Valid (Baru):** siap `INSERT`.
   - **Konflik / Duplikat:** sudah ada di DB; beri pilihan strategi kepada admin (**Skip / Lewati** atau **Update / Timpa**).
   - **Error:** tampilkan nomor baris dan pesan kesalahan spesifik (mis. *"Baris 14: Format tanggal lahir tidak valid"*).
4. **Tahap 4 — Batch Commit & Laporan:**  
   Server Action (dilindungi `requireAdminSession()`) memproses payload tervalidasi dalam *chunk* (mis. 50–100 baris per batch) agar tidak terkena timeout, lalu mengembalikan ringkasan jumlah `inserted`, `updated`, `skipped`, dan tombol **Unduh Laporan Baris Gagal (.csv)** bila ada error parsial.

#### Catatan Keamanan Penting (Audit `package.json`)
- Di `package.json` saat ini terpasang `xlsx@^0.18.5` (versi npm SheetJS lama yang memiliki riwayat kerentanan *Prototype Pollution* dan *ReDoS* terhadap file Excel yang dimanipulasi).
- **Rekomendasi teknis sebelum implementasi Fase 3:**
  1. Evaluasi mengganti `xlsx` dengan `exceljs` atau memperbarui dari distribusi resmi SheetJS yang bebas CVE, terutama karena fitur import memproses file unggahan dari luar.
  2. Terapkan pembatasan ketat di client & server: ukuran file maksimal **5 MB**, jumlah baris maksimal **2.000 baris/upload**, validasi ekstensi & MIME (`.xlsx`, `.xls`, `.csv`), serta sanitasi *Spreadsheet Formula Injection* (strip/escape awalan `=`, `+`, `-`, `@` pada nilai string).

### 5.3 Spesifikasi Khusus: Import Data Siswa dari EMIS

#### Gap Skema Tabel `public.siswa`
Saat ini tabel `public.siswa` (`supabase/migrations/20260430043426_init_schema.sql` + `20260825000000`) hanya memiliki 7 kolom inti:
`id`, `nama_lengkap`, `tanggal_lahir`, `kelompok`, `rombel_id`, `pendaftar_asli_id`, `profile_orang_tua_id`, `created_at`.

Agar data hasil ekspor **EMIS 4.0** tidak hilang saat diimpor dan siap dipakai operasional (serta menjadi fondasi Portal Wali nanti), usulkan migrasi penambahan kolom **nullable** (agar 100% *backward-compatible* dengan data siswa yang sudah ada):

| Kolom Baru (`public.siswa`) | Tipe Data & Constraint | Kegunaan |
| :--- | :--- | :--- |
| `nisn` | `TEXT UNIQUE` (nullable; partial unique index `WHERE nisn IS NOT NULL`) | Kunci utama deduplikasi data siswa EMIS |
| `nik` | `TEXT` | Identitas kependudukan dari EMIS |
| `nis_lokal` | `TEXT` | Nomor Induk Siswa lokal madrasah |
| `jenis_kelamin` | `TEXT CHECK (jenis_kelamin IN ('L', 'P'))` | Statistik gender & administrasi rombel |
| `tempat_lahir` | `TEXT` | Kelengkapan biodata siswa |
| `nama_ayah` | `TEXT` | Data orang tua dari EMIS |
| `nama_ibu` | `TEXT` | Data orang tua dari EMIS |
| `nomor_telepon_ortu` | `TEXT` | Kontak cepat & pencocokan akun orang tua |
| `alamat` | `TEXT` | Alamat domisili siswa |
| `status_siswa` | `TEXT NOT NULL DEFAULT 'aktif' CHECK (status_siswa IN ('aktif', 'lulus', 'mutasi', 'nonaktif'))` | Membedakan siswa aktif dengan alumni/mutasi |
| `tahun_masuk` | `INTEGER` | Tahun masuk / angkatan |

#### Strategi Deduplikasi & Mapping Rombel EMIS
1. **Kunci Deduplikasi:**
   - Prioritas 1: cocokkan berdasarkan `nisn` (jika terisi).
   - Prioritas 2: cocokkan berdasarkan `nik` (jika terisi).
   - Prioritas 3 (fallback jika NISN/NIK kosong): normalisasi `(LOWER(TRIM(nama_lengkap)), tanggal_lahir)`.
2. **Normalisasi Format EMIS:**
   - Tangani variasi format tanggal lahir EMIS (Excel serial date number, `DD/MM/YYYY`, `DD-MM-YYYY`, atau `YYYY-MM-DD`).
   - Tangani variasi jenis kelamin (`Laki-laki` / `L` $\rightarrow$ `'L'`, `Perempuan` / `P` $\rightarrow$ `'P'`).
   - Pastikan kolom angka panjang (`NISN`, `NIK`, `No. HP`) tidak rusak oleh *scientific notation* Excel saat parsing.
3. **Integrasi dengan Fase 2 (Custom Rombel):**
   - Di tahap pratinjau import, kolom kelas/rombel dari file EMIS (mis. `1A`, `Kelas 1A`, `1-A`) dicocokkan dengan tabel `public.rombel` pada `tahun_ajaran` terpilih.
   - Jika ada nama rombel di file EMIS yang belum ada di `public.rombel`, tampilkan peringatan dan sediakan opsi: *petakan ke rombel yang ada*, *biarkan kosong*, atau *buat rombel baru otomatis* (dengan meminta tingkat kelasnya).

#### Prasyarat Wajib Sebelum Mulai Fase 3
- **Minta 1 file sampel ekspor Excel EMIS 4.0 asli** dari operator TU MIM PK Dimoro (data sensitif boleh disamarkan/dipotong 5–10 baris saja) agar header kolom aktual (`Nama Siswa`, `NISN`, `Rombel`, `Tingkat`, dll.) dapat dipetakan 100% akurat tanpa menebak.

---

## 6. Fase Terpisah (Future Initiative) — Audit & Discovery Blueprint Portal Wali Murid

**Cakupan:** Poin 4 (*"Buat portal wali"*).  
**Keputusan Workshop & Developer:** Diposisikan sebagai **proyek/fase terpisah di masa mendatang** karena permintaan di workshop masih bersifat umum dan membutuhkan perancangan bisnis & peran pengguna yang matang.

### 6.1 Audit Kondisi Prototipe `/portal` Saat Ini

Berdasarkan inspeksi langsung terhadap file-file di `app/portal/`:

| Rute / File | Kondisi Aktual di Kode | Temuan Masalah & Celah |
| :--- | :--- | :--- |
| `app/portal/page.tsx` | Sudah mengambil data `siswa` via `.eq('profile_orang_tua_id', user.id)` dan `laporan_perkembangan` terbaru. | 1. **Jadwal Hari Ini masih hardcoded dummy** (`"Membaca Cerita"`, `"Dimulai dalam 30 menit"`).<br>2. **Pengumuman Terbaru hardcoded** (`"Pertemuan Orang Tua & Guru"`).<br>3. Hanya membaca `siswa?.[0]` — **belum mendukung *child switcher*** bagi orang tua yang memiliki >1 anak di madrasah (padahal `app/admin/siswa/actions.ts` sudah mendukung tautan multi-anak). |
| `app/portal/akademik/page.tsx` | Mengambil sebagian field `siswa`, lalu menampilkan card Profil, Catatan Guru, Kehadiran, Jadwal Harian, Penilaian, dan `KalenderAkademik`. | 1. **Mengandung teks placeholder `"Lorem ipsum dolor sit amet consectetur"`** pada 5 baris Jadwal Harian.<br>2. **Statistik kehadiran, catatan guru, dan riwayat penilaian sepenuhnya hardcoded** (bahkan memuat sisa data jenjang TK seperti `Umur: 5 Tahun` dan `Wali Kelas: Bu Asjar`).<br>3. Query mencoba memilih kolom `wali_kelas` dan `tahun_ajaran` langsung di tabel `siswa` yang sebenarnya berada di relasi tabel `rombel`. |
| `app/portal/keuangan/page.tsx` | Menampilkan daftar `biaya_pendaftaran` dan `catatan-spp`. | Bagian **Tagihan & Pembayaran** masih bertuliskan `(placeholder)` tanpa tabel tagihan per siswa maupun riwayat pembayaran. |
| `app/portal/laporan/page.tsx` | Mengambil `laporan_perkembangan` seluruh anak milik user + link unduh `/api/rapor/[id]/download`. | Sudah fungsional secara dasar, namun styling masih sangat minimal dibanding halaman lain dan belum terintegrasi dengan tahun ajaran/rombel aktif. |
| `app/portal/pengumuman/page.tsx` | Mengambil `berita` (`status = 'terbit'`) dan `kalender_akademik`. | Sudah tersambung ke DB, tetapi belum mendukung pengumuman bertarget khusus wali murid atau per rombel tertentu. |
| `app/portal/testimoni/*` | Form kirim testimoni wali murid. | Sudah tersambung ke DB. |
| `components/layout/Footer.tsx` | Menampilkan tautan `"Portal Wali Murid"` ke `/auth/login`. | **Perhatian Operasional:** Sebelum fase Portal Wali dibangun, tautan publik ke `/portal` sebaiknya ditinjau agar wali murid tidak mendarat pada halaman yang masih berisi *lorem ipsum* dan data dummy TK. |

### 6.2 Mitigasi Jangka Pendek (Opsional Sebelum Proyek Dimulai)
- Jika akun wali murid belum aktif digunakan, pastikan `app/portal/akademik/page.tsx` dan `app/portal/page.tsx` tidak menampilkan *lorem ipsum* atau angka kehadiran palsu (mis. tampilkan banner status *"Fitur dalam Pengembangan"* atau nonaktifkan sementara kartu dummy dengan `AdminUnderDevelopment` / status resmi madrasah).

### 6.3 Discovery Checklist (Wajib Dijawab Bersama Madrasah Sebelum Masuk `writing-plans`)

1. **Penentuan Fitur MVP (Prioritas Utama):** Fitur mana yang paling mendesak dipakai wali murid pada rilis pertama?
   - [ ] Rekap Kehadiran / Presensi Harian (dan izin sakit/izin online)
   - [ ] Tagihan & Status Pembayaran SPP / Daftar Ulang (termasuk unggah bukti transfer)
   - [ ] Capaian Tahfidz / Hafalan Al-Qur'an & Hadits
   - [ ] Unduh E-Rapor & Catatan Perkembangan Semester (penyempurnaan `laporan_perkembangan`)
   - [ ] Pengumuman Khusus Wali / Per Kelas (Rombel)
2. **Peran Penginput Data & Ekspansi RBAC:**
   - Siapa yang akan menginput absensi, capaian tahfidz, dan tagihan SPP? Apakah perlu menambah role **`wali_kelas` / `guru`** (yang hanya bisa mengakses siswa di rombel binaannya via `rombel.wali_kelas_id`) dan role **`bendahara`** di `profiles.role` & `lib/auth/guards.ts`?
3. **Metode Login & Onboarding Orang Tua:**
   - Saat ini pembuatan akun orang tua dilakukan admin di `/admin/siswa` menggunakan email + password awal dari tanggal lahir siswa (`buildInitialParentPasswordFromDOB`). Apakah orang tua nyaman login memakai email, atau membutuhkan login menggunakan **NISN siswa / nomor WhatsApp**?
4. **Ketergantungan Data:**
   - Pembangunan Portal Wali sebaiknya dimulai setelah **Fase 2 (Custom Rombel)** dan **Fase 3 (Import Siswa EMIS)** selesai sehingga setiap akun orang tua terhubung ke data siswa dan rombel yang valid.

---

## 7. Ringkasan Perubahan Database, Standar Kepatuhan & Panduan Eksekusi

### 7.1 Ringkasan Rencana Migrasi Supabase per Fase

| Fase | Target Tabel / Slug | Perubahan Skema | Pola RLS & Keamanan |
| :---: | :--- | :--- | :--- |
| **Fase 0** | — | Tidak ada perubahan database | Route cetak baru tetap memakai `requireAdminSession()` |
| **Fase 1** | `konten_halaman` | Tambah seed/slug `'rekening-ppdb'` (JSON tervalidasi Zod) | Policy eksisting `konten_halaman` (public read, admin write) |
| **Fase 1** | `berita` | Tambah dukungan nilai `'arsip'` pada `status` (opsi CHECK constraint `('draft', 'terbit', 'arsip')` + index `(status, tanggal_terbit DESC)`) | Pastikan RLS `SELECT` publik `berita` selaras dengan kebijakan visibilitas status `'arsip'` |
| **Fase 2** | `rombel` | Ganti `UNIQUE(nama)` $\rightarrow$ `UNIQUE(nama, tahun_ajaran)`; tambah `is_active`, `urutan` | `SELECT` authenticated/public sesuai kebutuhan; write wajib `public.is_admin((SELECT auth.uid()))` |
| **Fase 2** | `master_kategori` *(baru)* | Tabel terpusat lintas modul (`modul`, `nama`, `slug`, `warna`, `color_token`, `urutan`, `is_active`) | `SELECT` publik (`true`); write hanya `public.is_admin((SELECT auth.uid()))` |
| **Fase 2** | `berita`, `prestasi` | `ADD COLUMN IF NOT EXISTS kategori TEXT` | Mengikuti RLS tabel masing-masing |
| **Fase 3** | `siswa` | Tambah kolom identitas EMIS nullable (`nisn` partial unique, `nik`, `nis_lokal`, `jenis_kelamin`, `tempat_lahir`, `nama_ayah`, `nama_ibu`, `nomor_telepon_ortu`, `alamat`, `status_siswa`, `tahun_masuk`) | Pertahankan RLS ketat `siswa`: admin full access (`public.is_admin`), orang tua hanya `profile_orang_tua_id = (SELECT auth.uid())` |
| **Future** | `absensi_siswa`, `tagihan_spp`, `capaian_tahfidz`, dll. *(tentatif)* | Ditetapkan setelah Discovery Checklist Portal Wali disetujui | RLS berbasis `rombel.wali_kelas_id` untuk guru/wali kelas & `profile_orang_tua_id` untuk wali murid |

### 7.2 Checklist Standar Proyek (`GEMINI.md`)

Setiap Pull Request / fase yang dikerjakan harus memenuhi poin berikut:
- [ ] **TDD & Coverage:** Unit test untuk seluruh parser, validator Zod, filter/export helper, dan server action (`vitest run`).
- [ ] **Type Safety:** Tidak ada `any` baru pada interface, payload server action, atau parser import/export.
- [ ] **Mobile-First Admin UI:** Action dock mobile (`fixed bottom-0 lg:hidden`) tetap terjaga; pill tabs memakai `shrink-0 whitespace-nowrap min-w-max px-4`; form inputs memakai `h-10 text-sm sm:h-8 sm:text-xs`.
- [ ] **Data Property Invariance:** Halaman dossier/detail administrasi tidak menaruh ikon pada baris key-value individual.
- [ ] **Full Verification Gate:** `npm test`, `npm run lint`, dan `npm run build` lulus tanpa error sebelum status fase dinyatakan selesai.

### 7.3 Cara AI Agents Menggunakan Dokumen Ini

Saat pengguna meminta mengerjakan salah satu bagian dari dokumen ini (misal *"kerjakan Fase 0"* atau *"mulai Fase 2 Custom Rombel"*):
1. Baca bagian terkait pada dokumen ini beserta file-file sumber yang direferensikan.
2. Periksa apakah ada **keputusan terbuka / prasyarat** (contoh: kebijakan tampilnya `status = 'arsip'` di Fase 1C, atau sampel Excel EMIS di Fase 3). Jika ada yang belum diputuskan, konfirmasikan ke user terlebih dahulu.
3. Aktifkan skill `writing-plans` untuk menyusun rencana implementasi detail ke `docs/superpowers/plans/YYYY-MM-DD-<topik>.md`.
4. Eksekusi langkah demi langkah dengan TDD (`test-driven-development`) dan akhiri dengan `verification-before-completion`.
