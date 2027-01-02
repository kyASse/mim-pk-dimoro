# Fase 2A — Custom Rombel CRUD (Design Spec)

> **Tanggal:** 4 Desember 2026
> **Status:** Disetujui untuk Perencanaan Implementasi
> **Konteks:** Fase 2A dari [ANALISA_WORKSHOP_20.md](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/docs/ANALISA_WORKSHOP_20.md) (§4.1)
> **Target Branch:** `feat/fase-2a-custom-rombel-crud` (dibuat dari `development`)

---

## 1. Tujuan & Kebijakan Operasional

Membuka pengelolaan Master Rombongan Belajar (`public.rombel`) dari 12 kelas seed statis (`Kelas 1A`–`6B`) menjadi master data dinamis per tahun ajaran dengan dukungan CRUD penuh (tambah, edit nama/tingkat/tahun ajaran/wali kelas/kapasitas/urutan, arsip/pulihkan, dan hapus rombel kosong), sinkronisasi atomik `rombel.nama` $\rightarrow$ `siswa.kelompok`, serta perbaikan bug *double-count* lintas tahun ajaran dan celah RLS `public.rombel`. Fitur ini juga menjadi fondasi pemetaan kelas saat Bulk Import EMIS pada Fase 3.

### Aturan Tingkat, Arsip & Hapus Rombel

- **Aturan `tingkat` (`0..6`):**
  - `1..6`: Tingkat 1 sampai 6 Madrasah Ibtidaiyah.
  - `0`: Khusus / Lintas Tingkat (mis. Program Tahfidz atau Kelas Akselerasi lintas jenjang).
  - Pada urutan tampilan default, tingkat `1..6` ditampilkan terlebih dahulu, diikuti `0` (*Khusus / Lintas Tingkat*) di akhir, lalu `urutan ASC` dan `nama ASC`.
- **Aturan Arsip (`is_active = false`):**
  - Admin **boleh** mengarsipkan rombel meskipun masih memiliki siswa di dalamnya (dialog konfirmasi wajib menyebut jumlah siswa yang ada di rombel tersebut).
  - Admin dapat memulihkan rombel arsip kembali menjadi aktif (`is_active = true`).
- **Aturan Hapus Permanen:**
  - Penghapusan permanen **ditolak** jika masih terdapat siswa dengan `rombel_id = rombel.id` (admin diarahkan memindahkan siswa lebih dahulu atau menggunakan aksi **Arsipkan**).
  - Hanya rombel dengan `0` siswa tertaut yang diizinkan dihapus permanen, dengan proteksi lapis kedua di database melalui FK `ON DELETE RESTRICT`.

### Matriks Kebijakan Status Rombel

| Status Rombel | Master Rombel Grid | Dropdown Tambah Siswa / Import PPDB | Dropdown Ubah Rombel di `SiswaTable` & `SiswaMobileCard` | Siswa Eksisting di Rombel Tersebut | Filter `SiswaTable` | Dasbor Utama (`/admin`) & Metrik `Rombel Aktif` |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Aktif** (`is_active = true`) | Tampil default | Tampil (dapat dipilih) | Tampil (dapat dipilih) | Tampil normal | Tampil | Dihitung & tampil |
| **Arsip** (`is_active = false`) | Tersembunyi default; tampil saat toggle *Tampilkan Arsip* aktif | Tidak tampil (ditolak juga di server) | Tidak tampil sebagai target baru; tampil sebagai opsi *disabled* berlabel `• Arsip` khusus bagi siswa yang saat ini tertaut | Tetap menampilkan nama rombel berlabel `• Arsip` (tidak jatuh ke *"Belum Ditetapkan"*) | Tampil bila ada siswa yang masih berada di rombel tersebut | Tidak dihitung & tidak tampil |

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
1. Memperbarui skema `public.rombel` (`is_active`, `urutan`, `updated_at`, `CHECK (tingkat BETWEEN 0 AND 6)`, unique index case-insensitive `(LOWER(BTRIM(nama)), BTRIM(tahun_ajaran))`), mem-backfill `siswa.rombel_id` untuk data legacy, memasang trigger sinkronisasi atomik `rombel.nama` $\rightarrow$ `siswa.kelompok`, memperketat FK `siswa.rombel_id` menjadi `ON DELETE RESTRICT`, dan menyelaraskan RLS `public.rombel` dengan `public.is_admin((SELECT auth.uid()))`.
2. Menyediakan skema validasi Zod di `lib/validations/rombel.ts` dan utilitas murni bebas *double-count* di `lib/utils/rombel.ts`.
3. Menyediakan Server Actions CRUD rombel lengkap (`createRombelAction`, `updateRombelAction`, `toggleArchiveRombelAction`, `deleteRombelAction`) plus guard penolakan rombel arsip saat penetapan siswa (`assignSiswaRombelAction`, `createSiswaAction`, `importSiswaFromPendaftarAction`).
4. Memperbarui UI `MasterRombelGrid`, `KelolaSiswaClient`, `SiswaTable`, `SiswaMobileCard`, `ImportPendaftarList`, serta Dasbor Utama (`/admin` & `DashboardMetricCards`) agar mendukung rombel dinamis per tahun ajaran dan menghapus asumsi statis `12 rombel (1A - 6B)`.

