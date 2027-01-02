# Fase 1C — Arsip Berita Admin & Publik Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` (Native) or `superpowers:subagent-driven-development` to implement this plan task-by-task on branch `feat/fase-1c-arsip-berita` created from `development`. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menghadirkan manajemen status berita `arsip` di dashboard admin (`/admin/berita`) dan navigasi Arsip Berita publik terklasifikasi per tahun (dengan sub-filter bulan opsional) serta pagination di `/berita` berdasarkan kebijakan Opsi 1 (Arsip Publik Terbuka).

**Architecture:** Logika normalisasi status, parsing query URL aman, pengelompokan statistik tahun/bulan, dan perhitungan rentang tanggal/pagination diletakkan pada utilitas murni `lib/utils/berita-archive.ts`. Halaman publik `app/berita/page.tsx` mengeksekusi query Supabase terpaginasi di server (9 item/halaman) berdasarkan `searchParams`, sementara visibilitas `terbit`/`arsip` vs `draft` dikunci melalui migrasi RLS `public.berita` dan dikelola di admin lewat `updateBeritaStatusAction` serta tombol aksi cepat.

**Tech Stack:** Next.js 15 App Router, TypeScript (strict, no `any`), Supabase SSR + RLS PostgreSQL, Zod, Tailwind CSS, Shadcn/UI (`Badge`, `Button`, `Card`, `Select`, `Table`), `lucide-react`, `sonner`, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-03-fase-1c-arsip-berita-design.md`

## Global Constraints
- Work exclusively on branch `feat/fase-1c-arsip-berita` created from `development`; leave unrelated untracked files untouched.
- Strict TypeScript: no `any` in production code or new test files.
- Mobile-first UI/UX safeguards per `GEMINI.md`:
  - Horizontal pill tabs MUST use `shrink-0 whitespace-nowrap min-w-max px-4`.
  - Input/select controls MUST respect mobile touch target `h-10 text-sm sm:h-9 sm:text-xs` (or `h-10 text-base sm:h-9 sm:text-sm` matching existing berita forms).
  - Do NOT add icons to key-value record rows; keep icons on headers/buttons only.
- Timezone-safe date handling: parse `YYYY-MM-DD` (or ISO timestamps) via string slicing (`slice(0, 10)` + numeric `split('-')`), never relying on local `new Date(str)` month/year shifting across UTC midnight.
- Preserve existing auth error messages in `app/admin/berita/actions.ts` (`"Sesi telah berakhir. Silakan login kembali."`, `"Anda tidak memiliki wewenang untuk tindakan ini."`) and backward compatibility with `'published'` / `'archived'` legacy values and existing Vitest mocks.
- TDD first on every code task, with `npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, and `npm run build` all passing at completion.

## Review Focus
1. **Invalid & out-of-range URL searchParams (`/berita?tab=invalid&tahun=1800&bulan=15&page=-3` and `?page=99` exceeding `totalPages`):** `parseBeritaSearchParams` must fall back safely (`tab: 'terbaru'`, `page: 1`, `tahun: undefined`, ignore `bulan` when `tahun` is absent/invalid), and `app/berita/page.tsx` must clamp `page` against actual filtered `count` and re-query the last valid page so cards still render.
2. **Timezone & leap-year date boundaries (`2024-02` vs `2025-02` & `'2025-01-01'`):** `getDateRangeForPeriod(2024, 2)` returns `2024-02-01`..`2024-02-29` while `(2025, 2)` returns `2025-02-01`..`2025-02-28`; `buildArchiveYearStats` extracts year/month via string slicing so `'2025-01-01T00:00:00Z'` is never shifted to December 2024.
3. **Legacy status normalization & `draft` isolation:** `normalizeBeritaStatus` maps `'published'` → `'terbit'` and `'archived'` → `'arsip'`; `draft` articles are blocked by RLS `Public read published and archived berita`, excluded from `/berita`, and return `notFound()` on `/berita/[id]`.
4. **Search submission preserves active archive context and resets page:** submitting the search form on `/berita?tab=arsip&tahun=2025&bulan=11&page=3` preserves `tab`, `tahun`, and `bulan` via hidden inputs and resets `page` to `1`.
5. **Quick status toggle security & cache revalidation:** `updateBeritaStatusAction` rejects unauthenticated users, unauthorized roles (`siswa`/`orang_tua`), and invalid status values (e.g. `'deleted'`), and revalidates `/`, `/berita`, `/berita/[id]`, `/admin`, and `/admin/berita`.

