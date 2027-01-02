# Fase 1B — Fitur Unduh Agenda Satu Tahun Kalender Akademik (Design Spec)

> **Tanggal:** 3 Desember 2026
> **Status:** Disetujui untuk Perencanaan Implementasi
> **Konteks:** Fase 1B dari [ANALISA_WORKSHOP_20.md](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/docs/ANALISA_WORKSHOP_20.md) (§3.2)

---

## 1. Tujuan & Latar Belakang

Wali murid, guru, dan admin TU membutuhkan cara yang mudah untuk menyimpan atau mencetak seluruh jadwal **Kalender Akademik satu Tahun Ajaran penuh (Juli tahun N – Juni tahun N+1)** — tidak hanya sinkronisasi `.ics` — agar dapat dibaca offline, dibagikan ke grup WhatsApp, atau ditempel/dicetak sebagai rujukan resmi madrasah.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
1. Menyediakan pemilihan **Tahun Ajaran** otomatis (Juli–Juni) dari data `kalender_akademik` serta selalu menyertakan Tahun Ajaran berjalan.
2. Menyediakan 3 format unduhan untuk 1 Tahun Ajaran terpilih:
   - **Cetak / Simpan PDF** via rute khusus `/kalender-akademik/cetak?tahun=YYYY-YYYY` (A4 Portrait, kop surat resmi MIM Dimoro, legenda kategori, tabel kronologis Semester Gasal & Genap, footer resmi madrasah).
   - **Excel (`.xlsx`)** langsung terunduh via library `xlsx` eksisting dengan sanitasi sel formula.
   - **Kalender HP (`.ics`)** terfilter untuk 1 Tahun Ajaran terpilih.
3. Tombol **"Unduh Agenda 1 Tahun"** tersedia di halaman publik (`/kalender-akademik`, otomatis juga tersedia di `/portal/akademik`) dan di dasbor admin (`/admin/kalender`).
4. Event multi-hari (termasuk yang melintasi batas bulan atau batas 30 Juni – 1 Juli) terjaring akurat tanpa duplikasi janggal.

### Non-Goals
- Tidak mengubah skema database atau menambah kolom baru pada `kalender_akademik`.
- Tidak menambah dependency PDF baru (`jspdf`, dll.).
- Tidak membuat layout poster kalender dinding 12 mini-grid maupun blok tanda tangan Kepala Madrasah.
- Tidak membuat filter Tahun Ajaran yang mengunci navigasi bulan bebas di tampilan kalender utama.

### Anti-Goals
- **0 halaman kosong** dan 0 elemen navigasi (`Navbar`, `Footer`, `PublicMobileFloatingBar`, `Toaster`) ikut tercetak pada halaman `/kalender-akademik/cetak`.
- **Tidak memecahkan backward compatibility** komponen maupun unit test eksisting (`CalendarHeaderBar`, `downloadICalFile`, `CalendarEvent`).
- **Tidak ada kerentanan formula injection** saat mengekspor teks bebas ke `.xlsx` atau **open redirect** pada tombol Kembali di halaman cetak.

---

## 3. Pendekatan yang Dipertimbangkan & Dipilih

### Pendekatan A — Shared Export Utility + Dedicated Server Print Route `/kalender-akademik/cetak` + Reusable Download Dialog *(Dipilih)*
- Logika Tahun Ajaran dan pengelompokan Semester Gasal/Genap ditempatkan pada utilitas murni (`lib/utils/academic-year.ts`), digabungkan dengan ekstensi ekspor `.xlsx` & `.ics` di `lib/utils/calendar-export.ts`.
- Komponen `AcademicYearDownloadDialog` dipakai ulang di halaman publik (`CalendarHeaderBar`) dan admin (`app/admin/kalender/page.tsx`).
- Halaman cetak dedikasi `/kalender-akademik/cetak` menggunakan Server Component publik dengan Kop Surat MIM Dimoro dan menyembunyikan `Navbar`/`Footer`/`PublicMobileFloatingBar` di `LayoutContent.tsx`.
- **Kelebihan:** Nol dependency baru, 0 halaman kosong saat print, URL cetak dapat dibagikan langsung, dan konsisten dengan pola cetak Fase 0 serta ekspor client-side eksisting.

### Pendekatan B — Print In-Place via CSS `@media print` di `/kalender-akademik` *(Ditolak)*
- Rawan regresi halaman kosong / konflik layout `Navbar`/`Footer`/`PageHeader` (akar masalah bug Fase 0), tidak menghasilkan URL cetak yang bisa dibagikan langsung, dan memaksa duplikasi mekanisme cetak di admin.

### Pendekatan C — Server API Route `/api/kalender-akademik/export` untuk `.xlsx` & `.ics` *(Ditolak)*
- Menambah endpoint server untuk dataset kecil (~20–100 baris/tahun) yang sudah tersedia di halaman dan tidak konsisten dengan pola ekspor client-side eksisting.

---

## 4. Kontrak Data & Utilitas Inti

