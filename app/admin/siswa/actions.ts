'use server';

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";
import { sendCustomRecoveryEmail } from "@/lib/auth/recovery";
import { buildInitialParentPasswordFromDOB } from "@/lib/utils/password";
import { requireAdminSession } from "@/lib/auth/guard";
import { recordAuditLog } from "@/lib/auth/guards";
import { normalizeGender } from "@/lib/import/sanitizers";
import {
  createRombelSchema,
  updateRombelSchema,
  toggleArchiveRombelSchema,
  deleteRombelSchema,
  assignSiswaRombelSchema,
  parseRombelFormData,
} from "@/lib/validations/rombel";
import {
  siswaFormSchema,
  parseSiswaFormData,
  SISWA_IMPORT_ALLOWED_ROLES,
  type StatusSiswa,
} from "@/lib/validations/siswa";

type ServerSupabaseClient = Awaited<ReturnType<typeof createClient>>;

interface DbErrorLike {
  code?: string | null;
  message?: string | null;
}

interface ActiveRombelLookup {
  id: string;
  nama: string;
  is_active?: boolean | null;
}

function revalidateRombelRoutes(): void {
  revalidatePath('/admin/siswa');
  revalidatePath('/admin');
}

function mapRombelDbError(error: DbErrorLike, fallbackMessage: string): string {
  if (error.code === '23505') {
    return 'Rombel dengan nama dan tahun ajaran tersebut sudah ada.';
  }
  if (error.code === '23503') {
    return 'Rombel tidak dapat dihapus permanen karena masih memiliki siswa. Pindahkan siswa terlebih dahulu atau arsipkan rombel.';
  }
  return error.message || fallbackMessage;
}

function mapSiswaDbError(error: DbErrorLike, fallbackMessage: string): string {
  if (error.code === '23505') {
    return 'NISN sudah terdaftar pada siswa lain.';
  }
  return error.message || fallbackMessage;
}

function trimToNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

interface PendaftarImportRow {
  id: string;
  nama_lengkap: string;
  tanggal_lahir: string | null;
  status_pendaftaran: string | null;
  diterima_di_kelas: string | null;
  nomor_induk?: string | null;
  jenis_kelamin?: string | null;
  tempat_lahir?: string | null;
  nama_ayah_kandung?: string | null;
  nama_ibu_kandung?: string | null;
  nomor_telepon?: string | null;
  alamat_lengkap?: string | null;
}

async function resolveActiveRombelForAssignment(
  supabase: ServerSupabaseClient,
  rombelId: string
): Promise<
  | { ok: true; rombel: ActiveRombelLookup }
  | { ok: false; message: string }
> {
  const { data, error } = await supabase
    .from('rombel')
    .select('id, nama, is_active')
    .eq('id', rombelId)
    .single();

  if (error || !data) {
    return { ok: false, message: 'Rombel tidak ditemukan.' };
  }

  const rombel = data as ActiveRombelLookup;
  if (rombel.is_active === false) {
    return {
      ok: false,
      message: 'Rombel sudah diarsipkan dan tidak dapat menerima siswa baru.',
    };
  }

  return { ok: true, rombel };
}

/**
 * Tambah rombel baru
 */
export async function createRombelAction(
  formData: FormData
): Promise<{ success: boolean; message?: string }> {
  try {
    await requireAdminSession();

    const parsed = createRombelSchema.safeParse(parseRombelFormData(formData));
    if (!parsed.success) {
      return {
        success: false,
        message: parsed.error.issues[0]?.message || 'Data rombel tidak valid.',
      };
    }

    const supabase = await createClient();
    const { error } = await supabase.from('rombel').insert({
      nama: parsed.data.nama,
      tingkat: parsed.data.tingkat,
      tahun_ajaran: parsed.data.tahun_ajaran,
      wali_kelas_nama: parsed.data.wali_kelas_nama,
      kapasitas: parsed.data.kapasitas,
      urutan: parsed.data.urutan,
      is_active: true,
    });

    if (error) {
      return {
        success: false,
        message: mapRombelDbError(error, 'Gagal menambahkan rombel'),
      };
    }

    revalidateRombelRoutes();
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      message: err instanceof Error ? err.message : 'Gagal menambahkan rombel',
    };
  }
}

