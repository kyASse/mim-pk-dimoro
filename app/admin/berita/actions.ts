// app/admin/berita/actions.ts
'use server';

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";
import { extractStoragePath } from "@/lib/utils/storage";
import { isRoleAuthorized } from "@/lib/auth/guards";
import type { UserRole } from "@/lib/auth/types";
import { BERITA_STATUSES, MAX_KATEGORI_LENGTH, type BeritaStatus } from "@/lib/utils/berita-archive";

const ALLOWED_ADMIN_ROLES: UserRole[] = ['super_admin', 'admin', 'admin_tu'];
const beritaIdSchema = z.number().int().positive();
const beritaStatusSchema = z.enum(BERITA_STATUSES);
const updateBeritaSchema = z.object({
  judul: z.string().trim().min(1, "Judul berita wajib diisi").max(200, "Judul maksimal 200 karakter"),
  ringkasan: z.string().trim().min(1, "Ringkasan wajib diisi").max(500, "Ringkasan maksimal 500 karakter"),
  isi_lengkap: z.string().trim().min(1, "Isi lengkap berita wajib diisi"),
  status: beritaStatusSchema.optional(),
  tanggal_terbit: z.string().trim().min(1, "Tanggal terbit wajib diisi").optional(),
  kategori: z
    .string()
    .trim()
    .max(MAX_KATEGORI_LENGTH, `Nama kategori maksimal ${MAX_KATEGORI_LENGTH} karakter`)
    .nullable()
    .optional(),
});

async function requireAdminBeritaActor(): Promise<
  | { authorized: true; userId: string }
  | { authorized: false; message: string }
> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return { authorized: false, message: "Sesi telah berakhir. Silakan login kembali." };
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  if (!profile || !isRoleAuthorized(profile.role as UserRole, ALLOWED_ADMIN_ROLES)) {
    return { authorized: false, message: "Anda tidak memiliki wewenang untuk tindakan ini." };
  }

  return { authorized: true, userId: user.id };
}

function revalidateBeritaRoutes(beritaId?: number): void {
  revalidatePath('/admin/berita');
  revalidatePath('/admin');
  revalidatePath('/berita');
  revalidatePath('/');

  if (beritaId !== undefined) {
    revalidatePath(`/berita/${beritaId}`);
    revalidatePath(`/admin/berita/edit/${beritaId}`);
  }
}

// =================================================================
// ACTION UNTUK MENGHAPUS BERITA
// =================================================================

/**
 * Menghapus berita dan gambar terkait dari storage.
 * @param beritaId - ID dari berita yang akan dihapus.
 * @param imageUrl - URL lengkap dari gambar yang akan dihapus dari storage.
 * @returns Objek yang menandakan keberhasilan atau kegagalan.
 */
export async function deleteBeritaAction(beritaId: number, imageUrl: string): Promise<{ success: boolean; message?: string }> {
    const auth = await requireAdminBeritaActor();
    if (!auth.authorized) {
        return { success: false, message: auth.message };
    }

    const parsedId = beritaIdSchema.safeParse(beritaId);
    if (!parsedId.success) {
        return { success: false, message: "ID berita tidak valid." };
    }

    const admin = await createAdminClient();

    // 1. Hapus gambar dari Storage terlebih dahulu
    try {
        const path = extractStoragePath(imageUrl, 'konten-publik');
        
        if (path) {
            const { error: storageError } = await admin.storage.from('konten-publik').remove([path]);
            if (storageError) {
                console.error("Peringatan: Gagal menghapus gambar dari storage:", storageError.message);
            }
        }
    } catch (error) {
        console.error("Error saat extracting storage path gambar:", error);
    }

    // 2. Hapus data berita dari tabel database
    const { error: dbError } = await admin
        .from('berita')
        .delete()
        .eq('id', beritaId);
    
    if (dbError) {
        console.error("Gagal menghapus berita dari database:", dbError);
        return { success: false, message: `Gagal menghapus data: ${dbError.message}` };
    }

    revalidateBeritaRoutes(beritaId);
    
    return { success: true, message: "Berita berhasil dihapus." };
}


// =================================================================
// ACTION UNTUK MEMPERBARUI BERITA
// =================================================================

export type UpdateBeritaData = {
    judul: string;
    ringkasan: string;
    isi_lengkap: string;
    status?: string;
    tanggal_terbit?: string;
    kategori?: string | null;
};

