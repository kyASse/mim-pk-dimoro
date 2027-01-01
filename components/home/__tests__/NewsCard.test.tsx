import { describe, it, expect, vi } from "vitest";
import React from "react";
import { render, screen } from "@testing-library/react";
import NewsCard from "../NewsCard";
import { getKategoriBadgeClasses, type MasterKategoriRecord } from "@/lib/utils/kategori";

vi.mock("motion/react", () => ({
  motion: {
    div: ({
      children,
      whileInView: _whileInView,
      initial: _initial,
      animate: _animate,
      viewport: _viewport,
      transition: _transition,
      ...props
    }: Record<string, unknown> & { children?: React.ReactNode }) => (
      <div {...(props as React.HTMLAttributes<HTMLDivElement>)}>{children}</div>
    ),
  },
  useReducedMotion: () => true,
}));

vi.mock("next/image", () => ({
  default: ({ fill: _fill, ...props }: Record<string, unknown>) => (
    <img alt="" {...(props as React.ImgHTMLAttributes<HTMLImageElement>)} />
  ),
}));

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const sampleCategories: MasterKategoriRecord[] = [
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
];

const baseItem = {
  id: "42",
  judul: "Pembukaan PPDB Tahun Ajaran Baru",
  ringkasan: "Pendaftaran peserta didik baru telah dibuka.",
  image_url: "/images/ppdb.jpg",
  tanggal_terbit: "2026-01-15",
  penulis_id: "user-1",
  created_at: "2026-01-15T08:00:00Z",
};

describe("NewsCard", () => {
  it("renders category badge using getKategoriBadgeClasses when item.kategori is set", () => {
    render(
      <NewsCard
        item={{ ...baseItem, kategori: "PPDB" }}
        index={0}
        categories={sampleCategories}
      />
    );

    const badge = screen.getByText("PPDB");
    const expectedClasses = getKategoriBadgeClasses("PPDB", sampleCategories).split(" ");
    for (const cls of expectedClasses) {
      expect(badge.className).toContain(cls);
    }
  });

  it("does not render category badge when item.kategori is null, undefined, or whitespace", () => {
    const { rerender, container } = render(
      <NewsCard
        item={{ ...baseItem, kategori: null }}
        index={0}
        categories={sampleCategories}
      />
    );
    expect(container.querySelector(".rounded-full.border")).toBeNull();
    expect(screen.queryByText("PPDB")).toBeNull();

    rerender(
      <NewsCard
        item={{ ...baseItem, kategori: undefined }}
        index={0}
        categories={sampleCategories}
      />
    );
    expect(container.querySelector(".rounded-full.border")).toBeNull();

    rerender(
      <NewsCard
        item={{ ...baseItem, kategori: "   " }}
        index={0}
        categories={sampleCategories}
      />
    );
    expect(container.querySelector(".rounded-full.border")).toBeNull();
  });
});
