'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireAdminSession } from '@/lib/auth/guard';
import { recordAuditLog } from '@/lib/auth/guards';
import {
  PENDAFTAR_IMPORT_ALLOWED_ROLES,
  PENDAFTAR_OFFLINE_IMPORT_CONFIG,
  applyPendaftarInFileDeduplication,
  buildPendaftarNameDobKey,
  buildPendaftarNikKey,
  normalizeAndValidatePendaftarOfflineRow,
  normalizePendaftarNameKey,
  type PendaftarOfflineNormalizedRow,
  type PendaftarStatusPendaftaran,
} from '@/lib/import/adapters/pendaftar-offline';
import type {
  BatchCommitChunkResult,
  BatchCommitRowFailure,
  DryRunResponse,
  DryRunRowResult,
  DuplicateStrategy,
} from '@/lib/import/types';
import { createAdminClient } from '@/lib/supabase/admin';

type AdminSupabaseClient = Awaited<ReturnType<typeof createAdminClient>>;

interface DbErrorLike {
  code?: string | null;
  message?: string | null;
}

interface PendaftarDbCandidate {
  id: string;
  nomor_induk: string | null;
  nama_lengkap: string;
  tanggal_lahir: string | null;
  status_pendaftaran: string | null;
}

interface PendaftarInsertPayload {
  nomor_induk: string | null;
  nama_lengkap: string;
  nama_panggilan: string | null;
  jenis_kelamin: 'Laki-laki' | 'Perempuan' | null;
  tempat_lahir: string | null;
  tanggal_lahir: string | null;
  agama: string;
  kewarganegaraan: 'WNI' | 'WNA';
  anak_ke: number | null;
  jumlah_saudara_kandung: number | null;
  status_anak: string | null;
  bahasa_sehari_hari: string | null;
  berat_badan: number | null;
  tinggi_badan: number | null;
  golongan_darah: 'A' | 'B' | 'AB' | 'O' | 'Tidak Tahu' | null;
  tk_asal: string | null;
  memiliki_kebutuhan_khusus: boolean;
  jenis_kebutuhan_khusus: string[];
  deskripsi_kebutuhan_khusus: string | null;
  hobi: string | null;
  cita_cita: string | null;
  alamat_lengkap: string | null;
  jarak_tempat_tinggal: string | null;
  transportasi: string | null;
  nomor_telepon: string | null;
  email: string | null;
  nama_ayah_kandung: string | null;
  pendidikan_ayah: string | null;
  pekerjaan_ayah: string | null;
  nama_ibu_kandung: string | null;
  pendidikan_ibu: string | null;
  pekerjaan_ibu: string | null;
  gaji_orang_tua: string | null;
  alamat_orang_tua: string | null;
  wali_nama: string | null;
  wali_hubungan: string | null;
  wali_pendidikan: string | null;
  wali_pekerjaan: string | null;
  wali_telepon: string | null;
  wali_alamat: string | null;
  jalur_pendaftaran: 'Offline' | 'Online';
  status_pendaftaran: PendaftarStatusPendaftaran;
  diterima_di_kelas: string | null;
  diterima_pada_tanggal: string | null;
}

type PendaftarUpdatePayload = Partial<PendaftarInsertPayload>;

const MAX_DRY_RUN_ROWS = PENDAFTAR_OFFLINE_IMPORT_CONFIG.maxRows ?? 2000;
const MAX_COMMIT_CHUNK_ROWS = 100;
const DB_LOOKUP_CHUNK_SIZE = 100;
const PENDAFTAR_LOOKUP_COLUMNS =
  'id, nomor_induk, nama_lengkap, tanggal_lahir, status_pendaftaran';

const AKUN_DIBUAT_PRESERVED_WARNING =
  "Status 'Akun Dibuat' dipertahankan; hanya biodata non-kosong yang diperbarui.";
const AKUN_DIBUAT_REJECTED_ERROR =
  "Status 'Akun Dibuat' tidak dapat dibuat atau diubah melalui import spreadsheet. Gunakan proses pembuatan akun portal resmi.";

