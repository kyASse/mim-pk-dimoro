import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen } from "@testing-library/react";
import BeritaDetailPage, { generateMetadata } from "../page";
import { SCHOOL_NAME } from "@/lib/school-config";
import { notFound } from "next/navigation";

// Mock Supabase Server Client
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}));

// Mock next/navigation
vi.mock("next/navigation", () => ({
  notFound: vi.fn().mockImplementation(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

// Mock next/image
vi.mock("next/image", () => ({
  default: ({ fill: _fill, priority: _priority, ...props }: Record<string, unknown>) => (
    <img alt="" {...(props as React.ImgHTMLAttributes<HTMLImageElement>)} />
  ),
}));

import { createClient } from "@/lib/supabase/server";

describe("Public Berita Detail Page (app/berita/[id]/page.tsx)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const mockBeritaHtml = {
    id: "123",
    judul: "Prestasi Robotik Santri MIM PK Dimoro",
    ringkasan: "Santri MIM PK Dimoro berhasil memenangkan kejuaraan robotik.",
    isi_lengkap: "<p>Santri kami <strong>berhasil</strong> menjuarai kompetisi robotik tingkat nasional.</p><p>Acara berlangsung dengan meriah.</p>",
    image_url: "/images/berita/robotik.webp",
    status: "terbit",
    tanggal_terbit: "2026-08-20T08:00:00Z",
    penulis_id: "penulis-1",
  };

  const mockBeritaPlainText = {
    id: "124",
    judul: "Berita Format Teks Jadul",
    ringkasan: "Ringkasan berita legacy tanpa HTML.",
    isi_lengkap: "Paragraf pertama format legacy.\n\nParagraf kedua format legacy.",
    image_url: "/images/berita/legacy.jpg",
    status: "terbit",
    tanggal_terbit: "2026-08-20T08:00:00Z",
    penulis_id: "penulis-2",
  };

  const mockBeritaArchived = {
    id: "125",
    judul: "Dokumentasi Mukernas 2024",
    ringkasan: "Catatan kegiatan tahun 2024 yang telah diarsipkan.",
    isi_lengkap: "<p>Arsip dokumentasi resmi madrasah.</p>",
    image_url: "/images/berita/mukernas-2024.webp",
    status: "arsip",
    tanggal_terbit: "2024-09-12",
    penulis_id: "penulis-1",
  };

  const mockCategories = [
    {
      id: "cat-1",
      modul: "berita",
      nama: "Prestasi",
      slug: "prestasi",
      warna: "#9333ea",
      color_token: "purple",
      urutan: 1,
      is_active: true,
    },
    {
      id: "cat-2",
      modul: "berita",
      nama: "Arsip Kegiatan",
      slug: "arsip-kegiatan",
      warna: "#0d9488",
      color_token: "teal",
      urutan: 2,
      is_active: false,
    },
  ];

  const setupMockSupabase = (
    beritaData: Record<string, unknown> | null,
    penulisData: Record<string, unknown> = { id: "penulis-1", role: "admin" },
    categoriesData: Array<Record<string, unknown>> = mockCategories
  ) => {
    const mockIn = vi.fn().mockReturnValue({
      single: vi.fn().mockResolvedValue({
        data: beritaData,
        error: beritaData ? null : new Error("Not found"),
      }),
    });

    const mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === "berita") {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                in: mockIn,
              }),
            }),
          };
        }
        if (table === "profiles") {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: penulisData,
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === "master_kategori") {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({
                data: categoriesData,
                error: null,
              }),
            }),
          };
        }
        return {
          select: vi.fn().mockReturnThis(),
        };
      }),
      mockIn,
    };

    vi.mocked(createClient).mockResolvedValue(mockSupabase as never);
    return mockSupabase;
  };

  it("renders rich HTML content when isi_lengkap contains HTML tags with dark mode styles", async () => {
    const mockSupabase = setupMockSupabase(mockBeritaHtml);

    const params = Promise.resolve({ id: "123" });
    const jsx = await BeritaDetailPage({ params });
    const { container } = render(jsx);

    expect(mockSupabase.mockIn).toHaveBeenCalledWith("status", ["terbit", "arsip"]);
    expect(screen.getByText("Prestasi Robotik Santri MIM PK Dimoro")).toBeDefined();
    expect(screen.getByText("Santri MIM PK Dimoro berhasil memenangkan kejuaraan robotik.")).toBeDefined();
    expect(screen.getByText("Tim Redaksi")).toBeDefined();

    const pageContainer = container.firstElementChild as HTMLElement;
    expect(pageContainer.className).toContain("bg-background");
    expect(pageContainer.className).not.toContain("bg-gray-50");

    const htmlContainer = container.querySelector(".prose-emerald");
    expect(htmlContainer).not.toBeNull();
    expect(htmlContainer?.className).toContain("dark:prose-invert");
    expect(htmlContainer?.innerHTML).toContain("<strong>berhasil</strong>");

    const backLink = screen.getByRole("link", { name: /kembali ke berita/i });
    expect(backLink.getAttribute("href")).toBe("/berita");
    expect(backLink.className).toContain("text-muted-foreground");
    expect(backLink.className).not.toContain("text-gray-600");
  });

  it("renders archive badge, notice, and link back to arsip tab when status is arsip", async () => {
    const mockSupabase = setupMockSupabase(mockBeritaArchived);

    const params = Promise.resolve({ id: "125" });
    const jsx = await BeritaDetailPage({ params });
    render(jsx);

    expect(mockSupabase.mockIn).toHaveBeenCalledWith("status", ["terbit", "arsip"]);
    expect(screen.getByText("Dokumentasi Mukernas 2024")).toBeDefined();
    expect(screen.getAllByText("Arsip Berita").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/berada di arsip berita madrasah/i)).toBeDefined();

    const backLink = screen.getByRole("link", { name: /kembali ke arsip berita/i });
    expect(backLink.getAttribute("href")).toBe("/berita?tab=arsip");
  });

  it("renders fallback paragraph split with dark mode classes when isi_lengkap is plain text", async () => {
    setupMockSupabase(mockBeritaPlainText, { id: "penulis-2", role: "guru" });

    const params = Promise.resolve({ id: "124" });
    const jsx = await BeritaDetailPage({ params });
    const { container } = render(jsx);

    expect(screen.getByText("Berita Format Teks Jadul")).toBeDefined();
    expect(screen.getByText("Paragraf pertama format legacy.")).toBeDefined();
    expect(screen.getByText("Paragraf kedua format legacy.")).toBeDefined();

    const proseContainer = container.querySelector(".prose");
    expect(proseContainer).not.toBeNull();
    expect(proseContainer?.className).toContain("dark:prose-invert");
    expect(proseContainer?.className).toContain("prose-emerald");
  });

  it("renders clickable category badge linking to published filter when kategori is set", async () => {
    const mockSupabase = setupMockSupabase({ ...mockBeritaHtml, kategori: "Prestasi" });

    const params = Promise.resolve({ id: "123" });
    const jsx = await BeritaDetailPage({ params });
    render(jsx);

    expect(mockSupabase.from).toHaveBeenCalledWith("master_kategori");
    const categoryLink = screen.getByRole("link", { name: "Prestasi" });
    expect(categoryLink.getAttribute("href")).toBe("/berita?kategori=Prestasi");
    expect(categoryLink.innerHTML).toContain("bg-purple-50");
  });

  it("renders clickable category badge linking to arsip tab filter when archived article has kategori", async () => {
    setupMockSupabase({ ...mockBeritaArchived, kategori: "Arsip Kegiatan" });

    const params = Promise.resolve({ id: "125" });
    const jsx = await BeritaDetailPage({ params });
    render(jsx);

    const categoryLink = screen.getByRole("link", { name: "Arsip Kegiatan" });
    expect(categoryLink.getAttribute("href")).toBe(
      "/berita?tab=arsip&kategori=Arsip+Kegiatan"
    );
    expect(categoryLink.innerHTML).toContain("bg-teal-50");
  });

  it("renders cleanly without category link when kategori is null", async () => {
    setupMockSupabase({ ...mockBeritaHtml, kategori: null });

    const params = Promise.resolve({ id: "123" });
    const jsx = await BeritaDetailPage({ params });
    render(jsx);

    expect(screen.queryByRole("link", { name: "Prestasi" })).toBeNull();
    expect(screen.getByText("Prestasi Robotik Santri MIM PK Dimoro")).toBeDefined();
  });

  it("calls notFound() when berita is not found", async () => {
    setupMockSupabase(null);

    const params = Promise.resolve({ id: "non-existent" });
    await expect(BeritaDetailPage({ params })).rejects.toThrow("NEXT_NOT_FOUND");

    expect(notFound).toHaveBeenCalled();
  });

  describe("generateMetadata", () => {
    it("generates correct metadata for published and archived berita", async () => {
      const mockSupabase = setupMockSupabase(mockBeritaArchived);

      const params = Promise.resolve({ id: "125" });
      const meta = await generateMetadata({ params });

      expect(mockSupabase.mockIn).toHaveBeenCalledWith("status", ["terbit", "arsip"]);
      expect(meta.title).toBe(`Dokumentasi Mukernas 2024 - ${SCHOOL_NAME}`);
      expect(meta.description).toBe(mockBeritaArchived.ringkasan);
      expect(meta.openGraph?.title).toBe(mockBeritaArchived.judul);
      expect(meta.openGraph?.images).toEqual([mockBeritaArchived.image_url]);
    });

    it("generates fallback metadata when berita not found", async () => {
      setupMockSupabase(null);

      const params = Promise.resolve({ id: "non-existent" });
      const meta = await generateMetadata({ params });

      expect(meta.title).toBe(`Berita Tidak Ditemukan - ${SCHOOL_NAME}`);
    });
  });
});
