import { describe, it, expect } from 'vitest';
import {
  PRESTASI_IMPORT_CONFIG,
  applyPrestasiInFileDeduplication,
  buildPrestasiDuplicateKey,
  normalizeAndValidatePrestasiRow,
  normalizeTingkatPrestasi,
} from '@/lib/import/adapters/prestasi';

describe('PRESTASI_IMPORT_CONFIG', () => {
  it('defines 6 exact fields, Stage 2 aliases, template metadata, and limits', () => {
    expect(PRESTASI_IMPORT_CONFIG.moduleId).toBe('prestasi');
    expect(PRESTASI_IMPORT_CONFIG.maxRows).toBe(2000);
    expect(PRESTASI_IMPORT_CONFIG.chunkSize).toBe(50);
    expect(PRESTASI_IMPORT_CONFIG.templateFilename).toBe(
      'template-import-prestasi-siswa.xlsx',
    );
    expect(PRESTASI_IMPORT_CONFIG.fields).toHaveLength(6);

    const byKey = new Map(PRESTASI_IMPORT_CONFIG.fields.map((f) => [f.key, f]));

    expect(byKey.get('tahun')).toMatchObject({
      label: 'Tahun',
      required: true,
      exampleValues: ['2026', '2025'],
    });
    expect(byKey.get('tahun')?.aliases).toEqual([
      'tahun',
      'tahun prestasi',
      'thn',
      'year',
    ]);

    expect(byKey.get('nama_prestasi')).toMatchObject({
      label: 'Nama Prestasi / Kejuaraan',
      required: true,
      exampleValues: ['Juara 1 Olimpiade Matematika', 'Juara 2 MHQ Juz 30'],
    });
    expect(byKey.get('nama_prestasi')?.aliases).toEqual([
      'nama prestasi',
      'prestasi',
      'kejuaraan',
      'nama lomba',
      'lomba',
      'penghargaan',
      'achievement',
    ]);

    expect(byKey.get('tingkat')).toMatchObject({
      label: 'Tingkat',
      required: true,
      exampleValues: ['Kabupaten', 'Provinsi'],
    });
    expect(byKey.get('tingkat')?.aliases).toEqual([
      'tingkat',
      'level',
      'jenjang lomba',
      'skala',
    ]);

    expect(byKey.get('nama_siswa')).toMatchObject({
      label: 'Nama Siswa / Tim',
      required: true,
      exampleValues: ['Ahmad Fauzan', 'Tim Futsal MIM'],
    });
    expect(byKey.get('nama_siswa')?.aliases).toEqual([
      'nama siswa',
      'siswa',
      'pemenang',
      'peraih',
      'peserta',
      'nama pemenang',
      'nama tim',
    ]);

    expect(byKey.get('kategori')).toMatchObject({
      label: 'Kategori Prestasi',
      required: false,
      exampleValues: ['Akademik', 'Keagamaan & Tahfidz'],
    });
    expect(byKey.get('kategori')?.aliases).toEqual([
      'kategori',
      'kategori prestasi',
      'bidang',
      'jenis prestasi',
      'category',
    ]);

    expect(byKey.get('deskripsi')).toMatchObject({
      label: 'Deskripsi / Keterangan',
      required: false,
      exampleValues: ['Diselenggarakan oleh Kemenag Kabupaten', ''],
    });
    expect(byKey.get('deskripsi')?.aliases).toEqual([
      'deskripsi',
      'keterangan',
      'catatan',
      'detail',
      'description',
    ]);
  });
});

