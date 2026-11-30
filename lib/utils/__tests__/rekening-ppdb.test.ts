import { describe, it, expect } from "vitest";
import {
  DEFAULT_REKENING_PPDB,
  parseRekeningPpdb,
  rekeningPpdbContentSchema,
  getActiveRekeningAccounts,
  resolveNominalByGender,
  formatPendaftarWhatsAppMessage,
  type RekeningPpdbContent,
} from "../rekening-ppdb";
import { parseRekeningPpdb as parseFromAdminUtils } from "@/app/admin/konten/edit/[slug]/utils";

describe("parseRekeningPpdb", () => {
  it("returns DEFAULT_REKENING_PPDB for null, malformed JSON, or invalid object", () => {
    expect(parseRekeningPpdb(null)).toEqual(DEFAULT_REKENING_PPDB);
    expect(parseRekeningPpdb("{not-json")).toEqual(DEFAULT_REKENING_PPDB);
    expect(parseRekeningPpdb({ invalid: true })).toEqual(DEFAULT_REKENING_PPDB);
  });

  it("parses valid object and double-stringified JSON", () => {
    const sample: RekeningPpdbContent = {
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
      wa_konfirmasi: "081299998888",
    };
    const doubleStringified = JSON.stringify(JSON.stringify(sample));
    expect(parseRekeningPpdb(doubleStringified)).toEqual(sample);
    expect(parseFromAdminUtils(sample)).toEqual(sample);
  });
});

describe("rekeningPpdbContentSchema", () => {
  it("rejects account with empty nama_bank, nomor_rekening, or atas_nama", () => {
    const emptyBank = rekeningPpdbContentSchema.safeParse({
      accounts: [
        {
          id: "1",
          nama_bank: "   ",
          nomor_rekening: "123",
          atas_nama: "MIM",
          is_active: true,
        },
      ],
      catatan_pembayaran: "",
      wa_konfirmasi: "",
    });
    expect(emptyBank.success).toBe(false);

    const emptyRek = rekeningPpdbContentSchema.safeParse({
      accounts: [
        {
          id: "1",
          nama_bank: "BSI",
          nomor_rekening: "  ",
          atas_nama: "MIM",
          is_active: true,
        },
      ],
      catatan_pembayaran: "",
      wa_konfirmasi: "",
    });
    expect(emptyRek.success).toBe(false);

    const emptyHolder = rekeningPpdbContentSchema.safeParse({
      accounts: [
        {
          id: "1",
          nama_bank: "BSI",
          nomor_rekening: "123",
          atas_nama: "",
          is_active: true,
        },
      ],
      catatan_pembayaran: "",
      wa_konfirmasi: "",
    });
    expect(emptyHolder.success).toBe(false);
  });
});

describe("resolveNominalByGender & getActiveRekeningAccounts", () => {
  it("filters only active accounts", () => {
    const active = getActiveRekeningAccounts({
      accounts: [
        {
          id: "1",
          nama_bank: "BSI",
          nomor_rekening: "111",
          atas_nama: "MIM",
          is_active: false,
        },
        {
          id: "2",
          nama_bank: "BRI",
          nomor_rekening: "222",
          atas_nama: "MIM",
          is_active: true,
        },
      ],
      catatan_pembayaran: "",
      wa_konfirmasi: "",
    });
    expect(active).toHaveLength(1);
    expect(active[0].id).toBe("2");
  });

  it("resolves gender case-insensitively and returns null for unknown", () => {
    const summary = { totalPutra: 1200000, totalPutri: 1350000 };
    expect(resolveNominalByGender("L", summary)).toBe(1200000);
    expect(resolveNominalByGender("Laki-laki", summary)).toBe(1200000);
    expect(resolveNominalByGender(" Putra ", summary)).toBe(1200000);
    expect(resolveNominalByGender("p", summary)).toBe(1350000);
    expect(resolveNominalByGender("Perempuan", summary)).toBe(1350000);
    expect(resolveNominalByGender("Putri", summary)).toBe(1350000);
    expect(resolveNominalByGender(null, summary)).toBeNull();
    expect(resolveNominalByGender("Lainnya", summary)).toBeNull();
  });
});

