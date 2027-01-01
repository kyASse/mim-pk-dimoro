'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireAdminSession } from '@/lib/auth/guard';
import { recordAuditLog } from '@/lib/auth/guards';
import {
  SISWA_EMIS_IMPORT_CONFIG,
  applyInFileDeduplication,
  inferTingkatFromRombelName,
  matchRombelByName,
  normalizeAndValidateSiswaRow,
  normalizeRombelMatchKey,
  type ActiveRombelMatchCandidate,
  type SiswaEmisNormalizedRow,
  type SiswaImportDryRunMeta,
  type UnresolvedRombelSummary,
} from '@/lib/import/adapters/siswa-emis';
import { sanitizeImportText } from '@/lib/import/sanitizers';
import type {
  BatchCommitChunkResult,
  BatchCommitRowFailure,
  DryRunResponse,
  DryRunRowResult,
  DuplicateStrategy,
} from '@/lib/import/types';
import { createAdminClient } from '@/lib/supabase/admin';
import { rombelFormSchema } from '@/lib/validations/rombel';
import { SISWA_IMPORT_ALLOWED_ROLES, type StatusSiswa } from '@/lib/validations/siswa';

type AdminSupabaseClient = Awaited<ReturnType<typeof createAdminClient>>;

interface DbErrorLike {
  code?: string | null;
  message?: string | null;
}

interface RombelDbRow {
  id: string;
  nama: string;
  tingkat: number;
  tahun_ajaran: string;
  is_active: boolean;
}

interface SiswaDbCandidate {
  id: string;
  nama_lengkap: string;
  tanggal_lahir: string | null;
  nisn: string | null;
  nik: string | null;
}

interface SiswaInsertPayload {
  nama_lengkap: string;
  nisn: string | null;
  nik: string | null;
  nis_lokal: string | null;
  jenis_kelamin: 'L' | 'P' | null;
  tempat_lahir: string | null;
  tanggal_lahir: string | null;
  rombel_id: string | null;
  kelompok: string | null;
  nama_ayah: string | null;
  nama_ibu: string | null;
  nomor_telepon_ortu: string | null;
  alamat: string | null;
  status_siswa: StatusSiswa;
  tahun_masuk: number | null;
}

type SiswaUpdatePayload = Partial<SiswaInsertPayload>;

const MAX_DRY_RUN_ROWS = SISWA_EMIS_IMPORT_CONFIG.maxRows ?? 2000;
const MAX_COMMIT_CHUNK_ROWS = 100;
const DB_LOOKUP_ID_CHUNK_SIZE = 100;
const DB_LOOKUP_NAME_CHUNK_SIZE = 50;
const TAHUN_AJARAN_REGEX = /^\d{4}\/\d{4}$/;
const SISWA_LOOKUP_COLUMNS = 'id, nama_lengkap, tanggal_lahir, nisn, nik';

const tahunAjaranSchema = z
  .string({ required_error: 'Tahun ajaran wajib diisi.' })
  .trim()
  .regex(TAHUN_AJARAN_REGEX, 'Format tahun ajaran harus YYYY/YYYY (contoh: 2026/2027).')
  .refine(
    (value) => {
      const [startYear, endYear] = value.split('/').map(Number);
      return Number.isInteger(startYear) && Number.isInteger(endYear) && endYear === startYear + 1;
    },
    { message: 'Tahun ajaran harus berurutan (contoh: 2026/2027).' },
  );

const rawImportRowSchema = z.object({
  rowNumber: z.number().int().min(1, 'Nomor baris tidak valid.'),
  raw: z.record(z.string(), z.unknown()),
});

const dryRunImportInputSchema = z.object({
  tahunAjaran: tahunAjaranSchema,
  rows: z
    .array(rawImportRowSchema)
    .min(1, 'Minimal 1 baris data diperlukan untuk pratinjau.')
    .max(MAX_DRY_RUN_ROWS, `Maksimal ${MAX_DRY_RUN_ROWS} baris per proses import.`),
});

