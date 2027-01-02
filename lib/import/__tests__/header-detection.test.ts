import { describe, it, expect } from 'vitest';
import type { ImportFieldDefinition } from '../types';
import {
  autoMapHeaders,
  detectHeaderRow,
  normalizeHeaderToken,
} from '../header-detection';
import { SISWA_EMIS_IMPORT_CONFIG } from '../adapters/siswa-emis';
import { PENDAFTAR_OFFLINE_IMPORT_CONFIG } from '../adapters/pendaftar-offline';

const TEST_FIELDS: ImportFieldDefinition[] = [
  {
    key: 'nama_lengkap',
    label: 'Nama Lengkap',
    required: true,
    description: 'Nama lengkap siswa',
    aliases: ['Nama Siswa', 'Nama Peserta Didik', 'Nama'],
    exampleValues: ['Ahmad Faiz', 'Fatimah Zahra'],
  },
  {
    key: 'nisn',
    label: 'NISN',
    required: false,
    description: 'NISN 10 digit',
    aliases: ['Nomor Induk Siswa Nasional', 'No. NISN'],
    exampleValues: ['0012345678', '0012345679'],
  },
  {
    key: 'nis_lokal',
    label: 'NIS Lokal',
    required: false,
    description: 'NIS lokal madrasah',
    aliases: ['NIS', 'Nomor Induk', 'No Induk'],
    exampleValues: ['2024.001', '2024.002'],
  },
  {
    key: 'jenis_kelamin',
    label: 'Jenis Kelamin',
    required: false,
    description: 'L atau P',
    aliases: ['JK', 'L/P', 'Gender'],
    exampleValues: ['L', 'P'],
  },
  {
    key: 'nama_ayah',
    label: 'Nama Ayah',
    required: false,
    description: 'Nama ayah kandung',
    aliases: ['Ayah', 'Nama Ayah Kandung'],
    exampleValues: ['Budi', 'Hendra'],
  },
];

describe('lib/import/header-detection', () => {
  describe('normalizeHeaderToken', () => {
    it('normalizes case, punctuation, underscores, and whitespace', () => {
      expect(normalizeHeaderToken('  Nama_Lengkap * ')).toBe('nama lengkap');
      expect(normalizeHeaderToken('L/P (Jenis Kelamin)')).toBe('l p jenis kelamin');
      expect(normalizeHeaderToken('No. HP / WhatsApp')).toBe('no hp whatsapp');
    });
  });

  describe('detectHeaderRow', () => {
    it('skips kop and blank rows at top of EMIS export up to 15 rows', () => {
      const matrix = [
        ['KEMENTERIAN AGAMA REPUBLIK INDONESIA'],
        ['MADRASAH IBTIDAIYAH MUHAMMADIYAH PK DIMORO'],
        [null, null],
        ['DAFTAR PESERTA DIDIK SEMESTER GENAP'],
        ['Tahun Pelajaran 2025/2026'],
        [null],
        ['No', 'NISN', 'NIS Lokal', 'Nama Lengkap', 'L/P', 'Nama Ayah Kandung'],
        [1, '0012345678', '2024.001', 'Ahmad Faiz', 'L', 'Budi'],
      ];

      const result = detectHeaderRow(matrix, TEST_FIELDS);
      expect(result.headerRowIndex).toBe(6);
      expect(result.confidence).toBeGreaterThanOrEqual(0.7);
      expect(result.headers).toEqual([
        'No',
        'NISN',
        'NIS Lokal',
        'Nama Lengkap',
        'L/P',
        'Nama Ayah Kandung',
      ]);
    });

    it('detects header row within custom maxScanRows limit and ignores rows beyond it', () => {
      const matrix = [
        ['Kop 1'],
        ['Kop 2'],
        ['NISN', 'Nama Lengkap', 'Jenis Kelamin'],
        ['0012345678', 'Ahmad', 'L'],
      ];

      const found = detectHeaderRow(matrix, TEST_FIELDS, 5);
      expect(found.headerRowIndex).toBe(2);

      const limited = detectHeaderRow(matrix, TEST_FIELDS, 2);
      expect(limited.headerRowIndex).toBe(0);
      expect(limited.confidence).toBe(0);
    });

    it('returns safe default for empty matrix', () => {
      expect(detectHeaderRow([], TEST_FIELDS)).toEqual({
        headerRowIndex: 0,
        confidence: 0,
        headers: [],
      });
    });
  });

  describe('autoMapHeaders', () => {
    it('maps via exact label, exact alias, and safe token/substring stages', () => {
      const headers = [
        'No',
        'Nama Lengkap', // Stage 1 exact label -> nama_lengkap
        'No. NISN', // Stage 2 exact alias -> nisn
        'NIS Lokal Madrasah', // Stage 3 token match -> nis_lokal
        'Jenis Kelamin (L/P)', // Stage 3 token match -> jenis_kelamin
        'Ayah Kandung', // Stage 3 token match -> nama_ayah
      ];

      const mapping = autoMapHeaders(headers, TEST_FIELDS);
      expect(mapping).toEqual({
        nama_lengkap: 1,
        nisn: 2,
        nis_lokal: 3,
        jenis_kelamin: 4,
        nama_ayah: 5,
      });
    });

    it('never assigns one source column index to more than one target field and lets highest score win', () => {
      const headers = ['Nama', 'NISN'];
      const mapping = autoMapHeaders(headers, TEST_FIELDS);

      const assignedIndices = Object.values(mapping).filter(
        (idx): idx is number => idx !== null
      );
      expect(new Set(assignedIndices).size).toBe(assignedIndices.length);
      expect(mapping.nama_lengkap).toBe(0);
      expect(mapping.nisn).toBe(1);
      expect(mapping.nis_lokal).toBeNull();
      expect(mapping.nama_ayah).toBeNull();
    });

    it('does not falsely match 3-letter token "nis" inside "jenis kelamin"', () => {
      const headers = ['Jenis Kelamin', 'Nama Lengkap'];
      const mapping = autoMapHeaders(headers, TEST_FIELDS);

      expect(mapping.jenis_kelamin).toBe(0);
      expect(mapping.nama_lengkap).toBe(1);
      expect(mapping.nis_lokal).toBeNull();
    });

    it('does not auto-map generic Indonesian head-word headers via Stage 3 token/substring fallback', () => {
      const headers = [
        'Nomor KK',
        'Nomor Peserta',
        'Nama Wali',
        'Nomor Akta Lahir',
        'Tahun Lahir',
        'Nama Sekolah Asal',
      ];

      const mapping = autoMapHeaders(headers, SISWA_EMIS_IMPORT_CONFIG.fields);
      for (const field of SISWA_EMIS_IMPORT_CONFIG.fields) {
        expect(mapping[field.key], `field ${field.key} should not match`).toBeNull();
      }
    });

    it('does not Stage-3 map "Tanggal Pendaftaran" to jalur_pendaftaran or status_pendaftaran', () => {
      const mapping = autoMapHeaders(
        ['Tanggal Pendaftaran'],
        PENDAFTAR_OFFLINE_IMPORT_CONFIG.fields
      );

      expect(mapping.jalur_pendaftaran).toBeNull();
      expect(mapping.status_pendaftaran).toBeNull();
    });
  });
});
