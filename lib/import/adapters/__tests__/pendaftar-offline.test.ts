import { describe, it, expect } from 'vitest';
import {
  PENDAFTAR_IMPORT_ALLOWED_ROLES,
  PENDAFTAR_OFFLINE_IMPORT_CONFIG,
  buildPendaftarNikKey,
  buildPendaftarNameDobKey,
  normalizeAndValidatePendaftarOfflineRow,
  applyPendaftarInFileDeduplication,
} from '@/lib/import/adapters/pendaftar-offline';
import { autoMapHeaders, detectHeaderRow } from '@/lib/import/header-detection';
import { EMIS_DAPODIK_HEADERS } from '@/lib/utils/pendaftar-export';

const EXCLUDED_EXPORT_HEADERS = new Set([
  'No',
  'ID Registrasi',
  'Tanggal Pendaftaran',
]);

describe('lib/import/adapters/pendaftar-offline', () => {
  it('defines expected allowed roles and config metadata', () => {
    expect(PENDAFTAR_IMPORT_ALLOWED_ROLES).toEqual([
      'super_admin',
      'admin',
      'admin_tu',
    ]);
    expect(PENDAFTAR_OFFLINE_IMPORT_CONFIG.maxRows).toBe(2000);
    expect(PENDAFTAR_OFFLINE_IMPORT_CONFIG.chunkSize).toBe(50);
    expect(PENDAFTAR_OFFLINE_IMPORT_CONFIG.templateFilename).toBe(
      'template-import-pendaftar-ppdb-offline.xlsx',
    );
    expect(PENDAFTAR_OFFLINE_IMPORT_CONFIG.fields).toHaveLength(43);
  });

  it('auto-maps all 41 importable EMIS_DAPODIK_HEADERS via detectHeaderRow + autoMapHeaders with zero collisions', () => {
    const matrix = [
      ['REKAP DATA PPDB MIM PK DIMORO'],
      [''],
      EMIS_DAPODIK_HEADERS,
      ['1', 'MIM-2026-001', '3312010101190001', 'Aisyah Putri'],
    ];

    const detected = detectHeaderRow(matrix, PENDAFTAR_OFFLINE_IMPORT_CONFIG.fields);
    expect(detected.headerRowIndex).toBe(2);
    expect(detected.headers).toEqual(EMIS_DAPODIK_HEADERS);

    const mapped = autoMapHeaders(
      detected.headers,
      PENDAFTAR_OFFLINE_IMPORT_CONFIG.fields,
    );

    const expectedHeaderToField: Record<string, string> = {
      'NIK / No. Induk': 'nomor_induk',
      'Nama Lengkap Siswa': 'nama_lengkap',
      'Nama Panggilan': 'nama_panggilan',
      'Jenis Kelamin': 'jenis_kelamin',
      'Tempat Lahir': 'tempat_lahir',
      'Tanggal Lahir': 'tanggal_lahir',
      Agama: 'agama',
      Kewarganegaraan: 'kewarganegaraan',
      'Anak Ke': 'anak_ke',
      'Jumlah Saudara': 'jumlah_saudara_kandung',
      'Status Anak': 'status_anak',
      'Bahasa Sehari-hari': 'bahasa_sehari_hari',
      'Berat Badan (kg)': 'berat_badan',
      'Tinggi Badan (cm)': 'tinggi_badan',
      'Golongan Darah': 'golongan_darah',
      'Asal TK/RA': 'tk_asal',
      'Kebutuhan Khusus': 'kebutuhan_khusus',
      'Alamat Lengkap Siswa': 'alamat_lengkap',
      'Jarak ke Madrasah': 'jarak_tempat_tinggal',
      Transportasi: 'transportasi',
      'No. Telepon / WhatsApp': 'nomor_telepon',
      'Email Orang Tua': 'email',
      'Nama Ayah Kandung': 'nama_ayah_kandung',
      'Pendidikan Ayah': 'pendidikan_ayah',
      'Pekerjaan Ayah': 'pekerjaan_ayah',
      'Nama Ibu Kandung': 'nama_ibu_kandung',
      'Pendidikan Ibu': 'pendidikan_ibu',
      'Pekerjaan Ibu': 'pekerjaan_ibu',
      'Penghasilan Orang Tua': 'gaji_orang_tua',
      'Alamat Orang Tua': 'alamat_orang_tua',
      'Nama Wali': 'wali_nama',
      'Hubungan Wali': 'wali_hubungan',
      'Pendidikan Wali': 'wali_pendidikan',
      'Pekerjaan Wali': 'wali_pekerjaan',
      'No. Telepon Wali': 'wali_telepon',
      'Alamat Wali': 'wali_alamat',
      Hobi: 'hobi',
      'Cita-cita': 'cita_cita',
      'Status Pendaftaran': 'status_pendaftaran',
      'Diterima di Kelas': 'diterima_di_kelas',
      'Tanggal Diterima': 'diterima_pada_tanggal',
    };

    const importableHeaders = EMIS_DAPODIK_HEADERS.filter(
      (h) => !EXCLUDED_EXPORT_HEADERS.has(h),
    );
    expect(importableHeaders).toHaveLength(41);
    expect(Object.keys(expectedHeaderToField)).toHaveLength(41);

    const usedCols = new Set<number>();
    for (const header of importableHeaders) {
      const fieldKey = expectedHeaderToField[header];
      const expectedColIdx = EMIS_DAPODIK_HEADERS.indexOf(header);
      expect(mapped[fieldKey], `Header "${header}" -> ${fieldKey}`).toBe(
        expectedColIdx,
      );
      expect(usedCols.has(expectedColIdx)).toBe(false);
      usedCols.add(expectedColIdx);
    }

    // Excluded headers must not steal mapped importable slots or trigger Stage 3 false positives
    expect(usedCols.size).toBe(41);
    expect(mapped.jalur_pendaftaran).toBeNull();
    expect(mapped.deskripsi_kebutuhan_khusus).toBeNull();
  });

  it('builds canonical dedup keys for NIK and normalized name+DOB', () => {
    expect(buildPendaftarNikKey('3312010101190001')).toBe('nik:3312010101190001');
    expect(buildPendaftarNameDobKey('  Aisyah   Putri ', '2019-05-10')).toBe(
      'name_dob:aisyah putri|2019-05-10',
    );
  });

  it('normalizes valid row with full biodata, sanitizing placeholders without apostrophe prefix', () => {
    const res = normalizeAndValidatePendaftarOfflineRow(2, {
      nomor_induk: "'3312010101190001",
      nama_lengkap: '=Aisyah Putri',
      nama_panggilan: '-',
      jenis_kelamin: 'P',
      tempat_lahir: 'Wonogiri',
      tanggal_lahir: '10 Mei 2019',
      agama: '--',
      kewarganegaraan: 'wni',
      anak_ke: '2',
      jumlah_saudara_kandung: '1',
      berat_badan: '20',
      tinggi_badan: '115',
      golongan_darah: 'belum tahu',
      kebutuhan_khusus: 'Speech Delay, ADHD',
      nomor_telepon: '0812-3456-7890',
      email: 'ortu@example.com',
      wali_telepon: '+62 811 2233 4455',
      jalur_pendaftaran: 'luring',
      status_pendaftaran: 'Menunggu Persetujuan',
      diterima_pada_tanggal: '2026-07-01',
    });

    expect(res.status).toBe('valid');
    expect(res.errors).toEqual([]);
    expect(res.data.nomor_induk).toBe('3312010101190001');
    expect(res.data.nama_lengkap).toBe('Aisyah Putri');
    expect(res.data.nama_lengkap.startsWith("'")).toBe(false);
    expect(res.data.nama_panggilan).toBeNull();
    expect(res.data.jenis_kelamin).toBe('Perempuan');
    expect(res.data.tanggal_lahir).toBe('2019-05-10');
    expect(res.data.agama).toBeNull();
    expect(res.data.kewarganegaraan).toBe('WNI');
    expect(res.data.anak_ke).toBe(2);
    expect(res.data.jumlah_saudara_kandung).toBe(1);
    expect(res.data.berat_badan).toBe(20);
    expect(res.data.tinggi_badan).toBe(115);
    expect(res.data.golongan_darah).toBe('Tidak Tahu');
    expect(res.data.hasExplicitKebutuhanKhusus).toBe(true);
    expect(res.data.memiliki_kebutuhan_khusus).toBe(true);
    expect(res.data.jenis_kebutuhan_khusus).toEqual(['Speech Delay', 'ADHD']);
    expect(res.data.nomor_telepon).toBe('081234567890');
    expect(res.data.wali_telepon).toBe('+6281122334455');
    expect(res.data.hasExplicitJalur).toBe(true);
    expect(res.data.jalur_pendaftaran).toBe('Offline');
    expect(res.data.hasExplicitStatus).toBe(true);
    expect(res.data.status_pendaftaran).toBe('Menunggu Konfirmasi');
    expect(res.data.diterima_pada_tanggal).toBe('2026-07-01');
  });

  it('allows Akun Dibuat statelessly with hasExplicitStatus: true for DB-aware validation', () => {
    const res = normalizeAndValidatePendaftarOfflineRow(3, {
      nomor_induk: '3312010101190002',
      nama_lengkap: 'Budi Santoso',
      status_pendaftaran: 'Akun Dibuat',
    });

    expect(res.status).toBe('valid');
    expect(res.errors).toEqual([]);
    expect(res.data.hasExplicitStatus).toBe(true);
    expect(res.data.status_pendaftaran).toBe('Akun Dibuat');
  });

  it('handles kebutuhan_khusus variants accurately', () => {
    const blank = normalizeAndValidatePendaftarOfflineRow(2, {
      nama_lengkap: 'A',
      kebutuhan_khusus: '-',
    });
    expect(blank.data.hasExplicitKebutuhanKhusus).toBe(false);
    expect(blank.data.memiliki_kebutuhan_khusus).toBeNull();
    expect(blank.data.jenis_kebutuhan_khusus).toBeNull();

    const none = normalizeAndValidatePendaftarOfflineRow(3, {
      nama_lengkap: 'B',
      kebutuhan_khusus: 'Tidak Ada',
    });
    expect(none.data.hasExplicitKebutuhanKhusus).toBe(true);
    expect(none.data.memiliki_kebutuhan_khusus).toBe(false);
    expect(none.data.jenis_kebutuhan_khusus).toEqual([]);

    const unspecified = normalizeAndValidatePendaftarOfflineRow(4, {
      nama_lengkap: 'C',
      kebutuhan_khusus: 'Ada (Belum dirinci)',
    });
    expect(unspecified.data.hasExplicitKebutuhanKhusus).toBe(true);
    expect(unspecified.data.memiliki_kebutuhan_khusus).toBe(true);
    expect(unspecified.data.jenis_kebutuhan_khusus).toEqual([]);
  });

  it('rejects invalid NIK, gender, email, integer bounds, kewarganegaraan, golongan_darah, jalur, and status', () => {
    const res = normalizeAndValidatePendaftarOfflineRow(4, {
      nomor_induk: '3.31201E+15',
      nama_lengkap: 'Budi',
      jenis_kelamin: 'X',
      anak_ke: '25',
      jumlah_saudara_kandung: '-1',
      berat_badan: '2',
      tinggi_badan: '300',
      email: 'bukan-email',
      kewarganegaraan: 'Alien',
      golongan_darah: 'Z',
      jalur_pendaftaran: 'Telepati',
      status_pendaftaran: 'Sedang Dipikir',
    });

    expect(res.status).toBe('error');
    expect(res.errors.length).toBeGreaterThanOrEqual(10);
  });

  it('adds warning when both NIK and tanggal_lahir are empty', () => {
    const res = normalizeAndValidatePendaftarOfflineRow(5, {
      nama_lengkap: 'Tanpa Kunci',
    });

    expect(res.status).toBe('valid');
    expect(res.warnings).toContain(
      'NIK dan tanggal lahir kosong; deteksi duplikat otomatis dilewati untuk baris ini.',
    );
  });

  it('maps L -> Laki-laki and Online synonyms properly', () => {
    const res = normalizeAndValidatePendaftarOfflineRow(6, {
      nama_lengkap: 'Raka',
      jenis_kelamin: 'Laki-laki',
      jalur_pendaftaran: 'daring',
      status_pendaftaran: 'lulus',
    });

    expect(res.status).toBe('valid');
    expect(res.data.jenis_kelamin).toBe('Laki-laki');
    expect(res.data.jalur_pendaftaran).toBe('Online');
    expect(res.data.status_pendaftaran).toBe('Diterima');
  });

  it('deduplicates in-file rows by NIK priority and falls back to name+DOB', () => {
    const rows = [
      normalizeAndValidatePendaftarOfflineRow(2, {
        nomor_induk: '3312010101190001',
        nama_lengkap: 'Aisyah',
        tanggal_lahir: '2019-01-01',
      }),
      normalizeAndValidatePendaftarOfflineRow(3, {
        nomor_induk: '3312010101190001',
        nama_lengkap: 'Aisyah Lain',
        tanggal_lahir: '2019-02-02',
      }),
      normalizeAndValidatePendaftarOfflineRow(4, {
        nama_lengkap: 'Budi',
        tanggal_lahir: '2019-03-03',
      }),
      normalizeAndValidatePendaftarOfflineRow(5, {
        nama_lengkap: '  budi  ',
        tanggal_lahir: '2019-03-03',
      }),
      normalizeAndValidatePendaftarOfflineRow(6, {
        nama_lengkap: 'Tanpa Kunci',
      }),
      normalizeAndValidatePendaftarOfflineRow(7, {
        nama_lengkap: 'Tanpa Kunci',
      }),
    ];

    const deduped = applyPendaftarInFileDeduplication(rows);
    expect(deduped[0].status).toBe('valid');
    expect(deduped[1].status).toBe('error');
    expect(deduped[1].errors).toContain(
      'Duplikat pendaftar dengan baris #2 di dalam file.',
    );
    expect(deduped[2].status).toBe('valid');
    expect(deduped[3].status).toBe('error');
    expect(deduped[3].errors).toContain(
      'Duplikat pendaftar dengan baris #4 di dalam file.',
    );
    expect(deduped[4].status).toBe('valid');
    expect(deduped[5].status).toBe('valid');
  });
});