const prepareImportRombelsInputSchema = z.object({
  tahunAjaran: tahunAjaranSchema,
  rombelsToCreate: z
    .array(
      z.object({
        rawName: z.string().trim().min(1, 'Nama rombel asal wajib diisi.'),
        nama: z.string().trim().min(1, 'Nama rombel wajib diisi.'),
        tingkat: z.number().int('Tingkat rombel harus bilangan bulat.'),
      }),
    )
    .max(200, 'Maksimal 200 rombel per permintaan.'),
});

const rombelMappingEntrySchema = z.object({
  rombelId: z.string().trim().min(1).nullable(),
  rombelNama: z.string().trim().nullable(),
});

const commitImportSiswaBatchInputSchema = z
  .object({
    tahunAjaran: tahunAjaranSchema,
    duplicateStrategy: z.enum(['skip', 'update']),
    importSessionId: z.string().trim().min(1, 'ID sesi import wajib diisi.').max(120),
    chunkIndex: z.number().int().min(1, 'Indeks chunk tidak valid.'),
    totalChunks: z.number().int().min(1, 'Total chunk tidak valid.'),
    rows: z
      .array(rawImportRowSchema)
      .min(1, 'Minimal 1 baris data diperlukan pada chunk.')
      .max(MAX_COMMIT_CHUNK_ROWS, `Maksimal ${MAX_COMMIT_CHUNK_ROWS} baris per batch commit.`),
    rombelMapping: z.record(z.string(), rombelMappingEntrySchema).optional(),
  })
  .refine((data) => data.totalChunks >= data.chunkIndex, {
    message: 'totalChunks harus lebih besar atau sama dengan chunkIndex.',
  });

function extractErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

function normalizeNameKey(name: string): string {
  return name.trim().toLowerCase();
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function escapePostgrestIlikeValue(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/%/g, '\\%')
    .replace(/_/g, '\\_')
    .replace(/\*/g, '\\*');
}

function formatDbMutationError(error: DbErrorLike, fallback: string): string {
  if (error.code === '23505') {
    return `Konflik data unik (23505): ${error.message || 'Data sudah ada di database.'}`;
  }
  return error.message || fallback;
}

function getRowIdentifier(row: DryRunRowResult<SiswaEmisNormalizedRow>): string {
  return (
    row.data.nisn ||
    row.data.nik ||
    row.data.nama_lengkap ||
    `Baris #${row.rowNumber}`
  );
}

async function fetchActiveRombels(
  admin: AdminSupabaseClient,
  tahunAjaran: string,
): Promise<ActiveRombelMatchCandidate[]> {
  const { data, error } = await admin
    .from('rombel')
    .select('id, nama, tingkat, tahun_ajaran')
    .eq('tahun_ajaran', tahunAjaran)
    .eq('is_active', true);

  if (error) {
    throw new Error(error.message || 'Gagal memuat daftar rombel aktif.');
  }

  const rombels = ((data ?? []) as ActiveRombelMatchCandidate[]).slice();
  rombels.sort((a, b) => {
    if (a.tingkat !== b.tingkat) return a.tingkat - b.tingkat;
    return a.nama.localeCompare(b.nama, 'id');
  });
  return rombels;
}