/**
 * Memperbarui data teks dari sebuah berita.
 */
export async function updateBeritaAction(beritaId: number, dataToUpdate: UpdateBeritaData): Promise<{ success: boolean; message?: string }> {
    const auth = await requireAdminBeritaActor();
    if (!auth.authorized) {
        return { success: false, message: auth.message };
    }

    const parsedId = beritaIdSchema.safeParse(beritaId);
    if (!parsedId.success) {
        return { success: false, message: "ID berita tidak valid." };
    }

    if (dataToUpdate.status !== undefined) {
        const parsedStatus = beritaStatusSchema.safeParse(dataToUpdate.status);
        if (!parsedStatus.success) {
            return { success: false, message: "Status berita tidak valid." };
        }
    }

    const parsedData = updateBeritaSchema.safeParse(dataToUpdate);
    if (!parsedData.success) {
        return { success: false, message: parsedData.error.issues[0]?.message || "Data berita tidak valid." };
    }

    const { kategori, ...rest } = parsedData.data;
    const updatePayload =
        dataToUpdate.kategori !== undefined
            ? { ...rest, kategori: kategori === '' ? null : kategori }
            : rest;

    const admin = await createAdminClient();

    const { error } = await admin
        .from('berita')
        .update(updatePayload)
        .eq('id', parsedId.data);
    
    if (error) {
        console.error("Gagal memperbarui berita:", error);
        return { success: false, message: `Gagal memperbarui data: ${error.message}` };
    }

    revalidateBeritaRoutes(parsedId.data);

    return { success: true, message: "Berita berhasil diperbarui." };
}

// =================================================================
// ACTION UNTUK MEMPERBARUI STATUS BERITA (ARSIP / TERBIT / DRAFT)
// =================================================================

const STATUS_SUCCESS_MESSAGES: Record<BeritaStatus, string> = {
    arsip: "Berita berhasil diarsipkan.",
    terbit: "Berita berhasil diterbitkan kembali.",
    draft: "Berita berhasil dipindahkan ke draft.",
};

/**
 * Mengubah status berita secara cepat (mis. arsipkan atau terbitkan kembali).
 */
export async function updateBeritaStatusAction(
    beritaId: number,
    status: BeritaStatus
): Promise<{ success: boolean; message?: string }> {
    const auth = await requireAdminBeritaActor();
    if (!auth.authorized) {
        return { success: false, message: auth.message };
    }

    const parsedId = beritaIdSchema.safeParse(beritaId);
    if (!parsedId.success) {
        return { success: false, message: "ID berita tidak valid." };
    }

    const parsedStatus = beritaStatusSchema.safeParse(status);
    if (!parsedStatus.success) {
        return { success: false, message: "Status berita tidak valid." };
    }

    const admin = await createAdminClient();
    const { error } = await admin
        .from('berita')
        .update({ status: parsedStatus.data })
        .eq('id', parsedId.data);

    if (error) {
        console.error("Gagal memperbarui status berita:", error);
        return { success: false, message: `Gagal memperbarui status berita: ${error.message}` };
    }

    revalidateBeritaRoutes(parsedId.data);

    return { success: true, message: STATUS_SUCCESS_MESSAGES[parsedStatus.data] };
}

// =================================================================
// ACTION UNTUK MEMBUAT BERITA BARU
// =================================================================

/**
 * Membuat berita baru beserta upload gambar utama dan opsi tambah ke galeri.
 */