---

### Task 1: Branch Setup + Save Spec & Plan Docs

**Files:**
- Create: `docs/superpowers/specs/2026-12-03-fase-1c-arsip-berita-design.md`
- Create: `docs/superpowers/plans/2026-12-03-fase-1c-arsip-berita.md`

- [x] **Step 1:** Verify clean tracked working tree and create branch `feat/fase-1c-arsip-berita` from `development`.
- [x] **Step 2:** Write design spec to `docs/superpowers/specs/2026-12-03-fase-1c-arsip-berita-design.md`.
- [x] **Step 3:** Write implementation plan to `docs/superpowers/plans/2026-12-03-fase-1c-arsip-berita.md`.
- [x] **Step 4:** Commit spec and plan docs (`docs(berita): add Fase 1C design spec and implementation plan`).

---

### Task 2: Database Migration — Berita Status Constraint, RLS Hardening & Composite Index

**Files:**
- Create: `supabase/migrations/20261203000000_berita_archive_rls_and_index.sql`
- Test: `supabase/migrations/__tests__/berita-archive-migration.test.ts`

**Interfaces:**
- Produces SQL migration defining `public.berita.status CHECK (status IN ('draft', 'terbit', 'arsip'))`, public/admin `SELECT` RLS policies, and index `idx_berita_status_tanggal_terbit`.

- [ ] **Step 1: Write the failing migration contract test**

Create `supabase/migrations/__tests__/berita-archive-migration.test.ts` reading `20261203000000_berita_archive_rls_and_index.sql` and asserting:
- Normalizes `'published'` → `'terbit'` and `'archived'` → `'arsip'`, plus fallback `'draft'` for unexpected values.
- Sets `DEFAULT 'draft'`, `NOT NULL`, and `CHECK (status IN ('draft', 'terbit', 'arsip'))`.
- Replaces `"Public read berita"` with `"Public read published and archived berita"` using `status IN ('terbit', 'arsip')` and `"Admin read all berita"` using `public.is_admin((SELECT auth.uid()))`.
- Creates composite index `idx_berita_status_tanggal_terbit` on `public.berita (status, tanggal_terbit DESC, id DESC)`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run supabase/migrations/__tests__/berita-archive-migration.test.ts`
Expected: FAIL with `ENOENT` because the migration file does not exist yet.

- [ ] **Step 3: Write `supabase/migrations/20261203000000_berita_archive_rls_and_index.sql`**

Implement idempotent SQL migration:
1. `UPDATE public.berita SET status = 'terbit' WHERE status = 'published';`
2. `UPDATE public.berita SET status = 'arsip' WHERE status = 'archived';`
3. `UPDATE public.berita SET status = 'draft' WHERE status IS NULL OR status NOT IN ('draft', 'terbit', 'arsip');`
4. `ALTER TABLE public.berita ALTER COLUMN status SET DEFAULT 'draft', ALTER COLUMN status SET NOT NULL;`
5. Drop any prior `berita_status_check` if exists and add `CONSTRAINT berita_status_check CHECK (status IN ('draft', 'terbit', 'arsip'))`.
6. Drop `"Enable read access for all users"` and `"Public read berita"` and `"Public read published and archived berita"` and `"Admin read all berita"`; create `"Public read published and archived berita"` (`FOR SELECT USING (status IN ('terbit', 'arsip'))`) and `"Admin read all berita"` (`FOR SELECT USING (public.is_admin((SELECT auth.uid())))`).
7. `CREATE INDEX IF NOT EXISTS idx_berita_status_tanggal_terbit ON public.berita (status, tanggal_terbit DESC, id DESC);`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run supabase/migrations/__tests__/berita-archive-migration.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20261203000000_berita_archive_rls_and_index.sql supabase/migrations/__tests__/berita-archive-migration.test.ts
git commit -m "feat(db): tighten berita RLS for archive visibility and add archive index"
```