async function fetchSiswaCandidates(
  admin: AdminSupabaseClient,
  rows: DryRunRowResult<SiswaEmisNormalizedRow>[],
): Promise<SiswaDbCandidate[]> {
  const nisnSet = new Set<string>();
  const nikSet = new Set<string>();
  const nameMap = new Map<string, string>();

  for (const row of rows) {
    if (row.status === 'error') continue;
    if (row.data.nisn) nisnSet.add(row.data.nisn);
    if (row.data.nik) nikSet.add(row.data.nik);
    const normName = normalizeNameKey(row.data.nama_lengkap);
    if (normName && !nameMap.has(normName)) {
      nameMap.set(normName, row.data.nama_lengkap.trim());
    }
  }

  const candidateById = new Map<string, SiswaDbCandidate>();
  const collect = (data: unknown) => {
    if (!Array.isArray(data)) return;
    for (const item of data as SiswaDbCandidate[]) {
      if (item && typeof item.id === 'string' && !candidateById.has(item.id)) {
        candidateById.set(item.id, item);
      }
    }
  };

  for (const nisnChunk of chunkArray(Array.from(nisnSet), DB_LOOKUP_ID_CHUNK_SIZE)) {
    const { data, error } = await admin
      .from('siswa')
      .select(SISWA_LOOKUP_COLUMNS)
      .in('nisn', nisnChunk);
    if (error) {
      throw new Error(error.message || 'Gagal memeriksa duplikasi NISN di database.');
    }
    collect(data);
  }

  for (const nikChunk of chunkArray(Array.from(nikSet), DB_LOOKUP_ID_CHUNK_SIZE)) {
    const { data, error } = await admin
      .from('siswa')
      .select(SISWA_LOOKUP_COLUMNS)
      .in('nik', nikChunk);
    if (error) {
      throw new Error(error.message || 'Gagal memeriksa duplikasi NIK di database.');
    }
    collect(data);
  }

  for (const nameChunk of chunkArray(Array.from(nameMap.values()), DB_LOOKUP_NAME_CHUNK_SIZE)) {
    const orExpr = nameChunk
      .map((name) => `nama_lengkap.ilike."${escapePostgrestIlikeValue(name)}"`)
      .join(',');
    const { data, error } = await admin
      .from('siswa')
      .select(SISWA_LOOKUP_COLUMNS)
      .or(orExpr);
    if (error) {
      throw new Error(error.message || 'Gagal memeriksa duplikasi nama siswa di database.');
    }
    collect(data);
  }

  return Array.from(candidateById.values());
}

