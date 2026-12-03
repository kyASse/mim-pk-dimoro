import { z } from "zod";
import { SCHOOL_NAME, SCHOOL_WHATSAPP } from "@/lib/school-config";
import { formatRupiah, parseRupiah } from "@/app/admin/akademik/edit-biaya/utils";

export interface RekeningPpdbItem {
  id: string;
  nama_bank: string;
  nomor_rekening: string;
  atas_nama: string;
  keterangan?: string;
  is_active: boolean;
}

export interface RekeningPpdbContent {
  accounts: RekeningPpdbItem[];
  catatan_pembayaran: string;
  wa_konfirmasi: string;
}

export interface BiayaSummary {
  totalPutra: number;
  totalPutri: number;
}

export type WhatsAppTemplateType =
  | "observasi"
  | "berkas"
  | "verifikasi_pembayaran"
  | "kelulusan";

export interface WhatsAppMessageRecipient {
  id: string;
  nama_lengkap: string | null;
  nama_ayah_kandung?: string | null;
  nomor_telepon?: string | null;
  status_pendaftaran?: string | null;
  jenis_kelamin?: string | null;
  regId?: string;
}

export interface FormatWhatsAppMessageParams {
  template: WhatsAppTemplateType;
  recipient: WhatsAppMessageRecipient;
  rekeningPpdb?: RekeningPpdbContent | null;
  biayaSummary?: BiayaSummary | null;
  tanggalTes?: string;
  waktuTes?: string;
  lokasiTes?: string;
  catatanBerkas?: string;
  includeNominal?: boolean;
  nominalOverride?: string | number | null;
  includeRekeningInKelulusan?: boolean;
}

export const DEFAULT_REKENING_PPDB: RekeningPpdbContent = {
  accounts: [],
  catatan_pembayaran: "",
  wa_konfirmasi: "",
};

export const rekeningPpdbItemSchema = z.object({
  id: z.string().trim().min(1, "ID rekening wajib diisi."),
  nama_bank: z.string().trim().min(1, "Nama bank wajib diisi."),
  nomor_rekening: z.string().trim().min(1, "Nomor rekening wajib diisi."),
  atas_nama: z.string().trim().min(1, "Nama pemilik rekening wajib diisi."),
  keterangan: z
    .string()
    .nullish()
    .transform((v) => (v === null || v === undefined ? undefined : v)),
  is_active: z.boolean(),
});

export const rekeningPpdbContentSchema = z.object({
  accounts: z.array(rekeningPpdbItemSchema),
  catatan_pembayaran: z
    .string()
    .nullish()
    .transform((v) => v ?? ""),
  wa_konfirmasi: z
    .string()
    .nullish()
    .transform((v) => v ?? ""),
});

