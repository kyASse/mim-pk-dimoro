import { describe, it, expect, vi, beforeEach } from 'vitest';
import { deleteGaleriAction, updateGaleriAction } from '../actions';
import { KATEGORI_ALLOWED_ROLES } from '@/lib/constants/kategori';

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
}));

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

vi.mock('@/lib/auth/guard', () => ({
  requireAdminSession: vi.fn(),
}));

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { requireAdminSession } from '@/lib/auth/guard';

describe('Galeri Actions', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(requireAdminSession).mockResolvedValue({
      user: { id: 'admin-1', email: 'admin@mimdimoro.sch.id' },
      role: 'admin',
      profile: { id: 'admin-1', role: 'admin', nama_lengkap: 'Admin Galeri' },
    });
  });

  describe('updateGaleriAction', () => {
    it.each(['guru_mapel', 'wali_kelas', 'bendahara', 'kepala_madrasah', 'orang_tua'])(
      'should reject non-manager role %s via requireAdminSession',
      async (role) => {
        vi.mocked(requireAdminSession).mockRejectedValueOnce(
          new Error(`FORBIDDEN: Role '${role}' does not possess required administrative privileges`),
        );

        const result = await updateGaleriAction(1, {
          keterangan: 'Foto Kegiatan',
          kategori: 'Kegiatan Belajar',
        });

        expect(requireAdminSession).toHaveBeenCalledWith(KATEGORI_ALLOWED_ROLES);
        expect(result.success).toBe(false);
        expect(result.message).toContain('FORBIDDEN');
        expect(createClient).not.toHaveBeenCalled();
        expect(revalidatePath).not.toHaveBeenCalled();
      },
    );

    it('should reject empty or whitespace-only kategori', async () => {
      const result = await updateGaleriAction(1, {
        keterangan: 'Foto Kegiatan',
        kategori: '   ',
      });

      expect(requireAdminSession).toHaveBeenCalledWith(KATEGORI_ALLOWED_ROLES);
      expect(result).toEqual({
        success: false,
        message: 'Kategori foto wajib dipilih.',
      });
      expect(createClient).not.toHaveBeenCalled();
      expect(revalidatePath).not.toHaveBeenCalled();
    });

    it('should return error if image size exceeds 5MB', async () => {
      const largeFile = new File(['a'.repeat(6 * 1024 * 1024)], 'large.jpg', { type: 'image/jpeg' });
      Object.defineProperty(largeFile, 'size', { value: 6 * 1024 * 1024 });

      const result = await updateGaleriAction(1, {
        keterangan: 'Foto Kegiatan',
        kategori: 'Kegiatan',
        image: largeFile,
      });

      expect(result.success).toBe(false);
      expect(result.message).toBe('Ukuran file terlalu besar (maksimal 5MB).');
    });

    it('should query existing image, remove old image, upload new image and update database', async () => {
      const mockSingle = vi.fn().mockResolvedValue({ data: { image_url: 'http://example.com/storage/v1/object/public/konten-publik/galeri/old.jpg' } });
      const mockEqSelect = vi.fn().mockReturnValue({ single: mockSingle });
      const mockSelect = vi.fn().mockReturnValue({ eq: mockEqSelect });

      const mockRemove = vi.fn().mockResolvedValue({ data: [], error: null });
      const mockUpload = vi.fn().mockResolvedValue({ data: { path: 'galeri/new.jpg' }, error: null });
      const mockGetPublicUrl = vi.fn().mockReturnValue({ data: { publicUrl: 'http://example.com/storage/v1/object/public/konten-publik/galeri/new.jpg' } });

      const mockEqUpdate = vi.fn().mockResolvedValue({ error: null });
      const mockUpdate = vi.fn().mockReturnValue({ eq: mockEqUpdate });

      const mockSupabase = {
        from: vi.fn().mockImplementation((table: string) => {
          if (table === 'galeri') {
            return {
              select: mockSelect,
              update: mockUpdate,
            };
          }
          return {};
        }),
        storage: {
          from: vi.fn().mockReturnValue({
            remove: mockRemove,
            upload: mockUpload,
            getPublicUrl: mockGetPublicUrl,
          }),
        },
      };

      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const validFile = new File(['dummy'], 'new.jpg', { type: 'image/jpeg' });

      const result = await updateGaleriAction(1, {
        keterangan: 'Foto Barui',
        kategori: '  Kegiatan  ',
        image: validFile,
      });

      expect(requireAdminSession).toHaveBeenCalledWith(KATEGORI_ALLOWED_ROLES);
      expect(result.success).toBe(true);
      expect(result.message).toBe('Galeri berhasil diperbarui.');
      expect(mockSelect).toHaveBeenCalledWith('image_url');
      expect(mockRemove).toHaveBeenCalledWith(['galeri/old.jpg']);
      expect(mockUpload).toHaveBeenCalled();
      expect(mockUpdate).toHaveBeenCalledWith({
        keterangan: 'Foto Barui',
        kategori: 'Kegiatan',
        image_url: 'http://example.com/storage/v1/object/public/konten-publik/galeri/new.jpg',
      });
      expect(revalidatePath).toHaveBeenCalledWith('/admin/galeri');
      expect(revalidatePath).toHaveBeenCalledWith('/galeri');
    });
  });

  describe('deleteGaleriAction', () => {
    it.each(['guru_mapel', 'wali_kelas', 'bendahara', 'kepala_madrasah', 'orang_tua'])(
      'should reject non-manager role %s via requireAdminSession',
      async (role) => {
        vi.mocked(requireAdminSession).mockRejectedValueOnce(
          new Error(`FORBIDDEN: Role '${role}' does not possess required administrative privileges`),
        );

        const result = await deleteGaleriAction(
          1,
          'http://example.com/storage/v1/object/public/konten-publik/galeri/foto.jpg',
        );

        expect(requireAdminSession).toHaveBeenCalledWith(KATEGORI_ALLOWED_ROLES);
        expect(result.success).toBe(false);
        expect(result.message).toContain('FORBIDDEN');
        expect(createClient).not.toHaveBeenCalled();
        expect(revalidatePath).not.toHaveBeenCalled();
      },
    );

    it('should require admin session, delete storage and db row, and revalidate /admin/galeri and /galeri', async () => {
      const mockRemove = vi.fn().mockResolvedValue({ data: [], error: null });
      const mockEqDelete = vi.fn().mockResolvedValue({ error: null });
      const mockDelete = vi.fn().mockReturnValue({ eq: mockEqDelete });

      const mockSupabase = {
        from: vi.fn().mockReturnValue({ delete: mockDelete }),
        storage: {
          from: vi.fn().mockReturnValue({ remove: mockRemove }),
        },
      };

      vi.mocked(createClient).mockResolvedValue(mockSupabase as any);

      const result = await deleteGaleriAction(
        7,
        'http://example.com/storage/v1/object/public/konten-publik/galeri/foto.jpg',
      );

      expect(requireAdminSession).toHaveBeenCalledWith(KATEGORI_ALLOWED_ROLES);
      expect(mockRemove).toHaveBeenCalledWith(['galeri/foto.jpg']);
      expect(mockDelete).toHaveBeenCalled();
      expect(mockEqDelete).toHaveBeenCalledWith('id', 7);
      expect(revalidatePath).toHaveBeenCalledWith('/admin/galeri');
      expect(revalidatePath).toHaveBeenCalledWith('/galeri');
      expect(result).toEqual({ success: true, message: 'Foto berhasil dihapus.' });
    });
  });
});
