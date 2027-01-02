import { describe, it, expect } from 'vitest';
import '@testing-library/jest-dom';
import { render, screen, fireEvent, within } from '@testing-library/react';
import React from 'react';
import PrestasiManagement, { type PrestasiItem } from '../PrestasiManagement';
import type { MasterKategoriRecord } from '@/lib/utils/kategori';

const mockPrestasiList: PrestasiItem[] = [
    {
        id: 1,
        tahun: 2026,
        nama_prestasi: 'Juara 1 Lomba Tahfidz Al-Qur\'an',
        tingkat: 'Nasional',
        nama_siswa: 'Ahmad Fauzi',
        deskripsi: 'Diselenggarakan oleh Kemenag',
        dokumentasi_url: '1/foto-tahfidz.jpg',
        created_at: '2026-02-15T08:00:00Z',
    },
    {
        id: 2,
        tahun: 2026,
        nama_prestasi: 'Medali Emas Olimpiade Sains',
        tingkat: 'Internasional',
        nama_siswa: 'Aisyah Putri',
        deskripsi: 'International Islamic Science Olympiad',
        dokumentasi_url: null,
        created_at: '2026-03-10T10:00:00Z',
    },
    {
        id: 3,
        tahun: 2025,
        nama_prestasi: 'Juara 2 Kaligrafi Kontemporer',
        tingkat: 'Kabupaten',
        nama_siswa: 'Budi Santoso',
        deskripsi: 'Lomba MAPSI Kabupaten Bantul',
        dokumentasi_url: null,
        created_at: '2025-10-01T09:00:00Z',
    },
];

const mockCategorizedPrestasiList: PrestasiItem[] = [
    {
        id: 11,
        tahun: 2026,
        nama_prestasi: 'Juara 1 KSM Matematika',
        tingkat: 'Nasional',
        nama_siswa: 'Nadia Safira',
        kategori: 'Akademik',
        deskripsi: 'Kompetisi Sains Madrasah',
        dokumentasi_url: null,
        created_at: '2026-04-01T08:00:00Z',
    },
    {
        id: 12,
        tahun: 2026,
        nama_prestasi: 'Juara 1 Musabaqah Hifdzil Quran',
        tingkat: 'Provinsi',
        nama_siswa: 'Hafiz Al-Fath',
        kategori: 'Tahfidz',
        deskripsi: 'Lomba Tahfidz tingkat Provinsi',
        dokumentasi_url: null,
        created_at: '2026-04-02T08:00:00Z',
    },
    {
        id: 13,
        tahun: 2024,
        nama_prestasi: 'Juara 3 Lomba Mewarnai',
        tingkat: 'Kabupaten',
        nama_siswa: 'Rania Putri',
        kategori: null,
        deskripsi: 'Prestasi lama tanpa kategori',
        dokumentasi_url: null,
        created_at: '2024-08-17T08:00:00Z',
    },
];

const mockMasterCategories: MasterKategoriRecord[] = [
    {
        id: 'cat-1',
        modul: 'prestasi',
        nama: 'Akademik',
        slug: 'akademik',
        warna: '#2563eb',
        color_token: 'blue',
        urutan: 1,
        is_active: true,
    },
    {
        id: 'cat-2',
        modul: 'prestasi',
        nama: 'Olahraga',
        slug: 'olahraga',
        warna: '#d97706',
        color_token: 'amber',
        urutan: 2,
        is_active: true,
    },
    {
        id: 'cat-3',
        modul: 'prestasi',
        nama: 'Arsip Nonaktif',
        slug: 'arsip-nonaktif',
        warna: '#64748b',
        color_token: 'slate',
        urutan: 3,
        is_active: false,
    },
];

