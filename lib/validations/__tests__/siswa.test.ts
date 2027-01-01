import { describe, it, expect } from 'vitest';
import {
  STATUS_SISWA_VALUES,
  SISWA_IMPORT_ALLOWED_ROLES,
  siswaFormSchema,
  parseSiswaFormData,
} from '../siswa';

describe('siswa validation schema & parseSiswaFormData', () => {
  it('exposes expected constants and allowed RBAC roles', () => {
    expect(STATUS_SISWA_VALUES).toEqual(['aktif', 'lulus', 'mutasi', 'nonaktif']);
    expect(SISWA_IMPORT_ALLOWED_ROLES).toEqual(['super_admin', 'admin', 'admin_tu']);
  });

  it('accepts minimal payload with default status_siswa aktif and null optional columns', () => {
    const result = siswaFormSchema.safeParse({ nama_lengkap: '  Aisyah  ' });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({
        nama_lengkap: 'Aisyah',
        tanggal_lahir: null,
        rombel_id: null,
        nisn: null,
        nik: null,
        nis_lokal: null,
        jenis_kelamin: null,
        tempat_lahir: null,
        nama_ayah: null,
        nama_ibu: null,
        nomor_telepon_ortu: null,
        alamat: null,
        status_siswa: 'aktif',
        tahun_masuk: null,
      });
    }
  });

  it('normalizes empty strings, whitespace, and rombel_id NONE to null', () => {
    const result = siswaFormSchema.safeParse({
      nama_lengkap: 'Muhammad Zidan',
      tanggal_lahir: '   ',
      rombel_id: 'NONE',
      nisn: '',
      nik: '   ',
      nis_lokal: '',
      jenis_kelamin: '',
      tempat_lahir: '   ',
      nama_ayah: '',
      nama_ibu: '  ',
      nomor_telepon_ortu: '',
      alamat: '   ',
      tahun_masuk: '   ',
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.tanggal_lahir).toBeNull();
      expect(result.data.rombel_id).toBeNull();
      expect(result.data.nisn).toBeNull();
      expect(result.data.nik).toBeNull();
      expect(result.data.nis_lokal).toBeNull();
      expect(result.data.jenis_kelamin).toBeNull();
      expect(result.data.tempat_lahir).toBeNull();
      expect(result.data.nama_ayah).toBeNull();
      expect(result.data.nama_ibu).toBeNull();
      expect(result.data.nomor_telepon_ortu).toBeNull();
      expect(result.data.alamat).toBeNull();
      expect(result.data.tahun_masuk).toBeNull();
    }
  });

  it('validates nama_lengkap required and max 160 chars', () => {
    expect(siswaFormSchema.safeParse({ nama_lengkap: '' }).success).toBe(false);
    expect(siswaFormSchema.safeParse({ nama_lengkap: '   ' }).success).toBe(false);
    expect(siswaFormSchema.safeParse({ nama_lengkap: 'A'.repeat(160) }).success).toBe(true);
    expect(siswaFormSchema.safeParse({ nama_lengkap: 'A'.repeat(161) }).success).toBe(false);
  });

  it('validates nisn (exact 10 digits) and nik (exact 16 digits) without blind zero-padding', () => {
    const valid = siswaFormSchema.safeParse({
      nama_lengkap: 'Aisyah',
      nisn: ' 0123456789 ',
      nik: '3315012345670001',
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.nisn).toBe('0123456789');
      expect(valid.data.nik).toBe('3315012345670001');
    }

    expect(siswaFormSchema.safeParse({ nama_lengkap: 'Aisyah', nisn: '123456789' }).success).toBe(false);
    expect(siswaFormSchema.safeParse({ nama_lengkap: 'Aisyah', nisn: '12345678901' }).success).toBe(false);
    expect(siswaFormSchema.safeParse({ nama_lengkap: 'Aisyah', nisn: '012345678A' }).success).toBe(false);

    expect(siswaFormSchema.safeParse({ nama_lengkap: 'Aisyah', nik: '331501234567000' }).success).toBe(false);
    expect(siswaFormSchema.safeParse({ nama_lengkap: 'Aisyah', nik: '33150123456700012' }).success).toBe(false);
    expect(siswaFormSchema.safeParse({ nama_lengkap: 'Aisyah', nik: '331501234567000X' }).success).toBe(false);
  });

  it('validates nis_lokal alphanumeric/dot/dash/slash up to 40 chars', () => {
    const valid = siswaFormSchema.safeParse({
      nama_lengkap: 'Aisyah',
      nis_lokal: 'MIM/2026.01-A',
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.nis_lokal).toBe('MIM/2026.01-A');
    }

    expect(
      siswaFormSchema.safeParse({ nama_lengkap: 'Aisyah', nis_lokal: 'A'.repeat(40) }).success
    ).toBe(true);
    expect(
      siswaFormSchema.safeParse({ nama_lengkap: 'Aisyah', nis_lokal: 'A'.repeat(41) }).success
    ).toBe(false);
    expect(
      siswaFormSchema.safeParse({ nama_lengkap: 'Aisyah', nis_lokal: 'NIS 001' }).success
    ).toBe(false);
    expect(
      siswaFormSchema.safeParse({ nama_lengkap: 'Aisyah', nis_lokal: 'NIS@001' }).success
    ).toBe(false);
  });

  it('validates jenis_kelamin, status_siswa, tanggal_lahir, and tahun_masuk bounds', () => {
    expect(siswaFormSchema.safeParse({ nama_lengkap: 'Aisyah', jenis_kelamin: 'L' }).success).toBe(true);
    expect(siswaFormSchema.safeParse({ nama_lengkap: 'Aisyah', jenis_kelamin: 'P' }).success).toBe(true);
    expect(siswaFormSchema.safeParse({ nama_lengkap: 'Aisyah', jenis_kelamin: null }).success).toBe(true);
    expect(siswaFormSchema.safeParse({ nama_lengkap: 'Aisyah', jenis_kelamin: 'X' }).success).toBe(false);

    for (const status of STATUS_SISWA_VALUES) {
      expect(siswaFormSchema.safeParse({ nama_lengkap: 'Aisyah', status_siswa: status }).success).toBe(true);
    }
    expect(siswaFormSchema.safeParse({ nama_lengkap: 'Aisyah', status_siswa: 'keluar' }).success).toBe(false);

    expect(siswaFormSchema.safeParse({ nama_lengkap: 'Aisyah', tanggal_lahir: '2017-08-17' }).success).toBe(true);
    expect(siswaFormSchema.safeParse({ nama_lengkap: 'Aisyah', tanggal_lahir: '2017-02-30' }).success).toBe(false);
    expect(siswaFormSchema.safeParse({ nama_lengkap: 'Aisyah', tanggal_lahir: '17-08-2017' }).success).toBe(false);

    expect(siswaFormSchema.safeParse({ nama_lengkap: 'Aisyah', tahun_masuk: 1990 }).success).toBe(true);
    expect(siswaFormSchema.safeParse({ nama_lengkap: 'Aisyah', tahun_masuk: '2026' }).success).toBe(true);
    expect(siswaFormSchema.safeParse({ nama_lengkap: 'Aisyah', tahun_masuk: 2100 }).success).toBe(true);
    expect(siswaFormSchema.safeParse({ nama_lengkap: 'Aisyah', tahun_masuk: 1989 }).success).toBe(false);
    expect(siswaFormSchema.safeParse({ nama_lengkap: 'Aisyah', tahun_masuk: 2101 }).success).toBe(false);
    expect(siswaFormSchema.safeParse({ nama_lengkap: 'Aisyah', tahun_masuk: 2026.5 }).success).toBe(false);
    expect(siswaFormSchema.safeParse({ nama_lengkap: 'Aisyah', tahun_masuk: 'abc' }).success).toBe(false);
  });

  it('extracts all expected keys via parseSiswaFormData and validates cleanly', () => {
    const fd = new FormData();
    fd.append('nama_lengkap', 'Fatimah Az-Zahra');
    fd.append('tanggal_lahir', '2018-03-21');
    fd.append('rombel_id', 'rombel-1a');
    fd.append('nisn', '0181234567');
    fd.append('nik', '3315022103180002');
    fd.append('nis_lokal', '2025/001');
    fd.append('jenis_kelamin', 'P');
    fd.append('tempat_lahir', 'Grobogan');
    fd.append('nama_ayah', 'Ahmad');
    fd.append('nama_ibu', 'Siti');
    fd.append('nomor_telepon_ortu', '081234567890');
    fd.append('alamat', 'Dimoro RT 01 RW 02');
    fd.append('status_siswa', 'aktif');
    fd.append('tahun_masuk', '2025');

    const extracted = parseSiswaFormData(fd);
    expect(Object.keys(extracted)).toEqual([
      'nama_lengkap',
      'tanggal_lahir',
      'rombel_id',
      'nisn',
      'nik',
      'nis_lokal',
      'jenis_kelamin',
      'tempat_lahir',
      'nama_ayah',
      'nama_ibu',
      'nomor_telepon_ortu',
      'alamat',
      'status_siswa',
      'tahun_masuk',
    ]);

    const parsed = siswaFormSchema.safeParse(extracted);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data).toEqual({
        nama_lengkap: 'Fatimah Az-Zahra',
        tanggal_lahir: '2018-03-21',
        rombel_id: 'rombel-1a',
        nisn: '0181234567',
        nik: '3315022103180002',
        nis_lokal: '2025/001',
        jenis_kelamin: 'P',
        tempat_lahir: 'Grobogan',
        nama_ayah: 'Ahmad',
        nama_ibu: 'Siti',
        nomor_telepon_ortu: '081234567890',
        alamat: 'Dimoro RT 01 RW 02',
        status_siswa: 'aktif',
        tahun_masuk: 2025,
      });
    }

    const minimalFd = new FormData();
    minimalFd.append('nama_lengkap', 'Umar');
    const minimalParsed = siswaFormSchema.safeParse(parseSiswaFormData(minimalFd));
    expect(minimalParsed.success).toBe(true);
    if (minimalParsed.success) {
      expect(minimalParsed.data.status_siswa).toBe('aktif');
      expect(minimalParsed.data.nisn).toBeNull();
    }
  });
});
