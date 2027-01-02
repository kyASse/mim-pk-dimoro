import { describe, it, expect } from 'vitest';
import {
  KALENDER_IMPORT_CONFIG,
  applyKalenderInFileDeduplication,
  buildKalenderDuplicateKey,
  normalizeAndValidateKalenderRow,
} from '@/lib/import/adapters/kalender';

describe('KALENDER_IMPORT_CONFIG', () => {
  it('defines 6 exact fields with required flags, template metadata, and chunk limits', () => {
    expect(KALENDER_IMPORT_CONFIG.maxRows).toBe(2000);
    expect(KALENDER_IMPORT_CONFIG.chunkSize).toBe(50);
    expect(KALENDER_IMPORT_CONFIG.templateFilename).toBe(
      'template-import-kalender-akademik.xlsx',
    );
    expect(KALENDER_IMPORT_CONFIG.fields).toHaveLength(6);

    const byKey = new Map(KALENDER_IMPORT_CONFIG.fields.map((f) => [f.key, f]));

    expect(byKey.get('judul')).toMatchObject({
      label: 'Judul Kegiatan',
      required: true,
      exampleValues: ['MPLS Tahun Ajaran Baru', 'Asesmen Tengah Semester'],
    });
    expect(byKey.get('judul')?.aliases).toEqual([
      'judul',
      'judul kegiatan',
      'nama kegiatan',
      'kegiatan',
      'agenda',
      'event',
      'title',
      'uraian kegiatan',
    ]);

    expect(byKey.get('tanggal')).toMatchObject({
      label: 'Tanggal Mulai',
      required: true,
      exampleValues: ['2026-07-13', '2026-09-21'],
    });
    expect(byKey.get('tanggal')?.aliases).toEqual([
      'tanggal',
      'tanggal mulai',
      'tgl mulai',
      'tgl',
      'mulai',
      'start date',
      'date',
    ]);

    expect(byKey.get('tanggal_berakhir')).toMatchObject({
      label: 'Tanggal Berakhir',
      required: false,
      exampleValues: ['2026-07-15', ''],
    });
    expect(byKey.get('tanggal_berakhir')?.aliases).toEqual([
      'tanggal berakhir',
      'tanggal selesai',
      'tgl berakhir',
      'tgl selesai',
      'selesai',
      'sampai',
      'end date',
    ]);

    expect(byKey.get('kategori')).toMatchObject({
      label: 'Kategori Kegiatan',
      required: true,
      exampleValues: ['Kegiatan Sekolah', 'Libur Umum'],
    });
    expect(byKey.get('kategori')?.aliases).toEqual([
      'kategori',
      'kategori kegiatan',
      'jenis kegiatan',
      'jenis',
      'category',
      'tipe',
    ]);

    expect(byKey.get('waktu')).toMatchObject({
      label: 'Waktu / Jam',
      required: false,
      exampleValues: ['07:00 - 11:30 WIB', 'Seharian'],
    });
    expect(byKey.get('waktu')?.aliases).toEqual([
      'waktu',
      'jam',
      'pukul',
      'time',
      'jadwal waktu',
    ]);

    expect(byKey.get('deskripsi')).toMatchObject({
      label: 'Deskripsi / Keterangan',
      required: false,
      exampleValues: ['Kegiatan pengenalan lingkungan madrasah', 'Dilaksanakan serentak'],
    });
    expect(byKey.get('deskripsi')?.aliases).toEqual([
      'deskripsi',
      'keterangan',
      'catatan',
      'detail',
      'uraian',
      'description',
      'notes',
    ]);
  });
});

describe('buildKalenderDuplicateKey', () => {
  it('builds case-insensitive trimmed key with collapsed spaces and optional end date', () => {
    expect(
      buildKalenderDuplicateKey({
        judul: '  MPLS   Tahun Ajaran Baru ',
        tanggal: '2026-07-13',
        tanggal_berakhir: '2026-07-15',
      }),
    ).toBe('kalender:mpls tahun ajaran baru|2026-07-13|2026-07-15');

    expect(
      buildKalenderDuplicateKey({
        judul: 'Upacara Bendera',
        tanggal: '2026-08-17',
        tanggal_berakhir: null,
      }),
    ).toBe('kalender:upacara bendera|2026-08-17|');
  });
});