function applyDbDeduplication(
  rows: DryRunRowResult<SiswaEmisNormalizedRow>[],
  candidates: SiswaDbCandidate[],
): DryRunRowResult<SiswaEmisNormalizedRow>[] {
  const byNisn = new Map<string, SiswaDbCandidate[]>();
  const byNik = new Map<string, SiswaDbCandidate[]>();
  const byLowerName = new Map<string, SiswaDbCandidate[]>();

  const pushToMap = (map: Map<string, SiswaDbCandidate[]>, key: string, item: SiswaDbCandidate) => {
    const list = map.get(key);
    if (list) {
      list.push(item);
    } else {
      map.set(key, [item]);
    }
  };

  for (const candidate of candidates) {
    const trimmedNisn = candidate.nisn?.trim();
    if (trimmedNisn) pushToMap(byNisn, trimmedNisn, candidate);

    const trimmedNik = candidate.nik?.trim();
    if (trimmedNik) pushToMap(byNik, trimmedNik, candidate);

    const normName = normalizeNameKey(candidate.nama_lengkap);
    if (normName) pushToMap(byLowerName, normName, candidate);
  }

  return rows.map((row) => {
    if (row.status === 'error') {
      return row;
    }

    const nextRow: DryRunRowResult<SiswaEmisNormalizedRow> = {
      ...row,
      errors: [...row.errors],
      warnings: [...row.warnings],
    };

    const { nisn, nik, nama_lengkap: namaLengkap, tanggal_lahir: dob } = nextRow.data;
    const normName = normalizeNameKey(namaLengkap);

    // Prioritas 1: NISN (tunggal pasti)
    if (nisn) {
      const nisnMatches = byNisn.get(nisn) ?? [];
      if (nisnMatches.length === 1) {
        nextRow.status = 'duplicate';
        nextRow.existingId = nisnMatches[0].id;
        nextRow.duplicateKey = `nisn:${nisn}`;
        nextRow.duplicateReason = `NISN ${nisn} sudah terdaftar (${nisnMatches[0].nama_lengkap}).`;
        return nextRow;
      }
      if (nisnMatches.length > 1) {
        nextRow.warnings.push(
          `NISN ${nisn} cocok dengan ${nisnMatches.length} data di database (ambigu). Diperlukan peninjauan manual.`,
        );
        return nextRow;
      }
    }

    // Prioritas 2: NIK (aman terhadap saudara kandung / NIK bersama)
    if (nik) {
      const nikMatches = byNik.get(nik) ?? [];
      if (nikMatches.length === 1) {
        nextRow.status = 'duplicate';
        nextRow.existingId = nikMatches[0].id;
        nextRow.duplicateKey = `nik:${nik}`;
        nextRow.duplicateReason = `NIK ${nik} sudah terdaftar (${nikMatches[0].nama_lengkap}).`;
        return nextRow;
      }
      if (nikMatches.length > 1) {
        const narrowedByName = nikMatches.filter(
          (candidate) => normalizeNameKey(candidate.nama_lengkap) === normName,
        );
        const narrowed = dob
          ? narrowedByName.filter((candidate) => candidate.tanggal_lahir === dob)
          : narrowedByName;

        if (narrowed.length === 1) {
          nextRow.status = 'duplicate';
          nextRow.existingId = narrowed[0].id;
          nextRow.duplicateKey = `nik:${nik}`;
          nextRow.duplicateReason = `NIK ${nik} dan nama/tanggal lahir cocok dengan data eksisting (${narrowed[0].nama_lengkap}).`;
          return nextRow;
        }

        if (narrowed.length === 0) {
          nextRow.warnings.push(
            `NIK ${nik} digunakan oleh ${nikMatches.length} siswa lain di database (tidak cocok nama/tanggal lahir). Pastikan merupakan data saudara kandung.`,
          );
        } else {
          nextRow.warnings.push(
            `NIK ${nik} cocok dengan ${narrowed.length} siswa di database (ambigu). Diperlukan peninjauan manual; data tidak ditimpa otomatis.`,
          );
        }
        return nextRow;
      }
    }

    // Prioritas 3: Fallback nama + tanggal lahir (tanpa DOB hanya warning)
    const nameMatches = byLowerName.get(normName) ?? [];
    if (nameMatches.length > 0) {
      if (dob) {
        const nameDobMatches = nameMatches.filter((candidate) => candidate.tanggal_lahir === dob);
        if (nameDobMatches.length === 1) {
          nextRow.status = 'duplicate';
          nextRow.existingId = nameDobMatches[0].id;
          nextRow.duplicateKey = `nama_dob:${normName}::${dob}`;
          nextRow.duplicateReason = `Nama dan tanggal lahir cocok dengan siswa eksisting (${nameDobMatches[0].nama_lengkap}).`;
          return nextRow;
        }
        if (nameDobMatches.length > 1) {
          nextRow.warnings.push(
            `Ditemukan ${nameDobMatches.length} siswa dengan nama dan tanggal lahir yang sama di database (ambigu). Data tidak ditimpa otomatis.`,
          );
        }
      } else {
        nextRow.warnings.push(
          `Nama serupa ditemukan di database (${nameMatches.length} data), namun tanggal lahir kosong sehingga tidak ditandai duplikat otomatis. Periksa manual sebelum import.`,
        );
      }
    }

    return nextRow;
  });
}

function buildNormalizedRows(
  rawRows: Array<{ rowNumber: number; raw: Record<string, unknown> }>,
): DryRunRowResult<SiswaEmisNormalizedRow>[] {
  return rawRows.map(({ rowNumber, raw }) => {
    const normalized = normalizeAndValidateSiswaRow(raw, rowNumber);
    return {
      rowNumber,
      status: normalized.errors.length > 0 ? 'error' : 'valid',
      data: normalized.data,
      errors: normalized.errors,
      warnings: normalized.warnings,
      rawSnapshot: normalized.rawSnapshot,
    };
  });
}

function buildInsertPayload(data: SiswaEmisNormalizedRow): SiswaInsertPayload {
  return {
    nama_lengkap: data.nama_lengkap,
    nisn: data.nisn,
    nik: data.nik,
    nis_lokal: data.nis_lokal,
    jenis_kelamin: data.jenis_kelamin,
    tempat_lahir: data.tempat_lahir,
    tanggal_lahir: data.tanggal_lahir,
    rombel_id: data.rombel_id,
    kelompok: data.rombel_id !== null ? data.rombel_nama : null,
    nama_ayah: data.nama_ayah,
    nama_ibu: data.nama_ibu,
    nomor_telepon_ortu: data.nomor_telepon_ortu,
    alamat: data.alamat,
    status_siswa: data.status_siswa,
    tahun_masuk: data.tahun_masuk,
  };
}

