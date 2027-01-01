// app/admin/kalender/actions.ts
'use server';

import { revalidatePath } from 'next/cache';
import { requireAdminSession } from '@/lib/auth/guard';
import { recordAuditLog } from '@/lib/auth/guards';
import { KATEGORI_ALLOWED_ROLES } from '@/lib/constants/kategori';
import { createAdminClient } from '@/lib/supabase/admin';

type AdminSupabaseClient = Awaited<ReturnType<typeof createAdminClient>>;

interface KegiatanWriteData {
  judul: string;
  tanggal: string;
  tanggal_berakhir: string | null;
  waktu: string | null;
  kategori: string;
  deskripsi: string | null;
  warna: string;
}

interface KegiatanRecord extends KegiatanWriteData {
  id: number;
}

interface RawKategoriColorRow {
  nama?: string | null;
  warna?: string | null;
}

type PayloadValidationResult =
  | {
      ok: true;
      data: Omit<KegiatanWriteData, 'warna'>;
      rawWarna: string;
    }
  | {
      ok: false;
      message: string;
    };

const KALENDER_SELECT_COLUMNS =
  'id, judul, tanggal, tanggal_berakhir, waktu, kategori, deskripsi, warna';
const DEFAULT_KALENDER_COLOR = '#3b82f6';
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
const MAX_KATEGORI_LENGTH = 60;

function extractErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

function getTrimmedField(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value.trim() : '';
}

function isValidKegiatanId(kegiatanId: number): boolean {
  return Number.isInteger(kegiatanId) && kegiatanId > 0;
}

function revalidateKalenderRoutes(): void {
  revalidatePath('/admin/kalender');
  revalidatePath('/kalender-akademik');
  revalidatePath('/kalender-akademik/cetak');
}

function toAuditPayload(record: KegiatanRecord): Record<string, unknown> {
  return { ...record };
}

function validateKegiatanPayload(formData: FormData): PayloadValidationResult {
  const judul = getTrimmedField(formData, 'judul');
  const tanggal = getTrimmedField(formData, 'tanggal');
  const tanggalBerakhir = getTrimmedField(formData, 'tanggal_berakhir') || null;
  const waktu = getTrimmedField(formData, 'waktu') || null;
  const kategori = getTrimmedField(formData, 'kategori');
  const deskripsi = getTrimmedField(formData, 'deskripsi') || null;
  const rawWarna = getTrimmedField(formData, 'warna');

  if (!judul || !tanggal || !kategori) {
    return {
      ok: false,
      message: 'Judul, tanggal, dan kategori wajib diisi.',
    };
  }

  if (kategori.length > MAX_KATEGORI_LENGTH) {
    return {
      ok: false,
      message: 'Nama kategori maksimal 60 karakter.',
    };
  }

  if (tanggalBerakhir && tanggalBerakhir < tanggal) {
    return {
      ok: false,
      message: 'Tanggal berakhir tidak boleh lebih awal dari tanggal mulai.',
    };
  }

  return {
    ok: true,
    data: {
      judul,
      tanggal,
      tanggal_berakhir: tanggalBerakhir,
      waktu,
      kategori,
      deskripsi,
    },
    rawWarna,
  };
}

async function resolveServerKategoriWarna(
  admin: AdminSupabaseClient,
  kategori: string,
  formWarna: string,
): Promise<string> {
  const { data: kategoriRows, error } = await admin
    .from('master_kategori')
    .select('nama, warna')
    .eq('modul', 'kalender');

  if (!error && Array.isArray(kategoriRows)) {
    const targetName = kategori.trim().toLowerCase();
    const matched = (kategoriRows as RawKategoriColorRow[]).find(
      (row) =>
        typeof row.nama === 'string' &&
        row.nama.trim().toLowerCase() === targetName,
    );
    const serverWarna = matched?.warna?.trim() ?? '';
    if (HEX_COLOR_REGEX.test(serverWarna)) {
      return serverWarna;
    }
  }

  const trimmedFormWarna = formWarna.trim();
  if (HEX_COLOR_REGEX.test(trimmedFormWarna)) {
    return trimmedFormWarna;
  }

  return DEFAULT_KALENDER_COLOR;
}

async function findKegiatanById(
  admin: AdminSupabaseClient,
  kegiatanId: number,
): Promise<{ record: KegiatanRecord } | { errorMessage: string }> {
  const { data, error } = await admin
    .from('kalender_akademik')
    .select(KALENDER_SELECT_COLUMNS)
    .eq('id', kegiatanId)
    .maybeSingle();

  if (error) {
    return { errorMessage: error.message || 'Gagal memuat kegiatan.' };
  }

  if (!data) {
    return { errorMessage: 'Kegiatan tidak ditemukan.' };
  }

  return { record: data as KegiatanRecord };
}