---

### Task 3: Pure Archive, Status & Pagination Utilities (`lib/utils/berita-archive.ts`)

**Files:**
- Create: `lib/utils/berita-archive.ts`
- Test: `lib/utils/__tests__/berita-archive.test.ts`

**Interfaces:**
- Produces:
  - `BERITA_STATUSES = ['draft', 'terbit', 'arsip'] as const`
  - `BeritaStatus = (typeof BERITA_STATUSES)[number]`
  - `BeritaTab = 'terbaru' | 'arsip'`
  - `BERITA_PAGE_SIZE = 9`
  - `ArchiveMonthStat = { bulan: number; label: string; count: number }`
  - `ArchiveYearStat = { tahun: number; count: number; months: ArchiveMonthStat[] }`
  - `BeritaQueryState = { tab: BeritaTab; tahun?: number; bulan?: number; q: string; page: number }`
  - `RawBeritaSearchParams = { tab?: string | string[]; tahun?: string | string[]; bulan?: string | string[]; q?: string | string[]; page?: string | string[] }`
  - `DateRangeISO = { startDate: string; endDate: string }`
  - `PaginationMeta = { page: number; totalPages: number; totalItems: number; pageSize: number; from: number; to: number }`
  - `normalizeBeritaStatus(status?: string | null): BeritaStatus`
  - `getBeritaStatusLabel(status?: string | null): string`
  - `parseBeritaSearchParams(params: RawBeritaSearchParams): BeritaQueryState`
  - `getDateRangeForPeriod(tahun: number, bulan?: number): DateRangeISO`
  - `buildArchiveYearStats(rows: Array<{ tanggal_terbit?: string | null }>): ArchiveYearStat[]`
  - `clampPage(page: number, totalItems: number, pageSize?: number): PaginationMeta`
  - `buildBeritaUrl(state: Partial<BeritaQueryState>): string`
  - `getVisiblePageNumbers(currentPage: number, totalPages: number): Array<number | 'ellipsis'>`

- [ ] **Step 1: Write the failing unit tests in `lib/utils/__tests__/berita-archive.test.ts`**

Cover all functions and Review Focus items #1 & #2:
- `normalizeBeritaStatus` & `getBeritaStatusLabel`: maps `'published'` → `'terbit'` (`'Diterbitkan'`), `'archived'` → `'arsip'` (`'Diarsipkan'`), `null`/`undefined`/`'unknown'` → `'draft'` (`'Draft'`).
- `parseBeritaSearchParams`: defaults to `{ tab: 'terbaru', q: '', page: 1 }`; invalid `tab`, `tahun=1800`, `bulan=15`, `page=-3` fall back safely; `bulan=5` without `tahun` is ignored; `tahun=2025` without `tab` resolves `tab: 'arsip'`; handles `string[]` searchParams cleanly.
- `getDateRangeForPeriod`: `(2025)` → `2025-01-01`..`2025-12-31`; `(2024, 2)` → `2024-02-01`..`2024-02-29` (leap year); `(2025, 2)` → `2025-02-01`..`2025-02-28`.
- `buildArchiveYearStats`: groups `['2025-01-01T00:00:00Z', '2026-11-05', '2026-11-12', '2026-03-01', null, 'invalid']` into descending years (`2026` count 2? wait: 3 in 2026, 1 in 2025), descending months (`11` `'November'` count 2, `3` `'Maret'` count 1), never shifting `'2025-01-01T00:00:00Z'` to 2024.
- `clampPage`: handles `totalItems = 0` (`page: 1, totalPages: 1, from: 0, to: 8`), `page = 99` on `totalItems = 20, pageSize = 9` (`page: 3, totalPages: 3, from: 18, to: 26`).
- `buildBeritaUrl`: omits defaults (`tab=terbaru`, `page=1`, `q=''`), outputs `/berita?tab=arsip&tahun=2025&bulan=11&q=tahfidz&page=2`.
- `getVisiblePageNumbers`: returns full list for `totalPages <= 5` and compact list with `'ellipsis'` for larger page counts.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/utils/__tests__/berita-archive.test.ts`
Expected: FAIL because `lib/utils/berita-archive.ts` does not exist.

- [ ] **Step 3: Implement `lib/utils/berita-archive.ts`**

Implement all exported constants, types, and pure functions cleanly using a `BULAN_INDONESIA` lookup tuple and string-slice ISO date parsing (`/^(\d{4})-(\d{2})-(\d{2})/`).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/utils/__tests__/berita-archive.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/utils/berita-archive.ts lib/utils/__tests__/berita-archive.test.ts
git commit -m "feat(berita): add pure archive classification, status, and pagination utilities"
```