function hasExplicitNonEmptyStatus(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  const normalized = typeof value === 'string' ? value.trim().replace(/^'+/, '') : value;
  return sanitizeImportText(normalized).length > 0;
}

function buildNonEmptyUpdatePayload(
  data: SiswaEmisNormalizedRow,
  rawRecord: Record<string, unknown>,
): SiswaUpdatePayload {
  const payload: SiswaUpdatePayload = {};

  if (data.nama_lengkap !== '') payload.nama_lengkap = data.nama_lengkap;
  if (data.nisn !== null && data.nisn !== '') payload.nisn = data.nisn;
  if (data.nik !== null && data.nik !== '') payload.nik = data.nik;
  if (data.nis_lokal !== null && data.nis_lokal !== '') payload.nis_lokal = data.nis_lokal;
  if (data.jenis_kelamin !== null) payload.jenis_kelamin = data.jenis_kelamin;
  if (data.tempat_lahir !== null && data.tempat_lahir !== '') {
    payload.tempat_lahir = data.tempat_lahir;
  }
  if (data.tanggal_lahir !== null && data.tanggal_lahir !== '') {
    payload.tanggal_lahir = data.tanggal_lahir;
  }
  if (data.nama_ayah !== null && data.nama_ayah !== '') payload.nama_ayah = data.nama_ayah;
  if (data.nama_ibu !== null && data.nama_ibu !== '') payload.nama_ibu = data.nama_ibu;
  if (data.nomor_telepon_ortu !== null && data.nomor_telepon_ortu !== '') {
    payload.nomor_telepon_ortu = data.nomor_telepon_ortu;
  }
  if (data.alamat !== null && data.alamat !== '') payload.alamat = data.alamat;
  if (data.tahun_masuk !== null) payload.tahun_masuk = data.tahun_masuk;

  // Lindungi status_siswa eksisting jika sel mentah kosong/placeholder (termasuk awalan apostrof)
  if (hasExplicitNonEmptyStatus(rawRecord.status_siswa)) {
    payload.status_siswa = data.status_siswa;
  }

  if (data.rombel_id !== null) {
    payload.rombel_id = data.rombel_id;
    payload.kelompok = data.rombel_nama;
  }

  return payload;
}

export async function dryRunImportSiswaAction(input: {
  tahunAjaran: string;
  rows: Array<{ rowNumber: number; raw: Record<string, unknown> }>;
}): Promise<{
  success: boolean;
  message?: string;
  result?: DryRunResponse<SiswaEmisNormalizedRow, SiswaImportDryRunMeta>;
}> {
  try {
    await requireAdminSession(SISWA_IMPORT_ALLOWED_ROLES);

    const parsed = dryRunImportInputSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        message: parsed.error.issues[0]?.message || 'Data pratinjau import tidak valid.',
      };
    }

    const admin = await createAdminClient();
    const { tahunAjaran, rows: rawRows } = parsed.data;
    const activeRombels = await fetchActiveRombels(admin, tahunAjaran);

    const unresolvedMap = new Map<string, UnresolvedRombelSummary>();
    const normalizedRows = buildNormalizedRows(rawRows).map((row) => {
      if (row.status === 'error' || !row.data.rombel_raw) {
        return row;
      }

      const matched = matchRombelByName(row.data.rombel_raw, activeRombels);
      if (matched) {
        return {
          ...row,
          data: {
            ...row.data,
            rombel_id: matched.id,
            rombel_nama: matched.nama,
          },
        };
      }

      const normalizedKey =
        normalizeRombelMatchKey(row.data.rombel_raw) ||
        row.data.rombel_raw.trim().toLowerCase();
      const existingUnresolved = unresolvedMap.get(normalizedKey);
      if (existingUnresolved) {
        existingUnresolved.rowCount += 1;
      } else {
        unresolvedMap.set(normalizedKey, {
          rawName: row.data.rombel_raw,
          normalizedKey,
          rowCount: 1,
          inferredTingkat: inferTingkatFromRombelName(row.data.rombel_raw),
        });
      }

      return {
        ...row,
        warnings: [
          ...row.warnings,
          `Rombel "${row.data.rombel_raw}" belum terdaftar aktif pada tahun ajaran ${tahunAjaran}.`,
        ],
      };
    });

    const inFileDeduped = applyInFileDeduplication(normalizedRows);
    const dbCandidates = await fetchSiswaCandidates(admin, inFileDeduped);
    const finalRows = applyDbDeduplication(inFileDeduped, dbCandidates);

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
        meta: {
          tahunAjaran,
          activeRombels,
          unresolvedRombels: Array.from(unresolvedMap.values()),
        },
      },
    };
  } catch (err: unknown) {
    return {
      success: false,
      message: extractErrorMessage(err, 'Gagal menjalankan pratinjau import siswa.'),
    };
  }
}

