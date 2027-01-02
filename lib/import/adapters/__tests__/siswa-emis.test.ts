import { describe, it, expect } from 'vitest';
import {
  SISWA_EMIS_IMPORT_CONFIG,
  applyInFileDeduplication,
  inferTingkatFromRombelName,
  matchRombelByName,
  normalizeAndValidateSiswaRow,
  normalizeRombelMatchKey,
  type ActiveRombelMatchCandidate,
  type SiswaEmisFieldKey,
  type SiswaEmisNormalizedRow,
} from '../siswa-emis';
import type { DryRunRowResult } from '@/lib/import/types';

function makeDryRunRow(
  rowNumber: number,
  overrides: Partial<SiswaEmisNormalizedRow> = {},
  status: DryRunRowResult<SiswaEmisNormalizedRow>['status'] = 'valid',
  errors: string[] = [],
  warnings: string[] = []
): DryRunRowResult<SiswaEmisNormalizedRow> {
  return {
    rowNumber,
    status,
    data: {
      nama_lengkap: `Siswa ${rowNumber}`,
      nisn: null,
      nik: null,
      nis_lokal: null,
      jenis_kelamin: null,
      tempat_lahir: null,
      tanggal_lahir: null,
      rombel_raw: null,
      rombel_id: null,
      rombel_nama: null,
      nama_ayah: null,
      nama_ibu: null,
      nomor_telepon_ortu: null,
      alamat: null,
      status_siswa: 'aktif',
      tahun_masuk: null,
      ...overrides,
    },
    errors,
    warnings,
    rawSnapshot: {},
  };
}

