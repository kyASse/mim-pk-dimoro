import {
  downloadCsvFile,
  sanitizeSpreadsheetFormulaForExport,
  writeSpreadsheetFile,
  type SpreadsheetSheetData,
} from '@/lib/import/spreadsheet';

export const PENDAFTAR_CSV_HEADERS = [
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
];

export const EMIS_DAPODIK_HEADERS = [
  'No',
  'ID Registrasi',
  'NIK / No. Induk',
  'Nama Lengkap Siswa',
  'Nama Panggilan',
  'Jenis Kelamin',
  'Tempat Lahir',
  'Tanggal Lahir',
  'Agama',
  'Kewarganegaraan',
  'Anak Ke',
  'Jumlah Saudara',
  'Status Anak',
  'Bahasa Sehari-hari',
  'Berat Badan (kg)',
  'Tinggi Badan (cm)',
  'Golongan Darah',
  'Asal TK/RA',
  'Kebutuhan Khusus',
  'Alamat Lengkap Siswa',
  'Jarak ke Madrasah',
  'Transportasi',
  'No. Telepon / WhatsApp',
  'Email Orang Tua',
  'Nama Ayah Kandung',
  'Pendidikan Ayah',
  'Pekerjaan Ayah',
  'Nama Ibu Kandung',
  'Pendidikan Ibu',
  'Pekerjaan Ibu',
  'Penghasilan Orang Tua',
  'Alamat Orang Tua',
  'Nama Wali',
  'Hubungan Wali',
  'Pendidikan Wali',
  'Pekerjaan Wali',
  'No. Telepon Wali',
  'Alamat Wali',
  'Hobi',
  'Cita-cita',
  'Status Pendaftaran',
  'Diterima di Kelas',
  'Tanggal Diterima',
  'Tanggal Pendaftaran',
];

function safeText(value: unknown, fallback = '-'): string {
  if (value === null || value === undefined || value === '') {
    return fallback;
  }
  const str = String(value);
  if (!str.replace(/^ +/, '')) {
    return fallback;
  }
  return sanitizeSpreadsheetFormulaForExport(str);
}

function safeNumberOrDash(value: unknown): string | number {
  if (typeof value === 'number' && !Number.isNaN(value)) {
    return value;
  }
  if (value === null || value === undefined || value === '') {
    return '-';
  }
  return sanitizeSpreadsheetFormulaForExport(String(value));
}

