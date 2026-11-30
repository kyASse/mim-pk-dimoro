import { describe, it, expect } from "vitest";
import {
  formatTanggalIndonesia,
  resolveTahunPelajaran,
  parseJenisKebutuhanKhusus,
  resolvePrintDate,
  resolveNamaOrangTuaTtd,
} from "../formulir-print";

describe("formulir-print utilities", () => {
  it("formats valid ISO date to Indonesian long date and preserves invalid strings", () => {
    expect(formatTanggalIndonesia("2019-05-12")).toBe("12 Mei 2019");
    expect(formatTanggalIndonesia(null)).toBe("-");
    expect(formatTanggalIndonesia("")).toBe("-");
    expect(formatTanggalIndonesia("invalid-date")).toBe("invalid-date");
  });

  it("resolves academic year string from reference date", () => {
    expect(resolveTahunPelajaran(new Date("2026-11-30T00:00:00Z"))).toBe("2026/2027");
  });

  it("parses jenis_kebutuhan_khusus safely from array, JSON string, plain string, or empty", () => {
    expect(parseJenisKebutuhanKhusus(["Autis", "  ", "Tuna Rungu"])).toEqual(["Autis", "Tuna Rungu"]);
    expect(parseJenisKebutuhanKhusus('["Disleksia","ADHD"]')).toEqual(["Disleksia", "ADHD"]);
    expect(parseJenisKebutuhanKhusus('["Disleksia", null, 123, ""]')).toEqual(["Disleksia"]);
    expect(parseJenisKebutuhanKhusus("Kesulitan Belajar")).toEqual(["Kesulitan Belajar"]);
    expect(parseJenisKebutuhanKhusus("{broken-json")).toEqual(["{broken-json"]);
    expect(parseJenisKebutuhanKhusus("null")).toEqual([]);
    expect(parseJenisKebutuhanKhusus("{}")).toEqual([]);
    expect(parseJenisKebutuhanKhusus("   ")).toEqual([]);
    expect(parseJenisKebutuhanKhusus(null)).toEqual([]);
  });

  it("resolves print date with priority: diterima_pada_tanggal -> created_at -> fallbackDate", () => {
    const fallback = new Date("2026-11-30T00:00:00Z");
    expect(
      resolvePrintDate({ diterima_pada_tanggal: "2026-07-15", created_at: "2026-05-01" }, fallback)
    ).toBe("15 Juli 2026");
    expect(
      resolvePrintDate({ diterima_pada_tanggal: null, created_at: "2026-05-01" }, fallback)
    ).toBe("1 Mei 2026");
    expect(resolvePrintDate({}, fallback)).toBe("30 November 2026");
  });

  it("resolves parent signature name with priority: ayah -> ibu -> wali -> dotted placeholder", () => {
    expect(resolveNamaOrangTuaTtd({ nama_ayah_kandung: "Budi", nama_ibu_kandung: "Siti" })).toBe("Budi");
    expect(resolveNamaOrangTuaTtd({ nama_ayah_kandung: "", nama_ibu_kandung: "Siti" })).toBe("Siti");
    expect(resolveNamaOrangTuaTtd({ wali_nama: "Ahmad" })).toBe("Ahmad");
    expect(resolveNamaOrangTuaTtd({})).toBe("....................................................");
  });
});
