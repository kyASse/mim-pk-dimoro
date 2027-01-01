import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockToFile, mockWriteXlsxFile } = vi.hoisted(() => {
  const toFile = vi.fn().mockResolvedValue(undefined);
  const writeXlsx = vi.fn().mockReturnValue({
    toFile,
    toBlob: vi.fn().mockResolvedValue(new Blob()),
    toArrayBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(0)),
  });
  return { mockToFile: toFile, mockWriteXlsxFile: writeXlsx };
});

vi.mock('write-excel-file/browser', () => ({
  default: mockWriteXlsxFile,
}));

const { mockDownloadCsvFile } = vi.hoisted(() => ({
  mockDownloadCsvFile: vi.fn(),
}));

vi.mock('@/lib/import/spreadsheet', async () => {
  const actual = await vi.importActual<typeof import('@/lib/import/spreadsheet')>(
    '@/lib/import/spreadsheet'
  );
  return {
    ...actual,
    downloadCsvFile: mockDownloadCsvFile,
  };
});

import {
  prepareEmisDapodikRows,
  EMIS_DAPODIK_HEADERS,
  exportToExcelEmisDapodik,
  PENDAFTAR_CSV_HEADERS,
  preparePendaftarCsvRows,
  exportToCsvPendaftar,
} from '../pendaftar-export';
import { serializeCsvForExport } from '@/lib/import/spreadsheet';