const rawImportRowSchema = z.object({
  rowNumber: z.number().int().min(1, 'Nomor baris tidak valid.'),
  raw: z.record(z.string(), z.unknown()),
});

const dryRunImportPendaftarInputSchema = z.object({
  rows: z
    .array(rawImportRowSchema)
    .min(1, 'Minimal 1 baris data diperlukan untuk pratinjau.')
    .max(MAX_DRY_RUN_ROWS, `Maksimal ${MAX_DRY_RUN_ROWS} baris per proses import.`),
});

const commitImportPendaftarBatchInputSchema = z
  .object({
    duplicateStrategy: z.enum(['skip', 'update']),
    importSessionId: z
      .string()
      .trim()
      .min(1, 'ID sesi import wajib diisi.')
      .max(120),
    chunkIndex: z.number().int().min(1, 'Indeks chunk tidak valid.'),
    totalChunks: z.number().int().min(1, 'Total chunk tidak valid.'),
    rows: z
      .array(rawImportRowSchema)
      .min(1, 'Minimal 1 baris data diperlukan pada chunk.')
      .max(
        MAX_COMMIT_CHUNK_ROWS,
        `Maksimal ${MAX_COMMIT_CHUNK_ROWS} baris per batch commit.`,
      ),
  })
  .refine((data) => data.totalChunks >= data.chunkIndex, {
    message: 'totalChunks harus lebih besar atau sama dengan chunkIndex.',
  });

function extractErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function formatDbMutationError(error: DbErrorLike, fallback: string): string {
  if (error.code === '23505') {
    return `Konflik data unik (23505): ${error.message || 'Data sudah ada di database.'}`;
  }
  return error.message || fallback;
}

function getRowIdentifier(
  row: DryRunRowResult<PendaftarOfflineNormalizedRow>,
): string {
  return (
    row.data.nomor_induk ||
    row.data.nama_lengkap ||
    `Baris #${row.rowNumber}`
  );
}

interface PendaftarLookupMaps {
  byNik: Map<string, PendaftarDbCandidate[]>;
  byDob: Map<string, PendaftarDbCandidate[]>;
}

function pushToMap(
  map: Map<string, PendaftarDbCandidate[]>,
  key: string,
  item: PendaftarDbCandidate,
): void {
  const list = map.get(key);
  if (list) {
    list.push(item);
  } else {
    map.set(key, [item]);
  }
}

async function fetchPendaftarCandidates(
  admin: AdminSupabaseClient,
  rows: DryRunRowResult<PendaftarOfflineNormalizedRow>[],
): Promise<PendaftarLookupMaps> {
  const nikSet = new Set<string>();
  const dobSet = new Set<string>();

  for (const row of rows) {
    if (row.status === 'error') continue;
    if (row.data.nomor_induk) nikSet.add(row.data.nomor_induk);
    if (row.data.tanggal_lahir) dobSet.add(row.data.tanggal_lahir);
  }

  const candidateById = new Map<string, PendaftarDbCandidate>();
  const collect = (data: unknown) => {
    if (!Array.isArray(data)) return;
    for (const item of data as PendaftarDbCandidate[]) {
      if (item && typeof item.id === 'string' && !candidateById.has(item.id)) {
        candidateById.set(item.id, item);
      }
    }
  };

  for (const nikChunk of chunkArray(Array.from(nikSet), DB_LOOKUP_CHUNK_SIZE)) {
    const { data, error } = await admin
      .from('pendaftar')
      .select(PENDAFTAR_LOOKUP_COLUMNS)
      .in('nomor_induk', nikChunk);
    if (error) {
      throw new Error(
        error.message || 'Gagal memeriksa duplikasi NIK pendaftar di database.',
      );
    }
    collect(data);
  }

  for (const dobChunk of chunkArray(Array.from(dobSet), DB_LOOKUP_CHUNK_SIZE)) {
    const { data, error } = await admin
      .from('pendaftar')
      .select(PENDAFTAR_LOOKUP_COLUMNS)
      .in('tanggal_lahir', dobChunk);
    if (error) {
      throw new Error(
        error.message ||
          'Gagal memeriksa duplikasi tanggal lahir pendaftar di database.',
      );
    }
    collect(data);
  }

  const byNik = new Map<string, PendaftarDbCandidate[]>();
  const byDob = new Map<string, PendaftarDbCandidate[]>();

  for (const candidate of candidateById.values()) {
    const nik = candidate.nomor_induk?.trim();
    if (nik) pushToMap(byNik, nik, candidate);
    const dob = candidate.tanggal_lahir?.trim();
    if (dob) pushToMap(byDob, dob, candidate);
  }

  return { byNik, byDob };
}

