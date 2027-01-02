import type { UserRole } from '@/lib/auth/types';

export const KATEGORI_MODUL_LIST = [
  'kalender',
  'galeri',
  'berita',
  'prestasi',
  'ruang_perspektif',
] as const;

export type KategoriModul = (typeof KATEGORI_MODUL_LIST)[number];

export const KATEGORI_ALLOWED_ROLES: UserRole[] = [
  'super_admin',
  'admin',
  'admin_tu',
];

export const KATEGORI_COLOR_TOKEN_KEYS = [
  'rose',
  'red',
  'amber',
  'emerald',
  'teal',
  'cyan',
  'sky',
  'blue',
  'indigo',
  'purple',
  'fuchsia',
  'pink',
  'slate',
] as const;

export type KategoriColorToken = (typeof KATEGORI_COLOR_TOKEN_KEYS)[number];

export interface KategoriColorTokenConfig {
  token: KategoriColorToken;
  label: string;
  dotColor: string;
  badgeClass: string;
}

export const KATEGORI_COLOR_TOKENS: Record<KategoriColorToken, KategoriColorTokenConfig> = {
  rose: {
    token: 'rose',
    label: 'Mawar (Rose)',
    dotColor: '#e11d48',
    badgeClass:
      'bg-rose-50 border-rose-200 text-rose-900 dark:bg-rose-950/40 dark:border-rose-900/60 dark:text-rose-200',
  },
  red: {
    token: 'red',
    label: 'Merah (Red)',
    dotColor: '#dc2626',
    badgeClass:
      'bg-red-50 border-red-200 text-red-900 dark:bg-red-950/40 dark:border-red-900/60 dark:text-red-200',
  },
  amber: {
    token: 'amber',
    label: 'Kuning Emas (Amber)',
    dotColor: '#d97706',
    badgeClass:
      'bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/40 dark:border-amber-900/60 dark:text-amber-200',
  },
  emerald: {
    token: 'emerald',
    label: 'Hijau Zamrud (Emerald)',
    dotColor: '#16a34a',
    badgeClass:
      'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/40 dark:border-emerald-900/60 dark:text-emerald-200',
  },
  teal: {
    token: 'teal',
    label: 'Hijau Kebiruan (Teal)',
    dotColor: '#0d9488',
    badgeClass:
      'bg-teal-50 border-teal-200 text-teal-900 dark:bg-teal-950/40 dark:border-teal-900/60 dark:text-teal-200',
  },
  cyan: {
    token: 'cyan',
    label: 'Biru Sian (Cyan)',
    dotColor: '#0891b2',
    badgeClass:
      'bg-cyan-50 border-cyan-200 text-cyan-900 dark:bg-cyan-950/40 dark:border-cyan-900/60 dark:text-cyan-200',
  },
  sky: {
    token: 'sky',
    label: 'Biru Langit (Sky)',
    dotColor: '#0284c7',
    badgeClass:
      'bg-sky-50 border-sky-200 text-sky-900 dark:bg-sky-950/40 dark:border-sky-900/60 dark:text-sky-200',
  },
  blue: {
    token: 'blue',
    label: 'Biru (Blue)',
    dotColor: '#2563eb',
    badgeClass:
      'bg-blue-50 border-blue-200 text-blue-900 dark:bg-blue-950/40 dark:border-blue-900/60 dark:text-blue-200',
  },
  indigo: {
    token: 'indigo',
    label: 'Nila (Indigo)',
    dotColor: '#4f46e5',
    badgeClass:
      'bg-indigo-50 border-indigo-200 text-indigo-900 dark:bg-indigo-950/40 dark:border-indigo-900/60 dark:text-indigo-200',
  },
  purple: {
    token: 'purple',
    label: 'Ungu (Purple)',
    dotColor: '#9333ea',
    badgeClass:
      'bg-purple-50 border-purple-200 text-purple-900 dark:bg-purple-950/40 dark:border-purple-900/60 dark:text-purple-200',
  },
  fuchsia: {
    token: 'fuchsia',
    label: 'Magenta (Fuchsia)',
    dotColor: '#c026d3',
    badgeClass:
      'bg-fuchsia-50 border-fuchsia-200 text-fuchsia-900 dark:bg-fuchsia-950/40 dark:border-fuchsia-900/60 dark:text-fuchsia-200',
  },
  pink: {
    token: 'pink',
    label: 'Merah Muda (Pink)',
    dotColor: '#db2777',
    badgeClass:
      'bg-pink-50 border-pink-200 text-pink-900 dark:bg-pink-950/40 dark:border-pink-900/60 dark:text-pink-200',
  },
  slate: {
    token: 'slate',
    label: 'Abu-abu (Slate)',
    dotColor: '#64748b',
    badgeClass:
      'bg-slate-50 border-slate-200 text-slate-900 dark:bg-slate-950/40 dark:border-slate-800/60 dark:text-slate-200',
  },
};

