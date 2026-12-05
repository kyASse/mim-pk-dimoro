// app/admin/galeri/actions.ts
'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { extractStoragePath } from '@/lib/utils/storage';
import { requireAdminSession } from '@/lib/auth/guard';
import { KATEGORI_ALLOWED_ROLES } from '@/lib/constants/kategori';

export async function deleteGaleriAction(
  galeriId: number,
  imageUrl: string,
): Promise<{ success: boolean; message?: string }> {
  try {
    await requireAdminSession(KATEGORI_ALLOWED_ROLES);
  } catch (error: unknown) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Akses ditolak.',
    };
  }

  const supabase = await createClient();

  // Hapus gambar dari Storage
  try {
    const path = extractStoragePath(imageUrl, 'konten-publik');
    if (path) {
      await supabase.storage.from('konten-publik').remove([path]);
    }
  } catch (error) {
    console.error(
      'Peringatan: Gagal menghapus gambar galeri dari storage:',
      (error as Error).message,
    );
  }

  // Hapus data dari tabel database
  const { error: dbError } = await supabase
    .from('galeri')
    .delete()
    .eq('id', galeriId);

  if (dbError) {
    return {
      success: false,
      message: `Gagal menghapus data: ${dbError.message}`,
    };
  }

  revalidatePath('/admin/galeri');
  revalidatePath('/galeri');
  return { success: true, message: 'Foto berhasil dihapus.' };
}

export async function updateGaleriAction(
  galeriId: number,
  {
    keterangan,
    kategori,
    image,
  }: { keterangan: string; kategori: string; image?: File | null },
): Promise<{ success: boolean; message?: string }> {
  try {
    await requireAdminSession(KATEGORI_ALLOWED_ROLES);
  } catch (error: unknown) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Akses ditolak.',
    };
  }

  const trimmedKategori = (kategori ?? '').trim();
  if (!trimmedKategori) {
    return { success: false, message: 'Kategori foto wajib dipilih.' };
  }

  const supabase = await createClient();

  let image_url: string | undefined;

  // Jika ada file gambar baru, upload ke storage dan dapatkan url baru
  if (image) {
    if (image.size > 5 * 1024 * 1024) {
      return {
        success: false,
        message: 'Ukuran file terlalu besar (maksimal 5MB).',
      };
    }

    const { data: oldData } = await supabase
      .from('galeri')
      .select('image_url')
      .eq('id', galeriId)
      .single();

    if (oldData?.image_url) {
      const oldPath = extractStoragePath(oldData.image_url, 'konten-publik');
      if (oldPath) {
        await supabase.storage.from('konten-publik').remove([oldPath]);
      }
    }

    // Ganti 'konten-publik' sesuai bucket Anda
    const fileName = `galeri/galeri-${galeriId}-${Date.now()}-${image.name}`;
    const { data, error } = await supabase.storage
      .from('konten-publik')
      .upload(fileName, image, { upsert: true });
    if (error) return { success: false, message: error.message };
    image_url = data?.path
      ? supabase.storage.from('konten-publik').getPublicUrl(data.path).data
          .publicUrl
      : undefined;
  }

  // Update data galeri
  const { error } = await supabase
    .from('galeri')
    .update({
      keterangan,
      kategori: trimmedKategori,
      ...(image_url ? { image_url } : {}),
    })
    .eq('id', galeriId);

  if (error) return { success: false, message: error.message };

  revalidatePath('/admin/galeri');
  revalidatePath('/galeri');
  return { success: true, message: 'Galeri berhasil diperbarui.' };
}
