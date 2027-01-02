import type { Metadata } from "next";
import Link from "next/link";
import { Search, Newspaper, Archive } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import PageHeader from "@/components/shared/PageHeader";
import NewsCard from "@/components/home/NewsCard";
import BeritaArchiveNav from "@/components/berita/BeritaArchiveNav";
import BeritaPagination from "@/components/berita/BeritaPagination";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { SCHOOL_NAME } from "@/lib/school-config";
import {
  BERITA_PAGE_SIZE,
  buildArchiveYearStats,
  buildBeritaUrl,
  clampPage,
  escapeIlikeExact,
  getDateRangeForPeriod,
  getIndonesianMonthLabel,
  normalizeBeritaStatus,
  parseBeritaSearchParams,
  type RawBeritaSearchParams,
} from "@/lib/utils/berita-archive";
import { getCategoriesByModul } from "@/lib/services/kategori";
import { mergeKategoriTabs } from "@/lib/utils/kategori";

export const metadata: Metadata = {
  title: `Berita & Kegiatan - ${SCHOOL_NAME}`,
  description: `Kumpulan berita, artikel, dan dokumentasi kegiatan terkini di ${SCHOOL_NAME}.`,
  openGraph: {
    title: `Berita & Kegiatan - ${SCHOOL_NAME}`,
    description: `Kumpulan berita, artikel, dan dokumentasi kegiatan terkini di ${SCHOOL_NAME}.`,
    url: "/berita",
    siteName: SCHOOL_NAME,
    locale: "id_ID",
    type: "website",
  },
};

interface BeritaPageProps {
  searchParams: Promise<RawBeritaSearchParams>;
}

interface PublicBeritaRow {
  id: string | number;
  judul: string;
  ringkasan: string | null;
  image_url: string | null;
  tanggal_terbit: string;
  penulis_id: string;
  created_at: string;
  status?: string | null;
  kategori?: string | null;
}

interface BeritaMetaRow {
  status: string | null;
  tanggal_terbit: string | null;
  kategori: string | null;
}

