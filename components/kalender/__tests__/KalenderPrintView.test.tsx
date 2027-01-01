import React from 'react';
import '@testing-library/jest-dom';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { AcademicCalendarEventLike } from '@/lib/utils/academic-year';
import type { MasterKategoriRecord } from '@/lib/utils/kategori';
import * as calendarExport from '@/lib/utils/calendar-export';
import KalenderPrintView from '../KalenderPrintView';
import PrintKalenderToolbar, { resolveBackHref } from '../PrintKalenderToolbar';

const mockPush = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
  }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

describe('KalenderPrintView & PrintKalenderToolbar', () => {
  const sampleEvents: AcademicCalendarEventLike[] = [
    {
      id: 1,
      judul: 'MPLS Siswa Baru',
      tanggal: '2026-07-13',
      tanggal_berakhir: '2026-07-15',
      waktu: '07:30 - 11:00 WIB',
      kategori: 'Masa Pengenalan Lingkungan Sekolah',
      deskripsi: 'Pengenalan lingkungan belajar.',
    },
    {
      id: 2,
      judul: 'Libur Akhir Semester Gasal',
      tanggal: '2026-12-22',
      tanggal_berakhir: '2027-01-02',
      kategori: 'Libur Semester',
      deskripsi: 'Libur pergantian semester.',
    },
    {
      id: 3,
      judul: 'Penerimaan LHB Genap',
      tanggal: '2027-06-19',
      kategori: 'Penerimaan LHB',
    },
  ];

  const refDate = new Date(2026, 11, 3); // 3 Des 2026

  beforeEach(() => {
    vi.clearAllMocks();
    window.print = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('KalenderPrintView', () => {
    it('renders official MIM Dimoro Kop Surat, title, category legend, semester tables, and footer without signature block', () => {
      const { container } = render(
        <KalenderPrintView
          academicYear="2026/2027"
          events={sampleEvents}
          referenceDate={refDate}
        />
      );

      // Kop surat resmi
      expect(screen.getByText(/MAJELIS PENDIDIKAN DASAR DAN MENENGAH/i)).toBeInTheDocument();
      expect(
        screen.getByText(/MADRASAH IBTIDAIYAH MUHAMMADIYAH \( MIM \) DIMORO/i)
      ).toBeInTheDocument();
      expect(screen.getByText(/^KALENDER AKADEMIK$/i)).toBeInTheDocument();
      expect(screen.getByText(/Tahun Pelajaran 2026\/2027/i)).toBeInTheDocument();

      // Legenda hanya kategori yang muncul di tahun ini
      expect(
        screen.getAllByText('Masa Pengenalan Lingkungan Sekolah').length
      ).toBeGreaterThanOrEqual(2); // 1 di legenda + 1 di tabel
      expect(screen.getAllByText('Libur Semester').length).toBeGreaterThanOrEqual(2);
      expect(screen.queryByText('Parenting')).not.toBeInTheDocument();

      // Semester Gasal & Genap
      expect(screen.getByRole('heading', { name: /Semester Gasal/i })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /Semester Genap/i })).toBeInTheDocument();
      expect(screen.getByText('Juli 2026')).toBeInTheDocument();
      expect(screen.getByText('Desember 2026')).toBeInTheDocument();
      expect(screen.getByText('Juni 2027')).toBeInTheDocument();

      // Cross-month event muncul tepat 1 kali (di Desember 2026, tidak duplikat di Januari 2027)
      expect(screen.getAllByText('Libur Akhir Semester Gasal')).toHaveLength(1);
      expect(screen.getByText('22 Des 2026 – 2 Jan 2027')).toBeInTheDocument();

      // Footer resmi madrasah & tidak ada blok tanda tangan Kepala Madrasah
      expect(
        screen.getByText(/Madrasah Ibtidaiyah Muhammadiyah Dimoro/i)
      ).toBeInTheDocument();
      expect(screen.getByText(/mimpkdimoro\.sch\.id/i)).toBeInTheDocument();
      expect(container.textContent).not.toMatch(/Kepala Madrasah/i);
    });

    it('renders graceful empty messages when there are 0 events', () => {
      render(
        <KalenderPrintView
          academicYear="2026/2027"
          events={[]}
          referenceDate={refDate}
        />
      );

      expect(screen.getByText(/Tahun Pelajaran 2026\/2027/i)).toBeInTheDocument();
      expect(screen.getAllByText(/Belum ada agenda terjadwal/i)).toHaveLength(2);
    });

    it('orders legend categories by master_kategori.urutan and renders custom dotColor in legend and table rows', () => {
      const customEvents: AcademicCalendarEventLike[] = [
        {
          id: 11,
          judul: 'Agenda Unmatched Akhir',
          tanggal: '2026-08-10',
          kategori: 'Kegiatan Akhir',
        },
        {
          id: 12,
          judul: 'Libur Semester Gasal',
          tanggal: '2026-12-20',
          kategori: 'Libur Semester',
        },
        {
          id: 13,
          judul: 'Wisuda Tahfidz',
          tanggal: '2027-05-12',
          kategori: 'Tahfidz Akbar',
        },
      ];

      const customCategories: MasterKategoriRecord[] = [
        {
          id: 'cat-unused',
          modul: 'kalender',
          nama: 'Parenting',
          slug: 'parenting',
          warna: '#2563eb',
          color_token: 'blue',
          urutan: 0,
          is_active: true,
        },
        {
          id: 'cat-tahfidz',
          modul: 'kalender',
          nama: 'Tahfidz Akbar',
          slug: 'tahfidz-akbar',
          warna: '#0f766e',
          color_token: 'teal',
          urutan: 1,
          is_active: true,
        },
        {
          id: 'cat-libur',
          modul: 'kalender',
          nama: 'Libur Semester',
          slug: 'libur-semester',
          warna: '#0369a1',
          color_token: 'sky',
          urutan: 2,
          is_active: true,
        },
      ];

      render(
        <KalenderPrintView
          academicYear="2026/2027"
          events={customEvents}
          referenceDate={refDate}
          categories={customCategories}
        />
      );

      const legend = screen.getByRole('region', { name: /Legenda Kategori/i });
      const legendItems = Array.from(legend.querySelectorAll('div > span')).map((span) =>
        span.textContent?.trim()
      );
      expect(legendItems).toEqual(['Tahfidz Akbar', 'Libur Semester', 'Kegiatan Akhir']);

      const legendTahfidzDot = legend
        .querySelectorAll('div > span')[0]
        .querySelector('span.rounded-full');
      expect(legendTahfidzDot).toHaveStyle({ backgroundColor: '#0f766e' });

      const legendLiburDot = legend
        .querySelectorAll('div > span')[1]
        .querySelector('span.rounded-full');
      expect(legendLiburDot).toHaveStyle({ backgroundColor: '#0369a1' });

      const tahfidzRow = screen.getByText('Wisuda Tahfidz').closest('tr')!;
      const tahfidzRowDot = tahfidzRow.querySelector('span.rounded-full');
      expect(tahfidzRowDot).toHaveStyle({ backgroundColor: '#0f766e' });

      const liburRow = screen.getByText('Libur Semester Gasal').closest('tr')!;
      const liburRowDot = liburRow.querySelector('span.rounded-full');
      expect(liburRowDot).toHaveStyle({ backgroundColor: '#0369a1' });
    });
  });

  describe('resolveBackHref', () => {
    it('allows only admin origin and falls back safely to /kalender-akademik', () => {
      expect(resolveBackHref('admin')).toBe('/admin/kalender');
      expect(resolveBackHref(undefined)).toBe('/kalender-akademik');
      expect(resolveBackHref('')).toBe('/kalender-akademik');
      expect(resolveBackHref('public')).toBe('/kalender-akademik');
      expect(resolveBackHref('https://evil.com')).toBe('/kalender-akademik');
      expect(resolveBackHref('//evil.com')).toBe('/kalender-akademik');
    });
  });

  describe('PrintKalenderToolbar', () => {
    it('renders safe back link, triggers window.print, triggers Excel export, and changes academic year', async () => {
      const excelSpy = vi.spyOn(calendarExport, 'exportAcademicYearToExcel').mockResolvedValue(true);

      render(
        <PrintKalenderToolbar
          academicYear="2026/2027"
          availableAcademicYears={['2026/2027', '2025/2026']}
          events={sampleEvents}
          from="admin"
        />
      );

      const backLink = screen.getByRole('link', { name: /Kembali/i });
      expect(backLink).toHaveAttribute('href', '/admin/kalender');

      fireEvent.click(screen.getByRole('button', { name: /Cetak \/ Simpan PDF/i }));
      expect(window.print).toHaveBeenCalledTimes(1);

      fireEvent.click(screen.getByRole('button', { name: /Unduh Excel/i }));
      await waitFor(() => {
        expect(excelSpy).toHaveBeenCalledWith(sampleEvents, '2026/2027');
      });

      const yearSelect = screen.getByLabelText(/Tahun Ajaran/i);
      fireEvent.change(yearSelect, { target: { value: '2025/2026' } });
      expect(mockPush).toHaveBeenCalledWith(
        '/kalender-akademik/cetak?tahun=2025-2026&from=admin'
      );
    });

    it('triggers window.print once automatically when autoPrint is true and disables Excel when 0 events', () => {
      render(
        <PrintKalenderToolbar
          academicYear="2026/2027"
          availableAcademicYears={['2026/2027']}
          events={[]}
          autoPrint={true}
        />
      );

      expect(window.print).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('link', { name: /Kembali/i })).toHaveAttribute(
        'href',
        '/kalender-akademik'
      );
      expect(screen.getByRole('button', { name: /Unduh Excel/i })).toBeDisabled();
    });
  });
});