/**
 * Update data rombel (nama, tingkat, tahun ajaran, wali kelas, kapasitas, urutan)
 */
export async function updateRombelAction(
  rombelId: string,
  formData: FormData
): Promise<{ success: boolean; message?: string }> {
  try {
    await requireAdminSession();

    const parsed = updateRombelSchema.safeParse({
      rombelId,
      ...parseRombelFormData(formData),
    });
    if (!parsed.success) {
      return {
        success: false,
        message: parsed.error.issues[0]?.message || 'Data rombel tidak valid.',
      };
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from('rombel')
      .update({
        nama: parsed.data.nama,
        tingkat: parsed.data.tingkat,
        tahun_ajaran: parsed.data.tahun_ajaran,
        wali_kelas_nama: parsed.data.wali_kelas_nama,
        kapasitas: parsed.data.kapasitas,
        urutan: parsed.data.urutan,
      })
      .eq('id', parsed.data.rombelId)
      .select('id')
      .maybeSingle();

    if (error) {
      return {
        success: false,
        message: mapRombelDbError(error, 'Gagal memperbarui rombel'),
      };
    }

    if (!data) {
      return {
        success: false,
        message: 'Rombel tidak ditemukan.',
      };
    }

    revalidateRombelRoutes();
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      message: err instanceof Error ? err.message : 'Gagal memperbarui rombel',
    };
  }
}

/**
 * Arsipkan atau pulihkan rombel
 */
export async function toggleArchiveRombelAction(
  rombelId: string,
  isActive: boolean
): Promise<{ success: boolean; message?: string }> {
  try {
    await requireAdminSession();

    const parsed = toggleArchiveRombelSchema.safeParse({ rombelId, isActive });
    if (!parsed.success) {
      return {
        success: false,
        message: parsed.error.issues[0]?.message || 'Parameter arsip rombel tidak valid.',
      };
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from('rombel')
      .update({ is_active: parsed.data.isActive })
      .eq('id', parsed.data.rombelId)
      .select('id')
      .maybeSingle();

    if (error) {
      return {
        success: false,
        message: mapRombelDbError(error, 'Gagal mengubah status arsip rombel'),
      };
    }

    if (!data) {
      return {
        success: false,
        message: 'Rombel tidak ditemukan.',
      };
    }

    revalidateRombelRoutes();
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      message: err instanceof Error ? err.message : 'Gagal mengubah status arsip rombel',
    };
  }
}

/**
 * Hapus rombel permanen (ditolak jika masih memiliki siswa tertaut)
 */
export async function deleteRombelAction(
  rombelId: string
): Promise<{ success: boolean; message?: string }> {
  try {
    await requireAdminSession();

    const parsed = deleteRombelSchema.safeParse({ rombelId });
    if (!parsed.success) {
      return {
        success: false,
        message: parsed.error.issues[0]?.message || 'ID rombel tidak valid.',
      };
    }

    const supabase = await createClient();
    const { count, error: countError } = await supabase
      .from('siswa')
      .select('id', { count: 'exact', head: true })
      .eq('rombel_id', parsed.data.rombelId);

    if (countError) {
      return {
        success: false,
        message: mapRombelDbError(countError, 'Gagal memeriksa data siswa pada rombel'),
      };
    }

    if ((count ?? 0) > 0) {
      return {
        success: false,
        message: `Rombel tidak dapat dihapus permanen karena masih memiliki ${count} siswa. Pindahkan siswa terlebih dahulu atau arsipkan rombel.`,
      };
    }

    const { error } = await supabase
      .from('rombel')
      .delete()
      .eq('id', parsed.data.rombelId);

    if (error) {
      return {
        success: false,
        message: mapRombelDbError(error, 'Gagal menghapus rombel'),
      };
    }

    revalidateRombelRoutes();
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      message: err instanceof Error ? err.message : 'Gagal menghapus rombel',
    };
  }
}

/**
 * Assign siswa ke rombel tertentu (dan sinkronkan kolom kelompok)
 */
