import { describe, it, expect, vi, beforeEach } from 'vitest';
import { revalidatePath } from 'next/cache';
import {
  deleteBeritaAction,
  updateBeritaAction,
  updateBeritaStatusAction,
  createBeritaAction,
  uploadBeritaInlineImageAction,
} from '../actions';

// Mock next/cache
vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

// Mock Supabase clients
const mockSupabase = {
  auth: {
    getUser: vi.fn(),
  },
  from: vi.fn(),
};

const mockAdminSupabase = {
  from: vi.fn(),
  storage: {
    from: vi.fn(),
  },
};

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() => Promise.resolve(mockSupabase)),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: vi.fn(() => Promise.resolve(mockAdminSupabase)),
}));

describe('Admin Berita Server Actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('uploadBeritaInlineImageAction', () => {
    it('returns error when user is unauthenticated', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: null } });

      const formData = new FormData();
      const file = new File(['dummy'], 'inline.png', { type: 'image/png' });
      formData.append('image', file);

      const result = await uploadBeritaInlineImageAction(formData);

      expect(result.success).toBe(false);
      expect(result.message).toContain('Sesi telah berakhir');
    });

    it('returns error when user role is not authorized', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { role: 'siswa' },
            }),
          }),
        }),
      });

      const formData = new FormData();
      const file = new File(['dummy'], 'inline.png', { type: 'image/png' });
      formData.append('image', file);

      const result = await uploadBeritaInlineImageAction(formData);

      expect(result.success).toBe(false);
      expect(result.message).toBe('Anda tidak memiliki wewenang untuk tindakan ini.');
    });

    it('returns error when image file is missing or empty', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { role: 'admin' },
            }),
          }),
        }),
      });

      const formData = new FormData();
      // No image attached
      const resultNoImage = await uploadBeritaInlineImageAction(formData);
      expect(resultNoImage.success).toBe(false);
      expect(resultNoImage.message).toBe('File gambar tidak ditemukan atau kosong.');

      // Empty image file
      const emptyFile = new File([], 'empty.png', { type: 'image/png' });
      formData.append('image', emptyFile);
      const resultEmpty = await uploadBeritaInlineImageAction(formData);
      expect(resultEmpty.success).toBe(false);
      expect(resultEmpty.message).toBe('File gambar tidak ditemukan atau kosong.');
    });

    it('returns error when file size exceeds 10MB', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { role: 'admin' },
            }),
          }),
        }),
      });

      const largeFile = new File(['a'], 'huge.jpg', { type: 'image/jpeg' });
      Object.defineProperty(largeFile, 'size', { value: 11 * 1024 * 1024 });

      const formData = new FormData();
      formData.append('image', largeFile);

      const result = await uploadBeritaInlineImageAction(formData);

      expect(result.success).toBe(false);
      expect(result.message).toBe('Ukuran file gambar terlalu besar (maksimal 10MB).');
    });

    it('uploads file to storage and returns public URL on success', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { role: 'admin' },
            }),
          }),
        }),
      });

      const mockUpload = vi.fn().mockResolvedValue({ data: { path: 'berita/inline/123-test.png' }, error: null });
      const mockGetPublicUrl = vi.fn().mockReturnValue({
        data: { publicUrl: 'https://example.supabase.co/storage/v1/object/public/konten-publik/berita/inline/123-test.png' },
      });

      mockAdminSupabase.storage.from.mockReturnValue({
        upload: mockUpload,
        getPublicUrl: mockGetPublicUrl,
      });

      const validFile = new File(['valid-content'], 'test image.png', { type: 'image/png' });
      Object.defineProperty(validFile, 'size', { value: 1024 });

      const formData = new FormData();
      formData.append('image', validFile);

      const result = await uploadBeritaInlineImageAction(formData);

      expect(result.success).toBe(true);
      expect(result.url).toBe('https://example.supabase.co/storage/v1/object/public/konten-publik/berita/inline/123-test.png');
      expect(mockAdminSupabase.storage.from).toHaveBeenCalledWith('konten-publik');
      expect(mockUpload).toHaveBeenCalledWith(
        expect.stringMatching(/^berita\/inline\/\d+-test_image\.png$/),
        validFile
      );
    });

    it('returns error when storage upload fails', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { role: 'admin_tu' },
            }),
          }),
        }),
      });

      const mockUpload = vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'Bucket quota exceeded' },
      });

      mockAdminSupabase.storage.from.mockReturnValue({
        upload: mockUpload,
      });

      const validFile = new File(['valid-content'], 'inline.jpg', { type: 'image/jpeg' });
      Object.defineProperty(validFile, 'size', { value: 2048 });

      const formData = new FormData();
      formData.append('image', validFile);

      const result = await uploadBeritaInlineImageAction(formData);

      expect(result.success).toBe(false);
      expect(result.message).toBe('Gagal mengunggah gambar: Bucket quota exceeded');
    });
  });

  describe('deleteBeritaAction', () => {
    it('returns error if unauthenticated', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: null } });

      const result = await deleteBeritaAction(1, 'http://example.com/storage/v1/object/public/konten-publik/berita/sample.jpg');
      expect(result.success).toBe(false);
      expect(result.message).toContain('Sesi telah berakhir');
    });

    it('successfully removes image and deletes database record', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { role: 'super_admin' },
            }),
          }),
        }),
      });

      const mockRemove = vi.fn().mockResolvedValue({ error: null });
      mockAdminSupabase.storage.from.mockReturnValue({
        remove: mockRemove,
      });

      const mockDeleteEq = vi.fn().mockResolvedValue({ error: null });
      mockAdminSupabase.from.mockReturnValue({
        delete: vi.fn().mockReturnValue({
          eq: mockDeleteEq,
        }),
      });

      const result = await deleteBeritaAction(1, 'http://example.com/storage/v1/object/public/konten-publik/berita/sample.jpg');

      expect(result.success).toBe(true);
      expect(result.message).toBe('Berita berhasil dihapus.');
      expect(mockAdminSupabase.storage.from).toHaveBeenCalledWith('konten-publik');
      expect(mockRemove).toHaveBeenCalledWith(['berita/sample.jpg']);
      expect(mockDeleteEq).toHaveBeenCalledWith('id', 1);
      expect(revalidatePath).toHaveBeenCalledWith('/admin/berita');
      expect(revalidatePath).toHaveBeenCalledWith('/admin');
      expect(revalidatePath).toHaveBeenCalledWith('/berita');
      expect(revalidatePath).toHaveBeenCalledWith('/');
      expect(revalidatePath).toHaveBeenCalledWith('/berita/1');
    });
  });

  describe('updateBeritaAction', () => {
    it('returns error if unauthenticated', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: null } });

      const result = await updateBeritaAction(1, {
        judul: 'Test',
        ringkasan: 'Summary',
        isi_lengkap: 'Content',
      });

      expect(result.success).toBe(false);
      expect(result.message).toContain('Sesi telah berakhir');
    });

    it('successfully updates berita in database', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { role: 'admin' },
            }),
          }),
        }),
      });

      const mockUpdateEq = vi.fn().mockResolvedValue({ error: null });
      mockAdminSupabase.from.mockReturnValue({
        update: vi.fn().mockReturnValue({
          eq: mockUpdateEq,
        }),
      });

      const result = await updateBeritaAction(1, {
        judul: 'Updated Title',
        ringkasan: 'Updated Summary',
        isi_lengkap: '<p>Updated Content</p>',
      });

      expect(result.success).toBe(true);
      expect(result.message).toBe('Berita berhasil diperbarui.');
      expect(mockUpdateEq).toHaveBeenCalledWith('id', 1);
      expect(revalidatePath).toHaveBeenCalledWith('/berita');
      expect(revalidatePath).toHaveBeenCalledWith('/');
    });

    it('rejects invalid status value without hitting database', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { role: 'admin' },
            }),
          }),
        }),
      });

      const result = await updateBeritaAction(1, {
        judul: 'Updated Title',
        ringkasan: 'Updated Summary',
        isi_lengkap: '<p>Updated Content</p>',
        status: 'deleted',
      });

      expect(result.success).toBe(false);
      expect(result.message).toBe('Status berita tidak valid.');
      expect(mockAdminSupabase.from).not.toHaveBeenCalled();
    });

    it('rejects non-positive beritaId and strips unexpected fields before updating DB', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { role: 'admin' },
            }),
          }),
        }),
      });

      const invalidIdRes = await updateBeritaAction(0, {
        judul: 'Title',
        ringkasan: 'Summary',
        isi_lengkap: 'Content',
      });
      expect(invalidIdRes.success).toBe(false);
      expect(invalidIdRes.message).toBe('ID berita tidak valid.');
      expect(mockAdminSupabase.from).not.toHaveBeenCalled();

      const mockUpdateEq = vi.fn().mockResolvedValue({ error: null });
      const mockUpdate = vi.fn().mockReturnValue({ eq: mockUpdateEq });
      mockAdminSupabase.from.mockReturnValue({ update: mockUpdate });

      const payloadWithExtra = {
        judul: 'Clean Title',
        ringkasan: 'Clean Summary',
        isi_lengkap: '<p>Clean</p>',
        penulis_id: 'attacker-id',
      } as unknown as Parameters<typeof updateBeritaAction>[1];

      const validRes = await updateBeritaAction(5, payloadWithExtra);
      expect(validRes.success).toBe(true);
      expect(mockUpdate).toHaveBeenCalledWith({
        judul: 'Clean Title',
        ringkasan: 'Clean Summary',
        isi_lengkap: '<p>Clean</p>',
      });
    });

    it('omits kategori from update payload when kategori is undefined so existing DB category is preserved', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { role: 'admin' },
            }),
          }),
        }),
      });

      const mockUpdateEq = vi.fn().mockResolvedValue({ error: null });
      const mockUpdate = vi.fn().mockReturnValue({ eq: mockUpdateEq });
      mockAdminSupabase.from.mockReturnValue({ update: mockUpdate });

      const res = await updateBeritaAction(7, {
        judul: 'Judul Baru',
        ringkasan: 'Ringkasan Baru',
        isi_lengkap: '<p>Isi</p>',
        kategori: undefined,
      });

      expect(res.success).toBe(true);
      const updateArg = mockUpdate.mock.calls[0][0] as Record<string, unknown>;
      expect('kategori' in updateArg).toBe(false);
    });

    it('normalizes whitespace/empty kategori to null, trims valid kategori, and rejects > 60 chars', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { role: 'admin' },
            }),
          }),
        }),
      });

      const mockUpdateEq = vi.fn().mockResolvedValue({ error: null });
      const mockUpdate = vi.fn().mockReturnValue({ eq: mockUpdateEq });
      mockAdminSupabase.from.mockReturnValue({ update: mockUpdate });

      const emptyRes = await updateBeritaAction(8, {
        judul: 'Judul',
        ringkasan: 'Ringkasan',
        isi_lengkap: '<p>Isi</p>',
        kategori: '   ',
      });
      expect(emptyRes.success).toBe(true);
      expect(mockUpdate).toHaveBeenLastCalledWith(
        expect.objectContaining({ kategori: null })
      );

      const blankRes = await updateBeritaAction(8, {
        judul: 'Judul',
        ringkasan: 'Ringkasan',
        isi_lengkap: '<p>Isi</p>',
        kategori: '',
      });
      expect(blankRes.success).toBe(true);
      expect(mockUpdate).toHaveBeenLastCalledWith(
        expect.objectContaining({ kategori: null })
      );

      const trimmedRes = await updateBeritaAction(8, {
        judul: 'Judul',
        ringkasan: 'Ringkasan',
        isi_lengkap: '<p>Isi</p>',
        kategori: '  Pengumuman  ',
      });
      expect(trimmedRes.success).toBe(true);
      expect(mockUpdate).toHaveBeenLastCalledWith(
        expect.objectContaining({ kategori: 'Pengumuman' })
      );

      mockAdminSupabase.from.mockClear();
      const tooLongRes = await updateBeritaAction(8, {
        judul: 'Judul',
        ringkasan: 'Ringkasan',
        isi_lengkap: '<p>Isi</p>',
        kategori: 'k'.repeat(61),
      });
      expect(tooLongRes.success).toBe(false);
      expect(tooLongRes.message).toContain('60 karakter');
      expect(mockAdminSupabase.from).not.toHaveBeenCalled();
    });
  });

  describe('updateBeritaStatusAction', () => {
    it('returns error when unauthenticated', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: null } });

      const result = await updateBeritaStatusAction(1, 'arsip');

      expect(result.success).toBe(false);
      expect(result.message).toBe('Sesi telah berakhir. Silakan login kembali.');
    });

    it('returns error when user role is unauthorized', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { role: 'siswa' },
            }),
          }),
        }),
      });

      const result = await updateBeritaStatusAction(1, 'arsip');

      expect(result.success).toBe(false);
      expect(result.message).toBe('Anda tidak memiliki wewenang untuk tindakan ini.');
    });

    it('rejects invalid status without calling database update', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { role: 'admin' },
            }),
          }),
        }),
      });

      const result = await updateBeritaStatusAction(1, 'deleted' as unknown as 'arsip');

      expect(result.success).toBe(false);
      expect(result.message).toBe('Status berita tidak valid.');
      expect(mockAdminSupabase.from).not.toHaveBeenCalled();
    });

    it('rejects invalid beritaId without calling database update', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { role: 'admin' },
            }),
          }),
        }),
      });

      const result = await updateBeritaStatusAction(-5, 'arsip');

      expect(result.success).toBe(false);
      expect(result.message).toBe('ID berita tidak valid.');
      expect(mockAdminSupabase.from).not.toHaveBeenCalled();
    });

    it('archives berita and revalidates admin and public paths', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { role: 'admin' },
            }),
          }),
        }),
      });

      const mockUpdateEq = vi.fn().mockResolvedValue({ error: null });
      const mockUpdate = vi.fn().mockReturnValue({ eq: mockUpdateEq });
      mockAdminSupabase.from.mockReturnValue({ update: mockUpdate });

      const result = await updateBeritaStatusAction(1, 'arsip');

      expect(result.success).toBe(true);
      expect(result.message).toBe('Berita berhasil diarsipkan.');
      expect(mockUpdate).toHaveBeenCalledWith({ status: 'arsip' });
      expect(mockUpdateEq).toHaveBeenCalledWith('id', 1);
      expect(revalidatePath).toHaveBeenCalledWith('/admin/berita');
      expect(revalidatePath).toHaveBeenCalledWith('/admin');
      expect(revalidatePath).toHaveBeenCalledWith('/berita');
      expect(revalidatePath).toHaveBeenCalledWith('/');
      expect(revalidatePath).toHaveBeenCalledWith('/berita/1');
    });

    it('restores archived berita to terbit', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { role: 'admin_tu' },
            }),
          }),
        }),
      });

      const mockUpdateEq = vi.fn().mockResolvedValue({ error: null });
      const mockUpdate = vi.fn().mockReturnValue({ eq: mockUpdateEq });
      mockAdminSupabase.from.mockReturnValue({ update: mockUpdate });

      const result = await updateBeritaStatusAction(42, 'terbit');

      expect(result.success).toBe(true);
      expect(result.message).toBe('Berita berhasil diterbitkan kembali.');
      expect(mockUpdate).toHaveBeenCalledWith({ status: 'terbit' });
      expect(mockUpdateEq).toHaveBeenCalledWith('id', 42);
      expect(revalidatePath).toHaveBeenCalledWith('/berita/42');
    });
  });

  describe('createBeritaAction', () => {
    it('validates required fields', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { role: 'admin' },
            }),
          }),
        }),
      });

      const formData = new FormData();
      formData.append('judul', '');
      formData.append('ringkasan', 'Ringkasan');
      formData.append('isiLengkap', 'Isi');

      const result = await createBeritaAction(formData);
      expect(result.success).toBe(false);
      expect(result.message).toBe('Judul, ringkasan, dan isi berita wajib diisi.');
    });

    it('successfully creates berita and uploads header image', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { role: 'admin' },
            }),
          }),
        }),
      });

      const mockUpload = vi.fn().mockResolvedValue({ data: { path: 'berita/header.png' }, error: null });
      const mockGetPublicUrl = vi.fn().mockReturnValue({
        data: { publicUrl: 'https://example.supabase.co/storage/v1/object/public/konten-publik/berita/header.png' },
      });

      mockAdminSupabase.storage.from.mockReturnValue({
        upload: mockUpload,
        getPublicUrl: mockGetPublicUrl,
      });

      const mockInsert = vi.fn().mockResolvedValue({ error: null });
      mockAdminSupabase.from.mockImplementation((table: string) => {
        if (table === 'berita') {
          return { insert: mockInsert };
        }
        if (table === 'galeri') {
          return { insert: vi.fn().mockResolvedValue({ error: null }) };
        }
        return {};
      });

      const file = new File(['header'], 'header.png', { type: 'image/png' });
      Object.defineProperty(file, 'size', { value: 1024 });

      const formData = new FormData();
      formData.append('judul', 'Berita Utama');
      formData.append('ringkasan', 'Ringkasan Utama');
      formData.append('isiLengkap', '<p>Isi Berita</p>');
      formData.append('status', 'arsip');
      formData.append('image', file);
      formData.append('tambahkanKeGaleri', 'true');

      const result = await createBeritaAction(formData);

      expect(result.success).toBe(true);
      expect(result.message).toBe('Berita berhasil ditambahkan.');
      expect(mockInsert).toHaveBeenCalledWith(
        expect.objectContaining({
          judul: 'Berita Utama',
          ringkasan: 'Ringkasan Utama',
          isi_lengkap: '<p>Isi Berita</p>',
          status: 'arsip',
          image_url: 'https://example.supabase.co/storage/v1/object/public/konten-publik/berita/header.png',
          penulis_id: 'user-1',
        })
      );
    });

    it('rejects invalid status on createBeritaAction', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { role: 'admin' },
            }),
          }),
        }),
      });

      const file = new File(['header'], 'header.png', { type: 'image/png' });
      Object.defineProperty(file, 'size', { value: 1024 });

      const formData = new FormData();
      formData.append('judul', 'Berita Utama');
      formData.append('ringkasan', 'Ringkasan Utama');
      formData.append('isiLengkap', '<p>Isi Berita</p>');
      formData.append('status', 'invalid_status');
      formData.append('image', file);

      const result = await createBeritaAction(formData);

      expect(result.success).toBe(false);
      expect(result.message).toBe('Status berita tidak valid.');
      expect(mockAdminSupabase.from).not.toHaveBeenCalled();
    });

    it('stores trimmed kategori when provided, stores null when absent/whitespace, and rejects > 60 chars before upload or DB insert', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
      mockSupabase.from.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { role: 'admin' },
            }),
          }),
        }),
      });

      const mockUpload = vi.fn().mockResolvedValue({ data: { path: 'berita/header.png' }, error: null });
      const mockGetPublicUrl = vi.fn().mockReturnValue({
        data: { publicUrl: 'https://example.supabase.co/storage/v1/object/public/konten-publik/berita/header.png' },
      });
      mockAdminSupabase.storage.from.mockReturnValue({
        upload: mockUpload,
        getPublicUrl: mockGetPublicUrl,
      });

      const mockInsert = vi.fn().mockResolvedValue({ error: null });
      mockAdminSupabase.from.mockReturnValue({ insert: mockInsert });

      const makeFile = () => {
        const file = new File(['header'], 'header.png', { type: 'image/png' });
        Object.defineProperty(file, 'size', { value: 1024 });
        return file;
      };

      // 1. Trimmed kategori
      const formWithKategori = new FormData();
      formWithKategori.append('judul', 'Berita Kategori');
      formWithKategori.append('ringkasan', 'Ringkasan');
      formWithKategori.append('isiLengkap', '<p>Isi</p>');
      formWithKategori.append('status', 'terbit');
      formWithKategori.append('kategori', '  Prestasi  ');
      formWithKategori.append('image', makeFile());

      const res1 = await createBeritaAction(formWithKategori);
      expect(res1.success).toBe(true);
      expect(mockInsert).toHaveBeenLastCalledWith(
        expect.objectContaining({ kategori: 'Prestasi' })
      );

      // 2. Whitespace/absent -> null
      const formWhitespace = new FormData();
      formWhitespace.append('judul', 'Berita Tanpa Kategori');
      formWhitespace.append('ringkasan', 'Ringkasan');
      formWhitespace.append('isiLengkap', '<p>Isi</p>');
      formWhitespace.append('status', 'terbit');
      formWhitespace.append('kategori', '   ');
      formWhitespace.append('image', makeFile());

      const res2 = await createBeritaAction(formWhitespace);
      expect(res2.success).toBe(true);
      expect(mockInsert).toHaveBeenLastCalledWith(
        expect.objectContaining({ kategori: null })
      );

      const formAbsent = new FormData();
      formAbsent.append('judul', 'Berita Tanpa Field');
      formAbsent.append('ringkasan', 'Ringkasan');
      formAbsent.append('isiLengkap', '<p>Isi</p>');
      formAbsent.append('status', 'terbit');
      formAbsent.append('image', makeFile());

      const res3 = await createBeritaAction(formAbsent);
      expect(res3.success).toBe(true);
      expect(mockInsert).toHaveBeenLastCalledWith(
        expect.objectContaining({ kategori: null })
      );

      // 3. > 60 chars rejected before storage upload or DB insert
      mockUpload.mockClear();
      mockInsert.mockClear();
      mockAdminSupabase.storage.from.mockClear();
      mockAdminSupabase.from.mockClear();

      const formTooLong = new FormData();
      formTooLong.append('judul', 'Berita Panjang');
      formTooLong.append('ringkasan', 'Ringkasan');
      formTooLong.append('isiLengkap', '<p>Isi</p>');
      formTooLong.append('status', 'terbit');
      formTooLong.append('kategori', 'k'.repeat(61));
      formTooLong.append('image', makeFile());

      const res4 = await createBeritaAction(formTooLong);
      expect(res4.success).toBe(false);
      expect(res4.message).toContain('60 karakter');
      expect(mockAdminSupabase.storage.from).not.toHaveBeenCalled();
      expect(mockAdminSupabase.from).not.toHaveBeenCalled();
    });
  });
});
