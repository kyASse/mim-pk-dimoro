import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import RuangPerspektifPage, { metadata } from "../page";
import { getPublicOpinions, getFeaturedPublicOpinion } from "@/lib/services/ruang-perspektif";
import { getCategoriesByModul } from "@/lib/services/kategori";
import { OpiniPublicItem } from "@/lib/types/ruang-perspektif";
import type { MasterKategoriRecord } from "@/lib/utils/kategori";

vi.mock("@/lib/services/ruang-perspektif", () => ({
  getPublicOpinions: vi.fn(),
  getFeaturedPublicOpinion: vi.fn(),
}));

vi.mock("@/lib/services/kategori", () => ({
  getCategoriesByModul: vi.fn(),
}));

const mockPush = vi.fn();
let mockSearchParamsValue = "";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => {
    const params = new URLSearchParams(mockSearchParamsValue);
    return {
      get: (key: string) => params.get(key),
      toString: () => params.toString(),
    };
  },
  usePathname: () => "/ruang-perspektif",
}));

describe("RuangPerspektifPage", () => {
  const mockCategories: MasterKategoriRecord[] = [
    {
      id: "kat-1",
      modul: "ruang_perspektif",
      nama: "Pola Asuh & Parenting",
      slug: "pola-asuh-parenting",
      warna: "#2563eb",
      color_token: "blue",
      urutan: 1,
      is_active: true,
    },
    {
      id: "kat-2",
      modul: "ruang_perspektif",
      nama: "Teknologi Pendidikan",
      slug: "teknologi-pendidikan",
      warna: "#0891b2",
      color_token: "cyan",
      urutan: 2,
      is_active: true,
    },
  ];

  const mockItem: OpiniPublicItem = {
    id: "item-1",
    slug: "artikel-satu",
    judul: "Artikel Menarik Pertama",
    ringkasan: "Ringkasan ringkas artikel pertama madrasah kita.",
    kategori: "Inovasi Pembelajaran",
    nama_penulis: "Budi Santoso",
    peran_penulis: "guru",
    keterangan_peran: "Guru Kelas 6",
    foto_penulis_url: null,
    gambar_sampul_url: null,
    is_featured: false,
    waktu_terbit: "2026-10-18T10:00:00Z",
    waktu_baca_menit: 3,
  };

  beforeEach(() => {
    vi.resetAllMocks();
    mockSearchParamsValue = "";
    vi.mocked(getCategoriesByModul).mockResolvedValue(mockCategories);
  });

  it("should have correct metadata defined", () => {
    expect(metadata.title).toBe("Ruang Perspektif | MIM PK Dimoro");
    expect(metadata.description).toContain("Kolom pemikiran");
  });

  it("should render hero, featured spotlight, and list of opinions when available", async () => {
    vi.mocked(getPublicOpinions).mockResolvedValue([mockItem]);
    vi.mocked(getFeaturedPublicOpinion).mockResolvedValue({
      ...mockItem,
      id: "featured-1",
      slug: "artikel-sorotan",
      judul: "Artikel Sorotan Redaksi",
      is_featured: true,
    });

    const jsx = await RuangPerspektifPage({
      searchParams: Promise.resolve({ peran: "guru" }),
    });
    render(jsx);

    expect(screen.getByText("Ruang Perspektif Madrasah")).toBeDefined();
    expect(screen.getByText("Sorotan Redaksi")).toBeDefined();
    expect(screen.getByText("Artikel Sorotan Redaksi")).toBeDefined();
    expect(screen.getByText("Arsip Opini Komunitas")).toBeDefined();
    expect(screen.getByText("Menampilkan 1 gagasan terkurasi")).toBeDefined();
    expect(screen.getByText("Artikel Menarik Pertama")).toBeDefined();
  });

  it("should render empty state when opinions are empty and omit featured spotlight when null", async () => {
    vi.mocked(getPublicOpinions).mockResolvedValue([]);
    vi.mocked(getFeaturedPublicOpinion).mockResolvedValue(null);

    const jsx = await RuangPerspektifPage({
      searchParams: Promise.resolve({}),
    });
    render(jsx);

    expect(screen.queryByText("Sorotan Redaksi")).toBeNull();
    expect(screen.getByText("Belum ada artikel opini untuk kriteria filter ini.")).toBeDefined();
  });

  it("fetches dynamic categories, passes kategori param to getPublicOpinions, and preserves peran query param", async () => {
    mockSearchParamsValue = "peran=guru";
    vi.mocked(getPublicOpinions).mockResolvedValue([
      {
        ...mockItem,
        kategori: "Opini Arsip Lama",
      },
    ]);
    vi.mocked(getFeaturedPublicOpinion).mockResolvedValue(null);

    const jsx = await RuangPerspektifPage({
      searchParams: Promise.resolve({
        peran: "guru",
        kategori: "Teknologi Pendidikan",
        search: "literasi",
      }),
    });
    render(jsx);

    expect(getCategoriesByModul).toHaveBeenCalledWith("ruang_perspektif");
    expect(getPublicOpinions).toHaveBeenCalledWith({
      peran: "guru",
      kategori: "Teknologi Pendidikan",
      search: "literasi",
    });

    const semuaKatBtn = screen.getByRole("button", { name: "Semua Kategori" });
    const teknoBtn = screen.getByRole("button", { name: "Teknologi Pendidikan" });
    const arsipBtn = screen.getByRole("button", { name: "Opini Arsip Lama" });

    for (const btn of [semuaKatBtn, teknoBtn, arsipBtn]) {
      expect(btn.className).toContain("shrink-0");
      expect(btn.className).toContain("whitespace-nowrap");
      expect(btn.className).toContain("min-w-max");
      expect(btn.className).toContain("px-4");
    }

    fireEvent.click(teknoBtn);
    expect(mockPush).toHaveBeenCalledWith(
      "/ruang-perspektif?peran=guru&kategori=Teknologi+Pendidikan#koleksi-opini",
    );
  });

  it("keeps selected kategori filter tab visible even when opinions list is empty", async () => {
    vi.mocked(getPublicOpinions).mockResolvedValue([]);
    vi.mocked(getFeaturedPublicOpinion).mockResolvedValue(null);

    const jsx = await RuangPerspektifPage({
      searchParams: Promise.resolve({
        kategori: "Arsip Terpilih",
      }),
    });
    render(jsx);

    expect(screen.getByRole("button", { name: "Arsip Terpilih" })).toBeDefined();
  });
});