### Non-Goals
- Tidak menambahkan dropdown penautan akun user guru (`wali_kelas_id`); input wali kelas tetap teks bebas `wali_kelas_nama`.
- Tidak membangun fitur Bulk Import Excel/CSV EMIS (cakupan Fase 3).
- Tidak merombak halaman Portal Wali (`/portal/*`); integrasi portal cukup melalui `siswa.kelompok` yang otomatis sinkron di database.

### Anti-Goals
- **Nol *double-count* siswa lintas tahun ajaran** ketika terdapat dua rombel bernama sama pada tahun ajaran berbeda (mis. `Kelas 1A` `2026/2027` dan `Kelas 1A` `2027/2028`).
- **Nol penghapusan rombel berisi siswa** baik lewat UI, Server Action, maupun query langsung.
- **Nol penugasan siswa baru ke rombel arsip** baik melalui dropdown UI maupun Server Action.
- **Tetap *backward-compatible*** bagi tipe atau fixture test eksisting yang belum menyertakan properti opsional `is_active` atau `urutan` (diperlakukan sebagai `is_active = true`, `urutan = 0`).

---

## 3. Pendekatan yang Dipertimbangkan & Dipilih

### Pendekatan A — Trigger DB Atomik + Guard Server Action *(Dipilih)*
- Sinkronisasi `rombel.nama` $\rightarrow$ `siswa.kelompok` ditangani oleh trigger PostgreSQL `AFTER UPDATE OF nama ON public.rombel` dalam transaksi yang sama dengan pembaruan rombel, dipadukan dengan FK `ON DELETE RESTRICT` pada `siswa.rombel_id` dan pengecekan guard eksplisit di Server Action untuk mengembalikan pesan error Bahasa Indonesia yang ramah.
- **Kelebihan:** 100% atomik (tidak ada kondisi setengah berubah antara `rombel` dan `siswa`), aman otomatis untuk jalur tulis baru di Fase 3 (Import EMIS), dan tetap memberikan pesan validasi yang jelas di UI.
- **Trade-off:** Trigger SQL tidak dieksekusi di unit test yang me-mock Supabase client, sehingga kebenarannya diverifikasi lewat test kontrak migrasi SQL dan pengujian DB lokal.

### Pendekatan B — Sinkronisasi Murni di Server Action *(Ditolak)*
- Melakukan `UPDATE rombel` lalu query kedua `UPDATE siswa SET kelompok = ...` dari TypeScript tanpa trigger DB dan tetap memakai `ON DELETE SET NULL`.
- **Alasan penolakan:** Non-atomik (rawan data `siswa.kelompok` tidak sinkron jika query kedua gagal) dan setiap jalur tulis baru di Fase 3 harus mengingat sinkronisasi manual.

### Pendekatan C — Transactional RPC (`supabase.rpc`) *(Ditolak)*
- Membungkus update+sync dan delete-with-guard ke dalam stored procedure Postgres lalu dipanggil lewat `supabase.rpc(...)`.
- **Alasan penolakan:** Lebih kompleks dan menyimpang dari pola `supabase.from(...)` yang konsisten di seluruh kode Server Action repositori ini, serta tidak menangkap `UPDATE` langsung di luar RPC.

---

## 4. Kontrak Database (`supabase/migrations/20261204000000_custom_rombel_crud.sql`)

1. **Penambahan Kolom pada `public.rombel`:**
   - `is_active BOOLEAN NOT NULL DEFAULT true`
   - `urutan INTEGER NOT NULL DEFAULT 0`
   - `updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())`
2. **Pembaruan Constraint `tingkat`:**
   - Hapus check constraint `tingkat` eksisting secara aman melalui blok `DO $$` yang mencari constraint pada `public.rombel` untuk kolom `tingkat` (plus `DROP CONSTRAINT IF EXISTS rombel_tingkat_check`).
   - Tambahkan `CONSTRAINT rombel_tingkat_check CHECK (tingkat BETWEEN 0 AND 6)`.