describe('normalizeTingkatPrestasi', () => {
  it.each([
    ['internasional', 'Internasional'],
    ['International', 'Internasional'],
    ['nasional', 'Nasional'],
    ['NATIONAL', 'Nasional'],
    ['provinsi', 'Provinsi'],
    ['Propinsi', 'Provinsi'],
    ['province', 'Provinsi'],
    ['kabupaten', 'Kabupaten'],
    ['Kota', 'Kabupaten'],
    ['kab', 'Kabupaten'],
    ['kabupaten/kota', 'Kabupaten'],
    ['Kab/Kota', 'Kabupaten'],
    ['daerah', 'Kabupaten'],
    ['kecamatan', 'Kecamatan'],
    ['kapanewon', 'Kecamatan'],
    ['KEC', 'Kecamatan'],
    ['internal', 'Internal'],
    ['internal madrasah', 'Internal'],
    ['sekolah', 'Internal'],
    ['madrasah', 'Internal'],
    ['lokal', 'Internal'],
  ])('normalizes "%s" to "%s"', (input, expected) => {
    expect(normalizeTingkatPrestasi(input)).toEqual({ ok: true, value: expected });
  });

  it('rejects empty/placeholder values and unknown tingkat strings with exact message', () => {
    expect(normalizeTingkatPrestasi('')).toEqual({
      ok: false,
      error: 'Tingkat prestasi wajib diisi.',
    });
    expect(normalizeTingkatPrestasi('---')).toEqual({
      ok: false,
      error: 'Tingkat prestasi wajib diisi.',
    });
    expect(normalizeTingkatPrestasi('Antar Galaksi')).toEqual({
      ok: false,
      error:
        'Tingkat prestasi tidak dikenali. Gunakan: Internasional, Nasional, Provinsi, Kabupaten, Kecamatan, atau Internal.',
    });
  });
});

describe('buildPrestasiDuplicateKey', () => {
  it('builds case-insensitive trimmed key with collapsed whitespace', () => {
    expect(
      buildPrestasiDuplicateKey({
        tahun: 2026,
        nama_prestasi: '  Juara 1   Olimpiade Matematika ',
        nama_siswa: '  Ahmad   Fauzan ',
      }),
    ).toBe('prestasi:2026|juara 1 olimpiade matematika|ahmad fauzan');
  });
});

describe('normalizeAndValidatePrestasiRow', () => {
  it('normalizes valid row, sanitizes placeholders without apostrophe prefix, and ignores dokumentasi_url', () => {
    const result = normalizeAndValidatePrestasiRow(
      2,
      {
        tahun: '2026',
        nama_prestasi: '  =Juara 1 Olimpiade Matematika  ',
        tingkat: 'kab/kota',
        nama_siswa: '  Ahmad Fauzan ',
        kategori: '-',
        deskripsi: '---',
        dokumentasi_url: 'https://evil.example/image.jpg',
      },
      { currentYear: 2026 },
    );

    expect(result.rowNumber).toBe(2);
    expect(result.status).toBe('valid');
    expect(result.errors).toEqual([]);
    expect(result.data).toEqual({
      tahun: 2026,
      nama_prestasi: 'Juara 1 Olimpiade Matematika',
      tingkat: 'Kabupaten',
      nama_siswa: 'Ahmad Fauzan',
      kategori: null,
      deskripsi: null,
    });
    expect('dokumentasi_url' in result.data).toBe(false);
    expect(result.data.nama_prestasi.startsWith("'")).toBe(false);
  });

  it('accepts numeric tahun up to currentYear + 1 and rejects out-of-range, negative, or float values', () => {
    expect(
      normalizeAndValidatePrestasiRow(
        2,
        {
          tahun: 2027,
          nama_prestasi: 'Lomba Sains',
          tingkat: 'Nasional',
          nama_siswa: 'Siti Aisyah',
        },
        { currentYear: 2026 },
      ).status,
    ).toBe('valid');

    expect(
      normalizeAndValidatePrestasiRow(
        3,
        {
          tahun: 1989,
          nama_prestasi: 'Lomba Lama',
          tingkat: 'Nasional',
          nama_siswa: 'Siti Aisyah',
        },
        { currentYear: 2026 },
      ).status,
    ).toBe('error');

    expect(
      normalizeAndValidatePrestasiRow(
        4,
        {
          tahun: 2028,
          nama_prestasi: 'Lomba Masa Depan',
          tingkat: 'Nasional',
          nama_siswa: 'Siti Aisyah',
        },
        { currentYear: 2026 },
      ).status,
    ).toBe('error');

    expect(
      normalizeAndValidatePrestasiRow(
        5,
        {
          tahun: '-2025',
          nama_prestasi: 'Lomba Negatif',
          tingkat: 'Nasional',
          nama_siswa: 'Siti Aisyah',
        },
        { currentYear: 2026 },
      ).status,
    ).toBe('error');

    expect(
      normalizeAndValidatePrestasiRow(
        6,
        {
          tahun: 2026.5,
          nama_prestasi: 'Lomba Float',
          tingkat: 'Nasional',
          nama_siswa: 'Siti Aisyah',
        },
        { currentYear: 2026 },
      ).status,
    ).toBe('error');

    expect(
      normalizeAndValidatePrestasiRow(
        7,
        {
          tahun: 'abc',
          nama_prestasi: 'Lomba Huruf',
          tingkat: 'Nasional',
          nama_siswa: 'Siti Aisyah',
        },
        { currentYear: 2026 },
      ).status,
    ).toBe('error');
  });

  it('validates required fields and min/max lengths', () => {
    const missing = normalizeAndValidatePrestasiRow(
      2,
      {
        tahun: '--',
        nama_prestasi: '-',
        tingkat: '',
        nama_siswa: '---',
      },
      { currentYear: 2026 },
    );
    expect(missing.status).toBe('error');
    expect(missing.errors).toHaveLength(4);

    const tooLong = normalizeAndValidatePrestasiRow(
      3,
      {
        tahun: 2026,
        nama_prestasi: 'P'.repeat(201),
        tingkat: 'Provinsi',
        nama_siswa: 'S'.repeat(201),
        kategori: 'A',
        deskripsi: 'D'.repeat(2001),
      },
      { currentYear: 2026 },
    );
    expect(tooLong.status).toBe('error');
    expect(tooLong.errors).toHaveLength(4);

    const katTooLong = normalizeAndValidatePrestasiRow(
      4,
      {
        tahun: 2026,
        nama_prestasi: 'Valid',
        tingkat: 'Provinsi',
        nama_siswa: 'Siswa',
        kategori: 'K'.repeat(61),
      },
      { currentYear: 2026 },
    );
    expect(katTooLong.status).toBe('error');
    expect(katTooLong.errors).toHaveLength(1);
  });

  it('treats optional kategori placeholder as null and keeps valid kategori', () => {
    const withPlaceholder = normalizeAndValidatePrestasiRow(
      2,
      {
        tahun: 2026,
        nama_prestasi: 'Juara 1',
        tingkat: 'Internal',
        nama_siswa: 'Budi',
        kategori: '--',
      },
      { currentYear: 2026 },
    );
    expect(withPlaceholder.status).toBe('valid');
    expect(withPlaceholder.data.kategori).toBeNull();

    const withKategori = normalizeAndValidatePrestasiRow(
      3,
      {
        tahun: 2026,
        nama_prestasi: 'Juara 1',
        tingkat: 'Internal',
        nama_siswa: 'Budi',
        kategori: '  Akademik  ',
        deskripsi: '  Tingkat madrasah  ',
      },
      { currentYear: 2026 },
    );
    expect(withKategori.status).toBe('valid');
    expect(withKategori.data.kategori).toBe('Akademik');
    expect(withKategori.data.deskripsi).toBe('Tingkat madrasah');
  });
});