export interface ModulTableConfig {
  table: string;
  label: string;
  revalidatePaths: string[];
}

export const MODUL_TABLE_MAP: Record<KategoriModul, ModulTableConfig> = {
  kalender: {
    table: 'kalender_akademik',
    label: 'Kalender Akademik',
    revalidatePaths: ['/admin/kalender', '/kalender-akademik', '/kalender-akademik/cetak'],
  },
  galeri: {
    table: 'galeri',
    label: 'Galeri Foto',
    revalidatePaths: ['/admin/galeri', '/admin/galeri/tambah', '/galeri'],
  },
  berita: {
    table: 'berita',
    label: 'Berita & Artikel',
    revalidatePaths: ['/admin/berita', '/berita'],
  },
  prestasi: {
    table: 'prestasi',
    label: 'Prestasi Siswa',
    revalidatePaths: ['/admin/akademik/prestasi', '/admin/akademik/prestasi/tambah', '/tentang-kami'],
  },
  ruang_perspektif: {
    table: 'opini_perspektif',
    label: 'Ruang Perspektif',
    revalidatePaths: ['/admin/ruang-perspektif', '/ruang-perspektif', '/ruang-perspektif/kirim'],
  },
};

export interface DefaultKategoriItem {
  nama: string;
  color_token: KategoriColorToken;
  urutan: number;
}

export const DEFAULT_KATEGORI_BY_MODUL: Record<KategoriModul, DefaultKategoriItem[]> = {
  kalender: [
    { nama: 'Libur Umum', color_token: 'rose', urutan: 1 },
    { nama: 'Masa Pengenalan Lingkungan Sekolah', color_token: 'amber', urutan: 2 },
    { nama: 'Parenting', color_token: 'blue', urutan: 3 },
    { nama: 'Lomba HUT RI', color_token: 'red', urutan: 4 },
    { nama: 'Kegiatan Sekolah', color_token: 'emerald', urutan: 5 },
    { nama: 'Libur Khusus Hari Guru', color_token: 'teal', urutan: 6 },
    { nama: 'Market Day', color_token: 'indigo', urutan: 7 },
    { nama: 'Hari Raya Nasional', color_token: 'purple', urutan: 8 },
    { nama: 'Libur Semester', color_token: 'sky', urutan: 9 },
    { nama: 'Libur Ramadhan', color_token: 'pink', urutan: 10 },
    { nama: 'Libur Hari Raya', color_token: 'fuchsia', urutan: 11 },
    { nama: 'Penyerahan Siswa', color_token: 'cyan', urutan: 12 },
    { nama: 'Penerimaan LHB', color_token: 'amber', urutan: 13 },
  ],
  galeri: [
    { nama: 'Kegiatan Belajar', color_token: 'sky', urutan: 1 },
    { nama: 'Seni & Kreativitas', color_token: 'purple', urutan: 2 },
    { nama: 'Ibadah', color_token: 'emerald', urutan: 3 },
    { nama: 'Acara Khusus', color_token: 'amber', urutan: 4 },
    { nama: 'Berita', color_token: 'blue', urutan: 5 },
  ],
  ruang_perspektif: [
    { nama: 'Pola Asuh & Parenting', color_token: 'blue', urutan: 1 },
    { nama: 'Pendidikan & Karakter', color_token: 'emerald', urutan: 2 },
    { nama: 'Inovasi Pembelajaran', color_token: 'indigo', urutan: 3 },
    { nama: 'Kisah Inspiratif', color_token: 'amber', urutan: 4 },
    { nama: 'Opini Bebas', color_token: 'slate', urutan: 5 },
  ],
  berita: [
    { nama: 'Pengumuman', color_token: 'amber', urutan: 1 },
    { nama: 'Kegiatan Madrasah', color_token: 'emerald', urutan: 2 },
    { nama: 'Prestasi', color_token: 'purple', urutan: 3 },
    { nama: 'PPDB', color_token: 'blue', urutan: 4 },
    { nama: 'Artikel Islami', color_token: 'teal', urutan: 5 },
  ],
  prestasi: [
    { nama: 'Akademik', color_token: 'blue', urutan: 1 },
    { nama: 'Keagamaan & Tahfidz', color_token: 'emerald', urutan: 2 },
    { nama: 'Olahraga', color_token: 'amber', urutan: 3 },
    { nama: 'Seni & Budaya', color_token: 'purple', urutan: 4 },
    { nama: 'Keterampilan & Ekstrakurikuler', color_token: 'cyan', urutan: 5 },
  ],
};
