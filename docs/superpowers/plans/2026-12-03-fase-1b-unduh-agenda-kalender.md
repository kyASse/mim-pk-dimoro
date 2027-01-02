# Fase 1B — Fitur Unduh Agenda Satu Tahun Kalender Akademik Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` (Native) or `superpowers:subagent-driven-development` to implement this plan task-by-task on a new branch created from `development`. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menyediakan fitur unduh dan cetak agenda Kalender Akademik satu Tahun Ajaran penuh (Juli–Juni) dalam format halaman cetak A4 resmi (`/kalender-akademik/cetak`), Excel (`.xlsx`), dan iCalendar (`.ics`) pada halaman publik (`/kalender-akademik`, `/portal/akademik`) serta dasbor admin (`/admin/kalender`).

**Architecture:** Logika Tahun Ajaran dan pengelompokan Semester Gasal/Genap ditempatkan pada utilitas murni baru (`lib/utils/academic-year.ts`), digabungkan dengan ekstensi ekspor `.xlsx` & `.ics` di `lib/utils/calendar-export.ts`. Satu komponen dialog reusable (`AcademicYearDownloadDialog`) dipasang di publik dan admin, sedangkan cetak/simpan PDF memakai Server Component route dedikasi `/kalender-akademik/cetak` dengan kop surat resmi MIM Dimoro tanpa `Navbar`/`Footer`.

**Tech Stack:** Next.js 15 App Router, TypeScript (strict, no `any`), Tailwind CSS, Shadcn/UI (`Dialog`, `Button`), `xlsx` (existing), Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-03-fase-1b-unduh-agenda-kalender-design.md`

## Global Constraints
- Work on new branch `feat/fase-1b-unduh-agenda-kalender` created from `development`.
- Zero DB migrations and zero new npm dependencies (reuse existing `xlsx`, `lucide-react`, `sonner`, Shadcn UI).
- Strict TypeScript: no `any`.
- Backward compatibility:
  - Do NOT alter `CalendarEvent` field nullability in `lib/utils/calendar-query.ts`. Instead define `AcademicCalendarEventLike` in `lib/utils/academic-year.ts` and accept it in export/UI helpers.
  - Keep `CalendarHeaderBar` rendering the legacy `Sync Semua` button when `downloadAction` is not provided and `onSyncAll` is provided.
  - Keep `downloadICalFile(events, filename?, calendarName?)` backward-compatible with 1–2 argument calls.
- Timezone-safe date handling: always parse `YYYY-MM-DD` via string slicing & numeric split (`year, month, day`), never `new Date('YYYY-MM-DD')` UTC parsing.
- Mobile-first touch safety: interactive selects/inputs use `h-10 text-sm sm:h-9 sm:text-xs`.

## Review Focus
1. **Event lintas batas Tahun Ajaran (`2026-06-29` s.d. `2026-07-03`):** harus terdeteksi di kedua Tahun Ajaran (`2025/2026` dan `2026/2027`), dan di `2026/2027` tampil pada bulan Juli `2026` dengan rentang tanggal aslinya tanpa error atau hilang.
2. **Query `?tahun=` tidak valid di `/kalender-akademik/cetak`** (`abc`, `2026-2029`, `2027-2026`, `1999-2000`): harus fallback aman ke Tahun Ajaran berjalan.
3. **Spreadsheet Formula Injection & aturan nama sheet Excel:** sel teks yang diawali `=`, `+`, `-`, `@`, `\t`, atau `\r` wajib diawali prefix `'`; nama sheet memakai `Kalender YYYY-YYYY` (≤31 karakter, tanpa `/`).
4. **Tanggal akhir korup atau kosong (`tanggal_berakhir < tanggal`, `null`, `""`):** dinormalisasi aman menjadi event 1 hari (`end = start`) tanpa `Invalid Date` atau rentang terbalik.
5. **Open redirect pada `?from=` & kondisi 0 agenda:** hanya `from === 'admin'` yang memetakan tombol Kembali ke `/admin/kalender`; saat 0 agenda, tombol Excel & `.ics` nonaktif dengan pesan informatif dan halaman cetak tetap rapi.