### A. Utilitas Tahun Ajaran (`lib/utils/academic-year.ts`)
- Tipe struktural `AcademicCalendarEventLike` agar kompatibel dengan `CalendarEvent` (publik) maupun `KegiatanAkademik` (admin) tanpa memodifikasi `CalendarEvent`.
- `getCurrentAcademicYear(referenceDate = new Date()): string`: Juli–Desember → `"YYYY/(YYYY+1)"`, Januari–Juni → `"(YYYY-1)/YYYY"`.
- `parseAcademicYearParam(param?: string | null, referenceDate?: Date): string`: menerima `"2026-2027"` atau `"2026/2027"`, validasi `endYear === startYear + 1` (rentang tahun 2000–2100), fallback ke `getCurrentAcademicYear(referenceDate)`.
- `toAcademicYearQueryParam(academicYear: string): string`: `"2026/2027"` → `"2026-2027"`.
- `getAcademicYearRange(academicYear: string)`: `{ academicYear, startYear, endYear, startDate: 'YYYY-07-01', endDate: 'YYYY+1-06-30' }`.
- `getAvailableAcademicYears(events, referenceDate?)`: mendeteksi seluruh Tahun Ajaran yang ter-overlap oleh event + Tahun Ajaran berjalan, urut menurun.
- `filterEventsByAcademicYear(events, academicYear)`: perbandingan string ISO `YYYY-MM-DD` (bebas bug timezone UTC): `start <= endDate && end >= startDate`, menormalisasi `tanggal_berakhir` yang kosong atau `< tanggal`, urut kronologis (`tanggal` asc, `tanggal_berakhir` asc, `judul` asc).
- `groupEventsBySemesterAndMonth(events, academicYear)`: 2 grup semester (**Semester Gasal**: Jul–Des `startYear`; **Semester Genap**: Jan–Jun `endYear`). Event lintas bulan ditempatkan 1 kali pada bulan mulainya; event yang mulai sebelum 1 Juli dan berakhir pada/setelah 1 Juli ditempatkan pada Juli `startYear`.
- `formatEventDateRangeId(startDate, endDate?)`: format rentang tanggal bahasa Indonesia.

### B. Ekspor Excel & `.ics` (`lib/utils/calendar-export.ts`)
- `sanitizeExcelCell(value)`: prefix `'` untuk awalan `=`, `+`, `-`, `@`, `\t`, `\r` (setelah trim kiri).
- `prepareAcademicYearExcelRows(events, academicYear)`: header `No`, `Semester`, `Bulan`, `Tanggal Mulai`, `Tanggal Berakhir`, `Rentang Tanggal`, `Nama Kegiatan`, `Kategori`, `Waktu`, `Keterangan`.
- `exportAcademicYearToExcel(events, academicYear)`: file `kalender-akademik-mim-dimoro-TA-YYYY-YYYY.xlsx`, sheet `Kalender YYYY-YYYY` (≤31 karakter, tanpa `/`).
- `downloadICalFile(events, filename?, calendarName?)` & `downloadAcademicYearICal(events, academicYear)`: file `kalender-akademik-mim-dimoro-TA-YYYY-YYYY.ics`.

---

## 5. Rancangan UI, Rute Cetak & Integrasi

1. **`components/kalender/AcademicYearDownloadDialog.tsx`:** Tombol **"Unduh Agenda 1 Tahun"** (`h-10 sm:h-9`) membuka dialog pemilih Tahun Ajaran + ringkasan jumlah agenda + 3 aksi (Cetak / Simpan PDF, Unduh Excel `.xlsx`, Sinkron Kalender HP `.ics`). Saat 0 agenda, tombol `.xlsx` & `.ics` dinonaktifkan dengan pesan informatif.
2. **Publik & Portal (`CalendarHeaderBar.tsx`, `KalenderAkademik.tsx`):** `CalendarHeaderBar` menerima prop opsional `downloadAction?: React.ReactNode` (fallback ke `onSyncAll` jika tidak diisi). `KalenderAkademik` meneruskan `<AcademicYearDownloadDialog events={events} source="public" />`.
3. **Admin (`app/admin/kalender/page.tsx`):** Menambahkan `<AcademicYearDownloadDialog events={kegiatan} source="admin" />` di bar aksi header.
4. **Halaman Cetak (`app/kalender-akademik/cetak/page.tsx`):** Server Component publik membaca `?tahun`, `?from`, `?autoprint`, merender `PrintKalenderToolbar` (`resolveBackHref` anti open-redirect) dan `KalenderPrintView` (Kop Surat MIM Dimoro, legenda warna kategori, tabel Semester Gasal & Genap, footer resmi madrasah tanpa tanda tangan Kepala Madrasah).
5. **Layout & CSS (`components/layout/LayoutContent.tsx`, `app/globals.css`):** Sembunyikan `Navbar`, `Footer`, dan `PublicMobileFloatingBar` untuk `/kalender-akademik/cetak`, serta aturan `@media print` A4 portrait.

---

## 6. Batasan & Verifikasi Wajib

- **Git Branch:** `feat/fase-1b-unduh-agenda-kalender` dari `development`.
- **TDD First:** Unit/component test Vitest sebelum kode produksi.
- **Strict TypeScript:** Tanpa `any`.
- **Verifikasi Akhir:** `npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, dan `npm run build` wajib lulus seluruhnya.