function unwrapJsonValue(value: unknown, depth = 0): unknown {
  if (typeof value !== "string" || depth >= 5) {
    return value;
  }
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (typeof parsed === "string") {
      return unwrapJsonValue(parsed, depth + 1);
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Parses `konten_halaman.isi` for slug `rekening-ppdb` with safe fallback.
 */
export function parseRekeningPpdb(rawIsi: unknown): RekeningPpdbContent {
  if (!rawIsi) return DEFAULT_REKENING_PPDB;
  const unwrapped = unwrapJsonValue(rawIsi);
  if (!unwrapped || typeof unwrapped !== "object" || Array.isArray(unwrapped)) {
    return DEFAULT_REKENING_PPDB;
  }

  const result = rekeningPpdbContentSchema.safeParse(unwrapped);
  if (!result.success) {
    return DEFAULT_REKENING_PPDB;
  }
  return result.data;
}

/**
 * Returns only active bank accounts from a RekeningPpdbContent payload.
 */
export function getActiveRekeningAccounts(
  content?: RekeningPpdbContent | null
): RekeningPpdbItem[] {
  if (!content || !Array.isArray(content.accounts)) return [];
  return content.accounts.filter((account) => Boolean(account.is_active));
}

/**
 * Resolves Putra or Putri total fee based on candidate gender.
 */
export function resolveNominalByGender(
  jenisKelamin?: string | null,
  biayaSummary?: BiayaSummary | null
): number | null {
  if (!jenisKelamin || !biayaSummary) return null;
  const normalized = jenisKelamin.trim().toLowerCase();
  if (normalized === "l" || normalized === "laki-laki" || normalized === "putra") {
    return typeof biayaSummary.totalPutra === "number" && !Number.isNaN(biayaSummary.totalPutra)
      ? Math.max(0, Math.round(biayaSummary.totalPutra))
      : null;
  }
  if (normalized === "p" || normalized === "perempuan" || normalized === "putri") {
    return typeof biayaSummary.totalPutri === "number" && !Number.isNaN(biayaSummary.totalPutri)
      ? Math.max(0, Math.round(biayaSummary.totalPutri))
      : null;
  }
  return null;
}

/**
 * Returns true if nominal override is non-empty and cannot be parsed as a valid non-negative integer.
 */
export function isNominalOverrideInvalid(
  nominalOverride?: string | number | null
): boolean {
  if (nominalOverride === null || nominalOverride === undefined) return false;
  if (typeof nominalOverride === "number") {
    return Number.isNaN(nominalOverride) || nominalOverride < 0;
  }
  const trimmed = nominalOverride.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("-")) return true;
  const withoutDecimal = trimmed.replace(/,\d{1,2}$/, "");
  return !/\d/.test(withoutDecimal);
}

function resolveEffectiveNominal(
  recipient: WhatsAppMessageRecipient,
  biayaSummary?: BiayaSummary | null,
  includeNominal = true,
  nominalOverride?: string | number | null
): number | null {
  if (!includeNominal) return null;

  if (nominalOverride !== null && nominalOverride !== undefined) {
    const rawStr = String(nominalOverride).trim();
    if (rawStr.length > 0) {
      if (isNominalOverrideInvalid(rawStr)) {
        return null;
      }
      const integerPart = rawStr.replace(/,\d{1,2}$/, "");
      return parseRupiah(integerPart);
    }
  }

  const autoAmount = resolveNominalByGender(recipient.jenis_kelamin, biayaSummary);
  return autoAmount !== null && autoAmount > 0 ? autoAmount : null;
}

function buildPaymentDetailsLines(
  rekeningPpdb: RekeningPpdbContent | null | undefined,
  effectiveNominal: number | null
): string[] {
  const activeAccounts = getActiveRekeningAccounts(rekeningPpdb);
  const lines: string[] = [];

  if (effectiveNominal !== null) {
    lines.push(`💰 Estimasi Total Biaya: *Rp ${formatRupiah(effectiveNominal)}*`);
  }

  if (activeAccounts.length > 0) {
    lines.push("🏦 *Rekening Pembayaran Resmi:*");
    for (const acc of activeAccounts) {
      const ketSuffix = acc.keterangan?.trim() ? ` (${acc.keterangan.trim()})` : "";
      lines.push(
        `• ${acc.nama_bank} — No. Rek: *${acc.nomor_rekening}* a.n. ${acc.atas_nama}${ketSuffix}`
      );
    }

    const catatan = rekeningPpdb?.catatan_pembayaran?.trim();
    if (catatan) {
      lines.push(`📌 Catatan: ${catatan}`);
    }

    const waKonfirmasi = rekeningPpdb?.wa_konfirmasi?.trim() || SCHOOL_WHATSAPP;
    lines.push(`📲 Konfirmasi & kirim bukti transfer ke: ${waKonfirmasi}`);
  }

  return lines;
}

/**
 * Formats official WhatsApp message for PPDB applicant notifications.
 */
export function formatPendaftarWhatsAppMessage(
  params: FormatWhatsAppMessageParams
): string {
  const {
    template,
    recipient,
    rekeningPpdb,
    biayaSummary,
    tanggalTes = "Sabtu, 28 Agustus 2026",
    waktuTes = "08.00 - 10.30 WIB",
    lokasiTes = `Kampus ${SCHOOL_NAME}`,
    catatanBerkas = "Fotokopi Akta Kelahiran dan Kartu Keluarga belum terunggah dengan jelas.",
    includeNominal = true,
    nominalOverride,
    includeRekeningInKelulusan = true,
  } = params;

  const studentName = recipient.nama_lengkap || "(Nama Siswa)";
  const parentName = recipient.nama_ayah_kandung
    ? `Bapak/Ibu ${recipient.nama_ayah_kandung}`
    : "Bapak/Ibu Orang Tua";
  const regId = recipient.regId ? ` (${recipient.regId})` : "";

  switch (template) {
    case "observasi":
      return `Assalamu’alaikum Wr. Wb.
Yth. ${parentName} dari Ananda *${studentName}*${regId},

Kami menginformasikan jadwal *Tes Observasi & Wawancara Calon Siswa Baru* ${SCHOOL_NAME}:
📅 Tanggal: ${tanggalTes}
⏰ Waktu: ${waktuTes}
📍 Tempat: ${lokasiTes}

Mohon hadir tepat waktu dan mendampingi ananda.
Wassalamu’alaikum Wr. Wb.
Panitia PPDB ${SCHOOL_NAME}`;

    case "berkas":
      return `Assalamu’alaikum Wr. Wb.
Yth. ${parentName} dari Ananda *${studentName}*${regId},

Terima kasih telah mendaftar di ${SCHOOL_NAME}. Berdasarkan verifikasi awal tim panitia PPDB, terdapat dokumen yang perlu dilengkapi/diperbarui:
📝 Catatan: ${catatanBerkas}

Bapak/Ibu dapat memperbarui berkas melalui portal pendaftaran online atau menyerahkannya langsung ke kantor madrasah.
Wassalamu’alaikum Wr. Wb.
Panitia PPDB ${SCHOOL_NAME}`;

    case "verifikasi_pembayaran": {
      const effectiveNominal = resolveEffectiveNominal(
        recipient,
        biayaSummary,
        includeNominal,
        nominalOverride
      );
      const paymentLines = buildPaymentDetailsLines(rekeningPpdb, effectiveNominal);
      if (paymentLines.length === 0) {
        const waFallback = rekeningPpdb?.wa_konfirmasi?.trim() || SCHOOL_WHATSAPP;
        return `Assalamu’alaikum Wr. Wb.
Yth. ${parentName} dari Ananda *${studentName}*${regId},

Alhamdulillah, berkas pendaftaran Ananda telah diverifikasi oleh tim panitia PPDB ${SCHOOL_NAME}. Untuk informasi rincian pembayaran daftar ulang, silakan menghubungi panitia melalui WhatsApp ${waFallback}.

Terima kasih atas perhatian Bapak/Ibu.
Wassalamu’alaikum Wr. Wb.
Panitia PPDB ${SCHOOL_NAME}`;
      }

      return `Assalamu’alaikum Wr. Wb.
Yth. ${parentName} dari Ananda *${studentName}*${regId},

Alhamdulillah, berkas pendaftaran Ananda telah diverifikasi oleh tim panitia PPDB ${SCHOOL_NAME}. Berikut informasi pembayaran daftar ulang:\n\n${paymentLines.join("\n")}

Terima kasih atas perhatian Bapak/Ibu.
Wassalamu’alaikum Wr. Wb.
Panitia PPDB ${SCHOOL_NAME}`;
    }

    case "kelulusan": {
      const effectiveNominal = includeRekeningInKelulusan
        ? resolveEffectiveNominal(
            recipient,
            biayaSummary,
            includeNominal,
            nominalOverride
          )
        : null;
      const paymentLines = includeRekeningInKelulusan
        ? buildPaymentDetailsLines(rekeningPpdb, effectiveNominal)
        : [];
      const paymentSection =
        paymentLines.length > 0 ? `\n\n${paymentLines.join("\n")}` : "";

      return `Assalamu’alaikum Wr. Wb.
Alhamdulillah, kami mengucapkan SELAMAT kepada Ananda *${studentName}*${regId} yang telah dinyatakan *DITERIMA* sebagai Peserta Didik Baru di ${SCHOOL_NAME} Tahun Ajaran 2026/2027.

Tahap selanjutnya adalah proses daftar ulang dan pengukuran seragam madrasah.${paymentSection}
Wassalamu’alaikum Wr. Wb.
Panitia PPDB ${SCHOOL_NAME}`;
    }

    default:
      return "";
  }
}