---

### Task 1: Branch Setup + Save Spec & Plan Docs
- [x] Verify clean working tree and create branch `feat/fase-1b-unduh-agenda-kalender` from `development`.
- [x] Save `docs/superpowers/specs/2026-12-03-fase-1b-unduh-agenda-kalender-design.md`.
- [x] Save `docs/superpowers/plans/2026-12-03-fase-1b-unduh-agenda-kalender.md`.
- [ ] Commit spec and plan docs.

### Task 2: Academic Year Utilities (`lib/utils/academic-year.ts`)
- [ ] Write failing tests in `lib/utils/__tests__/academic-year.test.ts`.
- [ ] Run `npx vitest run lib/utils/__tests__/academic-year.test.ts` and verify FAIL.
- [ ] Implement `lib/utils/academic-year.ts` with `AcademicCalendarEventLike`, `AcademicYearRange`, `AcademicMonthGroup`, `AcademicSemesterGroup`, and all 8 functions.
- [ ] Run `npx vitest run lib/utils/__tests__/academic-year.test.ts` and verify PASS.
- [ ] Commit `feat(kalender): add academic year range, filtering, and semester grouping utilities`.

### Task 3: Academic Year Excel (`.xlsx`) & `.ics` Export (`lib/utils/calendar-export.ts`)
- [ ] Append failing tests to `lib/utils/__tests__/calendar-export.test.ts`.
- [ ] Run `npx vitest run lib/utils/__tests__/calendar-export.test.ts` and verify FAIL.
- [ ] Update `lib/utils/calendar-export.ts` with `ACADEMIC_YEAR_EXCEL_HEADERS`, `sanitizeExcelCell`, `prepareAcademicYearExcelRows`, `exportAcademicYearToExcel`, `downloadAcademicYearICal`, and optional `calendarName` on `downloadICalFile`.
- [ ] Run `npx vitest run lib/utils/__tests__/calendar-export.test.ts` and verify PASS.
- [ ] Commit `feat(kalender): add 1-year academic calendar Excel and filtered iCal export`.

### Task 4: Reusable `AcademicYearDownloadDialog` & Public/Admin Integration
- [ ] Write failing tests in `components/kalender/__tests__/AcademicYearDownloadDialog.test.tsx`.
- [ ] Run `npx vitest run components/kalender/__tests__/AcademicYearDownloadDialog.test.tsx` and verify FAIL.
- [ ] Implement `components/kalender/AcademicYearDownloadDialog.tsx`.
- [ ] Integrate in `components/kalender/CalendarHeaderBar.tsx`, `components/kalender/KalenderAkademik.tsx`, and `app/admin/kalender/page.tsx`.
- [ ] Run `npx vitest run components/kalender/__tests__/AcademicYearDownloadDialog.test.tsx components/kalender/__tests__/KalenderAkademik.test.tsx components/admin/kalender/__tests__/KalenderManagement.test.tsx` and verify PASS.
- [ ] Commit `feat(kalender): add reusable 1-year download dialog to public and admin pages`.

### Task 5: Dedicated Print Route `/kalender-akademik/cetak`, Print View, Toolbar, Layout & Print CSS
- [ ] Write failing tests in `components/kalender/__tests__/KalenderPrintView.test.tsx`.
- [ ] Run `npx vitest run components/kalender/__tests__/KalenderPrintView.test.tsx` and verify FAIL.
- [ ] Implement `components/kalender/KalenderPrintView.tsx`, `components/kalender/PrintKalenderToolbar.tsx`, and `app/kalender-akademik/cetak/page.tsx`.
- [ ] Update `components/layout/LayoutContent.tsx` and `app/globals.css`.
- [ ] Run `npx vitest run components/kalender/__tests__/KalenderPrintView.test.tsx` and verify PASS.
- [ ] Commit `feat(kalender): add dedicated A4 print route and print view for 1-year calendar`.

### Task 6: Final Verification Gate
- [ ] Run `npx tsc --noEmit --incremental false`.
- [ ] Run `npm run lint`.
- [ ] Run `npm test`.
- [ ] Run `npm run build`.