3. **Penggantian Constraint Unik `nama`:**
   - `ALTER TABLE public.rombel DROP CONSTRAINT IF EXISTS rombel_nama_key;`
   - Buat unique index *case-insensitive* dan tahan spasi tepi:  
     `CREATE UNIQUE INDEX IF NOT EXISTS idx_rombel_nama_tahun_ajaran_unique ON public.rombel (LOWER(BTRIM(nama)), BTRIM(tahun_ajaran));`
   - Tambah index bantu daftar rombel aktif & sorting:  
     `CREATE INDEX IF NOT EXISTS idx_rombel_active_sort ON public.rombel (is_active, tingkat, urutan, nama);`
4. **Backfill Relasi Legacy `siswa.rombel_id`:**
   - Untuk baris `public.siswa` dengan `rombel_id IS NULL` dan `kelompok IS NOT NULL`, tautkan ke `r.id` yang cocok secara `LOWER(BTRIM(s.kelompok)) = LOWER(BTRIM(r.nama))` (memilih rombel aktif terbaru jika ada lebih dari satu kecocokan).
5. **Trigger Atomik & Timestamp:**
   - Fungsi `public.set_rombel_updated_at()` (`BEFORE UPDATE ON public.rombel`): mengisi `NEW.updated_at = timezone('utc'::text, now())`.
   - Fungsi `public.sync_siswa_kelompok_on_rombel_rename()` (`AFTER UPDATE OF nama ON public.rombel`): ketika `OLD.nama IS DISTINCT FROM NEW.nama`, menjalankan `UPDATE public.siswa SET kelompok = NEW.nama WHERE rombel_id = NEW.id;`.
6. **Proteksi FK `public.siswa.rombel_id`:**
   - Hapus FK `rombel_id` eksisting secara aman melalui blok `DO $$` (dan `DROP CONSTRAINT IF EXISTS siswa_rombel_id_fkey`), lalu tambahkan kembali dengan `ON DELETE RESTRICT`:  
     `ALTER TABLE public.siswa ADD CONSTRAINT siswa_rombel_id_fkey FOREIGN KEY (rombel_id) REFERENCES public.rombel(id) ON DELETE RESTRICT;`
7. **Pembaruan RLS & Permissions `public.rombel`:**
   - Hapus policy lama (`"Allow authenticated read for rombel"`, `"Allow admin full access for rombel"`).
   - `CREATE POLICY "Authenticated read rombel" ON public.rombel FOR SELECT TO authenticated USING (true);`
   - `CREATE POLICY "Admin manage rombel" ON public.rombel FOR ALL TO authenticated USING (public.is_admin((SELECT auth.uid()))) WITH CHECK (public.is_admin((SELECT auth.uid())));`
   - `REVOKE SELECT ON public.rombel FROM anon;`

---

## 5. Kontrak Validasi, Utilitas Murni & Server Actions

### A. Validasi Zod (`lib/validations/rombel.ts`)
- **`rombelFormSchema`:**
  - `nama`: `z.string().trim().min(2, ...).max(80, ...)`
  - `tingkat`: `z.coerce.number().int().min(0).max(6)`
  - `tahun_ajaran`: `z.string().trim().regex(/^\d{4}\/\d{4}$/, ...)` dengan `.refine` memastikan `tahunAkhir === tahunAwal + 1` (menolak mis. `2026/2028` atau `2027/2026`).
  - `wali_kelas_nama`: opsional/nullable trimmed string maks. 120 karakter (string kosong dinormalisasi ke `null`).
  - `kapasitas`: `z.coerce.number().int().min(1).max(100).default(28)`
  - `urutan`: `z.coerce.number().int().min(0).max(999).default(0)`
- **`createRombelSchema`**, **`updateRombelSchema`** (memvalidasi `rombelId` non-empty + payload), **`toggleArchiveRombelSchema`**, **`deleteRombelSchema`**, dan helper **`parseRombelFormData(formData: FormData)`**.

### B. Utilitas Murni (`lib/utils/rombel.ts`)
- **Tipe:**
  - `RombelRecord`: `{ id: string; nama: string; tingkat: number; tahun_ajaran: string; wali_kelas_nama: string | null; kapasitas: number; is_active?: boolean; urutan?: number; siswaCount?: number }`
  - `RombelOption`: `{ id: string; nama: string; tahun_ajaran?: string; is_active?: boolean; tingkat?: number; urutan?: number }`
  - `SiswaRombelRef`: `{ rombel_id?: string | null; kelompok?: string | null }`