---

### Task 4: Admin Berita Server Actions (`app/admin/berita/actions.ts`)

**Files:**
- Modify: `app/admin/berita/actions.ts`
- Test: `app/admin/berita/__tests__/actions.test.ts`

**Interfaces:**
- Consumes: `BERITA_STATUSES`, `BeritaStatus` from `@/lib/utils/berita-archive`.
- Produces:
  - `updateBeritaStatusAction(beritaId: number, status: BeritaStatus): Promise<{ success: boolean; message?: string }>`
  - Updated `updateBeritaAction` and `createBeritaAction` validating `status` against `z.enum(BERITA_STATUSES)` and calling `revalidateBeritaRoutes(beritaId)`.

- [ ] **Step 1: Add failing tests to `app/admin/berita/__tests__/actions.test.ts`**

Add tests covering Review Focus #5 and status validation:
- `updateBeritaStatusAction`:
  - Returns `"Sesi telah berakhir. Silakan login kembali."` when unauthenticated.
  - Returns `"Anda tidak memiliki wewenang untuk tindakan ini."` when role is `'siswa'`.
  - Rejects invalid status `'deleted' as BeritaStatus` without calling DB `.update()`.
  - Updates `status` to `'arsip'` (and `'terbit'`) in DB and calls `revalidatePath` for `'/admin/berita'`, `'/admin'`, `'/berita'`, `'/'`, and `'/berita/1'`.
- `updateBeritaAction`: rejects invalid `status` value; accepts `'arsip'` and revalidates `'/berita'` and `'/'`.
- `createBeritaAction`: rejects invalid `status` value; accepts `'arsip'`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run app/admin/berita/__tests__/actions.test.ts`
Expected: FAIL with missing `updateBeritaStatusAction` / missing validation & revalidation assertions.

- [ ] **Step 3: Update `app/admin/berita/actions.ts`**

- Extract a private `requireAdminBeritaActor()` helper reusing `createClient()` + `isRoleAuthorized(profile.role as UserRole, ['super_admin', 'admin', 'admin_tu'])` and returning exact existing error strings.
- Extract `revalidateBeritaRoutes(beritaId?: number)` calling `revalidatePath` on `'/admin/berita'`, `'/admin'`, `'/berita'`, `'/'`, and when `beritaId` is provided: `'/berita/' + beritaId` and `'/admin/berita/edit/' + beritaId`.
- Define `const beritaStatusSchema = z.enum(BERITA_STATUSES);` and validate `status` in `createBeritaAction`, `updateBeritaAction`, and `updateBeritaStatusAction`.
- Implement and export `updateBeritaStatusAction(beritaId: number, status: BeritaStatus)`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run app/admin/berita/__tests__/actions.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/admin/berita/actions.ts app/admin/berita/__tests__/actions.test.ts
git commit -m "feat(admin-berita): add quick archive status action and public path revalidation"
```

---

### Task 5: Admin Berita UI (`ArchiveStatusButton`, `BeritaTable`, `BeritaMobileCard`, Forms & Dashboard)

**Files:**
- Create: `components/admin/berita/ArchiveStatusButton.tsx`
- Create: `components/admin/berita/__tests__/ArchiveStatusButton.test.tsx`
- Modify: `components/admin/berita/BeritaTable.tsx`
- Modify: `components/admin/berita/BeritaMobileCard.tsx`
- Modify: `app/admin/berita/tambah/page.tsx`
- Modify: `app/admin/berita/edit/EditForm.tsx`
- Modify: `app/admin/page.tsx`
- Update Tests: `components/admin/berita/__tests__/BeritaTable.test.tsx`, `app/admin/berita/edit/__tests__/EditForm.test.tsx`, `app/admin/berita/tambah/__tests__/page.test.tsx`