describe("formatPendaftarWhatsAppMessage", () => {
  const rekening: RekeningPpdbContent = {
    accounts: [
      {
        id: "1",
        nama_bank: "BSI",
        nomor_rekening: "7123456789",
        atas_nama: "MIM PK Dimoro",
        keterangan: "Daftar Ulang",
        is_active: true,
      },
      {
        id: "2",
        nama_bank: "BRI",
        nomor_rekening: "0000000000",
        atas_nama: "Nonaktif",
        is_active: false,
      },
    ],
    catatan_pembayaran: "Cantumkan nama calon siswa di berita transfer.",
    wa_konfirmasi: "081111222333",
  };

  it("formats verifikasi_pembayaran with active accounts, Putra nominal, note, and WA confirmation", () => {
    const msg = formatPendaftarWhatsAppMessage({
      template: "verifikasi_pembayaran",
      recipient: {
        id: "1",
        nama_lengkap: "Fatih",
        nama_ayah_kandung: "Murad",
        jenis_kelamin: "L",
        regId: "MIM-2026-0001",
      },
      rekeningPpdb: rekening,
      biayaSummary: { totalPutra: 1200000, totalPutri: 1350000 },
      includeNominal: true,
    });
    expect(msg).toContain("BSI");
    expect(msg).toContain("7123456789");
    expect(msg).not.toContain("0000000000");
    expect(msg).toContain("Rp 1.200.000");
    expect(msg).toContain("Cantumkan nama calon siswa");
    expect(msg).toContain("081111222333");
  });

  it("supports custom nominal override and includeNominal=false", () => {
    const withOverride = formatPendaftarWhatsAppMessage({
      template: "verifikasi_pembayaran",
      recipient: { id: "1", nama_lengkap: "Aisyah", jenis_kelamin: "P" },
      rekeningPpdb: rekening,
      biayaSummary: { totalPutra: 1200000, totalPutri: 1350000 },
      includeNominal: true,
      nominalOverride: "500.000",
    });
    expect(withOverride).toContain("Rp 500.000");
    expect(withOverride).not.toContain("Rp 1.350.000");

    const withoutNominal = formatPendaftarWhatsAppMessage({
      template: "verifikasi_pembayaran",
      recipient: { id: "1", nama_lengkap: "Aisyah", jenis_kelamin: "P" },
      rekeningPpdb: rekening,
      biayaSummary: { totalPutra: 1200000, totalPutri: 1350000 },
      includeNominal: false,
    });
    expect(withoutNominal).not.toContain("Rp ");
  });

  it("removes portal wali murid placeholder from kelulusan and honors includeRekeningInKelulusan", () => {
    const msgWithBank = formatPendaftarWhatsAppMessage({
      template: "kelulusan",
      recipient: {
        id: "1",
        nama_lengkap: "Fatih",
        jenis_kelamin: "Laki-laki",
      },
      rekeningPpdb: rekening,
      biayaSummary: { totalPutra: 1200000, totalPutri: 1350000 },
      includeRekeningInKelulusan: true,
      includeNominal: true,
    });
    expect(msgWithBank).not.toContain("portal wali murid");
    expect(msgWithBank).toContain("7123456789");
    expect(msgWithBank).toContain("Rp 1.200.000");

    const msgWithoutBank = formatPendaftarWhatsAppMessage({
      template: "kelulusan",
      recipient: { id: "1", nama_lengkap: "Fatih" },
      rekeningPpdb: rekening,
      includeRekeningInKelulusan: false,
    });
    expect(msgWithoutBank).not.toContain("portal wali murid");
    expect(msgWithoutBank).not.toContain("7123456789");
  });

  it("omits bank block cleanly when zero active accounts exist", () => {
    const msg = formatPendaftarWhatsAppMessage({
      template: "verifikasi_pembayaran",
      recipient: { id: "1", nama_lengkap: "Fatih" },
      rekeningPpdb: DEFAULT_REKENING_PPDB,
    });
    expect(msg).not.toContain("undefined");
    expect(msg).not.toContain("No. Rek");
  });
});
