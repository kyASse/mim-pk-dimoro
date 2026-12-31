import React from 'react';
import '@testing-library/jest-dom';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { CalendarEvent } from '@/lib/utils/calendar-query';
import type { MasterKategoriRecord } from '@/lib/utils/kategori';
import CalendarHeaderBar from '../CalendarHeaderBar';
import UpcomingEventsSection from '../UpcomingEventsSection';
import CalendarGridView from '../CalendarGridView';
import CalendarAgendaView from '../CalendarAgendaView';
import EventDetailModal from '../EventDetailModal';
import KalenderAkademik from '../KalenderAkademik';
import * as calendarExport from '@/lib/utils/calendar-export';

// Mock Supabase client
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    from: () => ({
      select: () => ({
        or: () => ({
          order: () => Promise.resolve({ data: [], error: null }),
        }),
        gte: () => ({
          order: () => Promise.resolve({ data: [], error: null }),
        }),
      }),
    }),
  }),
}));

describe('Academic Calendar Revamp (Task 2)', () => {
  const mockEvents: CalendarEvent[] = [
    {
      id: 1,
      judul: 'Upacara Kemerdekaan RI ke-80',
      tanggal: '2025-08-17',
      kategori: 'Kegiatan Sekolah',
      deskripsi: 'Upacara bendera bersama seluruh siswa dan dewan guru.',
      waktu: '07:00 - 09:30 WIB',
      warna: '#16a34a',
    },
    {
      id: 2,
      judul: 'Libur Maulid Nabi Muhammad SAW',
      tanggal: '2025-09-05',
      kategori: 'Libur Umum',
      deskripsi: 'Hari libur nasional memperingati Maulid Nabi.',
      warna: '#e11d48',
    },
    {
      id: 3,
      judul: 'Penilaian Tengah Semester Gasal',
      tanggal: '2025-09-15',
      tanggal_berakhir: '2025-09-20',
      kategori: 'Kegiatan Sekolah',
      deskripsi: 'PTS Gasal untuk kelas 1 sampai kelas 6.',
      waktu: '07:30 - 11:30 WIB',
      warna: '#16a34a',
    },
    {
      id: 4,
      judul: 'Parenting & Komite Sekolah',
      tanggal: '2025-08-17',
      kategori: 'Parenting',
      deskripsi: 'Pertemuan wali murid dan parenting santai.',
      waktu: '10:00 - 12:00 WIB',
      warna: '#2563eb',
    },
    {
      id: 5,
      judul: 'Pemeriksaan Kesehatan Anak',
      tanggal: '2025-08-17',
      kategori: 'Kegiatan Sekolah',
      deskripsi: 'Screening kesehatan oleh Puskesmas.',
      waktu: '08:00 - 10:00 WIB',
      warna: '#16a34a',
    },
  ];

  describe('1. CalendarHeaderBar Component', () => {
    it('renders search input, category chips, view switcher, and sync button', () => {
      const onSearchChange = vi.fn();
      const onCategoryChange = vi.fn();
      const onViewChange = vi.fn();
      const onSyncAll = vi.fn();

      render(
        <CalendarHeaderBar
          searchQuery=""
          onSearchChange={onSearchChange}
          selectedCategory={null}
          onCategoryChange={onCategoryChange}
          activeView="grid"
          onViewChange={onViewChange}
          categories={['Kegiatan Sekolah', 'Libur Umum', 'Parenting']}
          onSyncAll={onSyncAll}
        />
      );

      // Search input
      const searchInput = screen.getByPlaceholderText(/Cari agenda atau kegiatan/i);
      expect(searchInput).toBeInTheDocument();

      // Category chips
      expect(screen.getByRole('button', { name: /^Semua$/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Kegiatan Sekolah/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Libur Umum/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Parenting/i })).toBeInTheDocument();

      // View switcher
      expect(screen.getByRole('button', { name: /Kalender/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Agenda/i })).toBeInTheDocument();

      // Sync button
      const syncBtn = screen.getByRole('button', { name: /Sync|Unduh|\.ics/i });
      expect(syncBtn).toBeInTheDocument();
      fireEvent.click(syncBtn);
      expect(onSyncAll).toHaveBeenCalled();
    });

    it('handles search input change and clearing search query', () => {
      const onSearchChange = vi.fn();
      render(
        <CalendarHeaderBar
          searchQuery="Upacara"
          onSearchChange={onSearchChange}
          selectedCategory={null}
          onCategoryChange={vi.fn()}
          activeView="grid"
          onViewChange={vi.fn()}
          categories={['Kegiatan Sekolah']}
        />
      );

      const searchInput = screen.getByPlaceholderText(/Cari agenda atau kegiatan/i);
      expect(searchInput).toHaveValue('Upacara');

      // Clear button should be visible when searchQuery is not empty
      const clearBtn = screen.getByLabelText(/Hapus pencarian|Clear search/i);
      fireEvent.click(clearBtn);
      expect(onSearchChange).toHaveBeenCalledWith('');
    });

    it('triggers onCategoryChange and onViewChange correctly', () => {
      const onCategoryChange = vi.fn();
      const onViewChange = vi.fn();

      render(
        <CalendarHeaderBar
          searchQuery=""
          onSearchChange={vi.fn()}
          selectedCategory="Kegiatan Sekolah"
          onCategoryChange={onCategoryChange}
          activeView="grid"
          onViewChange={onViewChange}
          categories={['Kegiatan Sekolah', 'Libur Umum']}
        />
      );

      // Clicking 'Libur Umum' should select it
      fireEvent.click(screen.getByRole('button', { name: /Libur Umum/i }));
      expect(onCategoryChange).toHaveBeenCalledWith('Libur Umum');

      // Clicking 'Semua' should set category to null
      fireEvent.click(screen.getByRole('button', { name: /^Semua$/i }));
      expect(onCategoryChange).toHaveBeenCalledWith(null);

      // Switching view
      fireEvent.click(screen.getByRole('button', { name: /Agenda/i }));
      expect(onViewChange).toHaveBeenCalledWith('agenda');
    });
  });

  describe('2. UpcomingEventsSection Component', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2025, 7, 15, 8, 0, 0)); // 15 Agustus 2025
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('renders upcoming Bento cards with countdown badges and sync links', () => {
      render(<UpcomingEventsSection events={mockEvents} />);

      // Upacara is on 17 Aug -> 2 days away -> "H-2 (2 hari lagi)"
      expect(screen.getByText('Upacara Kemerdekaan RI ke-80')).toBeInTheDocument();
      const countdowns = screen.getAllByText(/H-2/i);
      expect(countdowns.length).toBeGreaterThan(0);

      // Check category badge
      expect(screen.getAllByText('Kegiatan Sekolah').length).toBeGreaterThan(0);

      // Check Google Calendar link
      const gcalLinks = screen.getAllByRole('link', { name: /Google Calendar|Google/i });
      expect(gcalLinks.length).toBeGreaterThan(0);
      expect(gcalLinks[0]).toHaveAttribute('href');
      expect(gcalLinks[0].getAttribute('href')).toContain('calendar.google.com');
    });

    it('returns null or empty message when no upcoming events exist', () => {
      const { container } = render(<UpcomingEventsSection events={[]} />);
      expect(container.firstChild).toBeNull();
    });
  });

  describe('3. CalendarGridView Component', () => {
    it('renders month title, day headers (Monday-first), and day cells', () => {
      const onNavigateMonth = vi.fn();
      const onToday = vi.fn();
      const onSelectDate = vi.fn();
      const date = new Date(2025, 7, 1); // Agustus 2025

      render(
        <CalendarGridView
          currentDate={date}
          onNavigateMonth={onNavigateMonth}
          onToday={onToday}
          events={mockEvents}
          selectedDate={null}
          onSelectDate={onSelectDate}
        />
      );

      // Header title
      expect(screen.getByText(/Agustus 2025/i)).toBeInTheDocument();

      // Monday-first days
      expect(screen.getByText('Sen')).toBeInTheDocument();
      expect(screen.getByText('Min')).toBeInTheDocument();

      // Navigation
      const prevBtn = screen.getByLabelText(/Bulan Sebelumnya/i);
      fireEvent.click(prevBtn);
      expect(onNavigateMonth).toHaveBeenCalledWith('prev');

      const nextBtn = screen.getByLabelText(/Bulan Berikutnya/i);
      fireEvent.click(nextBtn);
      expect(onNavigateMonth).toHaveBeenCalledWith('next');

      const todayBtn = screen.getByRole('button', { name: /Hari Ini/i });
      fireEvent.click(todayBtn);
      expect(onToday).toHaveBeenCalled();

      // On 17 Aug there are 3 events (1, 4, 5). Should show +1 lagi badge
      expect(screen.getByText('+1 lagi')).toBeInTheDocument();

      // Clicking a day cell triggers onSelectDate
      const dayCell = screen.getByText('17').closest('button, [role="button"], div[tabindex]');
      if (dayCell) {
        fireEvent.click(dayCell);
        expect(onSelectDate).toHaveBeenCalled();
      }
    });
  });

  describe('4. CalendarAgendaView Component', () => {
    it('groups events by Month & Year and displays large date badges and action buttons', () => {
      const downloadSpy = vi.spyOn(calendarExport, 'downloadICalFile').mockImplementation(() => {});

      render(<CalendarAgendaView events={mockEvents} />);

      // Month headers
      expect(screen.getByText(/Agustus 2025/i)).toBeInTheDocument();
      expect(screen.getByText(/September 2025/i)).toBeInTheDocument();

      // Event titles
      expect(screen.getByText('Upacara Kemerdekaan RI ke-80')).toBeInTheDocument();
      expect(screen.getByText('Libur Maulid Nabi Muhammad SAW')).toBeInTheDocument();

      // Multi-day date range badge
      expect(screen.getByText(/15 Sep 2025 - 20 Sep 2025/i)).toBeInTheDocument();

      // Download .ics button
      const icsButtons = screen.getAllByRole('button', { name: /Unduh \.ics|Download \.ics|\.ics/i });
      expect(icsButtons.length).toBeGreaterThan(0);
      fireEvent.click(icsButtons[0]);
      expect(downloadSpy).toHaveBeenCalled();
    });

    it('renders empty state when events list is empty', () => {
      const onResetFilter = vi.fn();
      render(<CalendarAgendaView events={[]} onResetFilter={onResetFilter} />);

      expect(screen.getByText(/Tidak ada kegiatan ditemukan/i)).toBeInTheDocument();
      const resetBtn = screen.getByRole('button', { name: /Reset Filter/i });
      fireEvent.click(resetBtn);
      expect(onResetFilter).toHaveBeenCalled();
    });
  });

  describe('5. EventDetailModal Component', () => {
    it('renders event details inside dialog for selected date', () => {
      const onClose = vi.fn();
      const date = new Date(2025, 7, 17); // 17 Agustus 2025

      render(
        <EventDetailModal
          date={date}
          events={mockEvents}
          isOpen={true}
          onClose={onClose}
        />
      );

      // Dialog title with formatted date
      expect(screen.getByText(/17 Agustus 2025/i)).toBeInTheDocument();

      // Events on this date
      expect(screen.getByText('Upacara Kemerdekaan RI ke-80')).toBeInTheDocument();
      expect(screen.getByText('Parenting & Komite Sekolah')).toBeInTheDocument();
      expect(screen.getByText('Pemeriksaan Kesehatan Anak')).toBeInTheDocument();

      // Description and time
      expect(screen.getByText(/Upacara bendera bersama seluruh siswa/i)).toBeInTheDocument();
      expect(screen.getByText(/07:00 - 09:30 WIB/i)).toBeInTheDocument();
    });
  });

  describe('6. KalenderAkademik Orchestrator Integration', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2025, 7, 15, 8, 0, 0)); // 15 Agustus 2025
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('integrates header, search filter, category filter, view switcher, and detail modal', async () => {
      render(<KalenderAkademik initialEvents={mockEvents} />);

      // Initial render shows header and grid view for current mocked month
      expect(screen.getByPlaceholderText(/Cari agenda atau kegiatan/i)).toBeInTheDocument();
      expect(screen.getByText(/Agustus 2025/i)).toBeInTheDocument();

      // Filter by search query
      const searchInput = screen.getByPlaceholderText(/Cari agenda atau kegiatan/i);
      fireEvent.change(searchInput, { target: { value: 'Maulid' } });

      // Switch to Agenda View to inspect filtered results
      const agendaBtn = screen.getByRole('button', { name: /Agenda/i });
      fireEvent.click(agendaBtn);

      // Only Maulid should be displayed in results
      expect(screen.getAllByText('Libur Maulid Nabi Muhammad SAW').length).toBeGreaterThanOrEqual(1);
      expect(screen.queryByText('Upacara Kemerdekaan RI ke-80')).not.toBeInTheDocument();

      // Filter by category
      const categoryChip = screen.getByRole('button', { name: /Parenting/i });
      fireEvent.click(categoryChip);
      // Query "Maulid" + Category "Parenting" should return 0 items
      expect(screen.getByText(/Tidak ada kegiatan ditemukan/i)).toBeInTheDocument();

      // Reset search by clicking clear
      const clearSearchBtn = screen.getByLabelText(/Hapus pencarian|Clear search/i);
      fireEvent.click(clearSearchBtn);

      // Now "Parenting & Komite Sekolah" should appear under Parenting category
      expect(screen.getAllByText('Parenting & Komite Sekolah').length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('7. Dynamic master_kategori Styling & Ordering', () => {
    const customMasterCategories: MasterKategoriRecord[] = [
      {
        id: 'cat-unused',
        modul: 'kalender',
        nama: 'Tidak Terpakai',
        slug: 'tidak-terpakai',
        warna: '#9333ea',
        color_token: 'purple',
        urutan: 0,
        is_active: true,
      },
      {
        id: 'cat-tahfidz',
        modul: 'kalender',
        nama: 'Tahfidz Kustom',
        slug: 'tahfidz-kustom',
        warna: '#115e59',
        color_token: 'teal',
        urutan: 1,
        is_active: true,
      },
      {
        id: 'cat-parenting',
        modul: 'kalender',
        nama: 'Parenting',
        slug: 'parenting',
        warna: '#1d4ed8',
        color_token: 'blue',
        urutan: 2,
        is_active: true,
      },
      {
        id: 'cat-inactive',
        modul: 'kalender',
        nama: 'Kajian Lama',
        slug: 'kajian-lama',
        warna: '#3730a3',
        color_token: 'indigo',
        urutan: 3,
        is_active: false,
      },
    ];

    const customEvents: CalendarEvent[] = [
      {
        id: 101,
        judul: 'Festival Zeta',
        tanggal: '2025-08-17',
        kategori: 'Zeta Ekstra',
        warna: '#64748b',
      },
      {
        id: 102,
        judul: 'Lomba Alpha',
        tanggal: '2025-08-17',
        kategori: 'Alpha Lomba',
        warna: '#64748b',
      },
      {
        id: 103,
        judul: 'Pertemuan Wali Kelas',
        tanggal: '2025-08-18',
        kategori: 'Parenting',
        warna: '#2563eb',
      },
      {
        id: 104,
        judul: 'Setoran Tahfidz Pagi',
        tanggal: '2025-08-17',
        kategori: 'Tahfidz Kustom',
        waktu: '07:00 - 08:00 WIB',
        deskripsi: 'Evaluasi hafalan bulanan.',
        warna: '#64748b',
      },
      {
        id: 105,
        judul: 'Arsip Kajian Semester Lalu',
        tanggal: '2025-08-19',
        kategori: 'Kajian Lama',
        warna: '#64748b',
      },
    ];

    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2025, 7, 15, 8, 0, 0)); // 15 Agustus 2025
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('orders filter pill chips by events categories using master_kategori.urutan then Indonesian alphabetical', () => {
      render(
        <KalenderAkademik
          initialEvents={customEvents}
          initialCategories={customMasterCategories}
        />
      );

      const semuaBtn = screen.getByRole('button', { name: /^Semua$/i });
      const chipsContainer = semuaBtn.parentElement!;
      const chipLabels = Array.from(chipsContainer.querySelectorAll('button')).map((btn) =>
        btn.textContent?.trim()
      );

      expect(chipLabels).toEqual([
        'Semua',
        'Tahfidz Kustom',
        'Parenting',
        'Kajian Lama',
        'Alpha Lomba',
        'Zeta Ekstra',
      ]);
      expect(chipLabels).not.toContain('Tidak Terpakai');
    });

    it('falls back to active sorted initialCategories when events are empty', () => {
      const emptyStateCategories: MasterKategoriRecord[] = [
        {
          id: 'cat-2',
          modul: 'kalender',
          nama: 'Zeta Aktif',
          slug: 'zeta-aktif',
          warna: '#0f766e',
          color_token: 'teal',
          urutan: 2,
          is_active: true,
        },
        {
          id: 'cat-inactive-0',
          modul: 'kalender',
          nama: 'Arsip Nonaktif',
          slug: 'arsip-nonaktif',
          warna: '#64748b',
          color_token: 'slate',
          urutan: 0,
          is_active: false,
        },
        {
          id: 'cat-1',
          modul: 'kalender',
          nama: 'Beta Aktif',
          slug: 'beta-aktif',
          warna: '#1d4ed8',
          color_token: 'blue',
          urutan: 1,
          is_active: true,
        },
      ];

      render(
        <KalenderAkademik
          initialEvents={[]}
          initialCategories={emptyStateCategories}
        />
      );

      const semuaBtn = screen.getByRole('button', { name: /^Semua$/i });
      const chipsContainer = semuaBtn.parentElement!;
      const chipLabels = Array.from(chipsContainer.querySelectorAll('button')).map((btn) =>
        btn.textContent?.trim()
      );

      expect(chipLabels).toEqual(['Semua', 'Beta Aktif', 'Zeta Aktif']);
      expect(chipLabels).not.toContain('Arsip Nonaktif');
    });

    it('applies dynamic getCategoryBadgeClasses (including dark:) and dotColor across all 5 child components', () => {
      // 1. CalendarHeaderBar dot colors
      const { unmount: unmountHeader } = render(
        <CalendarHeaderBar
          searchQuery=""
          onSearchChange={vi.fn()}
          selectedCategory={null}
          onCategoryChange={vi.fn()}
          activeView="grid"
          onViewChange={vi.fn()}
          categories={['Tahfidz Kustom', 'Kajian Lama']}
          masterCategories={customMasterCategories}
        />
      );
      const tahfidzChipDot = screen
        .getByRole('button', { name: /Tahfidz Kustom/i })
        .querySelector('span.rounded-full');
      const kajianChipDot = screen
        .getByRole('button', { name: /Kajian Lama/i })
        .querySelector('span.rounded-full');
      expect(tahfidzChipDot).toHaveStyle({ backgroundColor: '#115e59' });
      expect(kajianChipDot).toHaveStyle({ backgroundColor: '#3730a3' });
      unmountHeader();

      // 2. CalendarGridView badge classes & dotColor
      const { unmount: unmountGrid } = render(
        <CalendarGridView
          currentDate={new Date(2025, 7, 1)}
          onNavigateMonth={vi.fn()}
          onToday={vi.fn()}
          events={[customEvents[3]]}
          selectedDate={null}
          onSelectDate={vi.fn()}
          masterCategories={customMasterCategories}
        />
      );
      const gridPill = screen.getByTitle('Setoran Tahfidz Pagi (Tahfidz Kustom)');
      expect(gridPill).toHaveClass(
        'bg-teal-50',
        'border-teal-200',
        'text-teal-900',
        'dark:bg-teal-950/40',
        'dark:border-teal-900/60',
        'dark:text-teal-200'
      );
      expect(gridPill.querySelector('span.rounded-full')).toHaveStyle({
        backgroundColor: '#115e59',
      });
      unmountGrid();

      // 3. CalendarAgendaView badge classes & dotColor (including inactive historical category)
      const { unmount: unmountAgenda } = render(
        <CalendarAgendaView
          events={[customEvents[3], customEvents[4]]}
          masterCategories={customMasterCategories}
        />
      );
      const agendaTahfidzBadge = screen.getByText('Tahfidz Kustom').closest('span.border');
      expect(agendaTahfidzBadge).toHaveClass(
        'bg-teal-50',
        'border-teal-200',
        'text-teal-900',
        'dark:bg-teal-950/40',
        'dark:border-teal-900/60',
        'dark:text-teal-200'
      );
      expect(agendaTahfidzBadge!.querySelector('span.rounded-full')).toHaveStyle({
        backgroundColor: '#115e59',
      });
      const agendaInactiveBadge = screen.getByText('Kajian Lama').closest('span.border');
      expect(agendaInactiveBadge).toHaveClass(
        'bg-indigo-50',
        'border-indigo-200',
        'text-indigo-900',
        'dark:bg-indigo-950/40',
        'dark:border-indigo-900/60',
        'dark:text-indigo-200'
      );
      expect(agendaInactiveBadge!.querySelector('span.rounded-full')).toHaveStyle({
        backgroundColor: '#3730a3',
      });
      unmountAgenda();

      // 4. EventDetailModal badge classes & dotColor
      const { unmount: unmountModal } = render(
        <EventDetailModal
          date={new Date(2025, 7, 17)}
          events={[customEvents[3]]}
          isOpen={true}
          onClose={vi.fn()}
          masterCategories={customMasterCategories}
        />
      );
      const modalBadge = screen.getByText('Tahfidz Kustom').closest('span.border');
      expect(modalBadge).toHaveClass(
        'bg-teal-50',
        'border-teal-200',
        'text-teal-900',
        'dark:bg-teal-950/40',
        'dark:border-teal-900/60',
        'dark:text-teal-200'
      );
      expect(modalBadge!.querySelector('span.rounded-full')).toHaveStyle({
        backgroundColor: '#115e59',
      });
      unmountModal();

      // 5. UpcomingEventsSection badge classes & dotColor
      render(
        <UpcomingEventsSection
          events={[customEvents[3]]}
          masterCategories={customMasterCategories}
        />
      );
      const upcomingBadge = screen.getByText('Tahfidz Kustom').closest('span.border');
      expect(upcomingBadge).toHaveClass(
        'bg-teal-50',
        'border-teal-200',
        'text-teal-900',
        'dark:bg-teal-950/40',
        'dark:border-teal-900/60',
        'dark:text-teal-200'
      );
      expect(upcomingBadge!.querySelector('span.rounded-full')).toHaveStyle({
        backgroundColor: '#115e59',
      });
    });
  });
});
