import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockRequireRole, mockCreateAdminClient, mockRevalidatePath } = vi.hoisted(() => ({
  mockRequireRole: vi.fn(),
  mockCreateAdminClient: vi.fn(),
  mockRevalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth/guards", () => ({
  requireRole: mockRequireRole,
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: mockCreateAdminClient,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: mockRevalidatePath,
}));

import { updateBiayaAndSppAction } from "../actions";

describe("updateBiayaAndSppAction rekeningPpdb persistence", () => {
  const mockEq = vi.fn();
  const mockUpdate = vi.fn();
  const mockUpsert = vi.fn();
  const mockFrom = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireRole.mockResolvedValue({ authorized: true, role: "admin" });
    mockEq.mockResolvedValue({ error: null });
    mockUpdate.mockReturnValue({ eq: mockEq });
    mockUpsert.mockResolvedValue({ error: null });
    mockFrom.mockImplementation((table: string) => {
      if (table === "konten_halaman") {
        return {
          update: mockUpdate,
          upsert: mockUpsert,
        };
      }
      return {
        delete: vi.fn().mockReturnValue({ in: vi.fn().mockResolvedValue({ error: null }) }),
        update: mockUpdate,
        insert: vi.fn().mockResolvedValue({ error: null }),
      };
    });
    mockCreateAdminClient.mockResolvedValue({ from: mockFrom });
  });

  it("rejects invalid rekeningPpdb before touching konten_halaman", async () => {
    const res = await updateBiayaAndSppAction({
      biaya: [],
      catatanSpp: "Catatan SPP",
      deletedIds: [],
      rekeningPpdb: {
        accounts: [
          {
            id: "rek-1",
            nama_bank: "   ",
            nomor_rekening: "7123456789",
            atas_nama: "MIM PK Dimoro",
            is_active: true,
          },
        ],
        catatan_pembayaran: "",
        wa_konfirmasi: "",
      },
    });

    expect(res.success).toBe(false);
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it("upserts rekening-ppdb into konten_halaman and revalidates /admin/pendaftar", async () => {
    const validRekening = {
      accounts: [
        {
          id: "rek-1",
          nama_bank: "BSI",
          nomor_rekening: "7123456789",
          atas_nama: "MIM PK Dimoro",
          keterangan: "Daftar Ulang",
          is_active: true,
        },
      ],
      catatan_pembayaran: "Kirim bukti transfer ke bendahara.",
      wa_konfirmasi: "081234567890",
    };

    const res = await updateBiayaAndSppAction({
      biaya: [],
      catatanSpp: "Catatan SPP",
      deletedIds: [],
      rekeningPpdb: validRekening,
    });

    expect(res.success).toBe(true);
    expect(mockUpsert).toHaveBeenCalledWith(
      {
        slug: "rekening-ppdb",
        judul: "Rekening Pembayaran PPDB",
        isi: validRekening,
      },
      { onConflict: "slug" }
    );
    expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/pendaftar");
  });

  it("does not upsert rekening-ppdb when rekeningPpdb is omitted", async () => {
    const res = await updateBiayaAndSppAction({
      biaya: [],
      catatanSpp: "Catatan SPP",
      deletedIds: [],
    });

    expect(res.success).toBe(true);
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it("rejects unauthorized role before touching database", async () => {
    mockRequireRole.mockResolvedValue({
      authorized: false,
      message: "Akses ditolak",
    });

    const res = await updateBiayaAndSppAction({
      biaya: [],
      catatanSpp: "Catatan SPP",
      deletedIds: [],
      rekeningPpdb: {
        accounts: [],
        catatan_pembayaran: "",
        wa_konfirmasi: "",
      },
    });

    expect(res.success).toBe(false);
    expect(mockCreateAdminClient).not.toHaveBeenCalled();
  });

  it("returns error when rekening-ppdb upsert fails", async () => {
    mockUpsert.mockResolvedValue({ error: { message: "Upsert DB error" } });

    const res = await updateBiayaAndSppAction({
      biaya: [],
      catatanSpp: "Catatan SPP",
      deletedIds: [],
      rekeningPpdb: {
        accounts: [],
        catatan_pembayaran: "",
        wa_konfirmasi: "",
      },
    });

    expect(res.success).toBe(false);
    expect(res.message).toContain("Upsert DB error");
  });
});
