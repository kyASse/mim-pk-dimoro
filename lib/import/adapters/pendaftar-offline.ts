import type { UserRole } from '@/lib/auth/types';
import {
  normalizeDateToIso,
  normalizeGender,
  normalizeNumericId,
  normalizePhoneNumber,
  sanitizeImportText,
  type NormalizeResult,
} from '@/lib/import/sanitizers';
import type { DryRunRowResult, ImportModuleConfig } from '@/lib/import/types';

export const PENDAFTAR_IMPORT_ALLOWED_ROLES: UserRole[] = [
  'super_admin',
  'admin',
  'admin_tu',
];

export type PendaftarStatusPendaftaran =
  | 'Menunggu Konfirmasi'
  | 'Diterima'
  | 'Revisi'
  | 'Ditolak'
  | 'Akun Dibuat';

export type PendaftarOfflineFieldKey =
  | 'nomor_induk'
  | 'nama_lengkap'
  | 'nama_panggilan'
  | 'jenis_kelamin'
  | 'tempat_lahir'
  | 'tanggal_lahir'
  | 'agama'
  | 'kewarganegaraan'
  | 'anak_ke'
  | 'jumlah_saudara_kandung'
  | 'status_anak'
  | 'bahasa_sehari_hari'
  | 'berat_badan'
  | 'tinggi_badan'
  | 'golongan_darah'
  | 'tk_asal'
  | 'kebutuhan_khusus'
  | 'deskripsi_kebutuhan_khusus'
  | 'hobi'
  | 'cita_cita'
  | 'alamat_lengkap'
  | 'jarak_tempat_tinggal'
  | 'transportasi'
  | 'nomor_telepon'
  | 'email'
  | 'nama_ayah_kandung'
  | 'pendidikan_ayah'
  | 'pekerjaan_ayah'
  | 'nama_ibu_kandung'
  | 'pendidikan_ibu'
  | 'pekerjaan_ibu'
  | 'gaji_orang_tua'
  | 'alamat_orang_tua'
  | 'wali_nama'
  | 'wali_hubungan'
  | 'wali_pendidikan'
  | 'wali_pekerjaan'
  | 'wali_telepon'
  | 'wali_alamat'
  | 'jalur_pendaftaran'
  | 'status_pendaftaran'
  | 'diterima_di_kelas'
  | 'diterima_pada_tanggal';

export interface PendaftarOfflineNormalizedRow {
  nomor_induk: string | null;
  nama_lengkap: string;
  nama_panggilan: string | null;
  jenis_kelamin: 'Laki-laki' | 'Perempuan' | null;
  tempat_lahir: string | null;
  tanggal_lahir: string | null;
  agama: string | null;
  kewarganegaraan: 'WNI' | 'WNA' | null;
  anak_ke: number | null;
  jumlah_saudara_kandung: number | null;
  status_anak: string | null;
  bahasa_sehari_hari: string | null;
  berat_badan: number | null;
  tinggi_badan: number | null;
  golongan_darah: 'A' | 'B' | 'AB' | 'O' | 'Tidak Tahu' | null;
  tk_asal: string | null;
  memiliki_kebutuhan_khusus: boolean | null;
  jenis_kebutuhan_khusus: string[] | null;
  hasExplicitKebutuhanKhusus: boolean;
  deskripsi_kebutuhan_khusus: string | null;
  hobi: string | null;
  cita_cita: string | null;
  alamat_lengkap: string | null;
  jarak_tempat_tinggal: string | null;
  transportasi: string | null;
  nomor_telepon: string | null;
  email: string | null;
  nama_ayah_kandung: string | null;
  pendidikan_ayah: string | null;
  pekerjaan_ayah: string | null;
  nama_ibu_kandung: string | null;
  pendidikan_ibu: string | null;
  pekerjaan_ibu: string | null;
  gaji_orang_tua: string | null;
  alamat_orang_tua: string | null;
  wali_nama: string | null;
  wali_hubungan: string | null;
  wali_pendidikan: string | null;
  wali_pekerjaan: string | null;
  wali_telepon: string | null;
  wali_alamat: string | null;
  jalur_pendaftaran: 'Offline' | 'Online' | null;
  hasExplicitJalur: boolean;
  status_pendaftaran: PendaftarStatusPendaftaran | null;
  hasExplicitStatus: boolean;
  diterima_di_kelas: string | null;
  diterima_pada_tanggal: string | null;
}

const MAX_NAMA_LENGTH = 160;
const MAX_EMAIL_LENGTH = 254;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EMPTY_PLACEHOLDER_REGEX = /^-{1,3}$/;
const SCIENTIFIC_NOTATION_REGEX = /\d[eE][+-]?\d/;