- **Fungsi:**
  - `isRombelActive(rombel: { is_active?: boolean | null }): boolean`: mengembalikan `rombel.is_active !== false` (default aktif untuk backward compatibility).
  - `formatTingkatLabel(tingkat: number): string`: `0` $\rightarrow$ `'Khusus / Lintas Tingkat'`, `1..6` $\rightarrow$ `` `Tingkat ${tingkat} Madrasah Ibtidaiyah` ``.
  - `formatTingkatShortLabel(tingkat: number): string`: `0` $\rightarrow$ `'Khusus'`, `1..6` $\rightarrow$ `` `Kelas ${tingkat}` ``.
  - `sortRombels<T extends { tingkat?: number; urutan?: number; nama: string }>(rombels: T[]): T[]`: urutkan tingkat `1..6` lebih dulu dan `0` di paling akhir, lalu `urutan ASC`, lalu `nama ASC` (`localeCompare('id-ID', { numeric: true, sensitivity: 'base' })`).
  - `countSiswaInRombel(rombel: RombelOption, siswaList: SiswaRombelRef[], allRombels: RombelOption[]): number`:
    - Menghitung setiap siswa dengan `s.rombel_id === rombel.id`.
    - Untuk siswa legacy tanpa `rombel_id` (`!s.rombel_id && s.kelompok`), hanya mencocokkan nama secara *case-insensitive trimmed* pada **satu** rombel pemenang prioritas (rombel aktif lebih dulu, lalu `tahun_ajaran` terbesar, lalu urutan awal) sehingga tidak pernah terjadi *double-count* lintas tahun ajaran.
  - `resolveActiveRombelId(siswa: SiswaRombelRef, rombels: RombelOption[]): string`: mengembalikan `siswa.rombel_id` jika ada, atau fallback `id` rombel pemenang prioritas berdasarkan `siswa.kelompok` bila `!siswa.rombel_id`, atau `'NONE'`.
  - `hasMultipleTahunAjaran(rombels: Array<{ tahun_ajaran?: string }>): boolean`: cek apakah terdapat $>1$ nilai `tahun_ajaran` unik non-kosong.
  - `formatRombelOptionLabel(rombel: RombelOption, showTahunAjaran: boolean): string`: membentuk label `nama`, ditambah ` (tahun_ajaran)` jika `showTahunAjaran`, dan ` • Arsip` jika `!isRombelActive(rombel)`.
  - `getAvailableTahunAjaran(rombels: Array<{ tahun_ajaran?: string }>): string[]` & `getDefaultTahunAjaran(rombels: Array<{ tahun_ajaran?: string; is_active?: boolean }>): string`.

### C. Server Actions (`app/admin/siswa/actions.ts`)
Seluruh action wajib memanggil `requireAdminSession()` (`lib/auth/guard.ts`), memvalidasi payload dengan Zod, dan me-revalidate `'/admin/siswa'` serta `'/admin'`:
- `createRombelAction(formData)`: insert rombel baru (`is_active: true`), tangkap kode error Postgres `'23505'` dan kembalikan `{ success: false, message: 'Rombel dengan nama dan tahun ajaran tersebut sudah ada.' }`.
- `updateRombelAction(rombelId, formData)`: update `nama`, `tingkat`, `tahun_ajaran`, `wali_kelas_nama`, `kapasitas`, `urutan` pada `public.rombel` (trigger DB otomatis menyinkronkan `siswa.kelompok`), tangkap `'23505'` dengan pesan ramah.
- `toggleArchiveRombelAction(rombelId, isActive)`: ubah `is_active` menjadi `boolean` (diperbolehkan meski masih ada siswa).
- `deleteRombelAction(rombelId)`:
  1. Hitung siswa tertaut dengan `.from('siswa').select('id', { count: 'exact', head: true }).eq('rombel_id', rombelId)`.
  2. Jika `(count ?? 0) > 0`, tolak dengan `{ success: false, message: \`Rombel tidak dapat dihapus permanen karena masih memiliki ${count} siswa. Pindahkan siswa terlebih dahulu atau arsipkan rombel.\` }`.
  3. Lakukan `.delete().eq('id', rombelId)`, dan tangkap error Postgres `'23503'` (fallback *race condition* dari `ON DELETE RESTRICT`) dengan pesan ramah yang sama.
- **Guard Rombel Arsip pada Penetapan Siswa:**
  - `assignSiswaRombelAction(siswaId, rombelId)`: saat `rombelId` tidak `null`, fetch `id, nama, is_active`; tolak jika rombel tidak ditemukan atau `is_active === false` dengan pesan `'Rombel sudah diarsipkan dan tidak dapat menerima siswa baru.'`.
  - `createSiswaAction(formData)` & `importSiswaFromPendaftarAction(formData)`: validasi yang sama saat `rombel_id` dipilih; tolak jika rombel target `is_active === false`.