describe('applyPrestasiInFileDeduplication', () => {
  it('marks 2nd+ matching row as error referencing first row and ignores already-errored rows', () => {
    const invalidRow = normalizeAndValidatePrestasiRow(
      2,
      {
        tahun: 2026,
        nama_prestasi: 'Juara 1 MHQ',
        tingkat: 'Tidak Valid',
        nama_siswa: 'Ahmad',
      },
      { currentYear: 2026 },
    );
    const firstValid = normalizeAndValidatePrestasiRow(
      3,
      {
        tahun: 2026,
        nama_prestasi: 'Juara 1 MHQ',
        tingkat: 'Kabupaten',
        nama_siswa: 'Ahmad',
      },
      { currentYear: 2026 },
    );
    const duplicateValid = normalizeAndValidatePrestasiRow(
      4,
      {
        tahun: '2026',
        nama_prestasi: '  juara 1   mhq ',
        tingkat: 'Provinsi',
        nama_siswa: '  AHMAD ',
      },
      { currentYear: 2026 },
    );
    const distinctValid = normalizeAndValidatePrestasiRow(
      5,
      {
        tahun: 2025,
        nama_prestasi: 'Juara 1 MHQ',
        tingkat: 'Kabupaten',
        nama_siswa: 'Ahmad',
      },
      { currentYear: 2026 },
    );

    const result = applyPrestasiInFileDeduplication([
      invalidRow,
      firstValid,
      duplicateValid,
      distinctValid,
    ]);

    expect(result[0].status).toBe('error');
    expect(result[1].status).toBe('valid');
    expect(result[2].status).toBe('error');
    expect(result[2].errors).toContain(
      'Duplikat prestasi dengan baris #3 di dalam file.',
    );
    expect(result[3].status).toBe('valid');
  });
});