export async function assignSiswaRombelAction(
  siswaId: string,
  rombelId: string | null
): Promise<{ success: boolean; message?: string }> {
  try {
    await requireAdminSession();

    const normalizedRombelId = rombelId?.trim() || null;
    const parsed = assignSiswaRombelSchema.safeParse({
      siswaId,
      rombelId: normalizedRombelId,
    });
    if (!parsed.success) {
      return {
        success: false,
        message: parsed.error.issues[0]?.message || 'Input penetapan rombel tidak valid.',
      };
    }

    const supabase = await createClient();
    const targetRombelId = parsed.data.rombelId;

    let kelompokName: string | null = null;
    if (targetRombelId) {
      const resolved = await resolveActiveRombelForAssignment(supabase, targetRombelId);
      if (!resolved.ok) {
        return { success: false, message: resolved.message };
      }
      kelompokName = resolved.rombel.nama;
    }

    const { error } = await supabase
      .from('siswa')
      .update({
        rombel_id: targetRombelId,
        kelompok: kelompokName,
      })
      .eq('id', parsed.data.siswaId);

    if (error) {
      return { success: false, message: error.message };
    }

    revalidateRombelRoutes();
    return { success: true };
  } catch (err: unknown) {
    return { success: false, message: err instanceof Error ? err.message : 'Gagal menetapkan rombel siswa' };
  }
}

/**
 * Cari profil orang tua untuk dihubungkan ke siswa (autocomplete / dialog search)
 */
export async function searchParentProfilesAction(
  query: string
): Promise<{ success: boolean; data: any[]; message?: string }> {
  try {
    await requireAdminSession();
    const supabase = await createClient();
    const cleanQuery = query.trim();

    let q = supabase
      .from('profiles')
      .select('id, nama_lengkap, email, role, siswa:siswa(id, nama_lengkap, kelompok)')
      .eq('role', 'orang_tua');

    if (cleanQuery) {
      q = q.or(`nama_lengkap.ilike.%${cleanQuery}%,email.ilike.%${cleanQuery}%`);
    }

    const { data, error } = await q.limit(20);

    if (error) {
      return { success: false, data: [], message: error.message };
    }

    return { success: true, data: data || [] };
  } catch (err: unknown) {
    return { success: false, data: [], message: err instanceof Error ? err.message : 'Gagal mencari profil orang tua' };
  }
}

/**
 * Hubungkan akun orang tua yang sudah ada ke siswa (mendukung multi-anak)
 */
export async function linkExistingParentAccountAction(
  siswaId: string,
  parentProfileId: string
): Promise<{ success: boolean; message?: string }> {
  try {
    await requireAdminSession();
    const admin = await createAdminClient();

    const { error } = await admin
      .from('siswa')
      .update({ profile_orang_tua_id: parentProfileId })
      .eq('id', siswaId);

    if (error) {
      return { success: false, message: error.message };
    }

    revalidatePath('/admin/siswa');
    return { success: true };
  } catch (err: unknown) {
    return { success: false, message: err instanceof Error ? err.message : 'Gagal menautkan akun orang tua' };
  }
}

/**
 * Putuskan tautan akun orang tua dari siswa
 */
export async function unlinkParentAccountAction(
  siswaId: string
): Promise<{ success: boolean; message?: string }> {
  try {
    await requireAdminSession();
    const admin = await createAdminClient();

    const { error } = await admin
      .from('siswa')
      .update({ profile_orang_tua_id: null })
      .eq('id', siswaId);

    if (error) {
      return { success: false, message: error.message };
    }

    revalidatePath('/admin/siswa');
    return { success: true };
  } catch (err: unknown) {
    return { success: false, message: err instanceof Error ? err.message : 'Gagal memutuskan tautan akun orang tua' };
  }
}

/**
 * Buat akun baru atau tautkan email orang tua ke siswa
 */