describe('pendaftar-export utility', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('contains all official standard EMIS 4.0 and Dapodik headers', () => {
    expect(EMIS_DAPODIK_HEADERS).toContain('No');
    expect(EMIS_DAPODIK_HEADERS).toContain('ID Registrasi');
    expect(EMIS_DAPODIK_HEADERS).toContain('NIK / No. Induk');
    expect(EMIS_DAPODIK_HEADERS).toContain('Nama Lengkap Siswa');
    expect(EMIS_DAPODIK_HEADERS).toContain('Jenis Kelamin');
    expect(EMIS_DAPODIK_HEADERS).toContain('Asal TK/RA');
    expect(EMIS_DAPODIK_HEADERS).toContain('Nama Ayah Kandung');
    expect(EMIS_DAPODIK_HEADERS).toContain('Nama Ibu Kandung');
    expect(EMIS_DAPODIK_HEADERS).toContain('No. Telepon / WhatsApp');
    expect(EMIS_DAPODIK_HEADERS).toContain('Status Pendaftaran');
  });

  it('correctly maps pendaftar data objects into row arrays matching header sequence', () => {
    const mockPendaftar = [
      {
        id: 'p-1',
        nomor_induk: '3301123456780001',
        nama_lengkap: 'Ahmad Faiz',
        nama_panggilan: 'Faiz',
        jenis_kelamin: 'L',
        tempat_lahir: 'Boyolali',
        tanggal_lahir: '2019-05-12',
        agama: 'Islam',
        kewarganegaraan: 'WNI',
        anak_ke: 1,
        jumlah_saudara_kandung: 2,
        status_anak: 'Anak Kandung',
        bahasa_sehari_hari: 'Indonesia, Jawa',
        berat_badan: 18,
        tinggi_badan: 110,
        golongan_darah: 'O',
        tk_asal: 'TK Aisyiyah Dimoro',
        memiliki_kebutuhan_khusus: false,
        alamat_lengkap: 'Dimoro, Boyolali',
        jarak_tempat_tinggal: '< 1 km',
        transportasi: 'Jalan Kaki',
        nomor_telepon: '081234567890',
        email: 'faiz@example.com',
        nama_ayah_kandung: 'Bambang Sutrisno',
        pendidikan_ayah: 'S1',
        pekerjaan_ayah: 'Guru',
        nama_ibu_kandung: 'Siti Aminah',
        pendidikan_ibu: 'D3',
        pekerjaan_ibu: 'Wiraswasta',
        gaji_orang_tua: '3.000.000 - 5.000.000',
        alamat_orang_tua: 'Dimoro RT 01 RW 02',
        wali_nama: '',
        wali_hubungan: '',
        wali_pendidikan: '',
        wali_pekerjaan: '',
        wali_telepon: '',
        wali_alamat: '',
        hobi: 'Membaca',
        cita_cita: 'Dokter',
        status_pendaftaran: 'Diterima',
        diterima_di_kelas: 'Kelas 1A',
        diterima_pada_tanggal: '2026-08-20',
        created_at: '2026-08-01T10:00:00Z',
      },
    ];

    const regIdMap = new Map([['p-1', 'MIM-2026-001']]);
    const rows = prepareEmisDapodikRows(mockPendaftar, regIdMap);

    expect(rows).toHaveLength(1);
    expect(rows[0][0]).toBe(1); // No
    expect(rows[0][1]).toBe('MIM-2026-001'); // ID Registrasi
    expect(rows[0][2]).toBe('3301123456780001'); // NIK
    expect(rows[0][3]).toBe('Ahmad Faiz'); // Nama
    expect(rows[0][5]).toBe('Laki-laki'); // Jenis Kelamin
    expect(rows[0][17]).toBe('TK Aisyiyah Dimoro'); // Asal TK
    expect(rows[0][18]).toBe('Tidak Ada'); // Kebutuhan Khusus
  });

  it('handles special needs formatting when active', () => {
    const mockPendaftar = [
      {
        id: 'p-2',
        nama_lengkap: 'Zaid',
        memiliki_kebutuhan_khusus: true,
        jenis_kebutuhan_khusus: ['Speech Delay', 'ADHD'],
      },
    ];
    const rows = prepareEmisDapodikRows(mockPendaftar, new Map());
    expect(rows[0][18]).toBe('Speech Delay, ADHD');
  });

  it('returns literal dash fallback for empty, null, or undefined optional fields', () => {
    const mockPendaftar = [
      {
        id: 'p-empty',
        nama_lengkap: 'Siti',
        nama_panggilan: '',
        tempat_lahir: null,
        alamat_lengkap: undefined,
        wali_nama: '   ',
      },
    ];
    const rows = prepareEmisDapodikRows(mockPendaftar, new Map());
    expect(rows[0][4]).toBe('-'); // nama_panggilan ''
    expect(rows[0][6]).toBe('-'); // tempat_lahir null
    expect(rows[0][19]).toBe('-'); // alamat_lengkap undefined
    expect(rows[0][32]).toBe('-'); // wali_nama '   '
  });

  it('sanitizes formula injection payloads in free-text cells', () => {
    const mockPendaftar = [
      {
        id: 'p-3',
        nama_lengkap: '=CMD()',
        alamat_lengkap: '+628123456',
        nama_ayah_kandung: '  @formula',
        tk_asal: '-TK Bahaya',
      },
    ];
    const rows = prepareEmisDapodikRows(mockPendaftar, new Map());
    expect(rows[0][3]).toBe("'=CMD()");
    expect(rows[0][17]).toBe("'-TK Bahaya");
    expect(rows[0][19]).toBe("'+628123456");
    expect(rows[0][24]).toBe("'  @formula");
  });

  it('calls write-excel-file/browser and returns true when exportToExcelEmisDapodik is executed', async () => {
    const mockPendaftar = [
      {
        id: 'p-1',
        nama_lengkap: 'Ahmad Faiz',
      },
    ];
    const ok = await exportToExcelEmisDapodik(mockPendaftar, new Map());
    expect(ok).toBe(true);
    expect(mockWriteXlsxFile).toHaveBeenCalledTimes(1);
    expect(mockToFile).toHaveBeenCalledWith(
      expect.stringMatching(/^data_ppdb_emis_dapodik_mim_pk_dimoro_\d{4}-\d{2}-\d{2}\.xlsx$/)
    );
  });

  it('returns false and does not write file when pendaftarList is empty', async () => {
    const ok = await exportToExcelEmisDapodik([], new Map());
    expect(ok).toBe(false);
    expect(mockWriteXlsxFile).not.toHaveBeenCalled();
  });

  describe('Pendaftar CSV export helpers', () => {
    it('exposes the exact official PENDAFTAR_CSV_HEADERS order', () => {
      expect(PENDAFTAR_CSV_HEADERS).toEqual([
        'No',
        'ID Registrasi',
        'NIK',
        'Nama Siswa',
        'Jenis Kelamin',
        'Nama Ayah',
        'Nama Ibu',
        'No Telepon',
        'Tanggal Daftar',
        'Status',
      ]);
    });

    it('prepares rows mapping gender codes, preserving full labels, neutralizing formulas, keeping "-" fallback, and preserving RFC 4180 characters', () => {
      const mockPendaftar = [
        {
          id: 'p-1',
          nomor_induk: '3301123456780001',
          nama_lengkap: 'Ahmad, "Faiz"\nJr',
          jenis_kelamin: 'L',
          nama_ayah_kandung: '=CMD("calc")',
          nama_ibu_kandung: '  -1',
          nomor_telepon: '+628123456789',
          created_at: '2026-08-01T10:00:00Z',
          status_pendaftaran: 'Diterima',
        },
        {
          id: 'p-2',
          nomor_induk: '',
          nama_lengkap: 'Siti',
          jenis_kelamin: 'P',
          nama_ayah_kandung: null,
          nama_ibu_kandung: undefined,
          nomor_telepon: '   ',
          created_at: '',
          status_pendaftaran: '',
        },
        {
          id: 'p-3',
          nama_lengkap: 'Budi',
          jenis_kelamin: 'Laki-laki',
          status_pendaftaran: 'Cadangan',
        },
        {
          id: 'p-4',
          nama_lengkap: 'Aisyah',
          jenis_kelamin: 'Perempuan',
          status_pendaftaran: 'Ditolak',
        },
      ];

      const regIdMap = new Map([['p-1', 'MIM-2026-001']]);
      const rows = preparePendaftarCsvRows(mockPendaftar, regIdMap);

      expect(rows).toHaveLength(4);
      expect(rows[0][0]).toBe(1);
      expect(rows[0][1]).toBe('MIM-2026-001');
      expect(rows[0][2]).toBe('3301123456780001');
      expect(rows[0][3]).toBe('Ahmad, "Faiz"\nJr');
      expect(rows[0][4]).toBe('Laki-laki');
      expect(rows[0][5]).toBe('\'=CMD("calc")');
      expect(rows[0][6]).toBe("'  -1");
      expect(rows[0][7]).toBe("'+628123456789");
      expect(rows[0][9]).toBe('Diterima');

      expect(rows[1][1]).toBe('-');
      expect(rows[1][2]).toBe('-');
      expect(rows[1][4]).toBe('Perempuan');
      expect(rows[1][5]).toBe('-');
      expect(rows[1][6]).toBe('-');
      expect(rows[1][7]).toBe('-');
      expect(rows[1][8]).toBe('-');
      expect(rows[1][9]).toBe('Menunggu Persetujuan');

      expect(rows[2][4]).toBe('Laki-laki');
      expect(rows[3][4]).toBe('Perempuan');
    });

    it('returns false and does not download when pendaftarList is empty', () => {
      const ok = exportToCsvPendaftar([], new Map());
      expect(ok).toBe(false);
      expect(mockDownloadCsvFile).not.toHaveBeenCalled();
    });

    it('returns true and invokes downloadCsvFile with dated pendaftar CSV filename', () => {
      const ok = exportToCsvPendaftar(
        [{ id: 'p-1', nama_lengkap: 'Ahmad Faiz', jenis_kelamin: 'L' }],
        new Map([['p-1', 'MIM-2026-001']])
      );

      expect(ok).toBe(true);
      expect(mockDownloadCsvFile).toHaveBeenCalledTimes(1);
      const [headers, rows, filename] = mockDownloadCsvFile.mock.calls[0];
      expect(headers).toEqual(PENDAFTAR_CSV_HEADERS);
      expect(rows).toHaveLength(1);
      expect(filename).toMatch(/^pendaftar_mim_pk_dimoro_\d{4}-\d{2}-\d{2}\.csv$/);
    });

    it('integration: serializeCsvForExport + preparePendaftarCsvRows produces BOM, CRLF, single-escaped formulas, RFC 4180 quotes, and untouched "-" fallback', () => {
      const mockPendaftar = [
        {
          id: 'p-1',
          nomor_induk: '',
          nama_lengkap: 'Ahmad, "Faiz"\nDimoro',
          jenis_kelamin: 'L',
          nama_ayah_kandung: '=CMD("calc")',
          nama_ibu_kandung: '  -1',
          nomor_telepon: '+628123456789',
          created_at: '',
          status_pendaftaran: '',
        },
      ];

      const rows = preparePendaftarCsvRows(mockPendaftar, new Map());
      const csv = serializeCsvForExport(PENDAFTAR_CSV_HEADERS, rows);

      expect(csv.startsWith('\uFEFF')).toBe(true);
      const lines = csv.slice(1).split('\r\n');
      expect(lines).toHaveLength(2);
      expect(lines[0]).toBe(
        'No,ID Registrasi,NIK,Nama Siswa,Jenis Kelamin,Nama Ayah,Nama Ibu,No Telepon,Tanggal Daftar,Status'
      );
      expect(lines[1]).toBe(
        '1,-,-,"Ahmad, ""Faiz""\nDimoro",Laki-laki,"\'=CMD(""calc"")",\'  -1,\'+628123456789,-,Menunggu Persetujuan'
      );
    });
  });
});
