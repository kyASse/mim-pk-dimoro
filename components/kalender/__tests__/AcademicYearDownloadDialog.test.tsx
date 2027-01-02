import React from 'react';
import '@testing-library/jest-dom';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { AcademicCalendarEventLike } from '@/lib/utils/academic-year';
import * as calendarExport from '@/lib/utils/calendar-export';
import AcademicYearDownloadDialog from '../AcademicYearDownloadDialog';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

describe('AcademicYearDownloadDialog Component', () => {
  const sampleEvents: AcademicCalendarEventLike[] = [
    {
      id: 1,
      judul: 'MPLS 2026',
      tanggal: '2026-07-13',
      tanggal_berakhir: '2026-07-15',
      kategori: 'Masa Pengenalan Lingkungan Sekolah',
    },
    {
      id: 2,
      judul: 'Upacara HUT RI',
      tanggal: '2026-08-17',
      kategori: 'Hari Raya Nasional',
    },
    {
      id: 3,
      judul: 'Agenda Tahun Lalu',
      tanggal: '2025-10-10',
      kategori: 'Kegiatan Sekolah',
    },
  ];

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 3, 9, 0, 0)); // 3 Des 2026 -> TA 2026/2027
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('renders trigger button and opens dialog with academic year selector and event count', () => {
    render(<AcademicYearDownloadDialog events={sampleEvents} source="public" />);

    const trigger = screen.getByRole('button', { name: /Unduh 1 Tahun/i });
    expect(trigger).toBeInTheDocument();

    fireEvent.click(trigger);

    expect(screen.getByText(/Unduh Agenda 1 Tahun Ajaran/i)).toBeInTheDocument();
    const select = screen.getByLabelText('Tahun Ajaran') as HTMLSelectElement;
    expect(select.value).toBe('2026/2027');
    expect(screen.getByText(/2 agenda terdaftar/i)).toBeInTheDocument();
  });

  it('builds correct print/PDF link for public and admin sources', () => {
    const { unmount } = render(<AcademicYearDownloadDialog events={sampleEvents} source="public" />);
    fireEvent.click(screen.getByRole('button', { name: /Unduh 1 Tahun/i }));

    const publicPrintLink = screen.getByRole('link', { name: /Cetak \/ Simpan PDF/i });
    expect(publicPrintLink).toHaveAttribute('href', '/kalender-akademik/cetak?tahun=2026-2027');
    unmount();

    render(<AcademicYearDownloadDialog events={sampleEvents} source="admin" />);
    fireEvent.click(screen.getByRole('button', { name: /Unduh 1 Tahun/i }));

    const adminPrintLink = screen.getByRole('link', { name: /Cetak \/ Simpan PDF/i });
    expect(adminPrintLink).toHaveAttribute(
      'href',
      '/kalender-akademik/cetak?tahun=2026-2027&from=admin'
    );
  });

  it('calls exportAcademicYearToExcel and downloadAcademicYearICal for selected academic year', async () => {
    const excelSpy = vi.spyOn(calendarExport, 'exportAcademicYearToExcel').mockResolvedValue(true);
    const icsSpy = vi.spyOn(calendarExport, 'downloadAcademicYearICal').mockReturnValue(true);

    render(<AcademicYearDownloadDialog events={sampleEvents} source="public" />);
    fireEvent.click(screen.getByRole('button', { name: /Unduh 1 Tahun/i }));

    const select = screen.getByLabelText('Tahun Ajaran');
    fireEvent.change(select, { target: { value: '2025/2026' } });
    expect(screen.getByText(/1 agenda terdaftar/i)).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Unduh Excel/i }));
    });
    expect(excelSpy).toHaveBeenCalledWith(sampleEvents, '2025/2026');

    fireEvent.click(screen.getByRole('button', { name: /Sinkron Kalender HP/i }));
    expect(icsSpy).toHaveBeenCalledWith(sampleEvents, '2025/2026');
  });

  it('disables Excel and .ics buttons with empty notice when selected year has 0 events', () => {
    render(<AcademicYearDownloadDialog events={[]} source="public" />);
    fireEvent.click(screen.getByRole('button', { name: /Unduh 1 Tahun/i }));

    expect(screen.getByText(/Belum ada agenda/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Unduh Excel/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Sinkron Kalender HP/i })).toBeDisabled();
  });
});
