import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import PendaftaranPage from "../page";

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}));

vi.mock("@/lib/services/public-content", () => ({
  getPPDBFlowContent: vi.fn(),
}));

vi.mock("@/components/Pendaftaran/PendaftaranForm", () => ({
  default: () => <div data-testid="mock-pendaftaran-form">Mock Form</div>,
}));

import { createClient } from "@/lib/supabase/server";
import { getPPDBFlowContent } from "@/lib/services/public-content";

describe("Pendaftaran Payment Notice", () => {
  const eqSpy = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getPPDBFlowContent).mockResolvedValue({
      formulir_pdf_url: "/test-formulir.pdf",
      alur_online: [],
      alur_offline: [],
    });

    const mockFrom = vi.fn((table: string) => {
      if (table === "konten_halaman") {
        return {
          select: vi.fn().mockReturnThis(),
          eq: eqSpy.mockImplementation(() => ({
            single: vi.fn().mockResolvedValue({ data: null }),
          })),
        };
      }
      if (table === "biaya_pendaftaran") {
        return {
          select: vi.fn().mockReturnThis(),
          order: vi.fn().mockResolvedValue({
            data: [
              {
                id: 1,
                komponen_biaya: "Daftar Ulang",
                biaya_putra: 100000,
                biaya_putri: 100000,
              },
            ],
          }),
        };
      }
      return {
        select: vi.fn().mockReturnThis(),
        order: vi.fn().mockResolvedValue({ data: [] }),
        single: vi.fn().mockResolvedValue({ data: null }),
      };
    });

    vi.mocked(createClient).mockResolvedValue({
      from: mockFrom,
    } as never);
  });

  it("displays WhatsApp payment verification notice and never queries or renders rekening-ppdb", async () => {
    const PageComponent = await PendaftaranPage();
    render(PageComponent);

    const notice = screen.getByText(/nomor rekening pembayaran resmi/i);
    expect(notice).toBeInTheDocument();
    expect(notice).toHaveTextContent(/WhatsApp/i);
    expect(notice).toHaveTextContent(/verifikasi/i);

    const queriedSlugs = eqSpy.mock.calls.map((call) => call[1]);
    expect(queriedSlugs).not.toContain("rekening-ppdb");
  });
});