export async function createBeritaAction(formData: FormData): Promise<{ success: boolean; message?: string }> {
    try {
        const auth = await requireAdminBeritaActor();
        if (!auth.authorized) {
            return { success: false, message: auth.message };
        }

        const judul = (formData.get('judul') as string)?.trim();
        const ringkasan = (formData.get('ringkasan') as string)?.trim();
        const isiLengkap = (formData.get('isiLengkap') as string)?.trim();
        const rawStatus = (formData.get('status') as string) || 'draft';
        const tanggalTerbit = (formData.get('tanggalTerbit') as string) || new Date().toISOString().split('T')[0];
        const rawKategori = formData.get('kategori');
        const trimmedKategori = typeof rawKategori === 'string' ? rawKategori.trim() : '';
        const tambahkanKeGaleri = formData.get('tambahkanKeGaleri') === 'true';
        const imageFile = formData.get('image') as File | null;

        if (!judul || !ringkasan || !isiLengkap) {
            return { success: false, message: "Judul, ringkasan, dan isi berita wajib diisi." };
        }

        const parsedStatus = beritaStatusSchema.safeParse(rawStatus);
        if (!parsedStatus.success) {
            return { success: false, message: "Status berita tidak valid." };
        }

        if (trimmedKategori.length > MAX_KATEGORI_LENGTH) {
            return { success: false, message: `Nama kategori maksimal ${MAX_KATEGORI_LENGTH} karakter.` };
        }
        const kategori = trimmedKategori ? trimmedKategori : null;

        if (!imageFile || imageFile.size === 0) {
            return { success: false, message: "Gambar utama berita wajib diunggah." };
        }

        if (imageFile.size > 10 * 1024 * 1024) {
            return { success: false, message: "Ukuran file gambar terlalu besar (maksimal 10MB)." };
        }

        const admin = await createAdminClient();

        // Upload gambar ke Storage
        const fileName = `${Date.now()}-${imageFile.name.replace(/\s+/g, '_')}`;
        const filePath = `berita/${fileName}`;
        const { error: uploadError } = await admin.storage
            .from('konten-publik')
            .upload(filePath, imageFile);

        if (uploadError) {
            return { success: false, message: `Gagal mengunggah gambar: ${uploadError.message}` };
        }

        // Dapatkan URL publik gambar
        const { data: { publicUrl } } = admin.storage
            .from('konten-publik')
            .getPublicUrl(filePath);

        // Simpan data berita
        const { error: insertError } = await admin
            .from('berita')
            .insert({
                judul,
                ringkasan,
                isi_lengkap: isiLengkap,
                image_url: publicUrl,
                penulis_id: auth.userId,
                status: parsedStatus.data,
                tanggal_terbit: tanggalTerbit,
                kategori,
            });

        if (insertError) {
            // Cleanup upload jika simpan DB gagal
            await admin.storage.from('konten-publik').remove([filePath]);
            return { success: false, message: `Gagal menyimpan berita: ${insertError.message}` };
        }

        // Tambahkan ke galeri jika diminta
        if (tambahkanKeGaleri) {
            await admin
                .from('galeri')
                .insert({
                    image_url: publicUrl,
                    keterangan: judul,
                    kategori: 'Berita',
                });
        }

        revalidateBeritaRoutes();
        revalidatePath('/galeri');

        return { success: true, message: "Berita berhasil ditambahkan." };
    } catch (err: unknown) {
        const msg = (err as Error)?.message || "Terjadi kesalahan sistem saat membuat berita.";
        return { success: false, message: msg };
    }
}

// =================================================================
// ACTION UNTUK UPLOAD GAMBAR INLINE BERITA (TIPTAP EDITOR)
// =================================================================

/**
 * Mengunggah gambar inline untuk editor Tiptap pada konten berita.
 * @param formData - FormData berisi file dengan key 'image'
 * @returns Objek dengan success flag, url gambar publik, atau pesan kesalahan.
 */
export async function uploadBeritaInlineImageAction(
    formData: FormData
): Promise<{ success: boolean; url?: string; message?: string }> {
    try {
        const auth = await requireAdminBeritaActor();
        if (!auth.authorized) {
            return { success: false, message: auth.message };
        }

        const file = formData.get('image') as File | null;
        if (!file || file.size === 0) {
            return { success: false, message: "File gambar tidak ditemukan atau kosong." };
        }

        if (file.size > 10 * 1024 * 1024) {
            return { success: false, message: "Ukuran file gambar terlalu besar (maksimal 10MB)." };
        }

        const admin = await createAdminClient();
        const fileName = `${Date.now()}-${file.name.replace(/\s+/g, '_')}`;
        const filePath = `berita/inline/${fileName}`;

        const { error: uploadError } = await admin.storage
            .from('konten-publik')
            .upload(filePath, file);

        if (uploadError) {
            console.error("Gagal mengunggah gambar inline:", uploadError);
            return { success: false, message: `Gagal mengunggah gambar: ${uploadError.message}` };
        }

        const { data: { publicUrl } } = admin.storage
            .from('konten-publik')
            .getPublicUrl(filePath);

        return { success: true, url: publicUrl };
    } catch (err: unknown) {
        console.error("Error uploadBeritaInlineImageAction:", err);
        const msg = (err as Error)?.message || "Terjadi kesalahan sistem saat mengunggah gambar.";
        return { success: false, message: msg };
    }
}