const STATUS_PENDAFTARAN_MAP: Record<string, PendaftarStatusPendaftaran> = {
  'menunggu konfirmasi': 'Menunggu Konfirmasi',
  'menunggu persetujuan': 'Menunggu Konfirmasi',
  menunggu: 'Menunggu Konfirmasi',
  pending: 'Menunggu Konfirmasi',
  diterima: 'Diterima',
  lulus: 'Diterima',
  accepted: 'Diterima',
  revisi: 'Revisi',
  'validasi ulang': 'Revisi',
  'perlu revisi': 'Revisi',
  ditolak: 'Ditolak',
  reject: 'Ditolak',
  'tidak diterima': 'Ditolak',
  'akun dibuat': 'Akun Dibuat',
};

const JALUR_MAP: Record<string, 'Offline' | 'Online'> = {
  offline: 'Offline',
  luring: 'Offline',
  'tatap muka': 'Offline',
  langsung: 'Offline',
  online: 'Online',
  daring: 'Online',
  web: 'Online',
  portal: 'Online',
};

const GOLONGAN_DARAH_MAP: Record<string, 'A' | 'B' | 'AB' | 'O' | 'Tidak Tahu'> = {
  a: 'A',
  b: 'B',
  ab: 'AB',
  o: 'O',
  'tidak tahu': 'Tidak Tahu',
  'belum tahu': 'Tidak Tahu',
};

const KEBUTUHAN_KHUSUS_NONE_TOKENS = new Set(['tidak ada', 'tidak', 'none']);