export async function createKegiatanAction(
  prevState: unknown,
  formData: FormData,
): Promise<{ success: boolean; message?: string }> {
  try {
    const ctx = await requireAdminSession(KATEGORI_ALLOWED_ROLES);
    const validated = validateKegiatanPayload(formData);
    if (!validated.ok) {
      return { success: false, message: validated.message };
    }

    const admin = await createAdminClient();
    const warna = await resolveServerKategoriWarna(
      admin,
      validated.data.kategori,
      validated.rawWarna,
    );
    const payload: KegiatanWriteData = {
      ...validated.data,
      warna,
    };

    const { data, error } = await admin
      .from('kalender_akademik')
      .insert(payload)
      .select(KALENDER_SELECT_COLUMNS)
      .single();

    if (error || !data) {
      return {
        success: false,
        message: error?.message || 'Gagal menambahkan kegiatan.',
      };
    }

    const created = data as KegiatanRecord;
    await recordAuditLog(admin, {
      userId: ctx.user.id,
      tableName: 'kalender_akademik',
      action: 'INSERT',
      recordId: created.id != null ? String(created.id) : null,
      oldData: null,
      newData: toAuditPayload(created),
    });

    revalidateKalenderRoutes();
    return { success: true, message: 'Kegiatan berhasil ditambahkan.' };
  } catch (err: unknown) {
    return {
      success: false,
      message: extractErrorMessage(err, 'Gagal menambahkan kegiatan.'),
    };
  }
}

export async function updateKegiatanAction(
  kegiatanId: number,
  prevState: unknown,
  formData: FormData,
): Promise<{ success: boolean; message?: string }> {
  try {
    const ctx = await requireAdminSession(KATEGORI_ALLOWED_ROLES);
    if (!isValidKegiatanId(kegiatanId)) {
      return { success: false, message: 'ID kegiatan tidak valid.' };
    }

    const validated = validateKegiatanPayload(formData);
    if (!validated.ok) {
      return { success: false, message: validated.message };
    }

    const admin = await createAdminClient();
    const existingResult = await findKegiatanById(admin, kegiatanId);
    if ('errorMessage' in existingResult) {
      return { success: false, message: existingResult.errorMessage };
    }

    const warna = await resolveServerKategoriWarna(
      admin,
      validated.data.kategori,
      validated.rawWarna,
    );
    const payload: KegiatanWriteData = {
      ...validated.data,
      warna,
    };

    const { data, error } = await admin
      .from('kalender_akademik')
      .update(payload)
      .eq('id', kegiatanId)
      .select(KALENDER_SELECT_COLUMNS)
      .single();

    if (error || !data) {
      return {
        success: false,
        message: error?.message || 'Gagal memperbarui kegiatan.',
      };
    }

    const updated = data as KegiatanRecord;
    await recordAuditLog(admin, {
      userId: ctx.user.id,
      tableName: 'kalender_akademik',
      action: 'UPDATE',
      recordId: String(kegiatanId),
      oldData: toAuditPayload(existingResult.record),
      newData: toAuditPayload(updated),
    });

    revalidateKalenderRoutes();
    return { success: true, message: 'Kegiatan berhasil diperbarui.' };
  } catch (err: unknown) {
    return {
      success: false,
      message: extractErrorMessage(err, 'Gagal memperbarui kegiatan.'),
    };
  }
}

export async function deleteKegiatanAction(
  kegiatanId: number,
): Promise<{ success: boolean; message?: string }> {
  try {
    const ctx = await requireAdminSession(KATEGORI_ALLOWED_ROLES);
    if (!isValidKegiatanId(kegiatanId)) {
      return { success: false, message: 'ID kegiatan tidak valid.' };
    }

    const admin = await createAdminClient();
    const existingResult = await findKegiatanById(admin, kegiatanId);
    if ('errorMessage' in existingResult) {
      return { success: false, message: existingResult.errorMessage };
    }

    const { error } = await admin
      .from('kalender_akademik')
      .delete()
      .eq('id', kegiatanId);

    if (error) {
      return {
        success: false,
        message: error.message || 'Gagal menghapus kegiatan.',
      };
    }

    await recordAuditLog(admin, {
      userId: ctx.user.id,
      tableName: 'kalender_akademik',
      action: 'DELETE',
      recordId: String(kegiatanId),
      oldData: toAuditPayload(existingResult.record),
      newData: null,
    });

    revalidateKalenderRoutes();
    return { success: true, message: 'Kegiatan berhasil dihapus.' };
  } catch (err: unknown) {
    return {
      success: false,
      message: extractErrorMessage(err, 'Gagal menghapus kegiatan.'),
    };
  }
}