function findPendaftarDbMatches(
  data: PendaftarOfflineNormalizedRow,
  lookup: PendaftarLookupMaps,
): { key: string | undefined; matches: PendaftarDbCandidate[] } {
  // Priority 1: NIK
  if (data.nomor_induk) {
    const nikMatches = lookup.byNik.get(data.nomor_induk) ?? [];
    if (nikMatches.length > 0) {
      return {
        key: buildPendaftarNikKey(data.nomor_induk),
        matches: nikMatches,
      };
    }
  }

  // Priority 2: normalized name + DOB (when NIK empty or no NIK match in DB)
  if (data.tanggal_lahir && data.nama_lengkap) {
    const normName = normalizePendaftarNameKey(data.nama_lengkap);
    const dobCandidates = lookup.byDob.get(data.tanggal_lahir) ?? [];
    const nameDobMatches = dobCandidates.filter(
      (candidate) => normalizePendaftarNameKey(candidate.nama_lengkap) === normName,
    );
    if (nameDobMatches.length > 0) {
      return {
        key: buildPendaftarNameDobKey(data.nama_lengkap, data.tanggal_lahir),
        matches: nameDobMatches,
      };
    }
  }

  return { key: undefined, matches: [] };
}

function buildInsertPayload(
  data: PendaftarOfflineNormalizedRow,
): PendaftarInsertPayload {
  return {
    nomor_induk: data.nomor_induk,
    nama_lengkap: data.nama_lengkap,
    nama_panggilan: data.nama_panggilan,
    jenis_kelamin: data.jenis_kelamin,
    tempat_lahir: data.tempat_lahir,
    tanggal_lahir: data.tanggal_lahir,
    agama: data.agama ?? 'Islam',
    kewarganegaraan: data.kewarganegaraan ?? 'WNI',
    anak_ke: data.anak_ke,
    jumlah_saudara_kandung: data.jumlah_saudara_kandung,
    status_anak: data.status_anak,
    bahasa_sehari_hari: data.bahasa_sehari_hari,
    berat_badan: data.berat_badan,
    tinggi_badan: data.tinggi_badan,
    golongan_darah: data.golongan_darah,
    tk_asal: data.tk_asal,
    memiliki_kebutuhan_khusus: data.memiliki_kebutuhan_khusus ?? false,
    jenis_kebutuhan_khusus: data.jenis_kebutuhan_khusus ?? [],
    deskripsi_kebutuhan_khusus: data.deskripsi_kebutuhan_khusus,
    hobi: data.hobi,
    cita_cita: data.cita_cita,
    alamat_lengkap: data.alamat_lengkap,
    jarak_tempat_tinggal: data.jarak_tempat_tinggal,
    transportasi: data.transportasi,
    nomor_telepon: data.nomor_telepon,
    email: data.email,
    nama_ayah_kandung: data.nama_ayah_kandung,
    pendidikan_ayah: data.pendidikan_ayah,
    pekerjaan_ayah: data.pekerjaan_ayah,
    nama_ibu_kandung: data.nama_ibu_kandung,
    pendidikan_ibu: data.pendidikan_ibu,
    pekerjaan_ibu: data.pekerjaan_ibu,
    gaji_orang_tua: data.gaji_orang_tua,
    alamat_orang_tua: data.alamat_orang_tua,
    wali_nama: data.wali_nama,
    wali_hubungan: data.wali_hubungan,
    wali_pendidikan: data.wali_pendidikan,
    wali_pekerjaan: data.wali_pekerjaan,
    wali_telepon: data.wali_telepon,
    wali_alamat: data.wali_alamat,
    jalur_pendaftaran:
      data.hasExplicitJalur && data.jalur_pendaftaran
        ? data.jalur_pendaftaran
        : 'Offline',
    status_pendaftaran:
      data.hasExplicitStatus && data.status_pendaftaran
        ? data.status_pendaftaran
        : 'Menunggu Konfirmasi',
    diterima_di_kelas: data.diterima_di_kelas,
    diterima_pada_tanggal: data.diterima_pada_tanggal,
  };
}