export const PENDAFTAR_OFFLINE_IMPORT_CONFIG: ImportModuleConfig<PendaftarOfflineFieldKey> = {
  moduleId: 'pendaftar-offline',
  title: 'Import Pendaftar PPDB Offline',
  templateFilename: 'template-import-pendaftar-ppdb-offline.xlsx',
  sheetName: 'Template Data',
  maxRows: 2000,
  chunkSize: 50,
  guideNotes: [
    'Kolom wajib: Nama Lengkap Siswa. Kolom lainnya bersifat opsional namun NIK dan Tanggal Lahir sangat disarankan untuk deteksi duplikat.',
    'Format NIK harus berupa teks 16 digit angka (tanpa notasi ilmiah Excel seperti 3.31E+15).',
    'Format tanggal yang didukung: YYYY-MM-DD, DD/MM/YYYY, DD.MM.YYYY, nama bulan Indonesia (mis. 10 Mei 2019), atau tanggal asli Excel.',
    'Nilai default saat tambah baru (INSERT): Agama = "Islam", Kewarganegaraan = "WNI", Jalur = "Offline", Status = "Menunggu Konfirmasi".',
    'Status "Akun Dibuat" tidak dapat dibuat atau diubah dari spreadsheet. Re-import data pendaftar yang sudah berstatus "Akun Dibuat" tetap diperbolehkan untuk memperbarui biodata non-kosong tanpa mengubah status.',
    'Placeholder kosong seperti "-", "--", atau "---" akan diperlakukan sebagai kosong dan tidak menimpa data lama saat mode Perbarui.',
  ],
  fields: [
    // Identitas Siswa (20)
    {
      key: 'nomor_induk',
      label: 'NIK / No. Induk',
      required: false,
      description: 'NIK 16 digit calon siswa.',
      aliases: ['nik / no. induk', 'nik', 'no nik', 'nomor induk', 'nik siswa'],
      exampleValues: ['3312010101190001', '3312010101190002'],
      formatHint: 'Teks 16 digit angka',
    },
    {
      key: 'nama_lengkap',
      label: 'Nama Lengkap Siswa',
      required: true,
      description: 'Nama lengkap calon siswa sesuai akta kelahiran/KK.',
      aliases: [
        'nama lengkap siswa',
        'nama lengkap',
        'nama siswa',
        'nama calon siswa',
        'nama',
      ],
      exampleValues: ['Aisyah Putri Rahma', 'Budi Santoso'],
      formatHint: 'Teks wajib, maks. 160 karakter',
    },
    {
      key: 'nama_panggilan',
      label: 'Nama Panggilan',
      required: false,
      description: 'Nama panggilan sehari-hari siswa.',
      aliases: ['nama panggilan', 'panggilan'],
      exampleValues: ['Aisyah', 'Budi'],
    },
    {
      key: 'jenis_kelamin',
      label: 'Jenis Kelamin',
      required: false,
      description: 'Jenis kelamin siswa.',
      aliases: ['jenis kelamin', 'jk', 'l/p', 'gender'],
      exampleValues: ['Perempuan', 'Laki-laki'],
      formatHint: 'L / P / Laki-laki / Perempuan',
    },
    {
      key: 'tempat_lahir',
      label: 'Tempat Lahir',
      required: false,
      description: 'Kota atau kabupaten tempat lahir siswa.',
      aliases: ['tempat lahir', 'tmp lahir', 'kota lahir'],
      exampleValues: ['Wonogiri', 'Surakarta'],
    },
    {
      key: 'tanggal_lahir',
      label: 'Tanggal Lahir',
      required: false,
      description: 'Tanggal lahir siswa.',
      aliases: ['tanggal lahir', 'tgl lahir', 'date of birth'],
      exampleValues: ['2019-05-10', '2019-08-17'],
      formatHint: 'YYYY-MM-DD atau DD/MM/YYYY',
    },
    {
      key: 'agama',
      label: 'Agama',
      required: false,
      description: 'Agama siswa (default Islam saat tambah baru).',
      aliases: ['agama', 'religion'],
      exampleValues: ['Islam', 'Islam'],
    },
    {
      key: 'kewarganegaraan',
      label: 'Kewarganegaraan',
      required: false,
      description: 'Kewarganegaraan siswa (WNI/WNA).',
      aliases: ['kewarganegaraan', 'warga negara'],
      exampleValues: ['WNI', 'WNI'],
      formatHint: 'WNI atau WNA',
    },
    {
      key: 'anak_ke',
      label: 'Anak Ke',
      required: false,
      description: 'Urutan kelahiran anak dalam keluarga.',
      aliases: ['anak ke', 'anak ke-'],
      exampleValues: ['1', '2'],
      formatHint: 'Bilangan bulat 1–20',
    },
    {
      key: 'jumlah_saudara_kandung',
      label: 'Jumlah Saudara',
      required: false,
      description: 'Jumlah saudara kandung siswa.',
      aliases: ['jumlah saudara', 'jumlah saudara kandung', 'jml saudara'],
      exampleValues: ['1', '2'],
      formatHint: 'Bilangan bulat 0–20',
    },
    {
      key: 'status_anak',
      label: 'Status Anak',
      required: false,
      description: 'Status anak dalam keluarga (mis. Kandung/Tiri/Angkat).',
      aliases: ['status anak', 'status dalam keluarga'],
      exampleValues: ['Kandung', 'Kandung'],
    },
    {
      key: 'bahasa_sehari_hari',
      label: 'Bahasa Sehari-hari',
      required: false,
      description: 'Bahasa yang digunakan siswa sehari-hari.',
      aliases: ['bahasa sehari-hari', 'bahasa'],
      exampleValues: ['Indonesia / Jawa', 'Indonesia'],
    },
    {
      key: 'berat_badan',
      label: 'Berat Badan (kg)',
      required: false,
      description: 'Berat badan siswa dalam kilogram.',
      aliases: ['berat badan (kg)', 'berat badan', 'bb'],
      exampleValues: ['20', '22'],
      formatHint: 'Bilangan bulat 5–150',
    },
    {
      key: 'tinggi_badan',
      label: 'Tinggi Badan (cm)',
      required: false,
      description: 'Tinggi badan siswa dalam sentimeter.',
      aliases: ['tinggi badan (cm)', 'tinggi badan', 'tb'],
      exampleValues: ['115', '120'],
      formatHint: 'Bilangan bulat 40–220',
    },
    {
      key: 'golongan_darah',
      label: 'Golongan Darah',
      required: false,
      description: 'Golongan darah siswa.',
      aliases: ['golongan darah', 'gol darah'],
      exampleValues: ['O', 'Tidak Tahu'],
      formatHint: 'A / B / AB / O / Tidak Tahu',
    },
    {
      key: 'tk_asal',
      label: 'Asal TK/RA',
      required: false,
      description: 'Nama TK/RA/PAUD asal siswa.',
      aliases: ['asal tk/ra', 'tk asal', 'asal sekolah', 'sekolah asal', 'ra asal'],
      exampleValues: ['TK ABA 1 Dimoro', 'RA Al-Ikhlas'],
    },
    {
      key: 'kebutuhan_khusus',
      label: 'Kebutuhan Khusus',
      required: false,
      description: 'Daftar kebutuhan khusus dipisahkan koma atau "Tidak Ada".',
      aliases: ['kebutuhan khusus', 'jenis kebutuhan khusus'],
      exampleValues: ['Tidak Ada', 'Speech Delay, ADHD'],
    },
    {
      key: 'deskripsi_kebutuhan_khusus',
      label: 'Deskripsi Kebutuhan Khusus',
      required: false,
      description: 'Catatan tambahan terkait kebutuhan khusus siswa.',
      aliases: [
        'deskripsi kebutuhan khusus',
        'detail kebutuhan khusus',
        'catatan kebutuhan khusus',
      ],
      exampleValues: ['', 'Memerlukan pendampingan bicara ringan'],
    },
    {
      key: 'hobi',
      label: 'Hobi',
      required: false,
      description: 'Hobi atau kegemaran siswa.',
      aliases: ['hobi', 'hobby', 'kegemaran'],
      exampleValues: ['Membaca', 'Menggambar'],
    },
    {
      key: 'cita_cita',
      label: 'Cita-cita',
      required: false,
      description: 'Cita-cita siswa.',
      aliases: ['cita-cita', 'cita cita'],
      exampleValues: ['Dokter', 'Guru'],
    },
    // Alamat & Kontak (5)
    {
      key: 'alamat_lengkap',
      label: 'Alamat Lengkap Siswa',
      required: false,
      description: 'Alamat lengkap tempat tinggal siswa.',
      aliases: ['alamat lengkap siswa', 'alamat lengkap', 'alamat siswa', 'alamat'],
      exampleValues: ['Dusun Dimoro RT 01/02', 'Jl. Melati No. 5'],
    },
    {
      key: 'jarak_tempat_tinggal',
      label: 'Jarak ke Madrasah',
      required: false,
      description: 'Estimasi jarak rumah siswa ke madrasah.',
      aliases: ['jarak ke madrasah', 'jarak tempat tinggal', 'jarak rumah'],
      exampleValues: ['1 km', '500 m'],
    },
    {
      key: 'transportasi',
      label: 'Transportasi',
      required: false,
      description: 'Moda transportasi yang digunakan siswa ke madrasah.',
      aliases: ['transportasi', 'alat transportasi', 'moda transportasi'],
      exampleValues: ['Sepeda Motor', 'Jalan Kaki'],
    },
    {
      key: 'nomor_telepon',
      label: 'No. Telepon / WhatsApp',
      required: false,
      description: 'Nomor telepon atau WhatsApp aktif orang tua.',
      aliases: [
        'no. telepon / whatsapp',
        'no telepon',
        'nomor telepon',
        'no hp',
        'no wa',
        'whatsapp',
      ],
      exampleValues: ['081234567890', '085612345678'],
      formatHint: 'Awalan 0, 08, 62, atau +62',
    },
    {
      key: 'email',
      label: 'Email Orang Tua',
      required: false,
      description: 'Alamat email aktif orang tua.',
      aliases: ['email orang tua', 'email', 'e-mail', 'alamat email'],
      exampleValues: ['ortu1@example.com', 'ortu2@example.com'],
    },
    // Orang Tua (8)
    {
      key: 'nama_ayah_kandung',
      label: 'Nama Ayah Kandung',
      required: false,
      description: 'Nama lengkap ayah kandung siswa.',
      aliases: ['nama ayah kandung', 'nama ayah', 'ayah'],
      exampleValues: ['Ahmad Fauzi', 'Slamet Riyadi'],
    },
    {
      key: 'pendidikan_ayah',
      label: 'Pendidikan Ayah',
      required: false,
      description: 'Pendidikan terakhir ayah.',
      aliases: ['pendidikan ayah', 'pend ayah'],
      exampleValues: ['S1', 'SMA'],
    },
    {
      key: 'pekerjaan_ayah',
      label: 'Pekerjaan Ayah',
      required: false,
      description: 'Pekerjaan utama ayah.',
      aliases: ['pekerjaan ayah', 'kerja ayah'],
      exampleValues: ['Wiraswasta', 'Guru'],
    },
    {
      key: 'nama_ibu_kandung',
      label: 'Nama Ibu Kandung',
      required: false,
      description: 'Nama lengkap ibu kandung siswa.',
      aliases: ['nama ibu kandung', 'nama ibu', 'ibu'],
      exampleValues: ['Siti Rahmawati', 'Dewi Lestari'],
    },
    {
      key: 'pendidikan_ibu',
      label: 'Pendidikan Ibu',
      required: false,
      description: 'Pendidikan terakhir ibu.',
      aliases: ['pendidikan ibu', 'pend ibu'],
      exampleValues: ['S1', 'SMA'],
    },
    {
      key: 'pekerjaan_ibu',
      label: 'Pekerjaan Ibu',
      required: false,
      description: 'Pekerjaan utama ibu.',
      aliases: ['pekerjaan ibu', 'kerja ibu'],
      exampleValues: ['Ibu Rumah Tangga', 'Pedagang'],
    },
    {
      key: 'gaji_orang_tua',
      label: 'Penghasilan Orang Tua',
      required: false,
      description: 'Rentang penghasilan orang tua per bulan.',
      aliases: ['penghasilan orang tua', 'gaji orang tua', 'penghasilan'],
      exampleValues: ['Rp 2.000.000 - Rp 3.000.000', 'Rp 3.000.000 - Rp 5.000.000'],
    },
    {
      key: 'alamat_orang_tua',
      label: 'Alamat Orang Tua',
      required: false,
      description: 'Alamat domisili orang tua.',
      aliases: ['alamat orang tua', 'alamat ortu'],
      exampleValues: ['Dusun Dimoro RT 01/02', 'Jl. Melati No. 5'],
    },
    // Wali (6)
    {
      key: 'wali_nama',
      label: 'Nama Wali',
      required: false,
      description: 'Nama lengkap wali siswa (jika ada).',
      aliases: ['nama wali', 'wali nama'],
      exampleValues: ['', 'H. Sulaiman'],
    },
    {
      key: 'wali_hubungan',
      label: 'Hubungan Wali',
      required: false,
      description: 'Hubungan wali dengan siswa.',
      aliases: ['hubungan wali', 'status wali'],
      exampleValues: ['', 'Kakek'],
    },
    {
      key: 'wali_pendidikan',
      label: 'Pendidikan Wali',
      required: false,
      description: 'Pendidikan terakhir wali.',
      aliases: ['pendidikan wali', 'pend wali'],
      exampleValues: ['', 'SMA'],
    },
    {
      key: 'wali_pekerjaan',
      label: 'Pekerjaan Wali',
      required: false,
      description: 'Pekerjaan wali.',
      aliases: ['pekerjaan wali', 'kerja wali'],
      exampleValues: ['', 'Pensiunan'],
    },
    {
      key: 'wali_telepon',
      label: 'No. Telepon Wali',
      required: false,
      description: 'Nomor telepon aktif wali.',
      aliases: ['no. telepon wali', 'telepon wali', 'no hp wali', 'wali telepon'],
      exampleValues: ['', '081398765432'],
    },
    {
      key: 'wali_alamat',
      label: 'Alamat Wali',
      required: false,
      description: 'Alamat domisili wali.',
      aliases: ['alamat wali', 'wali alamat'],
      exampleValues: ['', 'Jl. Mawar No. 10'],
    },
    // Administrasi PPDB (4)
    {
      key: 'jalur_pendaftaran',
      label: 'Jalur Pendaftaran',
      required: false,
      description: 'Jalur pendaftaran (Offline/Online). Default Offline saat tambah baru.',
      aliases: ['jalur pendaftaran', 'jalur', 'sumber pendaftaran'],
      exampleValues: ['Offline', 'Online'],
      formatHint: 'Offline atau Online',
    },
    {
      key: 'status_pendaftaran',
      label: 'Status Pendaftaran',
      required: false,
      description: 'Status proses PPDB. Default Menunggu Konfirmasi saat tambah baru.',
      aliases: ['status pendaftaran', 'status'],
      exampleValues: ['Menunggu Konfirmasi', 'Diterima'],
      formatHint: 'Menunggu Konfirmasi / Diterima / Revisi / Ditolak',
    },
    {
      key: 'diterima_di_kelas',
      label: 'Diterima di Kelas',
      required: false,
      description: 'Kelas penempatan jika pendaftar diterima.',
      aliases: ['diterima di kelas', 'kelas diterima'],
      exampleValues: ['', 'Kelas 1'],
    },
    {
      key: 'diterima_pada_tanggal',
      label: 'Tanggal Diterima',
      required: false,
      description: 'Tanggal penerimaan pendaftar.',
      aliases: ['tanggal diterima', 'tgl diterima', 'diterima pada tanggal'],
      exampleValues: ['', '2026-07-01'],
      formatHint: 'YYYY-MM-DD atau DD/MM/YYYY',
    },
  ],
};

function toSnapshotValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10);
  }
  return String(value).replace(/[\r\n\t]+/g, ' ').trim();
}

function buildRawSnapshot(raw: Record<string, unknown>): Record<string, string> {
  const snapshot: Record<string, string> = {};
  for (const field of PENDAFTAR_OFFLINE_IMPORT_CONFIG.fields) {
    snapshot[field.key] = toSnapshotValue(raw[field.key]);
  }
  return snapshot;
}

function optionalText(value: unknown): string | null {
  const cleaned = sanitizeImportText(value);
  return cleaned || null;
}

function parseBoundedInteger(
  value: unknown,
  min: number,
  max: number,
  label: string,
): NormalizeResult<number | null> {
  if (value === null || value === undefined) {
    return { ok: true, value: null };
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value) || !Number.isInteger(value)) {
      return { ok: false, error: `${label} harus berupa bilangan bulat.` };
    }
    if (value < min || value > max) {
      return { ok: false, error: `${label} harus antara ${min} dan ${max}.` };
    }
    return { ok: true, value };
  }

  const raw = String(value).replace(/[\r\n\t]+/g, ' ').trim().replace(/^'+/, '').trim();
  if (!raw || EMPTY_PLACEHOLDER_REGEX.test(raw)) {
    return { ok: true, value: null };
  }

  if (SCIENTIFIC_NOTATION_REGEX.test(raw) || !/^-?\d+$/.test(raw)) {
    return { ok: false, error: `${label} harus berupa bilangan bulat.` };
  }

  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    return { ok: false, error: `${label} harus antara ${min} dan ${max}.` };
  }

  return { ok: true, value: parsed };
}

