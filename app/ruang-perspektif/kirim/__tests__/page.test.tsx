import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import KirimOpiniPage, { metadata } from "../page";
import { getActiveCategoryNamesByModul } from "@/lib/services/kategori";

vi.mock("@/lib/services/kategori", () => ({
  getActiveCategoryNamesByModul: vi.fn(),
}));

// Mock child form
vi.mock("@/components/ruang-perspektif/OpiniSubmissionForm", () => ({
  default: ({ categories }: { categories?: string[] }) => (
    <div
      data-testid="mock-opini-submission-form"
      data-categories={JSON.stringify(categories ?? [])}
    >
      Form Pengiriman
    </div>
  ),
}));

describe("Kirim Opini Page (app/ruang-perspektif/kirim/page.tsx)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders page with active categories passed to submission form", async () => {
    const activeCategories = [
      "Pola Asuh & Parenting",
      "Teknologi Pendidikan",
    ];
    vi.mocked(getActiveCategoryNamesByModul).mockResolvedValue(activeCategories);

    const jsx = await KirimOpiniPage();
    render(jsx);

    expect(getActiveCategoryNamesByModul).toHaveBeenCalledWith("ruang_perspektif");
    const formEl = screen.getByTestId("mock-opini-submission-form");
    expect(formEl).toBeDefined();
    expect(formEl.getAttribute("data-categories")).toBe(
      JSON.stringify(activeCategories),
    );
  });

  it("exports correct metadata", () => {
    expect(metadata.title).toBe("Kirim Tulisan Opini | Ruang Perspektif MIM PK Dimoro");
    expect(metadata.description).toBe(
      "Formulir kontribusi naskah opini untuk guru, orang tua murid, dan pemerhati pendidikan MIM PK Dimoro."
    );
  });
});