function buildNonEmptyUpdatePayload(
  data: PendaftarOfflineNormalizedRow,
  existingStatus: string | null,
): PendaftarUpdatePayload {
  const payload: PendaftarUpdatePayload = {};

  if (data.nomor_induk !== null) payload.nomor_induk = data.nomor_induk;
  if (data.nama_lengkap !== '') payload.nama_lengkap = data.nama_lengkap;
  if (data.nama_panggilan !== null) payload.nama_panggilan = data.nama_panggilan;
  if (data.jenis_kelamin !== null) payload.jenis_kelamin = data.jenis_kelamin;
  if (data.tempat_lahir !== null) payload.tempat_lahir = data.tempat_lahir;
  if (data.tanggal_lahir !== null) payload.tanggal_lahir = data.tanggal_lahir;
  if (data.agama !== null) payload.agama = data.agama;
  if (data.kewarganegaraan !== null) {
    payload.kewarganegaraan = data.kewarganegaraan;
  }
  if (data.anak_ke !== null) payload.anak_ke = data.anak_ke;
  if (data.jumlah_saudara_kandung !== null) {
    payload.jumlah_saudara_kandung = data.jumlah_saudara_kandung;
  }
  if (data.status_anak !== null) payload.status_anak = data.status_anak;
  if (data.bahasa_sehari_hari !== null) {
    payload.bahasa_sehari_hari = data.bahasa_sehari_hari;
  }
  if (data.berat_badan !== null) payload.berat_badan = data.berat_badan;
  if (data.tinggi_badan !== null) payload.tinggi_badan = data.tinggi_badan;
  if (data.golongan_darah !== null) payload.golongan_darah = data.golongan_darah;
  if (data.tk_asal !== null) payload.tk_asal = data.tk_asal;
  if (
    data.hasExplicitKebutuhanKhusus &&
    data.memiliki_kebutuhan_khusus !== null
  ) {
    payload.memiliki_kebutuhan_khusus = data.memiliki_kebutuhan_khusus;
    payload.jenis_kebutuhan_khusus = data.jenis_kebutuhan_khusus ?? [];
  }
  if (data.deskripsi_kebutuhan_khusus !== null) {
    payload.deskripsi_kebutuhan_khusus = data.deskripsi_kebutuhan_khusus;
  }
  if (data.hobi !== null) payload.hobi = data.hobi;
  if (data.cita_cita !== null) payload.cita_cita = data.cita_cita;
  if (data.alamat_lengkap !== null) payload.alamat_lengkap = data.alamat_lengkap;
  if (data.jarak_tempat_tinggal !== null) {
    payload.jarak_tempat_tinggal = data.jarak_tempat_tinggal;
  }
  if (data.transportasi !== null) payload.transportasi = data.transportasi;
  if (data.nomor_telepon !== null) payload.nomor_telepon = data.nomor_telepon;
  if (data.email !== null) payload.email = data.email;
  if (data.nama_ayah_kandung !== null) {
    payload.nama_ayah_kandung = data.nama_ayah_kandung;
  }
  if (data.pendidikan_ayah !== null) payload.pendidikan_ayah = data.pendidikan_ayah;
  if (data.pekerjaan_ayah !== null) payload.pekerjaan_ayah = data.pekerjaan_ayah;
  if (data.nama_ibu_kandung !== null) {
    payload.nama_ibu_kandung = data.nama_ibu_kandung;
  }
  if (data.pendidikan_ibu !== null) payload.pendidikan_ibu = data.pendidikan_ibu;
  if (data.pekerjaan_ibu !== null) payload.pekerjaan_ibu = data.pekerjaan_ibu;
  if (data.gaji_orang_tua !== null) payload.gaji_orang_tua = data.gaji_orang_tua;
  if (data.alamat_orang_tua !== null) {
    payload.alamat_orang_tua = data.alamat_orang_tua;
  }
  if (data.wali_nama !== null) payload.wali_nama = data.wali_nama;
  if (data.wali_hubungan !== null) payload.wali_hubungan = data.wali_hubungan;
  if (data.wali_pendidikan !== null) payload.wali_pendidikan = data.wali_pendidikan;
  if (data.wali_pekerjaan !== null) payload.wali_pekerjaan = data.wali_pekerjaan;
  if (data.wali_telepon !== null) payload.wali_telepon = data.wali_telepon;
  if (data.wali_alamat !== null) payload.wali_alamat = data.wali_alamat;
  if (data.hasExplicitJalur && data.jalur_pendaftaran !== null) {
    payload.jalur_pendaftaran = data.jalur_pendaftaran;
  }

  // Never downgrade an existing 'Akun Dibuat' record and never set 'Akun Dibuat' via import.
  if (
    data.hasExplicitStatus &&
    data.status_pendaftaran !== null &&
    existingStatus !== 'Akun Dibuat' &&
    data.status_pendaftaran !== 'Akun Dibuat'
  ) {
    payload.status_pendaftaran = data.status_pendaftaran;
  }

  if (data.diterima_di_kelas !== null) {
    payload.diterima_di_kelas = data.diterima_di_kelas;
  }
  if (data.diterima_pada_tanggal !== null) {
    payload.diterima_pada_tanggal = data.diterima_pada_tanggal;
  }

  return payload;
}

