# Fase 2B-2 — Master Kategori Dinamis untuk Kalender Akademik & Berita (Design Spec)

> **Tanggal:** 31 Desember 2026
> **Status:** Draf untuk Review & Persetujuan
> **Branch Target:** `feat/fase-2b-2-master-kategori-kalender-berita` (dibuat dari `development`)
> **Konteks:** Lanjutan PR 2B-1 (`29e6836`, PR #40), merujuk [ANALISA_WORKSHOP_20.md](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/docs/ANALISA_WORKSHOP_20.md) (Poin #7 & sisa Poin #11) dan kontrak lanjutan [2026-12-04-fase-2b-master-kategori-dinamis-design.md](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/docs/superpowers/specs/2026-12-04-fase-2b-master-kategori-dinamis-design.md) (§8).

---

## Ringkasan Fondasi Database (Tanpa Migrasi Baru)

Seluruh skema, seed, index, dan trigger database yang dibutuhkan Fase 2B-2 **sudah tersedia** dari migrasi [20261204120000_master_kategori_dinamis.sql](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/supabase/migrations/20261204120000_master_kategori_dinamis.sql), sehingga PR 2B-2 **tidak memerlukan migrasi database baru**:

- Tabel `public.master_kategori` sudah memiliki seed awal **13 kategori** modul `'kalender'` dan **5 kategori** modul `'berita'` (plus auto-import nilai unik eksisting dari `kalender_akademik`).
- Kolom opsional/nullable `public.berita.kategori TEXT` sudah ditambahkan, beserta index `idx_berita_kategori` dan `idx_kalender_akademik_kategori`.
- Trigger `sync_modul_kategori_on_rename` sudah otomatis menyinkronkan:
  - `kalender_akademik.kategori` & `kalender_akademik.warna` saat `nama` atau `warna` kategori `'kalender'` diperbarui di `master_kategori`.
  - `berita.kategori` saat `nama` kategori `'berita'` diperbarui di `master_kategori`.
- Trigger `prevent_delete_used_master_kategori` sudah menolak penghapusan permanen kategori yang masih dipakai oleh `>= 1` baris di `kalender_akademik` maupun `berita` (`ERRCODE = '23503'`).
- Komponen reusable [DynamicCategoryCombobox.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/admin/shared/DynamicCategoryCombobox.tsx), [ManageKategoriDialog.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/admin/shared/ManageKategoriDialog.tsx), service [lib/services/kategori.ts](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/lib/services/kategori.ts), dan Server Actions [app/admin/actions/kategori.ts](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/app/admin/actions/kategori.ts) sudah siap digunakan.

---

## 1. Tujuan, Goals, Non-Goals & Anti-Goals

### Goals
1. **Integrasi Penuh Kalender Akademik (`modul = 'kalender'`):**
   - Mengganti dropdown statis `availableCategories` pada form admin Tambah & Edit Kegiatan dengan `DynamicCategoryCombobox` (`showColorPicker`), termasuk Quick Category Pills dinamis dari `master_kategori` dan sinkronisasi hex `warna`.
   - Meneruskan daftar kategori & token warna WCAG AA dari server ke daftar admin (`/admin/kalender`), halaman publik (`/kalender-akademik` beserta 4 sub-view & header), dan halaman cetak A4 1 tahun (`/kalender-akademik/cetak`).
2. **Penguatan RBAC, Validasi & Revalidation Kalender (`app/admin/kalender/actions.ts`):**
   - Menambahkan guard `requireAdminSession(KATEGORI_ALLOWED_ROLES)` (`['super_admin', 'admin', 'admin_tu']`) pada `createKegiatanAction`, `updateKegiatanAction`, dan `deleteKegiatanAction` agar setara dengan standar PR 2B-1.
   - Menambahkan validasi payload terstruktur, resolusi `warna` dari `master_kategori` di sisi server, pencatatan `recordAuditLog(...)`, serta `revalidatePath` untuk `/admin/kalender`, `/kalender-akademik`, dan `/kalender-akademik/cetak`.
3. **Integrasi Penuh Berita (`modul = 'berita'`, Opsi A — Penuh & Terpadu dengan Arsip):**
   - Menambahkan field `kategori` opsional (`allowClear`) pada form admin Tambah (direfactor ke `TambahBeritaForm.tsx` di balik Server Component wrapper) & Edit Berita.
   - Menambahkan dropdown filter kategori & badge kategori berwarna pada `/admin/berita` (`BeritaTable` & `BeritaMobileCard`).
   - Menambahkan filter `?kategori=` di `/berita` yang bekerja penuh & terpadu di **kedua tab** (`Berita Terbaru` dan `Arsip Berita`, dapat dikombinasikan dengan `?tahun`, `?bulan`, `?q`, dan `?page`).
   - Menampilkan badge kategori berwarna pada `NewsCard` (termasuk Beranda `/`) dan halaman detail `/berita/[id]` (dengan tautan kembali menuju daftar berita terfilter kategori).

### Non-Goals
- **Tidak membuat migrasi SQL baru.**
- **Tidak menambah dependency npm baru.**
- **Tidak mem-backfill paksa berita lama yang `kategori = NULL`**: berita eksisting tetap valid dan tampil rapi tanpa badge kategori.
- **Tidak membuat halaman terpisah `/admin/kategori`**: pengelolaan tetap dilakukan dari tombol `Kelola` (`ManageKategoriDialog`) di dalam `DynamicCategoryCombobox`.
- **Tidak mengubah struktur export `.xlsx` atau `.ics` Kalender Akademik**: kolom `kategori` sudah berupa `TEXT`, sehingga otomatis ikut mencerminkan nama kategori dinamis.

### Anti-Goals
- **Nol breaking change** pada signature helper dan prop komponen eksisting: parameter/prop `categories` (atau `initialCategories`) selalu bersifat opsional agar seluruh test lama tetap kompatibel.
- **Nol CSS class dinamis yang rawan ter-purge Tailwind**: seluruh kelas badge warna wajib berasal dari peta literal token Tailwind WCAG AA (`KATEGORI_COLOR_TOKENS` / `COLOR_TOKEN_TO_STYLE`).
- **Nol bypass RBAC** pada mutasi Kalender Akademik (`createKegiatanAction`, `updateKegiatanAction`, `deleteKegiatanAction`) karena penggunaan `createAdminClient()` selalu didahului `requireAdminSession(KATEGORI_ALLOWED_ROLES)`.
- **Nol wildcard injection (`%`, `_`, `\`)** saat memfilter `?kategori=` pada query Supabase halaman publik `/berita`.
- **Nol pemblokiran edit kegiatan lama** yang kebetulan memakai kategori berstatus `is_active = false` (admin tetap bisa memperbarui tanggal/judul/deskripsi kegiatan historis).

---

## 2. Pendekatan yang Dipertimbangkan & Dipilih (Approaches)

| Pendekatan | Deskripsi | Trade-off | Keputusan |
| :--- | :--- | :--- | :--- |
| **Pendekatan 1: Perluas Helper + Prop Opsional `categories?: MasterKategoriRecord[]`** | Perluas `getCategoryConfig(kategori, categories?)` & `getCategoryBadgeClasses(kategori, categories?)` di `lib/constants/calendar.ts`, fetch `getCategoriesByModul(...)` sekali di tiap Server Component halaman lalu teruskan sebagai prop opsional `categories?` ke komponen anak (Kalender & Berita), plus perkuat RBAC & revalidation pada `app/admin/kalender/actions.ts`. | Menyentuh beberapa komponen anak untuk meneruskan prop opsional `categories?`, tetapi 100% *backward-compatible*, berjalan mulus di Server Component (`KalenderPrintView`, `NewsSection`), nol fetch tambahan di client, dan konsisten persis dengan pola PR 2B-1 (Galeri, Ruang Perspektif, Prestasi). | **Dipilih** |
| **Pendekatan 2: React Context (`KalenderCategoryProvider`) di Client + Prop di Server/Print** | Membungkus `KalenderAkademik` & `KalenderManagement` dengan React Context agar sub-komponen client membaca kategori tanpa prop drilling. | Mengurangi prop di komponen client, namun `KalenderPrintView` dan `NewsSection` adalah Server Component sehingga tetap butuh jalur prop terpisah, serta memperkenalkan pola Context baru yang tidak dipakai di modul PR 2B-1 lainnya. | Ditolak |
| **Pendekatan 3: Andalkan `kalender_akademik.warna` (Hex Inline) Tanpa Meneruskan `master_kategori`** | Tidak meneruskan daftar `master_kategori` ke view kalender; warna indikator diambil langsung dari kolom `event.warna`. | Perubahan file paling minim, tetapi badge kategori kustom kehilangan kelas Tailwind WCAG AA (light & dark mode) karena tabel `kalender_akademik` hanya menyimpan hex `warna` (bukan `color_token`), dan urutan kategori filter tidak dapat mengikuti `master_kategori.urutan`. | Ditolak |

---

## 3. Kontrak Modul 1 — Kalender Akademik

### 3.1 Resolusi Warna & Utilitas ([lib/constants/calendar.ts](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/lib/constants/calendar.ts))
- Tambahkan peta literal `COLOR_TOKEN_TO_STYLE: Record<KategoriColorToken, Omit<CategoryStyleConfig, 'label'>>` untuk seluruh 13 token WCAG AA (`rose`, `red`, `amber`, `emerald`, `teal`, `cyan`, `sky`, `blue`, `indigo`, `purple`, `fuchsia`, `pink`, `slate`), berisi:
  - `bgClass`, `borderClass`, `textClass` (light mode)
  - `darkBgClass`, `darkBorderClass`, `darkTextClass` (dark mode)
  - `dotColor` (hex default token)
  Seluruh string kelas Tailwind ditulis literal agar aman dari purging.
- Perluas fungsi helper (tetap *backward-compatible*):
  - `getCategoryConfig(kategori?: string | null, categories?: MasterKategoriRecord[]): CategoryStyleConfig`
    Urutan prioritas resolusi:
    1. Jika `categories` diberikan dan ada kecocokan *case-insensitive trimmed* terhadap `item.nama`, bangun `CategoryStyleConfig` dari `COLOR_TOKEN_TO_STYLE[matched.color_token]` (fallback `slate` bila token tidak dikenal), `label: matched.nama`, dan `dotColor` dari `matched.warna` jika memenuhi format `/^#[0-9a-fA-F]{6}$/` (jika tidak, gunakan `dotColor` token).
    2. Jika tidak ditemukan di `categories`, cek kecocokan *exact* lalu *case-insensitive* pada `calendarCategoryConfigs` (13 preset bawaan).
    3. Fallback ke `{ ...defaultCategoryConfig, label: trimmed }`.
  - `getCategoryBadgeClasses(kategori?: string | null, categories?: MasterKategoriRecord[]): string`
    Memanggil `getCategoryConfig(kategori, categories)` lalu merangkai seluruh 6 kelas light + dark.
  - Tambahkan helper baru `resolveCalendarCategoryColorHex(kategori: string, categories?: MasterKategoriRecord[]): string`:
    Mengembalikan hex valid dari `matched.warna` bila kategori cocok di `categories`, atau fallback ke `getCategoryConfig(kategori, categories).dotColor`.
- Pertahankan seluruh export lama (`calendarCategoryConfigs`, `defaultCategoryConfig`, `categoryColors`, `availableCategories`).

### 3.2 Server Actions & Keamanan ([app/admin/kalender/actions.ts](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/app/admin/kalender/actions.ts))
- Pada ketiga action (`createKegiatanAction`, `updateKegiatanAction`, `deleteKegiatanAction`):
  - Bungkus dalam `try/catch` dan panggil `const ctx = await requireAdminSession(KATEGORI_ALLOWED_ROLES)` (`['super_admin', 'admin', 'admin_tu']`). Bila melempar error, kembalikan `{ success: false, message: err instanceof Error ? err.message : 'Akses ditolak.' }` (konsisten dengan [app/admin/actions/kategori.ts](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/app/admin/actions/kategori.ts) dan `app/admin/siswa/actions.ts`).
  - Gunakan `const admin = await createAdminClient()` setelah guard RBAC lolos (selaras dengan pola `actions/kategori.ts`, `berita/actions.ts`, `galeri/actions.ts`, `akademik/actions.ts`).
  - Catat `recordAuditLog(admin, { userId: ctx.user.id, tableName: 'kalender_akademik', action: 'INSERT' | 'UPDATE' | 'DELETE', recordId, oldData, newData })`.
  - Panggil `revalidateKalenderRoutes()` yang merevalidasi:
    - `revalidatePath('/admin/kalender')`
    - `revalidatePath('/kalender-akademik')`
    - `revalidatePath('/kalender-akademik/cetak')`
- Validasi payload (`createKegiatanAction` & `updateKegiatanAction`):
  - `judul`, `tanggal`, `kategori` wajib non-kosong setelah `trim()` (pesan error tetap: `"Judul, tanggal, dan kategori wajib diisi."` agar kontrak test eksisting terjaga).
  - `kategori` maksimal 60 karakter.
  - Jika `tanggal_berakhir` diisi, pastikan `tanggal_berakhir >= tanggal`.
  - `kegiatanId` pada `updateKegiatanAction` & `deleteKegiatanAction` wajib integer positif.
  - **Tidak memblokir kategori nonaktif/legacy di Server Action admin:** selaras dengan konvensi PR 2B-1 (`galeri`, `prestasi`, dan editor admin `ruang_perspektif`), pembatasan `isValidActiveCategoryForModul` hanya berlaku untuk form **publik** (`/ruang-perspektif/kirim`). Action admin (`createKegiatanAction`, `updateKegiatanAction`, `createBeritaAction`, `updateBeritaAction`) cukup memvalidasi wajib/opsional dan panjang `<= 60` karakter — combobox UI (`DynamicCategoryCombobox`) sudah menyembunyikan kategori nonaktif dari pilihan baru, sementara data historis & test eksisting (mis. `'Nasional'`) tetap aman.
- **Resolusi `warna` di sisi server:**
  - Cari kecocokan *case-insensitive trimmed* `data.kategori` pada tabel `master_kategori` (`eq('modul', 'kalender')`).
  - Jika ditemukan dan `warna` valid (`/^#[0-9a-fA-F]{6}$/`), gunakan `warna` resmi dari `master_kategori`.
  - Jika tidak ditemukan (mis. kategori legacy atau fallback), gunakan hex `warna` dari `formData` bila valid, else fallback `#3b82f6`.

### 3.3 Form Admin Tambah & Edit Kegiatan
- **[app/admin/kalender/tambah/page.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/app/admin/kalender/tambah/page.tsx):**
  - Ubah menjadi `async` Server Component, panggil `const categories = await getCategoriesByModul('kalender', { includeInactive: true })`, dan teruskan `<TambahKegiatanForm categories={categories} />`.
- **[app/admin/kalender/edit/[id]/page.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/app/admin/kalender/edit/%5Bid%5D/page.tsx):**
  - Fetch `categories = await getCategoriesByModul('kalender', { includeInactive: true })` secara paralel dengan query `kalender_akademik`, lalu teruskan ke `<EditKegiatanForm kegiatan={kegiatan} categories={categories} />`.
- **[TambahKegiatanForm.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/app/admin/kalender/tambah/TambahKegiatanForm.tsx) & [EditKegiatanForm.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/app/admin/kalender/edit/%5Bid%5D/EditKegiatanForm.tsx):**
  - Terima prop opsional `categories?: MasterKategoriRecord[]` dan kelola state lokal `categoryList` (sinkron melalui `onCategoriesChange={setCategoryList}` saat admin menambah, mengedit, me-rename, atau menonaktifkan kategori via combobox / `ManageKategoriDialog`).
  - Ganti `<Select>` statis dengan:
    ```tsx
    <DynamicCategoryCombobox
      id="kategori-select"
      modul="kalender"
      name="kategori"
      showColorPicker
      value={selectedKategori}
      onChange={setSelectedKategori}
      categories={categoryList}
      onCategoriesChange={setCategoryList}
      placeholder="Pilih kategori kegiatan"
    />
    ```
  - Pertahankan **Quick Category Pills** di bawah combobox menggunakan maksimal 6 kategori **aktif** teratas dari `categoryList` (diurutkan dengan `sortKategoriItems`), dilengkapi dot warna dari `getCategoryConfig(cat, categoryList).dotColor`.
  - Hidden input warna memakai `resolveCalendarCategoryColorHex(selectedKategori, categoryList)`.
  - Kartu *Live Preview* memakai `getCategoryConfig(selectedKategori, categoryList)` dan `getCategoryBadgeClasses(selectedKategori, categoryList)`.
  - Default `selectedKategori` pada `TambahKegiatanForm`: kategori aktif pertama dari `categoryList` (fallback `availableCategories[0] || 'Libur Umum'`).

### 3.4 Daftar Admin, Halaman Publik & Cetak A4 Kalender
- **Admin List:**
  - [app/admin/kalender/page.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/app/admin/kalender/page.tsx): fetch `kegiatan` dan `categories = await getCategoriesByModul('kalender', { includeInactive: true })` paralel (`Promise.all`), teruskan `categories` ke `KalenderManagement`.
  - [KalenderManagement.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/admin/kalender/KalenderManagement.tsx): terima prop opsional `categories?: MasterKategoriRecord[]`. Bangun daftar pill filter melalui `mergeKategoriTabs(categories, initialKegiatan.map((k) => k.kategori))` bila `categories` tersedia (fallback ke kategori unik data jika tidak dikirim). Gunakan `getCategoryConfig(cat, categories)` untuk dot warna, serta teruskan `categories` ke `KalenderTable` dan `KalenderMobileList`.
  - [KalenderTable.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/admin/kalender/KalenderTable.tsx) & [KalenderMobileList.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/admin/kalender/KalenderMobileList.tsx): terima prop opsional `categories?: MasterKategoriRecord[]`, gunakan `getCategoryConfig(item.kategori, categories)` dan `getCategoryBadgeClasses(item.kategori, categories)`.
- **Publik (`/kalender-akademik`):**
  - [app/kalender-akademik/page.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/app/kalender-akademik/page.tsx): fetch `events` dan `categories = await getCategoriesByModul('kalender', { includeInactive: true })` paralel (`Promise.all`), teruskan `initialCategories={categories}` ke `KalenderAkademik`.
  - [KalenderAkademik.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/kalender/KalenderAkademik.tsx):
    - Terima prop opsional `initialCategories?: MasterKategoriRecord[]`.
    - Daftar filter pill publik (`categories` prop ke `CalendarHeaderBar`) hanya menampilkan kategori yang **benar-benar ada di `events`** (diurutkan sesuai urutan `master_kategori` — `urutan ASC` lalu alfabetis; bila `events` kosong, fallback ke kategori aktif dari `initialCategories` atau `availableCategories`) sehingga pengunjung tidak mengklik chip kosong.
    - Teruskan `masterCategories={initialCategories}` ke `CalendarHeaderBar`, `CalendarGridView`, `CalendarAgendaView`, `EventDetailModal`, dan `UpcomingEventsSection`.
  - Perbarui [CalendarHeaderBar.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/kalender/CalendarHeaderBar.tsx), [CalendarGridView.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/kalender/CalendarGridView.tsx), [CalendarAgendaView.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/kalender/CalendarAgendaView.tsx), [EventDetailModal.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/kalender/EventDetailModal.tsx), dan [UpcomingEventsSection.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/kalender/UpcomingEventsSection.tsx) untuk menerima `masterCategories?: MasterKategoriRecord[]` dan menggunakan `getCategoryConfig(kategori, masterCategories)` / `getCategoryBadgeClasses(kategori, masterCategories)` agar warna kustom & dark mode lolos kontras WCAG AA.
- **Cetak A4 1 Tahun (`/kalender-akademik/cetak`):**
  - [app/kalender-akademik/cetak/page.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/app/kalender-akademik/cetak/page.tsx): fetch `categories = await getCategoriesByModul('kalender', { includeInactive: true })` paralel dengan query event, teruskan ke `KalenderPrintView`.
  - [KalenderPrintView.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/kalender/KalenderPrintView.tsx): terima prop opsional `categories?: MasterKategoriRecord[]`, urutkan daftar **Legenda Kategori** mengikuti urutan `master_kategori` (fallback alfabetis), dan gunakan `getCategoryConfig(cat, categories)` pada legenda serta baris tabel agenda.

---

## 4. Kontrak Modul 2 — Berita (Opsi A: Penuh & Terpadu dengan Arsip)

### 4.1 Utilitas URL & Query Berita ([lib/utils/berita-archive.ts](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/lib/utils/berita-archive.ts))
- Perluas interface `BeritaQueryState` dan `RawBeritaSearchParams` dengan field opsional:
  `kategori?: string` (pada `RawBeritaSearchParams`: `kategori?: string | string[]`).
- Konstanta panjang maksimum `MAX_KATEGORI_LENGTH = 60`.
- `parseBeritaSearchParams(params)`:
  - Ambil nilai pertama `params.kategori`, lakukan `trim()`, potong atau abaikan bila kosong (menjadi `undefined`), serta batasi maksimal 60 karakter.
  - Pertahankan `kategori` di **kedua tab** (`terbaru` dan `arsip`).
- `buildBeritaUrl(state)`:
  - Jika `state.kategori?.trim()` non-kosong, set `params.set('kategori', state.kategori.trim())`.
  - Tetap omit parameter default (`tab=terbaru`, `page=1`, `q=''`, `kategori=''`).
- Tambahkan fungsi helper murni `escapeIlikeExact(value: string): string`:
  - Meng-escape karakter khusus SQL `LIKE`/`ILIKE`: `\`, `%`, `_` (`value.replace(/[\\%_]/g, '\\$&')`) sehingga filter `.ilike('kategori', escapeIlikeExact(state.kategori))` melakukan pencocokan *exact case-insensitive* yang aman dari wildcard injection.

### 4.2 Server Actions Berita ([app/admin/berita/actions.ts](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/app/admin/berita/actions.ts))
- Perluas `updateBeritaSchema` dan `UpdateBeritaData`:
  `kategori: z.string().trim().max(60, "Nama kategori maksimal 60 karakter").nullable().optional()`
  - Saat `dataToUpdate.kategori !== undefined`, normalisasi string kosong (`""`) menjadi `null` sebelum dikirim ke `.update(...)`.
  - Jika `dataToUpdate.kategori === undefined`, **jangan** sertakan properti `kategori` ke payload update agar pemanggil lama yang hanya mengubah teks/status tidak menimpa kategori berita yang sudah tersimpan.
  - Selaras dengan konvensi PR 2B-1 pada action admin lain (`galeri`, `prestasi`), `createBeritaAction` dan `updateBeritaAction` **tidak** memanggil `isValidActiveCategoryForModul`; validasi server dibatasi pada tipe string dan panjang maksimal 60 karakter.
- Pada `createBeritaAction(formData)`:
  - Baca `const rawKategori = (formData.get('kategori') as string | null)?.trim() || null;`.
  - Validasi panjang maksimal 60 karakter bila tidak `null` (`{ success: false, message: "Nama kategori maksimal 60 karakter." }`).
  - Sertakan `kategori: rawKategori` pada objek `.insert(...)` ke tabel `berita`.
  - Revalidasi tetap via `revalidateBeritaRoutes()` (sudah mencakup `/admin/berita`, `/admin`, `/berita`, `/`).

### 4.3 Form Admin Tambah & Edit Berita
- **Refactor Tambah Berita (`app/admin/berita/tambah/`):**
  - Ekstrak komponen client saat ini ke `app/admin/berita/tambah/TambahBeritaForm.tsx` dengan prop opsional `{ categories?: MasterKategoriRecord[] }`.
  - Ubah [app/admin/berita/tambah/page.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/app/admin/berita/tambah/page.tsx) menjadi `async` Server Component yang memanggil `const categories = await getCategoriesByModul('berita', { includeInactive: true })` dan merender `<TambahBeritaForm categories={categories} />`.
  - Pada `TambahBeritaForm.tsx`:
    - Tambahkan `kategori: z.string().max(60, "Nama kategori maksimal 60 karakter").optional()` ke `newsFormSchema` (default `""`).
    - Simpan state `categoryList` dari prop `categories`.
    - Di dalam Card **"Pengaturan Publikasi"** (bersama `Status Publikasi` dan `Tanggal Terbit`), tambahkan field **Kategori Berita (Opsional)** memakai:
      ```tsx
      <DynamicCategoryCombobox
        modul="berita"
        allowClear
        placeholder="Pilih kategori berita (opsional)"
        value={field.value || ''}
        onChange={field.onChange}
        categories={categoryList}
        onCategoriesChange={setCategoryList}
        disabled={isSubmitting}
      />
      ```
    - Kirim `fd.append('kategori', data.kategori?.trim() || '')` saat submit.
  - Perbarui test `app/admin/berita/tambah/__tests__/page.test.tsx` agar menguji `TambahBeritaForm` (dan/atau Server Component wrapper).
- **Edit Berita (`app/admin/berita/edit/`):**
  - [app/admin/berita/edit/[id]/page.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/app/admin/berita/edit/%5Bid%5D/page.tsx): fetch `categories = await getCategoriesByModul('berita', { includeInactive: true })` paralel dengan fetch detail berita dan teruskan `<EditForm berita={berita} categories={categories} />`.
  - [app/admin/berita/edit/EditForm.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/app/admin/berita/edit/EditForm.tsx):
    - Tambah `kategori?: string | null` pada `BeritaData`.
    - Tambah `kategori: z.string().max(60, "Nama kategori maksimal 60 karakter").optional()` pada `editNewsFormSchema`, default `berita.kategori || ''`.
    - Tambahkan `<DynamicCategoryCombobox modul="berita" allowClear ... />` pada area metadata (di samping Status & Tanggal Terbit).
    - Kirim `kategori: data.kategori?.trim() || null` ke `updateBeritaAction`.

### 4.4 Daftar Admin Berita (`app/admin/berita/page.tsx`, `BeritaTable.tsx`, `BeritaMobileCard.tsx`)
- **[app/admin/berita/page.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/app/admin/berita/page.tsx):**
  - Tambahkan `kategori` ke `.select('id, judul, ringkasan, tanggal_terbit, image_url, status, kategori')`.
  - Panggil `getCategoriesByModul('berita', { includeInactive: true })` paralel dengan query `berita` (setelah cek auth user).
  - Teruskan `categories` ke `<BeritaTable berita={...} categories={categories} />`.
- **[BeritaMobileCard.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/admin/berita/BeritaMobileCard.tsx):**
  - Tambah `kategori?: string | null` pada `BeritaItem`.
  - Terima prop opsional `categories?: MasterKategoriRecord[]`.
  - Tampilkan badge kategori berwarna (`getKategoriBadgeClasses(item.kategori, categories)`) bila `item.kategori` terisi (tanpa ikon tambahan pada baris metadata/key-value).
- **[BeritaTable.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/admin/berita/BeritaTable.tsx):**
  - Terima prop opsional `categories?: MasterKategoriRecord[]`.
  - Tambahkan state `kategoriFilter` (`'ALL'` | `'NONE'` | nama kategori).
  - Di toolbar sebelah kotak pencarian, tambahkan `<Select>` filter kategori (`h-10 text-sm sm:h-9 sm:text-xs rounded-xl bg-card border-border/80`, mematuhi touch safety mobile `GEMINI.md`) berisi:
    - `Semua Kategori` (`'ALL'`)
    - Opsi kategori dari `mergeKategoriTabs(categories, berita.map((b) => b.kategori))`
    - `Tanpa Kategori` (`'NONE'`) bila ada minimal 1 berita dengan `kategori` null/kosong.
  - Perbarui filter `filteredBerita`:
    - Cocokkan `statusFilter`.
    - Cocokkan `kategoriFilter` (`'NONE'` → `!item.kategori?.trim()`; selain `'ALL'` → perbandingan *case-insensitive trimmed*).
    - Cocokkan `searchQuery` pada `judul`, `ringkasan`, dan `kategori`.
  - Pada tabel desktop, tampilkan badge kategori berwarna (`getKategoriBadgeClasses(item.kategori, categories)`) di dalam kolom Judul & Ringkasan (tepat di bawah atau samping judul) hanya jika `item.kategori` terisi.
  - Pada tombol *Reset Filter* di empty state, reset juga `kategoriFilter` ke `'ALL'`.
  - Teruskan `categories` ke `BeritaMobileCard`.

### 4.5 Tampilan Publik Berita (`/berita`, `/berita/[id]`, dan Beranda `/`)
- **Halaman `/berita` ([app/berita/page.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/app/berita/page.tsx)):**
  - Fetch `categories = await getCategoriesByModul('berita', { includeInactive: true })` paralel dengan query metadata.
  - Perluas query metadata menjadi `.select('status, tanggal_terbit, kategori').in('status', ['terbit', 'arsip'])`.
  - Hitung `activeTabRows` (`terbit` bila `tab === 'terbaru'`, `arsip` bila `tab === 'arsip'`) dan bentuk `categoryOptions = mergeKategoriTabs(categories, activeTabRows.map((row) => row.kategori))` **dari baris yang belum difilter `state.kategori`** agar seluruh pill kategori tetap terlihat saat berpindah kategori. Hanya tampilkan baris pill filter kategori bila `categoryOptions.length > 0`.
  - *(Keputusan Minor — Agen)* Saat `state.kategori` aktif, scope `terbaruCount`, `arsipCount`, dan `yearStats` (beserta jumlah per tahun/bulan di `BeritaArchiveNav`) menggunakan baris `metaRows` yang cocok *case-insensitive trimmed* terhadap `state.kategori`, agar pengguna tidak melihat angka tab/periode yang menyesatkan lalu berakhir pada halaman kosong. Saat `state.kategori` tidak aktif, perhitungan tetap memakai seluruh `metaRows`. Perilaku `?q=` tidak diubah.
  - Pada `createFilteredQuery`: bila `state.kategori` terisi, tambahkan `.ilike('kategori', escapeIlikeExact(state.kategori))`.
  - Pada `fetchPaginatedBerita`: tambahkan `kategori` ke `.select('id, judul, ringkasan, image_url, tanggal_terbit, penulis_id, created_at, status, kategori')`.
  - Pada form pencarian `<form method="GET" action="/berita">`: pertahankan `<input type="hidden" name="kategori" value={state.kategori} />` bila `state.kategori` aktif (tetap tanpa `page` agar hasil pencarian kembali ke halaman 1).
  - Pada Empty State: perbarui pesan & tombol reset agar sadar saat filter `state.kategori` aktif (menampilkan nama kategori dan tautan reset ke `buildBeritaUrl({ tab: state.tab, tahun: state.tahun, bulan: state.bulan, q: state.q })` atau `/berita`).
  - Teruskan `categoryOptions` dan `categories` ke `BeritaArchiveNav`, serta `categories` ke `NewsCard`.
- **[BeritaArchiveNav.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/berita/BeritaArchiveNav.tsx):**
  - Tambah prop opsional `categories?: MasterKategoriRecord[]` dan `categoryOptions?: string[]`.
  - Pertahankan `kategori: state.kategori` di seluruh tautan pindah tab (`Berita Terbaru` / `Arsip Berita`), `Semua Tahun`, tahun tertentu, `Semua Bulan`, dan bulan tertentu (selalu reset `page` ke 1).
  - Tambahkan baris pill filter **Kategori** (swipeable horizontal dengan `shrink-0 whitespace-nowrap min-w-max px-4`) bila `categoryOptions && categoryOptions.length > 0`:
    - Pill `Semua Kategori` (`buildBeritaUrl({ tab: state.tab, tahun: state.tahun, bulan: state.bulan, q: state.q })`)
    - Pill per kategori dengan dot warna dari `getKategoriColorStyle(matched?.color_token, matched?.warna).dotColor` dan tautan `buildBeritaUrl({ tab: state.tab, tahun: state.tahun, bulan: state.bulan, q: state.q, kategori: kat })`.
    - Status aktif dicocokkan *case-insensitive trimmed*.
- **[BeritaPagination.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/berita/BeritaPagination.tsx):**
  - Sudah menggunakan `buildBeritaUrl({ ...state, page })`, sehingga parameter `kategori` otomatis terjaga saat berpindah halaman.
- **[NewsSection.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/home/NewsSection.tsx) & [NewsCard.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/components/home/NewsCard.tsx):**
  - `NewsSection`: tambahkan `kategori` ke `.select('id, judul, ringkasan, image_url, tanggal_terbit, penulis_id, created_at, kategori')`, fetch `categories = await getCategoriesByModul('berita', { includeInactive: true })` paralel (`Promise.all`), teruskan `categories` ke `NewsCard`.
  - `NewsCard`: tambah `kategori?: string | null` pada `NewsItem` dan prop opsional `categories?: MasterKategoriRecord[]`. Jika `item.kategori?.trim()` ada, tampilkan `<Badge variant="outline">` dengan `getKategoriBadgeClasses(item.kategori, categories)` di area metadata kartu (bersama tanggal terbit).
- **Detail Berita ([app/berita/[id]/page.tsx](file:///c:/Chill/Sanbercode/Project/mim-pk-dimoro/app/berita/%5Bid%5D/page.tsx)):**
  - Fetch `categories = await getCategoriesByModul('berita', { includeInactive: true })` paralel dengan query terkait.
  - Bila `berita.kategori?.trim()` ada, tampilkan badge kategori berwarna (`getKategoriBadgeClasses(berita.kategori, categories)`) yang dibungkus `<Link href={buildBeritaUrl({ tab: isArchived ? 'arsip' : 'terbaru', kategori: berita.kategori })}>`.

---

## 5. Yang Diserahkan ke Builder & Verifikasi Wajib

### Diserahkan ke Builder
- Penataan visual halus penempatan badge kategori di dalam baris tabel desktop (`BeritaTable`), kartu mobile (`BeritaMobileCard`), dan `NewsCard` (selama mematuhi aturan mobile-first `GEMINI.md`: input/select `h-10 text-sm sm:h-9 sm:text-xs`, pill tab `shrink-0 whitespace-nowrap min-w-max px-4`, dan tanpa ikon pada baris key-value record sheet).
- Detail penyusunan helper mock Supabase dan `getCategoriesByModul` di file-file test.
- Urutan pemecahan task implementasi saat masuk skill `writing-plans`.

### Verifikasi Wajib Sebelum Selesai (saat implementasi nanti)
- **TDD First:**
  - Unit test baru/pembaruan:
    - `lib/constants/__tests__/calendar.test.ts` (resolusi `color_token`, hex override valid/invalid, fallback legacy preset & `slate`, `resolveCalendarCategoryColorHex`)
    - `lib/utils/__tests__/berita-archive.test.ts` (`kategori` pada `parseBeritaSearchParams`, `buildBeritaUrl`, dan `escapeIlikeExact`)
  - Security & Server Action test:
    - `app/admin/kalender/__tests__/actions.test.ts` (guard RBAC, validasi `tanggal_berakhir >= tanggal`, resolusi `warna` dari `master_kategori`, audit log, revalidasi 3 route)
    - `__tests__/security/admin-actions-guard.test.ts` (tambahkan cakupan `createKegiatanAction`, `updateKegiatanAction`, `deleteKegiatanAction`)
    - `app/admin/berita/__tests__/actions.test.ts` (`kategori` opsional/nullable, normalisasi `""` → `null`, tidak menimpa saat `undefined`, batas 60 karakter)
  - Component & Page test:
    - `app/admin/kalender/tambah/__tests__/TambahKegiatanForm.test.tsx` (combobox dinamis, quick pills, live preview, hidden warna)
    - `components/kalender/__tests__/KalenderAkademik.test.tsx` & `KalenderPrintView.test.tsx` (urutan & badge warna dinamis `masterCategories`)
    - `app/admin/berita/tambah/__tests__/page.test.tsx`, `app/admin/berita/edit/__tests__/EditForm.test.tsx`, `components/admin/berita/__tests__/BeritaTable.test.tsx`
    - `components/berita/__tests__/BeritaArchiveNav.test.tsx`, `app/berita/__tests__/page.test.tsx`, `app/berita/[id]/__tests__/page.test.tsx`
- **Full Verification Gate:**
  1. `npx tsc --noEmit --incremental false`
  2. `npm run lint`
  3. `npm test`
  4. `npm run build`