function formatDateId(value: unknown): string {
  if (typeof value !== 'string' && !(value instanceof Date)) {
    return '-';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '-';
  }
  return date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatKebutuhanKhusus(
  hasSpecialNeeds: unknown,
  rawList: unknown
): string {
  if (!hasSpecialNeeds) {
    return 'Tidak Ada';
  }

  let list: unknown[] = [];
  if (Array.isArray(rawList)) {
    list = rawList;
  } else if (typeof rawList === 'string') {
    try {
      const parsed: unknown = JSON.parse(rawList || '[]');
      list = Array.isArray(parsed) ? parsed : [];
    } catch {
      list = [];
    }
  }

  const text = list.length > 0 ? list.map(String).join(', ') : 'Ada (Belum dirinci)';
  return sanitizeSpreadsheetFormulaForExport(text);
}

export function prepareEmisDapodikRows(
  pendaftarList: Array<Record<string, unknown>>,
  regIdMap: Map<string, string>
): Array<Array<string | number>> {
  return pendaftarList.map((item, index) => {
    const idKey = typeof item.id === 'string' ? item.id : '';
    const regId =
      regIdMap.get(idKey) || `MIM-2026-${String(index + 1).padStart(3, '0')}`;
    const rawGender = item.jenis_kelamin;
    const gender =
      rawGender === 'L'
        ? 'Laki-laki'
        : rawGender === 'P'
        ? 'Perempuan'
        : safeText(rawGender);

    return [
      index + 1,
      sanitizeSpreadsheetFormulaForExport(regId),
      safeText(item.nomor_induk),
      safeText(item.nama_lengkap),
      safeText(item.nama_panggilan),
      gender,
      safeText(item.tempat_lahir),
      formatDateId(item.tanggal_lahir),
      safeText(item.agama, 'Islam'),
      safeText(item.kewarganegaraan, 'WNI'),
      safeNumberOrDash(item.anak_ke),
      safeNumberOrDash(item.jumlah_saudara_kandung),
      safeText(item.status_anak),
      safeText(item.bahasa_sehari_hari),
      safeNumberOrDash(item.berat_badan),
      safeNumberOrDash(item.tinggi_badan),
      safeText(item.golongan_darah),
      safeText(item.tk_asal),
      formatKebutuhanKhusus(
        item.memiliki_kebutuhan_khusus,
        item.jenis_kebutuhan_khusus
      ),
      safeText(item.alamat_lengkap),
      safeText(item.jarak_tempat_tinggal),
      safeText(item.transportasi),
      safeText(item.nomor_telepon),
      safeText(item.email),
      safeText(item.nama_ayah_kandung),
      safeText(item.pendidikan_ayah),
      safeText(item.pekerjaan_ayah),
      safeText(item.nama_ibu_kandung),
      safeText(item.pendidikan_ibu),
      safeText(item.pekerjaan_ibu),
      safeText(item.gaji_orang_tua),
      safeText(item.alamat_orang_tua),
      safeText(item.wali_nama),
      safeText(item.wali_hubungan),
      safeText(item.wali_pendidikan),
      safeText(item.wali_pekerjaan),
      safeText(item.wali_telepon),
      safeText(item.wali_alamat),
      safeText(item.hobi),
      safeText(item.cita_cita),
      safeText(item.status_pendaftaran, 'Menunggu Persetujuan'),
      safeText(item.diterima_di_kelas),
      formatDateId(item.diterima_pada_tanggal),
      formatDateId(item.created_at),
    ];
  });
}

export async function exportToExcelEmisDapodik(
  pendaftarList: Array<Record<string, unknown>>,
  regIdMap: Map<string, string>,
  filenamePrefix = 'data_ppdb_emis_dapodik_mim_pk_dimoro'
): Promise<boolean> {
  if (pendaftarList.length === 0) return false;

  const rows = prepareEmisDapodikRows(pendaftarList, regIdMap);

  const sheet: SpreadsheetSheetData = {
    name: 'Data PPDB EMIS 4.0',
    columns: EMIS_DAPODIK_HEADERS.map((header) => ({
      width: Math.max(header.length + 4, 15),
    })),
    rows: [
      EMIS_DAPODIK_HEADERS.map((header) => ({
        value: header,
        fontWeight: 'bold',
        type: String,
      })),
      ...rows.map((row) =>
        row.map((cell) =>
          typeof cell === 'number'
            ? { value: cell, type: Number }
            : { value: cell, type: String }
        )
      ),
    ],
  };

  const today = new Date().toISOString().split('T')[0];
  await writeSpreadsheetFile([sheet], `${filenamePrefix}_${today}.xlsx`);
  return true;
}

export function preparePendaftarCsvRows(
  pendaftarList: Array<Record<string, unknown>>,
  regIdMap: Map<string, string>
): Array<Array<string | number>> {
  return pendaftarList.map((item, index) => {
    const idKey = typeof item.id === 'string' ? item.id : '';
    const regId = regIdMap.get(idKey) ?? '';
    const rawGender = item.jenis_kelamin;
    const gender =
      rawGender === 'L'
        ? 'Laki-laki'
        : rawGender === 'P'
        ? 'Perempuan'
        : safeText(rawGender);

    return [
      index + 1,
      safeText(regId),
      safeText(item.nomor_induk),
      safeText(item.nama_lengkap),
      gender,
      safeText(item.nama_ayah_kandung),
      safeText(item.nama_ibu_kandung),
      safeText(item.nomor_telepon),
      formatDateId(item.created_at),
      safeText(item.status_pendaftaran, 'Menunggu Persetujuan'),
    ];
  });
}

export function exportToCsvPendaftar(
  pendaftarList: Array<Record<string, unknown>>,
  regIdMap: Map<string, string>,
  filenamePrefix = 'pendaftar_mim_pk_dimoro'
): boolean {
  if (pendaftarList.length === 0) return false;

  const rows = preparePendaftarCsvRows(pendaftarList, regIdMap);
  const today = new Date().toISOString().split('T')[0];
  downloadCsvFile(PENDAFTAR_CSV_HEADERS, rows, `${filenamePrefix}_${today}.csv`);
  return true;
}