export async function linkOrCreateParentAccountAction(
  siswaId: string,
  formData: FormData
): Promise<{ success: boolean; message?: string; userId?: string }> {
  try {
    await requireAdminSession();
  } catch (err: unknown) {
    return { success: false, message: err instanceof Error ? err.message : 'Unauthorized' };
  }

  const admin = await createAdminClient();
  const email = (formData.get('email') as string)?.trim().toLowerCase();
  const nama_lengkap = (formData.get('nama_lengkap') as string)?.trim() || null;

  if (!email) return { success: false, message: 'Email orang tua wajib diisi' };

  try {
    // Baca data siswa untuk ambil tanggal lahir (password awal)
    const siswaRes = await admin
      .from('siswa')
      .select('id, nama_lengkap, tanggal_lahir')
      .eq('id', siswaId)
      .single();
    if (siswaRes.error || !siswaRes.data) {
      throw siswaRes.error || new Error('Data siswa tidak ditemukan');
    }

    const initialPassword = siswaRes.data.tanggal_lahir
      ? buildInitialParentPasswordFromDOB(siswaRes.data.tanggal_lahir)
      : undefined;

    // Cek apakah user sudah ada di Auth
    const { data: list, error: listErr } = await admin.auth.admin.listUsers();
    if (listErr) throw listErr;
    const existing = list.users.find((u) => u.email?.toLowerCase() === email);

    let userId = existing?.id;

    if (!userId) {
      // Buat auth user baru
      const { data, error: createErr } = await admin.auth.admin.createUser({
        email,
        email_confirm: true,
        ...(initialPassword ? { password: initialPassword } : {}),
        user_metadata: { role: 'orang_tua', must_update_password: true, nama_lengkap },
      });
      if (createErr || !data.user) {
        throw createErr || new Error('Gagal membuat akun orang tua.');
      }
      userId = data.user.id;

      try {
        await sendCustomRecoveryEmail(email);
      } catch {
        /* noop */
      }
    } else if (existing) {
      if (!existing.last_sign_in_at && initialPassword) {
        await admin.auth.admin.updateUserById(userId, {
          password: initialPassword,
          user_metadata: { role: 'orang_tua', must_update_password: true },
        });
        try {
          await sendCustomRecoveryEmail(email);
        } catch {
          /* noop */
        }
      }
    }

    // Upsert profil orang tua
    await admin
      .from('profiles')
      .upsert(
        { id: userId!, role: 'orang_tua', nama_lengkap, email },
        { onConflict: 'id' }
      );

    // Update siswa.profile_orang_tua_id
    const { error: updErr } = await admin
      .from('siswa')
      .update({ profile_orang_tua_id: userId })
      .eq('id', siswaId);
    if (updErr) throw updErr;

    revalidatePath('/admin/siswa');
    return { success: true, userId };
  } catch (e: unknown) {
    console.error('linkOrCreateParentAccountAction failed:', e instanceof Error ? e.message : e);
    return {
      success: false,
      message: e instanceof Error ? e.message : 'Gagal menghubungkan/membuat akun orang tua',
    };
  }
}

/**
 * Tambah siswa baru manual
 */
export async function createSiswaAction(
  formData: FormData
): Promise<{ success: boolean; message?: string }> {
  try {
    await requireAdminSession();

    const parsed = siswaFormSchema.safeParse(parseSiswaFormData(formData));
    if (!parsed.success) {
      return {
        success: false,
        message: parsed.error.issues[0]?.message || 'Data siswa tidak valid.',
      };
    }

    const supabase = await createClient();
    let kelompokName: string | null = null;
    if (parsed.data.rombel_id) {
      const resolved = await resolveActiveRombelForAssignment(supabase, parsed.data.rombel_id);
      if (!resolved.ok) {
        return { success: false, message: resolved.message };
      }
      kelompokName = resolved.rombel.nama;
    }

    const { error } = await supabase.from('siswa').insert({
      nama_lengkap: parsed.data.nama_lengkap,
      tanggal_lahir: parsed.data.tanggal_lahir,
      rombel_id: parsed.data.rombel_id,
      kelompok: kelompokName,
      nisn: parsed.data.nisn,
      nik: parsed.data.nik,
      nis_lokal: parsed.data.nis_lokal,
      jenis_kelamin: parsed.data.jenis_kelamin,
      tempat_lahir: parsed.data.tempat_lahir,
      nama_ayah: parsed.data.nama_ayah,
      nama_ibu: parsed.data.nama_ibu,
      nomor_telepon_ortu: parsed.data.nomor_telepon_ortu,
      alamat: parsed.data.alamat,
      status_siswa: parsed.data.status_siswa,
      tahun_masuk: parsed.data.tahun_masuk,
    });

    if (error) {
      return {
        success: false,
        message: mapSiswaDbError(error, 'Gagal menambahkan siswa'),
      };
    }

    revalidateRombelRoutes();
    return { success: true };
  } catch (err: unknown) {
    return { success: false, message: err instanceof Error ? err.message : 'Gagal menambahkan siswa' };
  }
}