describe('normalizeAndValidateKalenderRow', () => {
  it('normalizes valid row, sanitizes placeholders without apostrophe prefix, and ignores warna', () => {
    const result = normalizeAndValidateKalenderRow(2, {
      judul: '  =MPLS Tahun Ajaran Baru  ',
      tanggal: '13/07/2026',
      tanggal_berakhir: '15 Juli 2026',
      kategori: 'Kegiatan Sekolah',
      waktu: '-',
      deskripsi: '---',
      warna: '#ff0000',
    });

    expect(result.rowNumber).toBe(2);
    expect(result.status).toBe('valid');
    expect(result.errors).toEqual([]);
    expect(result.data).toEqual({
      judul: 'MPLS Tahun Ajaran Baru',
      tanggal: '2026-07-13',
      tanggal_berakhir: '2026-07-15',
      kategori: 'Kegiatan Sekolah',
      waktu: null,
      deskripsi: null,
    });
    expect('warna' in result.data).toBe(false);
    expect(result.data.judul.startsWith("'")).toBe(false);
  });

  it('normalizes tanggal_berakhir equal to tanggal as null', () => {
    const result = normalizeAndValidateKalenderRow(3, {
      judul: 'Rapat Wali Murid',
      tanggal: '2026-09-01',
      tanggal_berakhir: '2026-09-01',
      kategori: 'Parenting',
      waktu: '08:00 - 10:00 WIB',
      deskripsi: 'Hadir tepat waktu',
    });

    expect(result.status).toBe('valid');
    expect(result.errors).toEqual([]);
    expect(result.data.tanggal_berakhir).toBeNull();
  });

  it('rejects tanggal_berakhir earlier than tanggal with exact Indonesian message', () => {
    const result = normalizeAndValidateKalenderRow(4, {
      judul: 'Kegiatan Terbalik',
      tanggal: '2026-09-10',
      tanggal_berakhir: '2026-09-09',
      kategori: 'Kegiatan Sekolah',
    });

    expect(result.status).toBe('error');
    expect(result.errors).toContain(
      'Tanggal berakhir tidak boleh lebih awal dari tanggal mulai.',
    );
  });

  it('validates required fields and maximum/minimum lengths', () => {
    const missing = normalizeAndValidateKalenderRow(5, {
      judul: '--',
      tanggal: '',
      kategori: '-',
    });
    expect(missing.status).toBe('error');
    expect(missing.errors.length).toBeGreaterThanOrEqual(3);

    const badLengths = normalizeAndValidateKalenderRow(6, {
      judul: 'A'.repeat(201),
      tanggal: '2026-09-10',
      kategori: 'A',
      waktu: 'W'.repeat(101),
      deskripsi: 'D'.repeat(2001),
    });
    expect(badLengths.status).toBe('error');
    expect(badLengths.errors.length).toBe(4);

    const categoryTooLong = normalizeAndValidateKalenderRow(7, {
      judul: 'Valid',
      tanggal: '2026-09-10',
      kategori: 'K'.repeat(61),
    });
    expect(categoryTooLong.status).toBe('error');
    expect(categoryTooLong.errors.length).toBe(1);
  });

  it('returns error on invalid date strings', () => {
    const result = normalizeAndValidateKalenderRow(8, {
      judul: 'Tanggal Salah',
      tanggal: '32/01/2026',
      tanggal_berakhir: 'bukan-tanggal',
      kategori: 'Kegiatan Sekolah',
    });

    expect(result.status).toBe('error');
    expect(result.errors.length).toBe(2);
  });
});

describe('applyKalenderInFileDeduplication', () => {
  it('marks 2nd+ matching row as error referencing first row and ignores already-errored rows', () => {
    const rowInvalid = normalizeAndValidateKalenderRow(2, {
      judul: 'MPLS',
      tanggal: '2026-07-13',
      kategori: '',
    });
    const row1 = normalizeAndValidateKalenderRow(3, {
      judul: 'MPLS',
      tanggal: '2026-07-13',
      kategori: 'Kegiatan Sekolah',
    });
    const row2 = normalizeAndValidateKalenderRow(4, {
      judul: '  mpls ',
      tanggal: '2026-07-13',
      tanggal_berakhir: '2026-07-13',
      kategori: 'Libur Umum',
    });
    const row3 = normalizeAndValidateKalenderRow(5, {
      judul: 'MPLS',
      tanggal: '2026-07-13',
      tanggal_berakhir: '2026-07-15',
      kategori: 'Kegiatan Sekolah',
    });

    const result = applyKalenderInFileDeduplication([rowInvalid, row1, row2, row3]);

    expect(result[0].status).toBe('error');
    expect(result[1].status).toBe('valid');
    expect(result[2].status).toBe('error');
    expect(result[2].errors).toContain(
      'Duplikat kegiatan dengan baris #3 di dalam file.',
    );
    expect(result[3].status).toBe('valid');
  });
});