export async function prepareImportRombelsAction(input: {
  tahunAjaran: string;
  rombelsToCreate: Array<{ rawName: string; nama: string; tingkat: number }>;
}): Promise<{
  success: boolean;
  message?: string;
  resolvedMap?: Record<string, { id: string; nama: string }>;
}> {
  try {
    const ctx = await requireAdminSession(SISWA_IMPORT_ALLOWED_ROLES);

    const parsed = prepareImportRombelsInputSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        message: parsed.error.issues[0]?.message || 'Daftar rombel yang akan dibuat tidak valid.',
      };
    }

    const { tahunAjaran, rombelsToCreate } = parsed.data;
    if (rombelsToCreate.length === 0) {
      return { success: true, resolvedMap: {} };
    }

    const validatedItems: Array<{
      rawName: string;
      nama: string;
      tingkat: number;
      tahun_ajaran: string;
      kapasitas: number;
      urutan: number;
      wali_kelas_nama: null;
    }> = [];

    for (const item of rombelsToCreate) {
      const checked = rombelFormSchema.safeParse({
        nama: item.nama,
        tingkat: item.tingkat,
        tahun_ajaran: tahunAjaran,
        kapasitas: 28,
        urutan: 0,
        wali_kelas_nama: null,
      });
      if (!checked.success) {
        return {
          success: false,
          message:
            checked.error.issues[0]?.message ||
            `Data rombel "${item.nama}" tidak valid.`,
        };
      }
      validatedItems.push({
        rawName: item.rawName,
        nama: checked.data.nama,
        tingkat: checked.data.tingkat,
        tahun_ajaran: checked.data.tahun_ajaran,
        kapasitas: checked.data.kapasitas,
        urutan: checked.data.urutan,
        wali_kelas_nama: null,
      });
    }

    const admin = await createAdminClient();
    const { data: existingData, error: fetchError } = await admin
      .from('rombel')
      .select('id, nama, tingkat, tahun_ajaran, is_active')
      .eq('tahun_ajaran', tahunAjaran);

    if (fetchError) {
      return {
        success: false,
        message: fetchError.message || 'Gagal memeriksa rombel eksisting.',
      };
    }

    const existingByLowerName = new Map<string, RombelDbRow>();
    for (const row of (existingData ?? []) as RombelDbRow[]) {
      existingByLowerName.set(normalizeNameKey(row.nama), row);
    }

    // Tolak seluruh permintaan sebelum insert apa pun jika ada rombel arsip
    for (const item of validatedItems) {
      const existing = existingByLowerName.get(normalizeNameKey(item.nama));
      if (existing && existing.is_active === false) {
        return {
          success: false,
          message: `Rombel "${existing.nama}" sudah ada namun berstatus arsip pada tahun ajaran ${tahunAjaran}. Pulihkan rombel tersebut terlebih dahulu atau petakan ke rombel aktif lain.`,
        };
      }
    }

    const resolvedMap: Record<string, { id: string; nama: string }> = {};
    let createdCount = 0;

    for (const item of validatedItems) {
      const lowerKey = normalizeNameKey(item.nama);
      const existing = existingByLowerName.get(lowerKey);

      if (existing) {
        resolvedMap[item.rawName] = { id: existing.id, nama: existing.nama };
        continue;
      }

      const { data: created, error: insertError } = await admin
        .from('rombel')
        .insert({
          nama: item.nama,
          tingkat: item.tingkat,
          tahun_ajaran: item.tahun_ajaran,
          kapasitas: item.kapasitas,
          urutan: item.urutan,
          wali_kelas_nama: null,
          is_active: true,
        })
        .select('id, nama, tingkat, tahun_ajaran, is_active')
        .single();

      if (insertError) {
        if (insertError.code === '23505') {
          const { data: refetched } = await admin
            .from('rombel')
            .select('id, nama, tingkat, tahun_ajaran, is_active')
            .eq('tahun_ajaran', tahunAjaran);
          const matched = ((refetched ?? []) as RombelDbRow[]).find(
            (r) => normalizeNameKey(r.nama) === lowerKey,
          );
          if (matched) {
            if (matched.is_active === false) {
              return {
                success: false,
                message: `Rombel "${matched.nama}" sudah ada namun berstatus arsip pada tahun ajaran ${tahunAjaran}. Pulihkan rombel tersebut terlebih dahulu atau petakan ke rombel aktif lain.`,
              };
            }
            existingByLowerName.set(lowerKey, matched);
            resolvedMap[item.rawName] = { id: matched.id, nama: matched.nama };
            continue;
          }
        }
        return {
          success: false,
          message: formatDbMutationError(
            insertError,
            `Gagal membuat rombel "${item.nama}".`,
          ),
        };
      }

      const createdRow = created as RombelDbRow;
      existingByLowerName.set(lowerKey, createdRow);
      resolvedMap[item.rawName] = { id: createdRow.id, nama: createdRow.nama };
      createdCount += 1;

      try {
        await recordAuditLog(admin, {
          userId: ctx.user.id,
          tableName: 'rombel',
          action: 'INSERT',
          recordId: createdRow.id,
          oldData: null,
          newData: { ...createdRow },
        });
      } catch {
        // Audit log failure must not roll back created rombel.
      }
    }

    if (createdCount > 0) {
      revalidatePath('/admin/siswa');
    }

    return { success: true, resolvedMap };
  } catch (err: unknown) {
    return {
      success: false,
      message: extractErrorMessage(err, 'Gagal menyiapkan rombel untuk import siswa.'),
    };
  }
}