function parseKewarganegaraan(value: unknown): NormalizeResult<'WNI' | 'WNA' | null> {
  const cleaned = sanitizeImportText(value);
  if (!cleaned) return { ok: true, value: null };
  const token = cleaned.toLowerCase();
  if (token === 'wni') return { ok: true, value: 'WNI' };
  if (token === 'wna') return { ok: true, value: 'WNA' };
  return {
    ok: false,
    error: `Kewarganegaraan tidak dikenali: "${cleaned}". Gunakan WNI atau WNA.`,
  };
}

function parseGolonganDarah(
  value: unknown,
): NormalizeResult<'A' | 'B' | 'AB' | 'O' | 'Tidak Tahu' | null> {
  const cleaned = sanitizeImportText(value);
  if (!cleaned) return { ok: true, value: null };
  const mapped = GOLONGAN_DARAH_MAP[cleaned.toLowerCase()];
  if (mapped) return { ok: true, value: mapped };
  return {
    ok: false,
    error: `Golongan darah tidak dikenali: "${cleaned}". Gunakan A, B, AB, O, atau Tidak Tahu.`,
  };
}

function parseJalurPendaftaran(
  value: unknown,
): NormalizeResult<{ value: 'Offline' | 'Online' | null; explicit: boolean }> {
  const cleaned = sanitizeImportText(value);
  if (!cleaned) return { ok: true, value: { value: null, explicit: false } };
  const mapped = JALUR_MAP[cleaned.toLowerCase()];
  if (mapped) return { ok: true, value: { value: mapped, explicit: true } };
  return {
    ok: false,
    error: `Jalur pendaftaran tidak dikenali: "${cleaned}". Gunakan Offline atau Online.`,
  };
}