export default async function BeritaPage({ searchParams }: BeritaPageProps) {
  const params = await searchParams;
  const state = parseBeritaSearchParams(params);
  const targetStatus = state.tab === "arsip" ? "arsip" : "terbit";

  const supabase = await createClient();

  const [categories, metaResult] = await Promise.all([
    getCategoriesByModul("berita", { includeInactive: true }),
    supabase
      .from("berita")
      .select("status, tanggal_terbit, kategori")
      .in("status", ["terbit", "arsip"]),
  ]);

  const { data: metaRows, error: metaError } = metaResult;

  if (metaError) {
    console.error("Error fetching berita archive metadata:", metaError);
  }

  const typedMetaRows = (metaRows ?? []) as BeritaMetaRow[];
  const activeTabRows = typedMetaRows.filter(
    (row) => normalizeBeritaStatus(row.status) === targetStatus
  );
  const categoryOptions = mergeKategoriTabs(
    categories,
    activeTabRows.map((row) => row.kategori)
  );

  const normalizedSelectedKategori = state.kategori?.trim().toLowerCase();
  const scopedMetaRows = normalizedSelectedKategori
    ? typedMetaRows.filter(
        (row) => row.kategori?.trim().toLowerCase() === normalizedSelectedKategori
      )
    : typedMetaRows;

  const terbaruCount = scopedMetaRows.filter(
    (row) => normalizeBeritaStatus(row.status) === "terbit"
  ).length;
  const arsipRows = scopedMetaRows.filter(
    (row) => normalizeBeritaStatus(row.status) === "arsip"
  );
  const arsipCount = arsipRows.length;
  const yearStats = buildArchiveYearStats(arsipRows);

  const periodRange =
    state.tab === "arsip" && state.tahun !== undefined
      ? getDateRangeForPeriod(state.tahun, state.bulan)
      : undefined;

  const createFilteredQuery = <TColumns extends string>(columns: TColumns, head: boolean) => {
    let query = supabase
      .from("berita")
      .select(columns, head ? { count: "exact", head: true } : { count: "exact" })
      .eq("status", targetStatus);

    if (periodRange) {
      query = query
        .gte("tanggal_terbit", periodRange.startDate)
        .lte("tanggal_terbit", periodRange.endDate);
    }

    if (state.kategori) {
      query = query.ilike("kategori", escapeIlikeExact(state.kategori));
    }

    if (state.q) {
      query = query.ilike("judul", `%${state.q}%`);
    }

    return query;
  };

  const fetchPaginatedBerita = async (from: number, to: number) => {
    return createFilteredQuery(
      "id, judul, ringkasan, image_url, tanggal_terbit, penulis_id, created_at, status, kategori",
      false
    )
      .order("tanggal_terbit", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to);
  };

  let rawNews: PublicBeritaRow[] = [];
  let pagination = clampPage(1, 0, BERITA_PAGE_SIZE);

  if (state.page > 1) {
    // Pre-count before .range() to avoid PostgREST PGRST103 (HTTP 416) when page exceeds total rows
    const { count: headCount, error: countError } = await createFilteredQuery("id", true);

    if (countError) {
      console.error("Error counting berita:", countError);
    }

    const totalCount = typeof headCount === "number" ? headCount : 0;
    pagination = clampPage(state.page, totalCount, BERITA_PAGE_SIZE);

    if (totalCount > 0) {
      const pageResult = await fetchPaginatedBerita(pagination.from, pagination.to);
      if (pageResult.error) {
        console.error("Error fetching news:", pageResult.error);
      } else {
        rawNews = (pageResult.data ?? []) as PublicBeritaRow[];
      }
    }
  } else {
    const initialResult = await fetchPaginatedBerita(0, BERITA_PAGE_SIZE - 1);
    if (initialResult.error) {
      console.error("Error fetching news:", initialResult.error);
    } else {
      rawNews = (initialResult.data ?? []) as PublicBeritaRow[];
    }
    const totalCount =
      typeof initialResult.count === "number" ? initialResult.count : rawNews.length;
    pagination = clampPage(1, totalCount, BERITA_PAGE_SIZE);
  }

  const effectiveState = { ...state, page: pagination.page };
  const archiveMonthLabel =
    state.bulan !== undefined ? getIndonesianMonthLabel(state.bulan) : undefined;
  const archivePeriodLabel =
    state.tahun !== undefined
      ? archiveMonthLabel
        ? `${archiveMonthLabel} ${state.tahun}`
        : String(state.tahun)
      : undefined;

  return (
    <div className="min-h-screen bg-background">
      <PageHeader
        title="Berita & Kegiatan"
        description={`Kumpulan informasi terkini dan seputar kegiatan di ${SCHOOL_NAME}`}
        background="bg-primary/10"
      />

      <div className="container mx-auto px-4 pb-16">
        {/* Search Section (preserves active tab/period & resets page to 1) */}
        <div className="max-w-xl mx-auto mb-8">
          <form method="GET" action="/berita" className="flex items-center gap-2">
            {state.tab === "arsip" && (
              <input type="hidden" name="tab" value="arsip" />
            )}
            {state.tab === "arsip" && state.tahun !== undefined && (
              <input type="hidden" name="tahun" value={String(state.tahun)} />
            )}
            {state.tab === "arsip" &&
              state.tahun !== undefined &&
              state.bulan !== undefined && (
                <input type="hidden" name="bulan" value={String(state.bulan)} />
              )}
            {state.kategori && (
              <input type="hidden" name="kategori" value={state.kategori} />
            )}

            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                key={state.q}
                type="search"
                name="q"
                defaultValue={state.q}
                placeholder="Cari berita atau kegiatan..."
                className="pl-10 h-11 rounded-full border-border/80 bg-card focus-visible:ring-primary shadow-xs"
              />
            </div>
            <Button type="submit" className="rounded-full px-6 h-11 font-semibold shadow-xs">
              Cari
            </Button>
          </form>
        </div>

        {/* Archive Mode & Yearly Classification Navigation */}
        <BeritaArchiveNav
          state={effectiveState}
          terbaruCount={terbaruCount}
          arsipCount={arsipCount}
          yearStats={yearStats}
          categories={categories}
          categoryOptions={categoryOptions}
        />

        {/* News Grid or Empty State */}
        {rawNews.length === 0 ? (
          <div className="text-center py-16 px-4 bg-muted/30 rounded-3xl border border-dashed border-border/60 max-w-2xl mx-auto">
            <div className="size-16 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto mb-4">
              {state.tab === "arsip" ? (
                <Archive className="size-8" />
              ) : (
                <Newspaper className="size-8" />
              )}
            </div>
            <h3 className="text-xl font-bold text-foreground mb-2">
              {state.q
                ? "Berita Tidak Ditemukan"
                : state.tab === "arsip"
                  ? "Belum Ada Arsip Berita"
                  : "Belum Ada Berita"}
            </h3>
            <p className="text-sm text-muted-foreground max-w-md mx-auto mb-6 leading-relaxed">
              {state.q && state.kategori
                ? `Tidak ditemukan berita dengan kata kunci "${state.q}" pada kategori "${state.kategori}". Coba gunakan kata kunci lain atau bersihkan filter kategori.`
                : state.q
                  ? `Tidak ditemukan berita dengan kata kunci "${state.q}". Coba gunakan kata kunci lain atau bersihkan pencarian.`
                  : state.kategori && state.tab === "arsip"
                    ? archivePeriodLabel
                      ? `Belum ada berita yang diarsipkan untuk kategori "${state.kategori}" pada periode ${archivePeriodLabel}.`
                      : `Belum ada berita yang diarsipkan untuk kategori "${state.kategori}".`
                    : state.kategori
                      ? `Belum ada berita pada kategori "${state.kategori}" saat ini.`
                      : state.tab === "arsip"
                        ? archivePeriodLabel
                          ? `Belum ada berita yang diarsipkan untuk periode ${archivePeriodLabel}.`
                          : "Belum ada berita yang dipindahkan ke arsip saat ini."
                        : "Belum ada artikel atau berita yang dipublikasikan saat ini. Silakan kunjungi kembali nanti."}
            </p>
            {(state.q || state.kategori || state.tab === "arsip") && (
              <Button asChild variant="outline" className="rounded-full">
                <Link
                  href={
                    state.kategori
                      ? buildBeritaUrl({
                          tab: state.tab,
                          tahun: state.tahun,
                          bulan: state.bulan,
                          q: state.q,
                        })
                      : state.q
                        ? buildBeritaUrl({
                            tab: state.tab,
                            tahun: state.tahun,
                            bulan: state.bulan,
                          })
                        : "/berita"
                  }
                >
                  {state.kategori
                    ? "Reset Filter Kategori"
                    : state.q
                      ? "Lihat Semua Berita"
                      : "Kembali ke Berita Terbaru"}
                </Link>
              </Button>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {rawNews.map((item, index) => (
                <NewsCard
                  key={item.id}
                  item={{
                    ...item,
                    id: String(item.id),
                  }}
                  index={index}
                  isArchived={state.tab === "arsip"}
                  categories={categories}
                />
              ))}
            </div>

            <BeritaPagination pagination={pagination} state={effectiveState} />
          </>
        )}
      </div>
    </div>
  );
}