/**
 * Performs server-side normalization, in-file deduplication, chunked DB duplicate checks,
 * and DB-aware 'Akun Dibuat' roundtrip validation for PPDB Offline bulk import.
 */
export async function dryRunImportPendaftarAction(input: {
  rows: Array<{ rowNumber: number; raw: Record<string, unknown> }>;
}): Promise<{
  success: boolean;
  message?: string;
  result?: DryRunResponse<PendaftarOfflineNormalizedRow>;
}> {
  try {
    await requireAdminSession(PENDAFTAR_IMPORT_ALLOWED_ROLES);

    const parsed = dryRunImportPendaftarInputSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        message:
          parsed.error.issues[0]?.message ||
          'Data pratinjau import pendaftar tidak valid.',
      };
    }

    const admin = await createAdminClient();
    const normalizedRows = parsed.data.rows.map(({ rowNumber, raw }) =>
      normalizeAndValidatePendaftarOfflineRow(rowNumber, raw),
    );
    const inFileDeduped = applyPendaftarInFileDeduplication(normalizedRows);
    const dbLookup = await fetchPendaftarCandidates(admin, inFileDeduped);

    const finalRows = inFileDeduped.map((row) => {
      if (row.status === 'error') return row;

      const requestsAkunDibuat =
        row.data.hasExplicitStatus &&
        row.data.status_pendaftaran === 'Akun Dibuat';
      const { key, matches } = findPendaftarDbMatches(row.data, dbLookup);

      if (matches.length === 0) {
        if (requestsAkunDibuat) {
          return {
            ...row,
            status: 'error' as const,
            errors: [...row.errors, AKUN_DIBUAT_REJECTED_ERROR],
          };
        }
        return row;
      }

      if (matches.length === 1) {
        const existing = matches[0];
        if (existing.status_pendaftaran === 'Akun Dibuat') {
          return {
            ...row,
            status: 'duplicate' as const,
            existingId: existing.id,
            duplicateKey: key,
            duplicateReason: `Pendaftar "${existing.nama_lengkap}" sudah terdaftar di database.`,
            warnings: [...row.warnings, AKUN_DIBUAT_PRESERVED_WARNING],
          };
        }

        if (requestsAkunDibuat) {
          return {
            ...row,
            status: 'error' as const,
            existingId: existing.id,
            duplicateKey: key,
            duplicateReason: `Pendaftar "${existing.nama_lengkap}" sudah terdaftar dengan status "${existing.status_pendaftaran || 'Menunggu Konfirmasi'}".`,
            errors: [...row.errors, AKUN_DIBUAT_REJECTED_ERROR],
          };
        }

        return {
          ...row,
          status: 'duplicate' as const,
          existingId: existing.id,
          duplicateKey: key,
          duplicateReason: `Pendaftar "${existing.nama_lengkap}" sudah terdaftar di database.`,
        };
      }

      // Multi-match (>1) in DB
      if (requestsAkunDibuat) {
        return {
          ...row,
          status: 'error' as const,
          existingId: undefined,
          duplicateKey: key,
          duplicateReason: `Ditemukan ${matches.length} pendaftar identik di database.`,
          errors: [...row.errors, AKUN_DIBUAT_REJECTED_ERROR],
        };
      }

      return {
        ...row,
        status: 'duplicate' as const,
        existingId: undefined,
        duplicateKey: key,
        duplicateReason: `Ditemukan ${matches.length} pendaftar identik di database.`,
        warnings: [
          ...row.warnings,
          'Ditemukan lebih dari 1 pendaftar identik di database; baris ini akan dilewati saat mode Perbarui.',
        ],
      };
    });

    let valid = 0;
    let duplicate = 0;
    let error = 0;
    for (const row of finalRows) {
      if (row.status === 'valid') valid += 1;
      else if (row.status === 'duplicate') duplicate += 1;
      else error += 1;
    }

    return {
      success: true,
      result: {
        rows: finalRows,
        summary: {
          total: finalRows.length,
          valid,
          duplicate,
          error,
        },
      },
    };
  } catch (err: unknown) {
    return {
      success: false,
      message: extractErrorMessage(
        err,
        'Gagal menjalankan pratinjau import pendaftar.',
      ),
    };
  }
}

