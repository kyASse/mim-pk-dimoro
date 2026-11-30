export type PendaftarPrintData = {
  id?: string;
  nama_lengkap?: string | null;
  nama_panggilan?: string | null;
  jenis_kelamin?: string | null;
  tempat_lahir?: string | null;
  tanggal_lahir?: string | null;
  agama?: string | null;
  kewarganegaraan?: string | null;
  status_anak?: string | null;
  anak_ke?: number | string | null;
  jumlah_saudara_kandung?: number | string | null;
  bahasa_sehari_hari?: string | null;
  tk_asal?: string | null;
  cita_cita?: string | null;
  hobi?: string | null;
  alamat_lengkap?: string | null;
  nomor_telepon?: string | null;
  jarak_tempat_tinggal?: string | number | null;
  transportasi?: string | null;
  berat_badan?: number | string | null;
  tinggi_badan?: number | string | null;
  golongan_darah?: string | null;
  nama_ayah_kandung?: string | null;
  pendidikan_ayah?: string | null;
  pekerjaan_ayah?: string | null;
  nama_ibu_kandung?: string | null;
  pendidikan_ibu?: string | null;
  pekerjaan_ibu?: string | null;
  alamat_orang_tua?: string | null;
  gaji_orang_tua?: string | null;
  email?: string | null;
  wali_nama?: string | null;
  wali_hubungan?: string | null;
  wali_pendidikan?: string | null;
  wali_pekerjaan?: string | null;
  wali_alamat?: string | null;
  wali_telepon?: string | null;
  memiliki_kebutuhan_khusus?: boolean | string | null;
  jenis_kebutuhan_khusus?: string | string[] | null;
  deskripsi_kebutuhan_khusus?: string | null;
  nomor_induk?: string | null;
  diterima_di_kelas?: string | null;
  diterima_pada_tanggal?: string | null;
  created_at?: string | null;
};

const SIGNATURE_PLACEHOLDER = "....................................................";

/**
 * Formats an ISO/date string to an Indonesian long date (e.g. "12 Mei 2019").
 * Returns "-" for empty/nullish values and preserves invalid strings as-is.
 */
export function formatTanggalIndonesia(dateStr?: string | null): string {
  if (!dateStr || !dateStr.trim()) return "-";
  try {
    const date = new Date(dateStr);
    if (Number.isNaN(date.getTime())) return dateStr;
    return date.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  } catch {
    return dateStr;
  }
}

/**
 * Resolves the academic year string ("YYYY/YYYY+1") from a reference date.
 */
export function resolveTahunPelajaran(referenceDate: Date = new Date()): string {
  const currentYear = referenceDate.getFullYear();
  return `${currentYear}/${currentYear + 1}`;
}

/**
 * Safely normalizes `jenis_kebutuhan_khusus` from string[], JSON array string, or plain string.
 */
export function parseJenisKebutuhanKhusus(input?: string | string[] | null): string[] {
  if (!input) return [];

  if (Array.isArray(input)) {
    return input
      .map((item) => (typeof item === "string" ? item.trim() : ""))
      .filter((item) => item.length > 0);
  }

  if (typeof input === "string") {
    const trimmed = input.trim();
    if (!trimmed) return [];

    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .map((item) => (typeof item === "string" ? item.trim() : String(item).trim()))
          .filter((item) => item.length > 0);
      }
      if (typeof parsed === "string") {
        const clean = parsed.trim();
        return clean ? [clean] : [];
      }
      return [trimmed];
    } catch {
      return [trimmed];
    }
  }

  return [];
}

/**
 * Resolves the signature date with priority: diterima_pada_tanggal -> created_at -> fallbackDate.
 */
export function resolvePrintDate(
  pendaftar: Pick<PendaftarPrintData, "diterima_pada_tanggal" | "created_at">,
  fallbackDate: Date = new Date()
): string {
  const rawDate =
    (pendaftar.diterima_pada_tanggal && pendaftar.diterima_pada_tanggal.trim()) ||
    (pendaftar.created_at && pendaftar.created_at.trim()) ||
    fallbackDate.toISOString();

  return formatTanggalIndonesia(rawDate);
}

/**
 * Resolves the parent/guardian signature name with fallback to dotted placeholder.
 */
export function resolveNamaOrangTuaTtd(
  pendaftar: Pick<PendaftarPrintData, "nama_ayah_kandung" | "nama_ibu_kandung" | "wali_nama">
): string {
  const candidates = [
    pendaftar.nama_ayah_kandung,
    pendaftar.nama_ibu_kandung,
    pendaftar.wali_nama,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim().length > 0) {
      return candidate.trim();
    }
  }

  return SIGNATURE_PLACEHOLDER;
}