describe('PrestasiManagement Component', () => {
    it('renders metric cards with calculated numbers correctly', () => {
        render(<PrestasiManagement initialData={mockPrestasiList} currentYear={2026} />);

        const totalCard = screen.getByTestId('metric-total-prestasi');
        expect(within(totalCard).getByText('3')).toBeDefined();

        const yearCard = screen.getByTestId('metric-tahun-ini');
        expect(within(yearCard).getByText('2')).toBeDefined();

        const nationalCard = screen.getByTestId('metric-nasional-internasional');
        expect(within(nationalCard).getByText('2')).toBeDefined();
    });

    it('filters data in real time when typing in search input', () => {
        render(<PrestasiManagement initialData={mockPrestasiList} currentYear={2026} />);

        const searchInput = screen.getByPlaceholderText(/cari nama siswa, prestasi/i);
        fireEvent.change(searchInput, { target: { value: 'Aisyah' } });

        // Item 2 should be present (both table and mobile list)
        expect(screen.getAllByTestId('delete-btn-2').length).toBeGreaterThan(0);
        // Item 1 and 3 should be filtered out
        expect(screen.queryAllByTestId('delete-btn-1')).toHaveLength(0);
        expect(screen.queryAllByTestId('delete-btn-3')).toHaveLength(0);
    });

    it('filters data when selecting tingkat pill tabs', () => {
        render(<PrestasiManagement initialData={mockPrestasiList} currentYear={2026} />);

        const kabupatenTab = screen.getByRole('button', { name: /^Kabupaten/i });
        fireEvent.click(kabupatenTab);

        expect(screen.getAllByTestId('delete-btn-3').length).toBeGreaterThan(0);
        expect(screen.queryAllByTestId('delete-btn-1')).toHaveLength(0);
        expect(screen.queryAllByTestId('delete-btn-2')).toHaveLength(0);
    });

    it('displays empty state when search finds no results', () => {
        render(<PrestasiManagement initialData={mockPrestasiList} currentYear={2026} />);

        const searchInput = screen.getByPlaceholderText(/cari nama siswa, prestasi/i);
        fireEvent.change(searchInput, { target: { value: 'Zzzzz Tidak Ada' } });

        expect(screen.getByText(/tidak ada data prestasi yang cocok/i)).toBeDefined();
        expect(screen.getByRole('button', { name: /reset filter/i })).toBeDefined();
    });

    it('resets filter when clicking Reset Filter button', () => {
        render(<PrestasiManagement initialData={mockPrestasiList} currentYear={2026} />);

        const searchInput = screen.getByPlaceholderText(/cari nama siswa, prestasi/i) as HTMLInputElement;
        fireEvent.change(searchInput, { target: { value: 'Zzzzz' } });

        const resetBtn = screen.getByRole('button', { name: /reset filter/i });
        fireEvent.click(resetBtn);

        expect(searchInput.value).toBe('');
        expect(screen.getAllByTestId('delete-btn-1').length).toBeGreaterThan(0);
        expect(screen.getAllByTestId('delete-btn-2').length).toBeGreaterThan(0);
        expect(screen.getAllByTestId('delete-btn-3').length).toBeGreaterThan(0);
    });

    it('renders items with null kategori alongside categorized items without crashing and without icons inside category badges', () => {
        render(
            <PrestasiManagement
                initialData={mockCategorizedPrestasiList}
                currentYear={2026}
                categories={mockMasterCategories}
            />,
        );

        expect(screen.getAllByTestId('delete-btn-11').length).toBeGreaterThan(0);
        expect(screen.getAllByTestId('delete-btn-12').length).toBeGreaterThan(0);
        expect(screen.getAllByTestId('delete-btn-13').length).toBeGreaterThan(0);

        // Both desktop table and mobile list render category badges cleanly without svg icons inside the badge
        const table = screen.getByRole('table');
        const tableAkademikBadges = within(table).getAllByText('Akademik');
        expect(tableAkademikBadges.length).toBeGreaterThan(0);
        expect(tableAkademikBadges[0].querySelector('svg')).toBeNull();

        const tableTahfidzBadges = within(table).getAllByText('Tahfidz');
        expect(tableTahfidzBadges.length).toBeGreaterThan(0);
        expect(tableTahfidzBadges[0].querySelector('svg')).toBeNull();
    });

    it('renders dynamic category pill filter bar with mobile safeguard classes and filters both table & mobile list', () => {
        render(
            <PrestasiManagement
                initialData={mockCategorizedPrestasiList}
                currentYear={2026}
                categories={mockMasterCategories}
            />,
        );

        const categoryFilterGroup = screen.getByRole('group', { name: /filter kategori prestasi/i });
        const allKategoriBtn = within(categoryFilterGroup).getByRole('button', { name: /semua kategori/i });
        const akademikBtn = within(categoryFilterGroup).getByRole('button', { name: /^Akademik/i });
        const tahfidzBtn = within(categoryFilterGroup).getByRole('button', { name: /^Tahfidz/i });
        const olahragaBtn = within(categoryFilterGroup).getByRole('button', { name: /^Olahraga/i });

        expect(allKategoriBtn.className).toContain('shrink-0');
        expect(allKategoriBtn.className).toContain('whitespace-nowrap');
        expect(allKategoriBtn.className).toContain('min-w-max');
        expect(allKategoriBtn.className).toContain('px-3');
        expect(akademikBtn.className).toContain('shrink-0');
        expect(akademikBtn.className).toContain('whitespace-nowrap');
        expect(akademikBtn.className).toContain('min-w-max');
        expect(akademikBtn.className).toContain('px-3');
        expect(olahragaBtn).toBeInTheDocument();
        expect(within(categoryFilterGroup).queryByRole('button', { name: /Arsip Nonaktif/i })).not.toBeInTheDocument();

        // Filter by Akademik -> only item 11 remains in table & mobile list
        fireEvent.click(akademikBtn);
        expect(screen.getAllByTestId('delete-btn-11').length).toBeGreaterThan(0);
        expect(screen.queryAllByTestId('delete-btn-12')).toHaveLength(0);
        expect(screen.queryAllByTestId('delete-btn-13')).toHaveLength(0);

        // Filter by historical category Tahfidz -> only item 12 remains
        fireEvent.click(tahfidzBtn);
        expect(screen.getAllByTestId('delete-btn-12').length).toBeGreaterThan(0);
        expect(screen.queryAllByTestId('delete-btn-11')).toHaveLength(0);
        expect(screen.queryAllByTestId('delete-btn-13')).toHaveLength(0);

        // Filter by Olahraga (0 matches) then Reset Filter restores all 3 items
        fireEvent.click(olahragaBtn);
        expect(screen.getByText(/tidak ada data prestasi yang cocok/i)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /reset filter/i }));

        expect(screen.getAllByTestId('delete-btn-11').length).toBeGreaterThan(0);
        expect(screen.getAllByTestId('delete-btn-12').length).toBeGreaterThan(0);
        expect(screen.getAllByTestId('delete-btn-13').length).toBeGreaterThan(0);
    });
});