/**
 * Perbarui data siswa (identitas EMIS, kontak orang tua, status, dan rombel)
 */
export async function updateSiswaAction(
  siswaId: string,
  formData: FormData
): Promise<{ success: boolean; message?: string }> {
  try {
    const ctx = await requireAdminSession(SISWA_IMPORT_ALLOWED_ROLES);

    const cleanSiswaId = typeof siswaId === 'string' ? siswaId.trim() : '';
    if (!cleanSiswaId) {
      return { success: false, message: 'ID siswa tidak valid.' };
    }

    const parsed = siswaFormSchema.safeParse(parseSiswaFormData(formData));
    if (!parsed.success) {
      return {
        success: false,
        message: parsed.error.issues[0]?.message || 'Data siswa tidak valid.',
      };
    }

    const supabase = await createClient();
    const { data: existing, error: fetchError } = await supabase
      .from('siswa')
      .select(
        'id, nama_lengkap, tanggal_lahir, kelompok, rombel_id, nisn, nik, nis_lokal, jenis_kelamin, tempat_lahir, nama_ayah, nama_ibu, nomor_telepon_ortu, alamat, status_siswa, tahun_masuk'
      )
      .eq('id', cleanSiswaId)
      .maybeSingle();

    if (fetchError) {
      return {
        success: false,
        message: mapSiswaDbError(fetchError, 'Gagal memuat data siswa'),
      };
    }

    if (!existing) {
      return {
        success: false,
        message: 'Data siswa tidak ditemukan.',
      };
    }

    let kelompokName: string | null = null;
    if (parsed.data.rombel_id === existing.rombel_id) {
      kelompokName = (existing.kelompok as string | null | undefined) ?? null;
    } else if (parsed.data.rombel_id !== null) {
      const resolved = await resolveActiveRombelForAssignment(supabase, parsed.data.rombel_id);
      if (!resolved.ok) {
        return { success: false, message: resolved.message };
      }
      kelompokName = resolved.rombel.nama;
    } else {
      kelompokName = null;
    }

    const updatePayload = {
      nama_lengkap: parsed.data.nama_lengkap,
      tanggal_lahir: parsed.data.tanggal_lahir,
      rombel_id: parsed.data.rombel_id,
      kelompok: kelompokName,
      nisn: parsed.data.nisn,
      nik: parsed.data.nik,
      nis_lokal: parsed.data.nis_lokal,
      jenis_kelamin: parsed.data.jenis_kelamin,
      tempat_lahir: parsed.data.tempat_lahir,
      nama_ayah: parsed.data.nama_ayah,
      nama_ibu: parsed.data.nama_ibu,
      nomor_telepon_ortu: parsed.data.nomor_telepon_ortu,
      alamat: parsed.data.alamat,
      status_siswa: parsed.data.status_siswa,
      tahun_masuk: parsed.data.tahun_masuk,
    };

    const { data, error } = await supabase
      .from('siswa')
      .update(updatePayload)
      .eq('id', cleanSiswaId)
      .select('id')
      .maybeSingle();

    if (error) {
      return {
        success: false,
        message: mapSiswaDbError(error, 'Gagal memperbarui data siswa'),
      };
    }

    if (!data) {
      return {
        success: false,
        message: 'Data siswa tidak ditemukan.',
      };
    }

    try {
      await recordAuditLog(supabase, {
        userId: ctx.user.id,
        tableName: 'siswa',
        action: 'UPDATE',
        recordId: cleanSiswaId,
        oldData: { ...(existing as Record<string, unknown>) },
        newData: updatePayload,
      });
    } catch {
      // Audit log failure must not block student update.
    }

    revalidateRombelRoutes();
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      message: err instanceof Error ? err.message : 'Gagal memperbarui data siswa',
    };
  }
}

