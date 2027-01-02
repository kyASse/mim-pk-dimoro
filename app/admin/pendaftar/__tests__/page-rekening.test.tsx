import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";

const { mockRedirect, mockCreateClient } = vi.hoisted(() => ({
  mockRedirect: vi.fn((_url: string) => {
    throw new Error("NEXT_REDIRECT");
  }),
  mockCreateClient: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => mockRedirect(url),
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: mockCreateClient,
}));

import KelolaPendaftarPage from "../page";
import DetailPendaftarPage from "../detail/[id]/page";
import EditBiayaPage from "../../akademik/edit-biaya/page";

describe("Server page wiring for rekening-ppdb & biayaSummary", () => {
  const sampleRekening = {
    accounts: [
      {
        id: "rek-1",
        nama_bank: "BSI",
        nomor_rekening: "7123456789",
        atas_nama: "MIM PK Dimoro",
        is_active: true,
      },
    ],
    catatan_pembayaran: "Catatan transfer",
    wa_konfirmasi: "081234500000",
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("KelolaPendaftarPage fetches rekening-ppdb and biaya_pendaftaran", async () => {
    const fromSpy = vi.fn((table: string) => {
      if (table === "pendaftar") {
        return {
          select: vi.fn().mockReturnThis(),
          order: vi.fn().mockResolvedValue({ data: [], error: null }),
        };
      }
      if (table === "konten_halaman") {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          maybeSingle: vi.fn().mockResolvedValue({
            data: { isi: sampleRekening },
            error: null,
          }),
        };
      }
      return {
        select: vi.fn().mockResolvedValue({
          data: [
            { id: 1, komponen_biaya: "Daftar Ulang", biaya_putra: 100000, biaya_putri: 150000 },
          ],
          error: null,
        }),
      };
    });

    mockCreateClient.mockResolvedValue({
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: "u1" } } }) },
      from: fromSpy,
    });

    const el = await KelolaPendaftarPage();
    render(el);
    expect(fromSpy).toHaveBeenCalledWith("konten_halaman");
    expect(fromSpy).toHaveBeenCalledWith("biaya_pendaftaran");
  });

  it("DetailPendaftarPage fetches rekening-ppdb and biaya_pendaftaran", async () => {
    const fromSpy = vi.fn((table: string) => {
      if (table === "pendaftar") {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          single: vi.fn().mockResolvedValue({
            data: {
              id: "p1",
              nama_lengkap: "Muhammad Fatih",
              jenis_kelamin: "L",
              created_at: "2026-08-01T00:00:00Z",
            },
            error: null,
          }),
        };
      }
      if (table === "konten_halaman") {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          maybeSingle: vi.fn().mockResolvedValue({
            data: { isi: sampleRekening },
            error: null,
          }),
        };
      }
      return {
        select: vi.fn().mockResolvedValue({ data: [], error: null }),
      };
    });

    mockCreateClient.mockResolvedValue({ from: fromSpy });
    const el = await DetailPendaftarPage({ params: Promise.resolve({ id: "p1" }) });
    render(el);
    expect(screen.getByRole("heading", { name: /Muhammad Fatih/i })).toBeInTheDocument();
    expect(fromSpy).toHaveBeenCalledWith("konten_halaman");
    expect(fromSpy).toHaveBeenCalledWith("biaya_pendaftaran");
  });

  it("EditBiayaPage sets rekeningLoadError when rekening-ppdb query errors", async () => {
    const fromSpy = vi.fn((table: string) => {
      if (table === "biaya_pendaftaran") {
        return {
          select: vi.fn().mockReturnThis(),
          order: vi.fn().mockResolvedValue({ data: [], error: null }),
        };
      }
      return {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockImplementation((_col: string, slug: string) => {
          if (slug === "rekening-ppdb") {
            return {
              maybeSingle: vi.fn().mockResolvedValue({
                data: null,
                error: { message: "Transient DB error" },
              }),
            };
          }
          return {
            single: vi.fn().mockResolvedValue({ data: null, error: null }),
          };
        }),
      };
    });

    mockCreateClient.mockResolvedValue({
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: "u1" } } }) },
      from: fromSpy,
    });

    const el = await EditBiayaPage();
    render(el);
    expect(screen.getByText(/gagal memuat data rekening/i)).toBeInTheDocument();
  });
});
