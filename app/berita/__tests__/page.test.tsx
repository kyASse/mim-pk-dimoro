import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen } from "@testing-library/react";
import BeritaPage, { metadata } from "../page";
import { SCHOOL_NAME } from "@/lib/school-config";

// Mock Supabase Server Client
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}));

// Mock motion/react to avoid animation issues in test environment
vi.mock("motion/react", () => ({
  motion: {
    div: ({ children, whileInView, initial, animate, viewport, transition, ...props }: Record<string, unknown> & { children?: React.ReactNode }) => (
      <div {...(props as React.HTMLAttributes<HTMLDivElement>)}>{children}</div>
    ),
    h2: ({ children, whileInView, initial, animate, viewport, transition, ...props }: Record<string, unknown> & { children?: React.ReactNode }) => (
      <h2 {...(props as React.HTMLAttributes<HTMLHeadingElement>)}>{children}</h2>
    ),
    p: ({ children, whileInView, initial, animate, viewport, transition, ...props }: Record<string, unknown> & { children?: React.ReactNode }) => (
      <p {...(props as React.HTMLAttributes<HTMLParagraphElement>)}>{children}</p>
    ),
  },
  AnimatePresence: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  useReducedMotion: () => true,
}));

import { createClient } from "@/lib/supabase/server";