/**
 * Import siswa dari daftar pendaftar diterima
 */
export async function importSiswaFromPendaftarAction(
  formData: FormData
): Promise<{ success: boolean; message?: string }> {
  try {
    await requireAdminSession();
    const supabase = await createClient();
    const pendaftarId = (formData.get('pendaftar_id') as string)?.trim();
    const rombel_id = (formData.get('rombel_id') as string)?.trim() || null;

    if (!pendaftarId) return { success: false, message: 'ID pendaftar tidak valid' };

    const { data: pendaftarData, error: pErr } = await supabase
      .from('pendaftar')
      .select(
        'id, nama_lengkap, tanggal_lahir, status_pendaftaran, diterima_di_kelas, nomor_induk, jenis_kelamin, tempat_lahir, nama_ayah_kandung, nama_ibu_kandung, nomor_telepon, alamat_lengkap'
      )
      .eq('id', pendaftarId)
      .single();

    if (pErr || !pendaftarData) return { success: false, message: 'Pendaftar tidak ditemukan' };

    const pendaftar = pendaftarData as PendaftarImportRow;

    const allowed = ['Diterima', 'Akun Dibuat'];
    if (!allowed.includes(pendaftar.status_pendaftaran || '')) {
      return { success: false, message: 'Hanya pendaftar berstatus Diterima yang dapat diimpor' };
    }

    const { data: existing } = await supabase
      .from('siswa')
      .select('id')
      .eq('pendaftar_asli_id', pendaftar.id)
      .maybeSingle();

    if (existing) return { success: false, message: 'Siswa ini sudah diimpor sebelumnya' };

    let kelompokName = pendaftar.diterima_di_kelas || null;
    if (rombel_id) {
      const resolved = await resolveActiveRombelForAssignment(supabase, rombel_id);
      if (!resolved.ok) {
        return { success: false, message: resolved.message };
      }
      kelompokName = resolved.rombel.nama;
    }

    const cleanNomorInduk = trimToNull(pendaftar.nomor_induk);
    const isNik = cleanNomorInduk !== null && /^\d{16}$/.test(cleanNomorInduk);
    const genderResult = normalizeGender(pendaftar.jenis_kelamin);
    const statusSiswa: StatusSiswa = 'aktif';

    const insertPayload = {
      nama_lengkap: pendaftar.nama_lengkap,
      tanggal_lahir: pendaftar.tanggal_lahir,
      rombel_id,
      kelompok: kelompokName,
      pendaftar_asli_id: pendaftar.id,
      nik: isNik ? cleanNomorInduk : null,
      nis_lokal: cleanNomorInduk !== null && !isNik ? cleanNomorInduk.slice(0, 40) : null,
      jenis_kelamin: genderResult.ok ? genderResult.value : null,
      tempat_lahir: trimToNull(pendaftar.tempat_lahir),
      nama_ayah: trimToNull(pendaftar.nama_ayah_kandung),
      nama_ibu: trimToNull(pendaftar.nama_ibu_kandung),
      nomor_telepon_ortu: trimToNull(pendaftar.nomor_telepon),
      alamat: trimToNull(pendaftar.alamat_lengkap),
      status_siswa: statusSiswa,
    };

    const { error: iErr } = await supabase.from('siswa').insert(insertPayload);
    if (iErr) {
      return {
        success: false,
        message: mapSiswaDbError(iErr, 'Gagal mengimpor pendaftar'),
      };
    }

    revalidateRombelRoutes();
    return { success: true };
  } catch (err: unknown) {
    return { success: false, message: err instanceof Error ? err.message : 'Gagal mengimpor pendaftar' };
  }
}

/**
 * Hapus siswa
 */
export async function deleteSiswaAction(
  siswaId: string
): Promise<{ success: boolean; message?: string }> {
  try {
    await requireAdminSession();
    const supabase = await createClient();
    const { error } = await supabase.from('siswa').delete().eq('id', siswaId);
    if (error) return { success: false, message: error.message };

    revalidatePath('/admin/siswa');
    return { success: true };
  } catch (err: unknown) {
    return { success: false, message: err instanceof Error ? err.message : 'Gagal menghapus siswa' };
  }
}