/**
 * Commits a single chunk (1..100 rows) of PPDB Offline import records.
 * Re-validates rows, blocks in-chunk duplicates, enforces DB-aware 'Akun Dibuat'
 * roundtrip protection (never insert, never assign to non-'Akun Dibuat', never downgrade),
 * skips multi-match DB rows, and records a `CUSTOM` `BULK_IMPORT` audit log.
 */
export async function commitImportPendaftarBatchAction(input: {
  duplicateStrategy: DuplicateStrategy;
  importSessionId: string;
  chunkIndex: number;
  totalChunks: number;
  rows: Array<{ rowNumber: number; raw: Record<string, unknown> }>;
}): Promise<{
  success: boolean;
  message?: string;
  result?: BatchCommitChunkResult;
}> {
  try {
    const ctx = await requireAdminSession(PENDAFTAR_IMPORT_ALLOWED_ROLES);

    const parsed = commitImportPendaftarBatchInputSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        message:
          parsed.error.issues[0]?.message ||
          'Payload batch import pendaftar tidak valid.',
      };
    }

    const {
      duplicateStrategy,
      importSessionId,
      chunkIndex,
      totalChunks,
      rows: rawRows,
    } = parsed.data;

    const admin = await createAdminClient();
    const normalizedRows = rawRows.map(({ rowNumber, raw }) =>
      normalizeAndValidatePendaftarOfflineRow(rowNumber, raw),
    );
    const inChunkDeduped = applyPendaftarInFileDeduplication(normalizedRows);
    const dbLookup = await fetchPendaftarCandidates(admin, inChunkDeduped);

    let inserted = 0;
    let updated = 0;
    let skipped = 0;
    const failedRows: BatchCommitRowFailure[] = [];

    for (const row of inChunkDeduped) {
      const identifier = getRowIdentifier(row);

      if (row.status === 'error') {
        failedRows.push({
          rowNumber: row.rowNumber,
          identifier,
          reason: row.errors.join('; ') || 'Data baris tidak valid.',
          rawSnapshot: row.rawSnapshot,
        });
        continue;
      }

      const requestsAkunDibuat =
        row.data.hasExplicitStatus &&
        row.data.status_pendaftaran === 'Akun Dibuat';
      const { matches } = findPendaftarDbMatches(row.data, dbLookup);

      if (matches.length > 1) {
        if (requestsAkunDibuat) {
          failedRows.push({
            rowNumber: row.rowNumber,
            identifier,
            reason: AKUN_DIBUAT_REJECTED_ERROR,
            rawSnapshot: row.rawSnapshot,
          });
          continue;
        }
        skipped += 1;
        continue;
      }

      if (matches.length === 1) {
        const existing = matches[0];
        if (duplicateStrategy === 'skip') {
          skipped += 1;
          continue;
        }

        if (existing.status_pendaftaran !== 'Akun Dibuat' && requestsAkunDibuat) {
          failedRows.push({
            rowNumber: row.rowNumber,
            identifier,
            reason: AKUN_DIBUAT_REJECTED_ERROR,
            rawSnapshot: row.rawSnapshot,
          });
          continue;
        }

        const updatePayload = buildNonEmptyUpdatePayload(
          row.data,
          existing.status_pendaftaran,
        );
        if (Object.keys(updatePayload).length === 0) {
          skipped += 1;
          continue;
        }

        try {
          const { data: updatedRow, error: updateError } = await admin
            .from('pendaftar')
            .update(updatePayload)
            .eq('id', existing.id)
            .select('id')
            .maybeSingle();

          if (updateError) {
            failedRows.push({
              rowNumber: row.rowNumber,
              identifier,
              reason: formatDbMutationError(
                updateError,
                'Gagal memperbarui data pendaftar.',
              ),
              rawSnapshot: row.rawSnapshot,
            });
            continue;
          }

          if (!updatedRow) {
            failedRows.push({
              rowNumber: row.rowNumber,
              identifier,
              reason: 'Data pendaftar eksisting tidak ditemukan saat pembaruan.',
              rawSnapshot: row.rawSnapshot,
            });
            continue;
          }

          updated += 1;
        } catch (err: unknown) {
          failedRows.push({
            rowNumber: row.rowNumber,
            identifier,
            reason: extractErrorMessage(
              err,
              'Gagal memperbarui data pendaftar.',
            ),
            rawSnapshot: row.rawSnapshot,
          });
        }
        continue;
      }

      // INSERT path
      if (requestsAkunDibuat) {
        failedRows.push({
          rowNumber: row.rowNumber,
          identifier,
          reason: AKUN_DIBUAT_REJECTED_ERROR,
          rawSnapshot: row.rawSnapshot,
        });
        continue;
      }

      const insertPayload = buildInsertPayload(row.data);

      try {
        const { error: insertError } = await admin
          .from('pendaftar')
          .insert(insertPayload)
          .select('id')
          .single();

        if (insertError) {
          failedRows.push({
            rowNumber: row.rowNumber,
            identifier,
            reason: formatDbMutationError(
              insertError,
              'Gagal menyimpan data pendaftar.',
            ),
            rawSnapshot: row.rawSnapshot,
          });
          continue;
        }

        inserted += 1;
      } catch (err: unknown) {
        failedRows.push({
          rowNumber: row.rowNumber,
          identifier,
          reason: extractErrorMessage(err, 'Gagal menyimpan data pendaftar.'),
          rawSnapshot: row.rawSnapshot,
        });
      }
    }

    try {
      await recordAuditLog(admin, {
        userId: ctx.user.id,
        tableName: 'pendaftar',
        action: 'CUSTOM',
        recordId: importSessionId,
        oldData: null,
        newData: {
          event: 'BULK_IMPORT',
          importSessionId,
          chunkIndex,
          totalChunks,
          duplicateStrategy,
          inserted,
          updated,
          skipped,
          failedCount: failedRows.length,
        },
      });
    } catch {
      // Audit log failure must not fail committed batch result.
    }

    if (chunkIndex === totalChunks || inserted > 0 || updated > 0) {
      revalidatePath('/admin/pendaftar');
    }

    return {
      success: true,
      result: {
        inserted,
        updated,
        skipped,
        failedRows,
      },
    };
  } catch (err: unknown) {
    return {
      success: false,
      message: extractErrorMessage(
        err,
        'Gagal memproses batch import pendaftar.',
      ),
    };
  }
}