describe("Public Berita Archive Page (app/berita/page.tsx)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  const mockNewsItems = [
    {
      id: "1",
      judul: "Prestasi Juara 1 Tahfidz Tingkat Kabupaten",
      ringkasan: "Siswa MI Muhammadiyah Dimoro meraih juara 1 tahfidz tingkat kabupaten.",
      image_url: "/images/berita/prestasi-tahfidz.jpg",
      tanggal_terbit: "2025-01-15T08:00:00Z",
      penulis_id: "user-1",
      created_at: "2025-01-15T08:00:00Z",
      status: "terbit",
    },
    {
      id: "2",
      judul: "Kegiatan Outbound dan Kemah Ceria",
      ringkasan: "Keseruan santri mengikuti kemah ceria di lereng Merapi.",
      image_url: "/images/berita/outbound.jpg",
      tanggal_terbit: "2025-02-10T09:30:00Z",
      penulis_id: "user-2",
      created_at: "2025-02-10T09:30:00Z",
      status: "terbit",
    },
  ];

  const mockArchivedItems = [
    {
      id: "10",
      judul: "Dokumentasi Wisuda Tahfidz Angkatan 2025",
      ringkasan: "Arsip wisuda tahfidz tahun ajaran 2024/2025.",
      image_url: "/images/berita/wisuda-2025.jpg",
      tanggal_terbit: "2025-06-15",
      penulis_id: "user-1",
      created_at: "2025-06-15T08:00:00Z",
      status: "arsip",
    },
  ];

  interface QueryResult {
    data: Array<Record<string, unknown>> | null;
    count?: number | null;
    error: unknown;
  }

  interface MockQueryBuilder {
    eq: ReturnType<typeof vi.fn>;
    in: ReturnType<typeof vi.fn>;
    gte: ReturnType<typeof vi.fn>;
    lte: ReturnType<typeof vi.fn>;
    order: ReturnType<typeof vi.fn>;
    ilike: ReturnType<typeof vi.fn>;
    range: ReturnType<typeof vi.fn>;
    then: (onfulfilled: (value: QueryResult) => unknown) => Promise<unknown>;
  }

  const mockCategories = [
    {
      id: "cat-1",
      modul: "berita",
      nama: "PPDB",
      slug: "ppdb",
      warna: "#2563eb",
      color_token: "blue",
      urutan: 1,
      is_active: true,
    },
    {
      id: "cat-2",
      modul: "berita",
      nama: "Prestasi",
      slug: "prestasi",
      warna: "#9333ea",
      color_token: "purple",
      urutan: 2,
      is_active: true,
    },
  ];

  const setupMockSupabase = (
    listData: Array<Record<string, unknown>> | null,
    options?: {
      error?: unknown;
      count?: number;
      metaRows?: Array<{ status: string; tanggal_terbit: string | null; kategori?: string | null }>;
      categories?: Array<Record<string, unknown>>;
      secondPageData?: Array<Record<string, unknown>> | null;
    }
  ) => {
    const error = options?.error ?? null;
    const totalCount = options?.count ?? (listData ? listData.length : 0);
    const categories = options?.categories ?? mockCategories;
    const metaRows =
      options?.metaRows ??
      (listData ?? []).map((item) => ({
        status: String(item.status ?? "terbit"),
        tanggal_terbit: (item.tanggal_terbit as string | null) ?? null,
        kategori: (item.kategori as string | null) ?? null,
      }));

    const listBuilders: MockQueryBuilder[] = [];

    const createBuilder = (resultFactory: () => QueryResult): MockQueryBuilder => {
      const builder: MockQueryBuilder = {
        eq: vi.fn(),
        in: vi.fn(),
        gte: vi.fn(),
        lte: vi.fn(),
        order: vi.fn(),
        ilike: vi.fn(),
        range: vi.fn(),
        then: (onfulfilled) => Promise.resolve(resultFactory()).then(onfulfilled),
      };
      builder.eq.mockReturnValue(builder);
      builder.in.mockReturnValue(builder);
      builder.gte.mockReturnValue(builder);
      builder.lte.mockReturnValue(builder);
      builder.order.mockReturnValue(builder);
      builder.ilike.mockReturnValue(builder);
      builder.range.mockReturnValue(builder);
      return builder;
    };

    const mockSelect = vi.fn((columns: string, selectOptions?: { count?: string; head?: boolean }) => {
      if (columns === "status, tanggal_terbit, kategori") {
        return createBuilder(() => ({ data: metaRows, error: null }));
      }

      if (selectOptions?.head) {
        return createBuilder(() => ({ data: null, count: totalCount, error: null }));
      }

      const builder = createBuilder(() => {
        const rangeArgs = builder.range.mock.calls[0] as [number, number] | undefined;
        if (rangeArgs && rangeArgs[0] > 0 && rangeArgs[0] >= totalCount) {
          return { data: null, count: null, error: { code: "PGRST103" } };
        }
        return {
          data: listData,
          count: totalCount,
          error,
        };
      });
      listBuilders.push(builder);
      return builder;
    });

    const mockFrom = vi.fn((table: string) => {
      if (table === "master_kategori") {
        return {
          select: vi.fn().mockReturnValue(
            createBuilder(() => ({ data: categories, error: null }))
          ),
        };
      }
      return {
        select: mockSelect,
      };
    });

    const mockSupabase = {
      from: mockFrom,
      get listBuilder() {
        return listBuilders[0];
      },
      listBuilders,
    };

    vi.mocked(createClient).mockResolvedValue(mockSupabase as never);
    return mockSupabase;
  };

  describe("Metadata", () => {
    it("exports correct SEO metadata including SCHOOL_NAME", () => {
      expect(metadata.title).toContain("Berita & Kegiatan");
      expect(metadata.title).toContain(SCHOOL_NAME);
      expect(metadata.description).toBeDefined();
      expect(metadata.openGraph?.title).toContain("Berita & Kegiatan");
      expect(metadata.openGraph?.siteName).toBe(SCHOOL_NAME);
    });
  });

  describe("Page Rendering & News List", () => {
    it("renders PageHeader with correct title and SCHOOL_NAME in description", async () => {
      setupMockSupabase(mockNewsItems);

      const searchParams = Promise.resolve({});
      const jsx = await BeritaPage({ searchParams });
      render(jsx);

      expect(screen.getByRole("heading", { name: "Berita & Kegiatan", level: 1 })).toBeDefined();
      expect(screen.getByText(new RegExp(SCHOOL_NAME, "i"))).toBeDefined();
    });

    it("renders search input, button, and paginated terbit query by default", async () => {
      const mockSupabase = setupMockSupabase(mockNewsItems);

      const searchParams = Promise.resolve({});
      const jsx = await BeritaPage({ searchParams });
      render(jsx);

      const searchInput = screen.getByPlaceholderText(/Cari berita atau kegiatan/i);
      expect(searchInput).toBeDefined();
      expect(screen.getByRole("button", { name: /Cari/i })).toBeDefined();
      expect(mockSupabase.listBuilder.eq).toHaveBeenCalledWith("status", "terbit");
      expect(mockSupabase.listBuilder.range).toHaveBeenCalledWith(0, 8);
    });

    it("renders news cards when articles are available", async () => {
      setupMockSupabase(mockNewsItems);

      const searchParams = Promise.resolve({});
      const jsx = await BeritaPage({ searchParams });
      render(jsx);

      expect(screen.getByText("Prestasi Juara 1 Tahfidz Tingkat Kabupaten")).toBeDefined();
      expect(screen.getByText("Kegiatan Outbound dan Kemah Ceria")).toBeDefined();
      expect(screen.getByText(/Siswa MI Muhammadiyah Dimoro/i)).toBeDefined();
      expect(screen.getByText(/Keseruan santri mengikuti kemah ceria/i)).toBeDefined();
    });
  });

  describe("Archive Tab, Yearly Classification & Pagination", () => {
    it("filters arsip status and yearly date range when tab=arsip&tahun=2025", async () => {
      const mockSupabase = setupMockSupabase(mockArchivedItems, {
        metaRows: [
          { status: "terbit", tanggal_terbit: "2026-03-01" },
          { status: "arsip", tanggal_terbit: "2026-01-10" },
          { status: "arsip", tanggal_terbit: "2025-06-15" },
        ],
      });

      const searchParams = Promise.resolve({ tab: "arsip", tahun: "2025" });
      const jsx = await BeritaPage({ searchParams });
      render(jsx);

      expect(mockSupabase.listBuilder.eq).toHaveBeenCalledWith("status", "arsip");
      expect(mockSupabase.listBuilder.gte).toHaveBeenCalledWith("tanggal_terbit", "2025-01-01");
      expect(mockSupabase.listBuilder.lte).toHaveBeenCalledWith("tanggal_terbit", "2025-12-31");
      expect(screen.getByText(/Arsip per Tahun/i)).toBeDefined();
      expect(screen.getByRole("link", { name: /2025 \(1\)/i })).toBeDefined();
      expect(screen.getByText("Dokumentasi Wisuda Tahfidz Angkatan 2025")).toBeDefined();
      expect(screen.getByText("Arsip")).toBeDefined();
    });

    it("re-clamps out-of-range page query via pre-count before hitting PGRST103", async () => {
      const mockSupabase = setupMockSupabase([mockNewsItems[0]], {
        count: 12,
        metaRows: Array.from({ length: 12 }, () => ({
          status: "terbit",
          tanggal_terbit: "2026-01-10",
        })),
      });

      const searchParams = Promise.resolve({ page: "99" });
      const jsx = await BeritaPage({ searchParams });
      render(jsx);

      expect(mockSupabase.listBuilders).toHaveLength(1);
      expect(mockSupabase.listBuilders[0].range).toHaveBeenCalledWith(9, 17);
      expect(screen.getByText("Prestasi Juara 1 Tahfidz Tingkat Kabupaten")).toBeDefined();
    });
  });

  describe("Search Filtering", () => {
    it("applies ilike query filter and preserves active archive context without page input", async () => {
      const mockSupabase = setupMockSupabase(mockArchivedItems, {
        metaRows: [{ status: "arsip", tanggal_terbit: "2025-06-15" }],
      });

      const searchParams = Promise.resolve({
        tab: "arsip",
        tahun: "2025",
        bulan: "6",
        q: "Wisuda",
        page: "3",
      });
      const jsx = await BeritaPage({ searchParams });
      const { container } = render(jsx);

      expect(mockSupabase.from).toHaveBeenCalledWith("berita");
      expect(mockSupabase.listBuilder.eq).toHaveBeenCalledWith("status", "arsip");
      expect(mockSupabase.listBuilder.ilike).toHaveBeenCalledWith("judul", "%Wisuda%");

      const hiddenTab = container.querySelector('input[type="hidden"][name="tab"]') as HTMLInputElement;
      const hiddenTahun = container.querySelector('input[type="hidden"][name="tahun"]') as HTMLInputElement;
      const hiddenBulan = container.querySelector('input[type="hidden"][name="bulan"]') as HTMLInputElement;
      const hiddenPage = container.querySelector('input[name="page"]');

      expect(hiddenTab?.value).toBe("arsip");
      expect(hiddenTahun?.value).toBe("2025");
      expect(hiddenBulan?.value).toBe("6");
      expect(hiddenPage).toBeNull();
    });

    it("populates default input value with search query and resets DOM value when query clears", async () => {
      setupMockSupabase([mockNewsItems[0]]);

      const jsxWithQuery = await BeritaPage({ searchParams: Promise.resolve({ q: "Tahfidz" }) });
      const { rerender } = render(jsxWithQuery);

      const searchInput = screen.getByPlaceholderText(/Cari berita atau kegiatan/i) as HTMLInputElement;
      expect(searchInput.value).toBe("Tahfidz");

      setupMockSupabase(mockNewsItems);
      const jsxCleared = await BeritaPage({ searchParams: Promise.resolve({}) });
      rerender(jsxCleared);

      const clearedInput = screen.getByPlaceholderText(/Cari berita atau kegiatan/i) as HTMLInputElement;
      expect(clearedInput.value).toBe("");
    });
  });

  describe("Empty State", () => {
    it("displays empty state when no published news exists", async () => {
      setupMockSupabase([]);

      const searchParams = Promise.resolve({});
      const jsx = await BeritaPage({ searchParams });
      render(jsx);

      expect(screen.getByText("Belum Ada Berita")).toBeDefined();
      expect(screen.getByText(/Belum ada artikel atau berita yang dipublikasikan saat ini/i)).toBeDefined();
    });

    it("displays month and year in archive empty state when bulan filter is active", async () => {
      setupMockSupabase([], {
        metaRows: [{ status: "arsip", tanggal_terbit: "2025-01-10" }],
      });

      const searchParams = Promise.resolve({ tab: "arsip", tahun: "2025", bulan: "2" });
      const jsx = await BeritaPage({ searchParams });
      render(jsx);

      expect(screen.getByText("Belum Ada Arsip Berita")).toBeDefined();
      expect(screen.getByText(/untuk periode Februari 2025\./i)).toBeDefined();
    });

    it("displays clean not found empty state with reset button when search query has no match", async () => {
      setupMockSupabase([]);

      const searchParams = Promise.resolve({ q: "KataKunciTidakAda" });
      const jsx = await BeritaPage({ searchParams });
      render(jsx);

      expect(screen.getByText("Berita Tidak Ditemukan")).toBeDefined();
      expect(screen.getByText(/Tidak ditemukan berita dengan kata kunci "KataKunciTidakAda"/i)).toBeDefined();
      expect(screen.getByRole("link", { name: /Lihat Semua Berita/i })).toBeDefined();
    });
  });

  describe("Category Filtering", () => {
    it("applies ilike kategori filter and preserves hidden kategori input in GET search form", async () => {
      const mockSupabase = setupMockSupabase(
        [
          {
            ...mockNewsItems[0],
            kategori: "PPDB",
          },
        ],
        {
          metaRows: [
            { status: "terbit", tanggal_terbit: "2026-02-01", kategori: "PPDB" },
            { status: "terbit", tanggal_terbit: "2026-02-02", kategori: "Prestasi" },
          ],
        }
      );

      const searchParams = Promise.resolve({ kategori: "PPDB" });
      const jsx = await BeritaPage({ searchParams });
      const { container } = render(jsx);

      expect(mockSupabase.from).toHaveBeenCalledWith("master_kategori");
      expect(mockSupabase.listBuilder.ilike).toHaveBeenCalledWith("kategori", "PPDB");

      const hiddenKategori = container.querySelector(
        'input[type="hidden"][name="kategori"]'
      ) as HTMLInputElement | null;
      expect(hiddenKategori?.value).toBe("PPDB");
    });

    it("escapes SQL wildcard characters (%, _, \\) before calling .ilike on kategori", async () => {
      const mockSupabase = setupMockSupabase([], {
        metaRows: [],
      });

      const searchParams = Promise.resolve({ kategori: "50%_off\\test" });
      const jsx = await BeritaPage({ searchParams });
      render(jsx);

      expect(mockSupabase.listBuilder.ilike).toHaveBeenCalledWith(
        "kategori",
        "50\\%\\_off\\\\test"
      );
    });

    it("scopes tab and year counts to active kategori while keeping other categoryOptions from unfiltered active tab rows", async () => {
      setupMockSupabase(
        [
          {
            ...mockArchivedItems[0],
            kategori: "PPDB",
          },
        ],
        {
          metaRows: [
            { status: "terbit", tanggal_terbit: "2026-03-01", kategori: " ppdb " },
            { status: "terbit", tanggal_terbit: "2026-03-02", kategori: "Prestasi" },
            { status: "arsip", tanggal_terbit: "2025-06-15", kategori: "PPDB" },
            { status: "arsip", tanggal_terbit: "2025-07-01", kategori: "Prestasi" },
            { status: "arsip", tanggal_terbit: "2024-04-10", kategori: "Kegiatan Lama" },
          ],
        }
      );

      const searchParams = Promise.resolve({ tab: "arsip", kategori: "PPDB" });
      const jsx = await BeritaPage({ searchParams });
      render(jsx);

      // Counts scoped to PPDB only: 1 terbit, 1 arsip (in 2025), no 2024
      expect(screen.getByRole("link", { name: /Berita Terbaru \(1\)/i })).toBeDefined();
      expect(screen.getByRole("link", { name: /Arsip Berita \(1\)/i })).toBeDefined();
      expect(screen.getByRole("link", { name: /2025 \(1\)/i })).toBeDefined();
      expect(screen.queryByRole("link", { name: /2024/i })).toBeNull();

      // Category options still include other categories from unfiltered active tab rows
      expect(screen.getByRole("link", { name: /^PPDB$/i })).toBeDefined();
      expect(screen.getByRole("link", { name: /^Prestasi$/i })).toBeDefined();
      expect(screen.getByRole("link", { name: /^Kegiatan Lama$/i })).toBeDefined();
    });

    it("shows active category name and reset link clearing kategori while preserving tab/tahun/bulan/q in empty state", async () => {
      setupMockSupabase([], {
        metaRows: [
          { status: "arsip", tanggal_terbit: "2025-06-15", kategori: "Prestasi" },
        ],
      });

      const searchParams = Promise.resolve({
        tab: "arsip",
        tahun: "2025",
        bulan: "6",
        kategori: "PPDB",
        q: "Pendaftaran",
      });
      const jsx = await BeritaPage({ searchParams });
      render(jsx);

      expect(screen.getByText(/PPDB/i, { selector: "p" })).toBeDefined();
      const resetLink = screen.getByRole("link", { name: /Reset Filter Kategori/i });
      expect(resetLink.getAttribute("href")).toBe(
        "/berita?tab=arsip&tahun=2025&bulan=6&q=Pendaftaran"
      );
    });
  });
});
