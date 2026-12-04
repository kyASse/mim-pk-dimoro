import { describe, it, expect } from 'vitest';
import {
  isRombelActive,
  formatTingkatLabel,
  formatTingkatShortLabel,
  sortRombels,
  countSiswaInRombel,
  resolveActiveRombelId,
  hasMultipleTahunAjaran,
  formatRombelOptionLabel,
  getAvailableTahunAjaran,
  getDefaultTahunAjaran,
  type RombelOption,
} from '../rombel';

describe('rombel pure utilities', () => {
  it('formats tingkat labels and treats undefined is_active as true', () => {
    expect(isRombelActive({})).toBe(true);
    expect(isRombelActive({ is_active: null })).toBe(true);
    expect(isRombelActive({ is_active: false })).toBe(false);
    expect(formatTingkatLabel(0)).toBe('Khusus / Lintas Tingkat');
    expect(formatTingkatLabel(3)).toBe('Tingkat 3 Madrasah Ibtidaiyah');
    expect(formatTingkatShortLabel(0)).toBe('Khusus');
    expect(formatTingkatShortLabel(3)).toBe('Kelas 3');
  });

  it('sorts tingkat 1..6 first, tingkat 0 last, then urutan ASC, then nama ASC', () => {
    const unsorted = [
      { id: '1', nama: 'Program Tahfidz', tingkat: 0, urutan: 1 },
      { id: '2', nama: 'Kelas 2B', tingkat: 2, urutan: 2 },
      { id: '3', nama: 'Kelas 2A', tingkat: 2, urutan: 1 },
      { id: '4', nama: 'Kelas 1A', tingkat: 1, urutan: 0 },
    ];
    expect(sortRombels(unsorted).map((r) => r.id)).toEqual(['4', '3', '2', '1']);
  });

  it('counts linked and legacy unlinked students without cross-year double-counting', () => {
    const r2026: RombelOption = { id: 'r-2026', nama: 'Kelas 1A', tahun_ajaran: '2026/2027', is_active: false, tingkat: 1 };
    const r2027: RombelOption = { id: 'r-2027', nama: 'Kelas 1A', tahun_ajaran: '2027/2028', is_active: true, tingkat: 1 };
    const allRombels = [r2026, r2027];

    const siswaList = [
      { rombel_id: 'r-2026', kelompok: 'Kelas 1A' }, // linked to archived 2026/2027
      { rombel_id: 'r-2027', kelompok: 'Kelas 1A' }, // linked to active 2027/2028
      { rombel_id: null, kelompok: ' kelas 1a ' },   // legacy unlinked -> should count ONLY on active r-2027
    ];

    expect(countSiswaInRombel(r2026, siswaList, allRombels)).toBe(1);
    expect(countSiswaInRombel(r2027, siswaList, allRombels)).toBe(2);
    expect(resolveActiveRombelId({ rombel_id: 'r-2026', kelompok: 'Kelas 1A' }, allRombels)).toBe('r-2026');
    expect(resolveActiveRombelId({ rombel_id: null, kelompok: 'Kelas 1A' }, allRombels)).toBe('r-2027');
    expect(resolveActiveRombelId({ rombel_id: null, kelompok: 'Tidak Ada' }, allRombels)).toBe('NONE');
  });

  it('formats option labels for single-year vs multi-year and archived rombels', () => {
    const rActive: RombelOption = { id: '1', nama: 'Kelas 1A', tahun_ajaran: '2026/2027', is_active: true };
    const rArchive: RombelOption = { id: '2', nama: 'Kelas 1A', tahun_ajaran: '2025/2026', is_active: false };

    expect(hasMultipleTahunAjaran([rActive])).toBe(false);
    expect(hasMultipleTahunAjaran([rActive, rArchive])).toBe(true);
    expect(formatRombelOptionLabel(rActive, false)).toBe('Kelas 1A');
    expect(formatRombelOptionLabel(rActive, true)).toBe('Kelas 1A (2026/2027)');
    expect(formatRombelOptionLabel(rArchive, true)).toBe('Kelas 1A (2025/2026) • Arsip');
  });

  it('extracts sorted tahun ajaran list and picks default from active rombel', () => {
    const list = [
      { tahun_ajaran: '2025/2026', is_active: false },
      { tahun_ajaran: '2027/2028', is_active: true },
      { tahun_ajaran: '2026/2027', is_active: true },
    ];
    expect(getAvailableTahunAjaran(list)).toEqual(['2027/2028', '2026/2027', '2025/2026']);
    expect(getDefaultTahunAjaran(list)).toBe('2027/2028');
  });
});