describe('lib/import/adapters/siswa-emis', () => {
  describe('SISWA_EMIS_IMPORT_CONFIG', () => {
    it('defines module metadata, limits, and Excel Text format guide notes', () => {
      expect(SISWA_EMIS_IMPORT_CONFIG.moduleId).toBe('siswa-emis');
      expect(SISWA_EMIS_IMPORT_CONFIG.templateFilename).toBe(
        'template-import-siswa-emis.xlsx'
      );
      expect(SISWA_EMIS_IMPORT_CONFIG.sheetName).toBe('Template Data');
      expect(SISWA_EMIS_IMPORT_CONFIG.maxRows).toBe(2000);
      expect(SISWA_EMIS_IMPORT_CONFIG.chunkSize).toBe(50);

      const joinedNotes = SISWA_EMIS_IMPORT_CONFIG.guideNotes.join(' ').toLowerCase();
      expect(joinedNotes).toContain('nisn');
      expect(joinedNotes).toContain('nik');
      expect(joinedNotes).toContain('nis lokal');
      expect(joinedNotes).toContain('no. hp');
      expect(joinedNotes).toContain('text');
    });

    it('contains exactly 14 fields (only nama_lengkap required) with exact EMIS aliases', () => {
      expect(SISWA_EMIS_IMPORT_CONFIG.fields).toHaveLength(14);

      const requiredFields = SISWA_EMIS_IMPORT_CONFIG.fields.filter((f) => f.required);
      expect(requiredFields.map((f) => f.key)).toEqual(['nama_lengkap']);

      const expectedAliases: Record<SiswaEmisFieldKey, string[]> = {
        nama_lengkap: [
          'nama lengkap',
          'nama siswa',
          'nama peserta didik',
          'nama',
          'full name',
          'student name',
        ],
        nisn: ['nisn', 'no nisn', 'nomor nisn'],
        nik: [
          'nik',
          'nik siswa',
          'no nik',
          'nomor nik',
          'nomor induk kependudukan',
          'no ktp',
          'no kk/nik',
        ],
        nis_lokal: [
          'nis lokal',
          'nis',
          'no induk',
          'nomor induk',
          'no induk lokal',
          'no induk siswa',
        ],
        jenis_kelamin: ['jenis kelamin', 'jk', 'l/p', 'kelamin', 'gender', 'sex'],
        tempat_lahir: ['tempat lahir', 'tmp lahir', 'kota lahir', 'tpt lahir'],
        tanggal_lahir: ['tanggal lahir', 'tgl lahir', 'dob', 'date of birth', 'lahir'],
        rombel: [
          'rombel',
          'nama rombel',
          'kelas',
          'nama kelas',
          'tingkat/rombel',
          'kelompok',
          'kelompok belajar',
        ],
        nama_ayah: ['nama ayah', 'nama ayah kandung', 'ayah', 'ayah kandung'],
        nama_ibu: ['nama ibu', 'nama ibu kandung', 'ibu', 'ibu kandung'],
        nomor_telepon_ortu: [
          'no hp',
          'no hp ortu',
          'nomor hp',
          'no telepon',
          'nomor telepon',
          'telepon',
          'no wa',
          'whatsapp',
          'hp orang tua',
          'no telp',
        ],
        alamat: [
          'alamat',
          'alamat lengkap',
          'alamat siswa',
          'alamat rumah',
          'domisili',
          'alamat tempat tinggal',
        ],
        status_siswa: [
          'status',
          'status siswa',
          'status aktif',
          'keadaan siswa',
          'keterangan status',
        ],
        tahun_masuk: ['tahun masuk', 'thn masuk', 'angkatan', 'tahun ajaran masuk'],
      };

      for (const [key, aliases] of Object.entries(expectedAliases)) {
        const field = SISWA_EMIS_IMPORT_CONFIG.fields.find((f) => f.key === key);
        expect(field).toBeDefined();
        expect(field?.aliases).toEqual(aliases);
        expect(field?.exampleValues).toHaveLength(2);
      }
    });
  });

  describe('normalizeRombelMatchKey', () => {
    it('strips kelas/kls prefixes, spaces, dashes, underscores, and dots', () => {
      expect(normalizeRombelMatchKey('Kelas 1A')).toBe('1a');
      expect(normalizeRombelMatchKey('1A')).toBe('1a');
      expect(normalizeRombelMatchKey('1-A')).toBe('1a');
      expect(normalizeRombelMatchKey('kls 1 a')).toBe('1a');
      expect(normalizeRombelMatchKey('  Kls. 2_B  ')).toBe('2b');
      expect(normalizeRombelMatchKey('Kelas Tahfidz')).toBe('tahfidz');
    });
  });

  describe('inferTingkatFromRombelName', () => {
    it('extracts leading MI grade 1..6 after stripping kelas/kls prefix and returns 0 otherwise', () => {
      expect(inferTingkatFromRombelName('Kelas 3C')).toBe(3);
      expect(inferTingkatFromRombelName('6-B')).toBe(6);
      expect(inferTingkatFromRombelName('kls 1A')).toBe(1);
      expect(inferTingkatFromRombelName('Tahfidz')).toBe(0);
      expect(inferTingkatFromRombelName('Kelas 7A')).toBe(0);
      expect(inferTingkatFromRombelName('Kelas 12B')).toBe(0);
      expect(inferTingkatFromRombelName('')).toBe(0);
    });
  });

  describe('matchRombelByName', () => {
    const activeRombels: ActiveRombelMatchCandidate[] = [
      { id: 'r-1a', nama: 'Kelas 1A', tingkat: 1, tahun_ajaran: '2026/2027' },
      { id: 'r-3b', nama: '3-B', tingkat: 3, tahun_ajaran: '2026/2027' },
    ];

    it('matches active rombels regardless of prefix, spacing, or punctuation', () => {
      expect(matchRombelByName('1A', activeRombels)?.id).toBe('r-1a');
      expect(matchRombelByName('kls 1 a', activeRombels)?.id).toBe('r-1a');
      expect(matchRombelByName('Kelas 3B', activeRombels)?.id).toBe('r-3b');
      expect(matchRombelByName('Kelas 4A', activeRombels)).toBeNull();
      expect(matchRombelByName(null, activeRombels)).toBeNull();
      expect(matchRombelByName('-', activeRombels)).toBeNull();
    });
  });

  describe('normalizeAndValidateSiswaRow', () => {
    it('normalizes valid EMIS fields and Indonesian placeholders', () => {
      const result = normalizeAndValidateSiswaRow(
        {
          nama_lengkap: '  Ahmad   Zaidan  ',
          nisn: "'0012345678",
          nik: '3312 3456 7890 1234',
          nis_lokal: '2026-A01',
          jenis_kelamin: 'Laki-laki',
          tempat_lahir: 'Boyolali',
          tanggal_lahir: '12 Januari 2018',
          rombel: 'Kelas 1A',
          nama_ayah: '-',
          nama_ibu: '--',
          nomor_telepon_ortu: '0812-3456-7890',
          alamat: '---',
          status_siswa: 'Mutasi Keluar',
          tahun_masuk: '2025',
        },
        2
      );

      expect(result.errors).toEqual([]);
      expect(result.data).toEqual({
        nama_lengkap: 'Ahmad Zaidan',
        nisn: '0012345678',
        nik: '3312345678901234',
        nis_lokal: '2026-A01',
        jenis_kelamin: 'L',
        tempat_lahir: 'Boyolali',
        tanggal_lahir: '2018-01-12',
        rombel_raw: 'Kelas 1A',
        rombel_id: null,
        rombel_nama: null,
        nama_ayah: null,
        nama_ibu: null,
        nomor_telepon_ortu: '081234567890',
        alamat: null,
        status_siswa: 'mutasi',
        tahun_masuk: 2025,
      });
      expect(result.rawSnapshot.nama_lengkap).toBe('Ahmad   Zaidan');
      expect(result.rawSnapshot.nisn).toBe("'0012345678");
    });

    it('rejects missing nama_lengkap, invalid NISN/NIK lengths, and scientific notation', () => {
      const missingName = normalizeAndValidateSiswaRow({ nama_lengkap: ' - ' }, 2);
      expect(missingName.errors.length).toBeGreaterThan(0);

      const shortNisn = normalizeAndValidateSiswaRow(
        { nama_lengkap: 'Budi', nisn: '123456789' },
        3
      );
      expect(shortNisn.errors.some((e) => e.toLowerCase().includes('nisn'))).toBe(true);

      const sciNisn = normalizeAndValidateSiswaRow(
        { nama_lengkap: 'Budi', nisn: '1.23E+9' },
        4
      );
      expect(sciNisn.errors.some((e) => e.toLowerCase().includes('notasi ilmiah'))).toBe(
        true
      );

      const shortNik = normalizeAndValidateSiswaRow(
        { nama_lengkap: 'Budi', nik: '331234567890123' },
        5
      );
      expect(shortNik.errors.some((e) => e.toLowerCase().includes('nik'))).toBe(true);
    });

    it('validates status_siswa synonyms and rejects unknown status or out-of-range tahun_masuk', () => {
      const alumni = normalizeAndValidateSiswaRow(
        { nama_lengkap: 'Siti', status_siswa: 'Alumni' },
        2
      );
      expect(alumni.errors).toEqual([]);
      expect(alumni.data.status_siswa).toBe('lulus');

      const unknownStatus = normalizeAndValidateSiswaRow(
        { nama_lengkap: 'Siti', status_siswa: 'Cuti Misterius' },
        3
      );
      expect(unknownStatus.errors.length).toBeGreaterThan(0);

      const yearTooLow = normalizeAndValidateSiswaRow(
        { nama_lengkap: 'Siti', tahun_masuk: 1989 },
        4
      );
      expect(yearTooLow.errors.length).toBeGreaterThan(0);

      const yearTooHigh = normalizeAndValidateSiswaRow(
        { nama_lengkap: 'Siti', tahun_masuk: '2101' },
        5
      );
      expect(yearTooHigh.errors.length).toBeGreaterThan(0);

      const yearInvalidText = normalizeAndValidateSiswaRow(
        { nama_lengkap: 'Siti', tahun_masuk: 'abc' },
        6
      );
      expect(yearInvalidText.errors.length).toBeGreaterThan(0);
    });
  });

  describe('applyInFileDeduplication', () => {
    it('marks duplicate NISN rows as error', () => {
      const rows = [
        makeDryRunRow(2, { nama_lengkap: 'Ahmad', nisn: '0012345678' }),
        makeDryRunRow(5, { nama_lengkap: 'Budi', nisn: '0012345678' }),
      ];

      const result = applyInFileDeduplication(rows);
      expect(result[0].status).toBe('valid');
      expect(result[1].status).toBe('error');
      expect(result[1].errors[0]).toContain('Duplikat NISN dengan baris #2 di dalam file');
    });

    it('marks duplicate NIK with same normalized name as error', () => {
      const rows = [
        makeDryRunRow(3, {
          nama_lengkap: '  Ahmad Fauzi ',
          nik: '3312345678901234',
        }),
        makeDryRunRow(7, {
          nama_lengkap: 'ahmad fauzi',
          nik: '3312345678901234',
        }),
      ];

      const result = applyInFileDeduplication(rows);
      expect(result[0].status).toBe('valid');
      expect(result[1].status).toBe('error');
      expect(result[1].errors[0]).toContain(
        'Duplikat NIK & nama dengan baris #3 di dalam file'
      );
    });

    it('keeps duplicate NIK with different name as valid with warning for siblings', () => {
      const rows = [
        makeDryRunRow(2, {
          nama_lengkap: 'Ahmad Kakak',
          nik: '3312345678901234',
          nisn: '0011111111',
        }),
        makeDryRunRow(4, {
          nama_lengkap: 'Aisyah Adik',
          nik: '3312345678901234',
          nisn: '0022222222',
        }),
      ];

      const result = applyInFileDeduplication(rows);
      expect(result[0].status).toBe('valid');
      expect(result[1].status).toBe('valid');
      expect(result[1].errors).toEqual([]);
      expect(result[1].warnings[0]).toContain('NIK sama dengan baris #2');
      expect(result[1].warnings[0]).toContain('saudara kandung');
    });

    it('detects duplicate NIK & name against a second sibling when first sibling had a different name', () => {
      const rows = [
        makeDryRunRow(2, {
          nama_lengkap: 'Ahmad Kakak',
          nik: '3312345678901234',
          nisn: '0011111111',
        }),
        makeDryRunRow(4, {
          nama_lengkap: 'Aisyah Adik',
          nik: '3312345678901234',
          nisn: '0022222222',
        }),
        makeDryRunRow(6, {
          nama_lengkap: 'aisyah adik',
          nik: '3312345678901234',
          nisn: '0033333333',
        }),
      ];

      const result = applyInFileDeduplication(rows);
      expect(result[0].status).toBe('valid');
      expect(result[1].status).toBe('valid');
      expect(result[2].status).toBe('error');
      expect(result[2].errors[0]).toContain(
        'Duplikat NIK & nama dengan baris #4 di dalam file'
      );
    });

    it('marks fallback duplicate (nama + tanggal_lahir) as error when NISN and NIK are empty', () => {
      const rows = [
        makeDryRunRow(2, {
          nama_lengkap: ' Siti Aminah ',
          tanggal_lahir: '2018-05-10',
        }),
        makeDryRunRow(6, {
          nama_lengkap: 'siti aminah',
          tanggal_lahir: '2018-05-10',
        }),
      ];

      const result = applyInFileDeduplication(rows);
      expect(result[0].status).toBe('valid');
      expect(result[1].status).toBe('error');
      expect(result[1].errors[0]).toContain(
        'Duplikat nama & tanggal lahir dengan baris #2 di dalam file'
      );
    });

    it('skips rows already marked as error so they do not pollute deduplication keys', () => {
      const rows = [
        makeDryRunRow(
          2,
          { nama_lengkap: 'Error Row', nisn: '0099999999' },
          'error',
          ['Tanggal lahir tidak valid']
        ),
        makeDryRunRow(3, { nama_lengkap: 'Valid Row', nisn: '0099999999' }),
      ];

      const result = applyInFileDeduplication(rows);
      expect(result[0].status).toBe('error');
      expect(result[1].status).toBe('valid');
      expect(result[1].errors).toEqual([]);
    });
  });
});