**Interfaces:**
- Consumes: `updateBeritaStatusAction` from `@/app/admin/berita/actions`, `normalizeBeritaStatus`, `getBeritaStatusLabel`, `BERITA_STATUSES` from `@/lib/utils/berita-archive`.
- Produces: `ArchiveStatusButton({ beritaId, currentStatus, compact? }: ArchiveStatusButtonProps)` component.

- [ ] **Step 1: Write failing tests**

1. Create `components/admin/berita/__tests__/ArchiveStatusButton.test.tsx`:
   - Renders `"Arsipkan"` when `currentStatus` is `'terbit'` or `'draft'`, calls `updateBeritaStatusAction(id, 'arsip')`, shows `toast.success`, calls `router.refresh()`.
   - Renders `"Terbitkan"` (or `"Pulihkan"` / aria-label `"Terbitkan kembali berita"`) when `currentStatus === 'arsip'`, calls `updateBeritaStatusAction(id, 'terbit')`.
   - Shows `toast.error` when action returns `{ success: false }`.
2. Update `components/admin/berita/__tests__/BeritaTable.test.tsx`:
   - Add an archived item (`status: 'arsip'`) and legacy `'published'` item to mock dataset.
   - Assert 4 metric cards (`stat-total-count`, `stat-published-count`, `stat-draft-count`, `stat-archived-count`).
   - Assert `Arsip` pill tab filters exclusively `arsip` items and renders `Arsip` badge + `ArchiveStatusButton`.
   - Verify pill tabs carry `shrink-0 whitespace-nowrap min-w-max px-4`.
3. Update `app/admin/berita/edit/__tests__/EditForm.test.tsx` and `app/admin/berita/tambah/__tests__/page.test.tsx`:
   - Verify `'arsip'` status is accepted and initialized properly in `EditForm` (when `berita.status === 'arsip'`, submitting preserves `'arsip'`).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run components/admin/berita/__tests__/ArchiveStatusButton.test.tsx components/admin/berita/__tests__/BeritaTable.test.tsx app/admin/berita/edit/__tests__/EditForm.test.tsx app/admin/berita/tambah/__tests__/page.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `ArchiveStatusButton` and update Admin components/pages**

- Create `components/admin/berita/ArchiveStatusButton.tsx` (`'use client'`, `Archive` / `ArchiveRestore` icons, `useTransition` or `isLoading`, `sonner` toast, `useRouter().refresh()`).
- Update `components/admin/berita/BeritaTable.tsx`:
  - Expand `statusFilter` to `'ALL' | 'terbit' | 'draft' | 'arsip'`.
  - Compute `stats.archived` via `normalizeBeritaStatus(b.status) === 'arsip'`, render 4th metric card (`data-testid="stat-archived-count"` in `grid-cols-2 lg:grid-cols-4`), add 4th pill tab `Arsip ({stats.archived})` with `shrink-0 whitespace-nowrap min-w-max px-4`.
  - Render 3-state status badge (`Diterbitkan`, `Draft`, `Diarsipkan`) and `<ArchiveStatusButton beritaId={item.id} currentStatus={item.status} compact />` in desktop actions cell.
- Update `components/admin/berita/BeritaMobileCard.tsx`:
  - Use `normalizeBeritaStatus` for 3-state badge and include `<ArchiveStatusButton beritaId={item.id} currentStatus={item.status} />` in card action bar.
- Update `app/admin/berita/tambah/page.tsx` & `app/admin/berita/edit/EditForm.tsx`:
  - Expand `z.enum(BERITA_STATUSES)` and add `<SelectItem value="arsip">Diarsipkan</SelectItem>`.
  - Normalize `berita.status` via `normalizeBeritaStatus(berita.status)` for `EditForm` `defaultValues.status`.
- Update `app/admin/page.tsx`:
  - Support both `'arsip'` and legacy `'archived'` in `getNewsStatusColor` and `getNewsStatusText` (`'Diarsipkan'`).

- [ ] **Step 4: Run all Admin Berita tests to verify they pass**