function parseStatusPendaftaran(
  value: unknown,
): NormalizeResult<{
  value: PendaftarStatusPendaftaran | null;
  explicit: boolean;
}> {
  const cleaned = sanitizeImportText(value);
  if (!cleaned) return { ok: true, value: { value: null, explicit: false } };
  const mapped = STATUS_PENDAFTARAN_MAP[cleaned.toLowerCase()];
  if (mapped) return { ok: true, value: { value: mapped, explicit: true } };
  return {
    ok: false,
    error: `Status pendaftaran tidak dikenali: "${cleaned}".`,
  };
}

function parseKebutuhanKhusus(value: unknown): {
  hasExplicitKebutuhanKhusus: boolean;
  memiliki_kebutuhan_khusus: boolean | null;
  jenis_kebutuhan_khusus: string[] | null;
} {
  const cleaned = sanitizeImportText(value);
  if (!cleaned) {
    return {
      hasExplicitKebutuhanKhusus: false,
      memiliki_kebutuhan_khusus: null,
      jenis_kebutuhan_khusus: null,
    };
  }

  const lower = cleaned.toLowerCase();
  if (KEBUTUHAN_KHUSUS_NONE_TOKENS.has(lower)) {
    return {
      hasExplicitKebutuhanKhusus: true,
      memiliki_kebutuhan_khusus: false,
      jenis_kebutuhan_khusus: [],
    };
  }

  if (lower === 'ada (belum dirinci)') {
    return {
      hasExplicitKebutuhanKhusus: true,
      memiliki_kebutuhan_khusus: true,
      jenis_kebutuhan_khusus: [],
    };
  }

  const items = cleaned
    .split(',')
    .map((part) => sanitizeImportText(part))
    .filter((part) => part.length > 0);

  if (items.length === 0) {
    return {
      hasExplicitKebutuhanKhusus: false,
      memiliki_kebutuhan_khusus: null,
      jenis_kebutuhan_khusus: null,
    };
  }

  return {
    hasExplicitKebutuhanKhusus: true,
    memiliki_kebutuhan_khusus: true,
    jenis_kebutuhan_khusus: items,
  };
}

