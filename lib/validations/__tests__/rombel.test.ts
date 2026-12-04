import { describe, it, expect } from 'vitest';
import {
  rombelFormSchema,
  createRombelSchema,
  updateRombelSchema,
  toggleArchiveRombelSchema,
  deleteRombelSchema,
  assignSiswaRombelSchema,
  parseRombelFormData,
} from '../rombel';

describe('rombelFormSchema & parseRombelFormData', () => {
  it('accepts valid regular (1..6) and special (0) tingkat payloads and trims strings', () => {
    const regular = rombelFormSchema.safeParse({
      nama: '  Kelas 1 Abu Bakar  ',
      tingkat: '1',
      tahun_ajaran: '2026/2027',
      wali_kelas_nama: '  Ustz. Siti  ',
      kapasitas: '28',
      urutan: '2',
    });
    expect(regular.success).toBe(true);
    if (regular.success) {
      expect(regular.data).toEqual({
        nama: 'Kelas 1 Abu Bakar',
        tingkat: 1,
        tahun_ajaran: '2026/2027',
        wali_kelas_nama: 'Ustz. Siti',
        kapasitas: 28,
        urutan: 2,
      });
    }

    const special = rombelFormSchema.safeParse({
      nama: 'Program Tahfidz',
      tingkat: 0,
      tahun_ajaran: '2026/2027',
      wali_kelas_nama: '   ',
      kapasitas: 40,
      urutan: 0,
    });
    expect(special.success).toBe(true);
    if (special.success) {
      expect(special.data.tingkat).toBe(0);
      expect(special.data.wali_kelas_nama).toBeNull();
    }
  });

  it('rejects invalid tingkat (-1, 7), non-consecutive tahun_ajaran (2026/2028, 2027/2026), and out-of-bounds kapasitas', () => {
    expect(rombelFormSchema.safeParse({ nama: 'X1', tingkat: -1, tahun_ajaran: '2026/2027', kapasitas: 28, urutan: 0 }).success).toBe(false);
    expect(rombelFormSchema.safeParse({ nama: 'X1', tingkat: 7, tahun_ajaran: '2026/2027', kapasitas: 28, urutan: 0 }).success).toBe(false);
    expect(rombelFormSchema.safeParse({ nama: 'Kelas 1A', tingkat: 1, tahun_ajaran: '2026/2028', kapasitas: 28, urutan: 0 }).success).toBe(false);
    expect(rombelFormSchema.safeParse({ nama: 'Kelas 1A', tingkat: 1, tahun_ajaran: '2027/2026', kapasitas: 28, urutan: 0 }).success).toBe(false);
    expect(rombelFormSchema.safeParse({ nama: 'Kelas 1A', tingkat: 1, tahun_ajaran: '2026/2027', kapasitas: 0, urutan: 0 }).success).toBe(false);
    expect(rombelFormSchema.safeParse({ nama: 'Kelas 1A', tingkat: 1, tahun_ajaran: '2026/2027', kapasitas: 101, urutan: 0 }).success).toBe(false);
  });

  it('validates update, toggleArchive, delete schemas and FormData extraction', () => {
    const fd = new FormData();
    fd.append('nama', 'Kelas 2C');
    fd.append('tingkat', '2');
    fd.append('tahun_ajaran', '2026/2027');
    fd.append('kapasitas', '30');
    fd.append('urutan', '3');

    const parsed = parseRombelFormData(fd);
    expect(rombelFormSchema.safeParse(parsed).success).toBe(true);
    expect(createRombelSchema.safeParse(parsed).success).toBe(true);
    expect(updateRombelSchema.safeParse({ rombelId: 'r-1', ...parsed }).success).toBe(true);
    expect(updateRombelSchema.safeParse({ rombelId: '  ', ...parsed }).success).toBe(false);
    expect(toggleArchiveRombelSchema.safeParse({ rombelId: 'r-1', isActive: false }).success).toBe(true);
    expect(deleteRombelSchema.safeParse({ rombelId: '' }).success).toBe(false);
  });

  it('defaults missing or empty kapasitas to 28 and urutan to 0 in parseRombelFormData', () => {
    const fd = new FormData();
    fd.append('nama', 'Kelas 3A');
    fd.append('tingkat', '3');
    fd.append('tahun_ajaran', '2026/2027');
    fd.append('kapasitas', '');
    fd.append('urutan', '   ');

    const parsed = parseRombelFormData(fd);
    const result = rombelFormSchema.safeParse(parsed);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.kapasitas).toBe(28);
      expect(result.data.urutan).toBe(0);
      expect(result.data.wali_kelas_nama).toBeNull();
    }
  });

  it('validates assignSiswaRombelSchema for valid, nullable, and blank inputs', () => {
    const valid = assignSiswaRombelSchema.safeParse({
      siswaId: '  siswa-1  ',
      rombelId: '  rombel-1  ',
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data).toEqual({ siswaId: 'siswa-1', rombelId: 'rombel-1' });
    }

    const unassign = assignSiswaRombelSchema.safeParse({
      siswaId: 'siswa-1',
      rombelId: null,
    });
    expect(unassign.success).toBe(true);
    if (unassign.success) {
      expect(unassign.data).toEqual({ siswaId: 'siswa-1', rombelId: null });
    }

    const blankSiswa = assignSiswaRombelSchema.safeParse({
      siswaId: '   ',
      rombelId: 'rombel-1',
    });
    expect(blankSiswa.success).toBe(false);
    if (!blankSiswa.success) {
      expect(blankSiswa.error.issues[0]?.message).toBe('ID siswa tidak valid.');
    }

    expect(assignSiswaRombelSchema.safeParse({ siswaId: '', rombelId: null }).success).toBe(false);
    expect(assignSiswaRombelSchema.safeParse({ siswaId: 'siswa-1', rombelId: '   ' }).success).toBe(false);
  });
});