Run: `npx vitest run components/admin/berita/__tests__/ app/admin/berita/ app/admin/__tests__/page.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add components/admin/berita/ArchiveStatusButton.tsx components/admin/berita/__tests__/ArchiveStatusButton.test.tsx components/admin/berita/BeritaTable.tsx components/admin/berita/BeritaMobileCard.tsx components/admin/berita/__tests__/BeritaTable.test.tsx app/admin/berita/tambah/page.tsx app/admin/berita/tambah/__tests__/page.test.tsx app/admin/berita/edit/EditForm.tsx app/admin/berita/edit/__tests__/EditForm.test.tsx app/admin/page.tsx
git commit -m "feat(admin-berita): add archive status filter, metric card, forms, and quick toggle"
```

---

### Task 6: Public Berita Archive Navigation, Pagination, Detail View & Sitemap

**Files:**
- Create: `components/berita/BeritaArchiveNav.tsx`
- Create: `components/berita/BeritaPagination.tsx`
- Create: `components/berita/__tests__/BeritaArchiveNav.test.tsx`
- Create: `components/berita/__tests__/BeritaPagination.test.tsx`
- Modify: `components/home/NewsCard.tsx`
- Modify: `app/berita/page.tsx`
- Modify: `app/berita/[id]/page.tsx`
- Modify: `app/sitemap.ts`
- Update Tests: `app/berita/__tests__/page.test.tsx`, `app/berita/[id]/__tests__/page.test.tsx`

**Interfaces:**
- Consumes: `ArchiveYearStat`, `BeritaQueryState`, `PaginationMeta`, `BERITA_PAGE_SIZE`, `parseBeritaSearchParams`, `getDateRangeForPeriod`, `buildArchiveYearStats`, `clampPage`, `buildBeritaUrl`, `getVisiblePageNumbers`, `normalizeBeritaStatus` from `@/lib/utils/berita-archive`.
- Produces:
  - `BeritaArchiveNav({ state, terbaruCount, arsipCount, yearStats }: BeritaArchiveNavProps)`
  - `BeritaPagination({ pagination, state }: BeritaPaginationProps)`
  - `NewsCard` optional prop `isArchived?: boolean`.

- [ ] **Step 1: Write failing tests**

1. Create `components/berita/__tests__/BeritaArchiveNav.test.tsx`:
   - Renders `Berita Terbaru` and `Arsip Berita` links with counts and `shrink-0 whitespace-nowrap min-w-max px-4`.
   - When `state.tab === 'arsip'`, renders `Semua Tahun` and year pill links sorted descending with counts (e.g. `2026 (2)`, `2025 (1)`).
   - When `state.tahun` is selected, renders month sub-filter pills for that year (`Semua Bulan`, `November (2)`, etc.).
2. Create `components/berita/__tests__/BeritaPagination.test.tsx`:
   - Returns `null` when `totalPages <= 1`.
   - Renders range summary (`Menampilkan 1–9 dari 20 berita`), disabled `Sebelumnya` on page 1, active page indicator `aria-current="page"`, and valid `buildBeritaUrl` links preserving `tab`, `tahun`, `bulan`, `q`.
3. Update `app/berita/__tests__/page.test.tsx`:
   - Support chained `.in()`, `.gte()`, `.lte()`, `.range()` and `{ data, count, error }` in mock Supabase helper while preserving backward compatibility for existing tests.
   - Test `Berita Terbaru` default query (`status = 'terbit'`, `.range(0, 8)`).
   - Test `tab=arsip&tahun=2025` filters `status = 'arsip'`, `.gte('tanggal_terbit', '2025-01-01')`, `.lte('tanggal_terbit', '2025-12-31')`, renders year classification pills and `"Arsip"` badge on cards.
   - Test Review Focus #1 (out-of-range `?page=99` re-clamps to last valid page) and Review Focus #4 (search form includes hidden `tab`/`tahun`/`bulan` inputs and no `page` input so search resets to page 1).