export function normalizePendaftarNameKey(nama: string): string {
  return nama.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function buildPendaftarNikKey(nik: string): string {
  return `nik:${nik}`;
}

export function buildPendaftarNameDobKey(
  nama: string,
  tanggalLahir: string,
): string {
  return `name_dob:${normalizePendaftarNameKey(nama)}|${tanggalLahir}`;
}

/**
 * Sanitizes, normalizes, and validates a single PPDB Offline import row.
 * Stateless parser accepts 'Akun Dibuat' with `hasExplicitStatus: true` so the
 * server action can apply DB-aware roundtrip rules.
 */
export function normalizeAndValidatePendaftarOfflineRow(
  rowNumber: number,
  raw: Record<string, unknown>,
): DryRunRowResult<PendaftarOfflineNormalizedRow> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const rawSnapshot = buildRawSnapshot(raw);

  const nikResult = normalizeNumericId(raw.nomor_induk, {
    expectedLength: 16,
    label: 'NIK',
  });
  let nomorInduk: string | null = null;
  if (!nikResult.ok) {
    errors.push(nikResult.error);
  } else {
    nomorInduk = nikResult.value;
  }

  const namaLengkap = sanitizeImportText(raw.nama_lengkap);
  if (!namaLengkap) {
    errors.push('Nama lengkap siswa wajib diisi.');
  } else if (namaLengkap.length > MAX_NAMA_LENGTH) {
    errors.push(`Nama lengkap siswa maksimal ${MAX_NAMA_LENGTH} karakter.`);
  }

  const genderResult = normalizeGender(raw.jenis_kelamin);
  let jenisKelamin: 'Laki-laki' | 'Perempuan' | null = null;
  if (!genderResult.ok) {
    errors.push(genderResult.error);
  } else if (genderResult.value === 'L') {
    jenisKelamin = 'Laki-laki';
  } else if (genderResult.value === 'P') {
    jenisKelamin = 'Perempuan';
  }

  const dobResult = normalizeDateToIso(raw.tanggal_lahir);
  let tanggalLahir: string | null = null;
  if (!dobResult.ok) {
    errors.push(dobResult.error);
  } else {
    tanggalLahir = dobResult.value;
  }

  const diterimaDateResult = normalizeDateToIso(raw.diterima_pada_tanggal);
  let diterimaPadaTanggal: string | null = null;
  if (!diterimaDateResult.ok) {
    errors.push(`Tanggal diterima tidak valid: ${diterimaDateResult.error}`);
  } else {
    diterimaPadaTanggal = diterimaDateResult.value;
  }

  const phoneResult = normalizePhoneNumber(raw.nomor_telepon);
  let nomorTelepon: string | null = null;
  if (!phoneResult.ok) {
    errors.push(phoneResult.error);
  } else {
    nomorTelepon = phoneResult.value;
  }

  const waliPhoneResult = normalizePhoneNumber(raw.wali_telepon);
  let waliTelepon: string | null = null;
  if (!waliPhoneResult.ok) {
    errors.push(`Nomor telepon wali tidak valid: ${waliPhoneResult.error}`);
  } else {
    waliTelepon = waliPhoneResult.value;
  }

  const emailCleaned = sanitizeImportText(raw.email);
  let email: string | null = null;
  if (emailCleaned) {
    if (emailCleaned.length > MAX_EMAIL_LENGTH || !EMAIL_REGEX.test(emailCleaned)) {
      errors.push(`Format email tidak valid: "${emailCleaned}".`);
    } else {
      email = emailCleaned;
    }
  }

  const kewarganegaraanResult = parseKewarganegaraan(raw.kewarganegaraan);
  let kewarganegaraan: 'WNI' | 'WNA' | null = null;
  if (!kewarganegaraanResult.ok) {
    errors.push(kewarganegaraanResult.error);
  } else {
    kewarganegaraan = kewarganegaraanResult.value;
  }

  const anakKeResult = parseBoundedInteger(raw.anak_ke, 1, 20, 'Anak ke');
  let anakKe: number | null = null;
  if (!anakKeResult.ok) {
    errors.push(anakKeResult.error);
  } else {
    anakKe = anakKeResult.value;
  }

  const jumlahSaudaraResult = parseBoundedInteger(
    raw.jumlah_saudara_kandung,
    0,
    20,
    'Jumlah saudara kandung',
  );
  let jumlahSaudaraKandung: number | null = null;
  if (!jumlahSaudaraResult.ok) {
    errors.push(jumlahSaudaraResult.error);
  } else {
    jumlahSaudaraKandung = jumlahSaudaraResult.value;
  }

  const beratBadanResult = parseBoundedInteger(
    raw.berat_badan,
    5,
    150,
    'Berat badan (kg)',
  );
  let beratBadan: number | null = null;
  if (!beratBadanResult.ok) {
    errors.push(beratBadanResult.error);
  } else {
    beratBadan = beratBadanResult.value;
  }

  const tinggiBadanResult = parseBoundedInteger(
    raw.tinggi_badan,
    40,
    220,
    'Tinggi badan (cm)',
  );
  let tinggiBadan: number | null = null;
  if (!tinggiBadanResult.ok) {
    errors.push(tinggiBadanResult.error);
  } else {
    tinggiBadan = tinggiBadanResult.value;
  }

  const golDarahResult = parseGolonganDarah(raw.golongan_darah);
  let golonganDarah: 'A' | 'B' | 'AB' | 'O' | 'Tidak Tahu' | null = null;
  if (!golDarahResult.ok) {
    errors.push(golDarahResult.error);
  } else {
    golonganDarah = golDarahResult.value;
  }

  const jalurResult = parseJalurPendaftaran(raw.jalur_pendaftaran);
  let jalurPendaftaran: 'Offline' | 'Online' | null = null;
  let hasExplicitJalur = false;
  if (!jalurResult.ok) {
    errors.push(jalurResult.error);
  } else {
    jalurPendaftaran = jalurResult.value.value;
    hasExplicitJalur = jalurResult.value.explicit;
  }

  const statusResult = parseStatusPendaftaran(raw.status_pendaftaran);
  let statusPendaftaran: PendaftarStatusPendaftaran | null = null;
  let hasExplicitStatus = false;
  if (!statusResult.ok) {
    errors.push(statusResult.error);
  } else {
    statusPendaftaran = statusResult.value.value;
    hasExplicitStatus = statusResult.value.explicit;
  }

  const kebutuhanKhusus = parseKebutuhanKhusus(raw.kebutuhan_khusus);

  if (errors.length === 0 && nomorInduk === null && tanggalLahir === null) {
    warnings.push(
      'NIK dan tanggal lahir kosong; deteksi duplikat otomatis dilewati untuk baris ini.',
    );
  }

  return {
    rowNumber,
    status: errors.length > 0 ? 'error' : 'valid',
    data: {
      nomor_induk: nomorInduk,
      nama_lengkap: namaLengkap,
      nama_panggilan: optionalText(raw.nama_panggilan),
      jenis_kelamin: jenisKelamin,
      tempat_lahir: optionalText(raw.tempat_lahir),
      tanggal_lahir: tanggalLahir,
      agama: optionalText(raw.agama),
      kewarganegaraan,
      anak_ke: anakKe,
      jumlah_saudara_kandung: jumlahSaudaraKandung,
      status_anak: optionalText(raw.status_anak),
      bahasa_sehari_hari: optionalText(raw.bahasa_sehari_hari),
      berat_badan: beratBadan,
      tinggi_badan: tinggiBadan,
      golongan_darah: golonganDarah,
      tk_asal: optionalText(raw.tk_asal),
      memiliki_kebutuhan_khusus: kebutuhanKhusus.memiliki_kebutuhan_khusus,
      jenis_kebutuhan_khusus: kebutuhanKhusus.jenis_kebutuhan_khusus,
      hasExplicitKebutuhanKhusus: kebutuhanKhusus.hasExplicitKebutuhanKhusus,
      deskripsi_kebutuhan_khusus: optionalText(raw.deskripsi_kebutuhan_khusus),
      hobi: optionalText(raw.hobi),
      cita_cita: optionalText(raw.cita_cita),
      alamat_lengkap: optionalText(raw.alamat_lengkap),
      jarak_tempat_tinggal: optionalText(raw.jarak_tempat_tinggal),
      transportasi: optionalText(raw.transportasi),
      nomor_telepon: nomorTelepon,
      email,
      nama_ayah_kandung: optionalText(raw.nama_ayah_kandung),
      pendidikan_ayah: optionalText(raw.pendidikan_ayah),
      pekerjaan_ayah: optionalText(raw.pekerjaan_ayah),
      nama_ibu_kandung: optionalText(raw.nama_ibu_kandung),
      pendidikan_ibu: optionalText(raw.pendidikan_ibu),
      pekerjaan_ibu: optionalText(raw.pekerjaan_ibu),
      gaji_orang_tua: optionalText(raw.gaji_orang_tua),
      alamat_orang_tua: optionalText(raw.alamat_orang_tua),
      wali_nama: optionalText(raw.wali_nama),
      wali_hubungan: optionalText(raw.wali_hubungan),
      wali_pendidikan: optionalText(raw.wali_pendidikan),
      wali_pekerjaan: optionalText(raw.wali_pekerjaan),
      wali_telepon: waliTelepon,
      wali_alamat: optionalText(raw.wali_alamat),
      jalur_pendaftaran: jalurPendaftaran,
      hasExplicitJalur,
      status_pendaftaran: statusPendaftaran,
      hasExplicitStatus,
      diterima_di_kelas: optionalText(raw.diterima_di_kelas),
      diterima_pada_tanggal: diterimaPadaTanggal,
    },
    errors,
    warnings,
    rawSnapshot,
  };
}