export async function commitImportSiswaBatchAction(input: {
  tahunAjaran: string;
  duplicateStrategy: DuplicateStrategy;
  importSessionId: string;
  chunkIndex: number;
  totalChunks: number;
  rows: Array<{ rowNumber: number; raw: Record<string, unknown> }>;
  rombelMapping?: Record<string, { rombelId: string | null; rombelNama: string | null }>;
}): Promise<{
  success: boolean;
  message?: string;
  result?: BatchCommitChunkResult;
}> {
  try {
    const ctx = await requireAdminSession(SISWA_IMPORT_ALLOWED_ROLES);

    const parsed = commitImportSiswaBatchInputSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        message: parsed.error.issues[0]?.message || 'Payload batch import tidak valid.',
      };
    }

    const {
      tahunAjaran,
      duplicateStrategy,
      importSessionId,
      chunkIndex,
      totalChunks,
      rows: rawRows,
      rombelMapping,
    } = parsed.data;

    const admin = await createAdminClient();
    const activeRombels = await fetchActiveRombels(admin, tahunAjaran);
    const activeRombelById = new Map(activeRombels.map((rombel) => [rombel.id, rombel]));
    const rawByRowNumber = new Map(rawRows.map((entry) => [entry.rowNumber, entry.raw]));

    const normalizedRows = buildNormalizedRows(rawRows).map((row) => {
      const rombelRaw = row.data.rombel_raw;
      if (!rombelRaw) {
        return row;
      }

      const normalizedKey = normalizeRombelMatchKey(rombelRaw);
      const mapped =
        rombelMapping &&
        (Object.prototype.hasOwnProperty.call(rombelMapping, rombelRaw)
          ? rombelMapping[rombelRaw]
          : normalizedKey && Object.prototype.hasOwnProperty.call(rombelMapping, normalizedKey)
            ? rombelMapping[normalizedKey]
            : undefined);

      if (mapped !== undefined) {
        if (mapped.rombelId === null) {
          return {
            ...row,
            data: {
              ...row.data,
              rombel_id: null,
              rombel_nama: null,
            },
          };
        }

        const active = activeRombelById.get(mapped.rombelId);
        if (!active) {
          return {
            ...row,
            status: 'error' as const,
            errors: [
              ...row.errors,
              `Rombel tujuan untuk "${rombelRaw}" tidak ditemukan atau tidak aktif pada tahun ajaran ${tahunAjaran}.`,
            ],
          };
        }

        return {
          ...row,
          data: {
            ...row.data,
            rombel_id: active.id,
            rombel_nama: active.nama,
          },
        };
      }

      const matched = matchRombelByName(rombelRaw, activeRombels);
      if (matched) {
        return {
          ...row,
          data: {
            ...row.data,
            rombel_id: matched.id,
            rombel_nama: matched.nama,
          },
        };
      }

      return row;
    });

    const inFileDeduped = applyInFileDeduplication(normalizedRows);
    const dbCandidates = await fetchSiswaCandidates(admin, inFileDeduped);
    const preparedRows = applyDbDeduplication(inFileDeduped, dbCandidates);

    let inserted = 0;
    let updated = 0;
    let skipped = 0;
    const failedRows: BatchCommitRowFailure[] = [];

    for (const row of preparedRows) {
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

      if (row.status === 'duplicate' && row.existingId) {
        if (duplicateStrategy === 'skip') {
          skipped += 1;
          continue;
        }

        const rawRecord = rawByRowNumber.get(row.rowNumber) ?? {};
        const updatePayload = buildNonEmptyUpdatePayload(row.data, rawRecord);
        if (Object.keys(updatePayload).length === 0) {
          skipped += 1;
          continue;
        }

        try {
          const { data: updatedRow, error: updateError } = await admin
            .from('siswa')
            .update(updatePayload)
            .eq('id', row.existingId)
            .select('id')
            .maybeSingle();

          if (updateError) {
            failedRows.push({
              rowNumber: row.rowNumber,
              identifier,
              reason: formatDbMutationError(updateError, 'Gagal memperbarui data siswa.'),
              rawSnapshot: row.rawSnapshot,
            });
            continue;
          }

          if (!updatedRow) {
            failedRows.push({
              rowNumber: row.rowNumber,
              identifier,
              reason: 'Data siswa eksisting tidak ditemukan saat pembaruan.',
              rawSnapshot: row.rawSnapshot,
            });
            continue;
          }

          updated += 1;
        } catch (err: unknown) {
          failedRows.push({
            rowNumber: row.rowNumber,
            identifier,
            reason: extractErrorMessage(err, 'Gagal memperbarui data siswa.'),
            rawSnapshot: row.rawSnapshot,
          });
        }
        continue;
      }

      const insertPayload = buildInsertPayload(row.data);
      try {
        const { error: insertError } = await admin
          .from('siswa')
          .insert(insertPayload)
          .select(SISWA_LOOKUP_COLUMNS)
          .single();

        if (insertError) {
          failedRows.push({
            rowNumber: row.rowNumber,
            identifier,
            reason: formatDbMutationError(insertError, 'Gagal menyimpan data siswa.'),
            rawSnapshot: row.rawSnapshot,
          });
          continue;
        }

        inserted += 1;
      } catch (err: unknown) {
        failedRows.push({
          rowNumber: row.rowNumber,
          identifier,
          reason: extractErrorMessage(err, 'Gagal menyimpan data siswa.'),
          rawSnapshot: row.rawSnapshot,
        });
      }
    }

    try {
      await recordAuditLog(admin, {
        userId: ctx.user.id,
        tableName: 'siswa',
        action: 'CUSTOM',
        recordId: importSessionId,
        oldData: null,
        newData: {
          importSessionId,
          chunkIndex,
          totalChunks,
          tahunAjaran,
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
      revalidatePath('/admin/siswa');
      revalidatePath('/admin');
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
      message: extractErrorMessage(err, 'Gagal memproses batch import siswa.'),
    };
  }
}