---

## 6. Rancangan UI Admin & Dasbor

1. **`components/admin/siswa/RombelFormDialog.tsx` & `MasterRombelGrid.tsx`:**
   - **Toolbar:** Tombol **"+ Tambah Rombel"**, dropdown filter **Tahun Ajaran** (`Semua Tahun Ajaran` + daftar tahun ajaran tersedia), serta toggle/checkbox **"Tampilkan Arsip (N)"** (default `false`).
   - **Kartu Rombel:** Menampilkan `nama`, badge **`Arsip`** bila `!isRombelActive(rombel)`, `tahun_ajaran`, `wali_kelas_nama`, label tingkat (`formatTingkatLabel(rombel.tingkat)`), indikator progres `siswaCount / kapasitas`, dan tombol aksi:
     - **Atur Rombel** (membuka `RombelFormDialog` mode edit lengkap).
     - **Arsipkan / Pulihkan** (AlertDialog konfirmasi; saat mengarsipkan rombel dengan `siswaCount > 0`, pesan menjelaskan bahwa `N` siswa tetap tercatat di rombel ini namun rombel tidak dapat dipilih untuk siswa baru).
     - **Hapus** (jika `siswaCount > 0`, tombol dinonaktifkan/memberi keterangan jelas bahwa rombel masih memiliki siswa; jika `siswaCount === 0`, membuka AlertDialog konfirmasi sebelum memanggil `deleteRombelAction`).
   - **Dialog Form (`RombelFormDialog`):** Mendukung mode `create` dan `edit` dengan field `Nama Rombel`, `Tingkat` (`1`–`6` dan `0` *Khusus / Lintas Tingkat*), `Tahun Ajaran`, `Nama Guru Wali Kelas`, `Kapasitas` (`1..100`), dan `Urutan` (`0..999`), seluruh input mematuhi ukuran sentuh mobile (`h-10 text-sm sm:h-8 sm:text-xs`).
2. **`app/admin/siswa/page.tsx` & `KelolaSiswaClient.tsx`:**
   - `app/admin/siswa/page.tsx` mengetikkan data secara ketat (tanpa `any`), mengurutkan rombel via `sortRombels`, dan menghitung `siswaCount` via `countSiswaInRombel`.
   - `KelolaSiswaClient.tsx` menghitung metrik **`Rombel Aktif`** hanya dari rombel aktif, dan dropdown pada dialog **Tambah Siswa Baru** hanya menampilkan rombel aktif (`formatRombelOptionLabel`).
3. **`SiswaTable.tsx`, `SiswaMobileCard.tsx`, `ImportPendaftarList.tsx`:**
   - `SiswaTable` & `SiswaMobileCard`: dropdown ubah rombel menampilkan rombel aktif (`isRombelActive(r)`), dan menyertakan rombel arsip milik siswa tersebut sebagai opsi `disabled` berlabel `• Arsip` bila siswa saat ini tertaut ke rombel arsip. Pencocokan nilai aktif memakai `resolveActiveRombelId` dan filter `SiswaTable` mencocokkan `rombel_id` (fallback `kelompok` hanya saat `!s.rombel_id`).
   - `ImportPendaftarList`: dropdown dan pencocokan otomatis `diterima_di_kelas` hanya menggunakan rombel aktif.
4. **`app/admin/page.tsx` & `components/admin/dashboard/DashboardMetricCards.tsx`:**
   - Query `rombel` di `app/admin/page.tsx` memfilter `.eq('is_active', true)` dan menghitung `siswaCount` dengan `countSiswaInRombel` + `sortRombels`.
   - `DashboardMetricCards.tsx` mengganti teks statis `{rombelSummary.totalRombel} Rombel (1A - 6B)` menjadi `{rombelSummary.totalRombel} Rombel Aktif`.

---

## 7. Batasan & Verifikasi Wajib

- **Git Branch:** `feat/fase-2a-custom-rombel-crud` dibuat dari `development`.
- **TDD First:** Tulis unit/component test Vitest sebelum implementasi produksi pada tiap tugas.
- **Strict TypeScript:** Hindari `any` pada kode produksi maupun interface baru.
- **Standar UI Mobile:** Input form `h-10 text-sm sm:h-8 sm:text-xs`, horizontal pill tabs `shrink-0 whitespace-nowrap min-w-max px-4`, tidak menaruh ikon pada baris key-value record sheet.
- **Verifikasi Akhir:** `npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, dan `npm run build` wajib lulus seluruhnya tanpa error sebelum klaim selesai.