function getRowDedupPriorityKey(
  data: PendaftarOfflineNormalizedRow,
): string | null {
  if (data.nomor_induk) {
    return buildPendaftarNikKey(data.nomor_induk);
  }
  if (data.tanggal_lahir && data.nama_lengkap) {
    return buildPendaftarNameDobKey(data.nama_lengkap, data.tanggal_lahir);
  }
  return null;
}

/**
 * Marks 2nd+ valid rows sharing the same priority dedup key (NIK first, else name+DOB)
 * inside the same file/chunk as `error`.
 */
export function applyPendaftarInFileDeduplication(
  rows: DryRunRowResult<PendaftarOfflineNormalizedRow>[],
): DryRunRowResult<PendaftarOfflineNormalizedRow>[] {
  const seenKeys = new Map<string, number>();

  return rows.map((row) => {
    const nextRow: DryRunRowResult<PendaftarOfflineNormalizedRow> = {
      ...row,
      errors: [...row.errors],
      warnings: [...row.warnings],
    };

    if (nextRow.status === 'error') {
      return nextRow;
    }

    const key = getRowDedupPriorityKey(nextRow.data);
    if (!key) {
      return nextRow;
    }

    const firstRowNumber = seenKeys.get(key);
    if (firstRowNumber !== undefined) {
      nextRow.status = 'error';
      nextRow.duplicateKey = key;
      nextRow.errors.push(
        `Duplikat pendaftar dengan baris #${firstRowNumber} di dalam file.`,
      );
      return nextRow;
    }

    seenKeys.set(key, nextRow.rowNumber);
    return nextRow;
  });
}