4. Update `app/berita/[id]/__tests__/page.test.tsx`:
   - Mock `.in()` on `berita` query alongside `.eq()`.
   - Verify `terbit` article renders normally with link back to `/berita`.
   - Verify `arsip` article renders `"Arsip Berita"` badge/notice, back link to `/berita?tab=arsip`, and valid `generateMetadata`.
   - Verify `draft` / not found calls `notFound()`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run components/berita/__tests__/ app/berita/__tests__/ app/berita/[id]/__tests__/`
Expected: FAIL.

- [ ] **Step 3: Implement Public Berita components, pages, and sitemap**

- Create `components/berita/BeritaArchiveNav.tsx`: server-friendly `<Link>` pills using `buildBeritaUrl`, mobile-safe `shrink-0 whitespace-nowrap min-w-max px-4`, clear year classification pills, and optional month sub-filter row when `state.tahun` is active.
- Create `components/berita/BeritaPagination.tsx`: accessible `<nav aria-label="Navigasi halaman berita">` with `<Link>` items via `buildBeritaUrl` and `getVisiblePageNumbers`.
- Update `components/home/NewsCard.tsx`: add `isArchived?: boolean`; render subtle `<Badge>` / pill `"Arsip"` over/near date row only when `isArchived` is true.
- Update `app/berita/page.tsx`:
  - Parse `searchParams` via `parseBeritaSearchParams`.
  - Fetch lightweight metadata (`status, tanggal_terbit` where `.in('status', ['terbit', 'arsip'])`) and compute `terbaruCount`, `arsipCount`, and `yearStats = buildArchiveYearStats(...)`.
  - Build paginated Supabase query (`select('id, judul, ringkasan, image_url, tanggal_terbit, penulis_id, created_at, status', { count: 'exact' })`), filter `status` (`'terbit'` or `'arsip'`), apply `getDateRangeForPeriod` (`gte`/`lte`) when `tab === 'arsip' && tahun`, apply `ilike('judul', ...)` when `q`, order `tanggal_terbit` desc + `id` desc, `.range(from, to)`. If `page > clamped.totalPages && totalCount > 0`, re-run range query with clamped bounds.
  - Render search form with hidden inputs for `tab`, `tahun`, `bulan` (no `page` input so submitting resets to page 1), `<BeritaArchiveNav />`, 3-column grid of `<NewsCard isArchived={state.tab === 'arsip'} />`, `<BeritaPagination />`, and context-aware empty states.
- Update `app/berita/[id]/page.tsx`:
  - Replace `.eq('status', 'terbit')` with `.in('status', ['terbit', 'arsip'])` in both page component and `generateMetadata`.
  - When `normalizeBeritaStatus(berita.status) === 'arsip'`, display an `"Arsip Berita"` badge + subtle info banner, and link the back button to `/berita?tab=arsip` (`Kembali ke Arsip Berita`).
- Update `app/sitemap.ts`:
  - Add `"/berita"` to static routes, query `.in('status', ['terbit', 'arsip'])`, and set priority `0.4` for `'arsip'` vs `0.6` for `'terbit'`.

- [ ] **Step 4: Run all Public Berita & related tests to verify they pass**

Run: `npx vitest run components/berita/__tests__/ app/berita/__tests__/ app/berita/[id]/__tests__/ app/__tests__/page.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add components/berita/BeritaArchiveNav.tsx components/berita/BeritaPagination.tsx components/berita/__tests__/BeritaArchiveNav.test.tsx components/berita/__tests__/BeritaPagination.test.tsx components/home/NewsCard.tsx app/berita/page.tsx app/berita/[id]/page.tsx app/sitemap.ts app/berita/__tests__/page.test.tsx app/berita/[id]/__tests__/page.test.tsx
git commit -m "feat(berita): add public yearly archive navigation, pagination, and archive detail view"
```

---

### Task 7: Final Verification Gate

- [ ] **Step 1: TypeScript check**

Run: `npx tsc --noEmit --incremental false`
Expected: Exit code `0`, zero type errors.

- [ ] **Step 2: ESLint check**

Run: `npm run lint`
Expected: Exit code `0`, zero lint errors.

- [ ] **Step 3: Full Vitest suite**

Run: `npm test`
Expected: All test suites and cases PASS without skipped assertions.

- [ ] **Step 4: Production Next.js build**

Run: `npm run build`
Expected: Build completes cleanly with exit code `0`.
