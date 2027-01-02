import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import '@testing-library/jest-dom';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import TambahPrestasiForm from '../TambahPrestasiForm';
import { TINGKAT_PRESTASI_OPTIONS } from '@/lib/constants/prestasi';
import { DEFAULT_KATEGORI_BY_MODUL } from '@/lib/constants/kategori';
import type { MasterKategoriRecord } from '@/lib/utils/kategori';
import { createPrestasiAction } from '@/app/admin/akademik/actions';

beforeAll(() => {
    global.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
    };
});

vi.mock('next/navigation', () => ({
    useRouter: () => ({
        push: vi.fn(),
        refresh: vi.fn(),
    }),
}));

vi.mock('@/app/admin/actions/kategori', () => ({
    listCategoriesAction: vi.fn().mockResolvedValue({ success: true, data: [] }),
    createCategoryAction: vi.fn(),
    updateCategoryAction: vi.fn(),
    toggleCategoryActiveAction: vi.fn(),
    deleteCategoryAction: vi.fn(),
}));

vi.mock('sonner', () => ({
    toast: {
        success: vi.fn(),
        error: vi.fn(),
    },
}));

// Mock createPrestasiAction
vi.mock('@/app/admin/akademik/actions', () => ({
    createPrestasiAction: vi.fn().mockResolvedValue({ success: true, message: 'Prestasi berhasil ditambahkan.' }),
}));

const customCategories: MasterKategoriRecord[] = [
    {
        id: 'cat-akademik',
        modul: 'prestasi',
        nama: 'Akademik',
        slug: 'akademik',
        warna: '#2563eb',
        color_token: 'blue',
        urutan: 1,
        is_active: true,
    },
    {
        id: 'cat-tahfidz',
        modul: 'prestasi',
        nama: 'Keagamaan & Tahfidz',
        slug: 'keagamaan-tahfidz',
        warna: '#16a34a',
        color_token: 'emerald',
        urutan: 2,
        is_active: true,
    },
    {
        id: 'cat-inactive',
        modul: 'prestasi',
        nama: 'Arsip Nonaktif',
        slug: 'arsip-nonaktif',
        warna: '#64748b',
        color_token: 'slate',
        urutan: 3,
        is_active: false,
    },
];

describe('TambahPrestasiForm Component', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('renders all form inputs, tingkat pills, optional category combobox, and live preview card', () => {
        render(<TambahPrestasiForm defaultYear={2026} />);

        expect(screen.getByLabelText(/nama santri \/ siswa/i)).toBeDefined();
        expect(screen.getByLabelText(/nama prestasi \/ kejuaraan/i)).toBeDefined();
        expect(screen.getByLabelText(/tahun/i)).toBeDefined();
        expect(screen.getByLabelText(/keterangan \/ penyelenggara/i)).toBeDefined();
        expect(screen.getByTestId('prestasi-live-preview')).toBeDefined();

        // TINGKAT_PRESTASI_OPTIONS remain intact alongside DynamicCategoryCombobox
        for (const opt of TINGKAT_PRESTASI_OPTIONS) {
            expect(screen.getByRole('button', { name: new RegExp(`^${opt.label}$`, 'i') })).toBeInTheDocument();
        }

        const combobox = screen.getByRole('combobox');
        expect(combobox).toHaveTextContent(/pilih kategori prestasi \(opsional\)/i);
    });

    it('updates live preview card dynamically as user types', () => {
        render(<TambahPrestasiForm defaultYear={2026} />);

        const namaSiswaInput = screen.getByLabelText(/nama santri \/ siswa/i);
        fireEvent.change(namaSiswaInput, { target: { value: 'Zaskia Adya' } });

        const namaPrestasiInput = screen.getByLabelText(/nama prestasi \/ kejuaraan/i);
        fireEvent.change(namaPrestasiInput, { target: { value: 'Juara 1 Pidato Bahasa Arab' } });

        const previewContainer = screen.getByTestId('prestasi-live-preview');
        expect(previewContainer.textContent).toContain('Zaskia Adya');
        expect(previewContainer.textContent).toContain('Juara 1 Pidato Bahasa Arab');
    });

    it('updates tingkat badge in live preview when user clicks a tingkat pill', () => {
        render(<TambahPrestasiForm defaultYear={2026} />);

        const nasionalPill = screen.getByRole('button', { name: /^Nasional/i });
        fireEvent.click(nasionalPill);

        const previewContainer = screen.getByTestId('prestasi-live-preview');
        expect(previewContainer.textContent).toContain('Nasional');
    });

    it('renders category options from categories prop (or default fallback) and displays kategori badge in live preview when selected', () => {
        render(<TambahPrestasiForm defaultYear={2026} categories={customCategories} />);

        const combobox = screen.getByRole('combobox');
        fireEvent.click(combobox);

        expect(screen.getByRole('option', { name: /tanpa kategori/i })).toBeInTheDocument();
        expect(screen.getByRole('option', { name: /^Akademik$/i })).toBeInTheDocument();
        expect(screen.getByRole('option', { name: /Keagamaan & Tahfidz/i })).toBeInTheDocument();
        expect(screen.queryByRole('option', { name: /Arsip Nonaktif/i })).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('option', { name: /^Akademik$/i }));

        expect(combobox).toHaveTextContent('Akademik');
        const previewContainer = screen.getByTestId('prestasi-live-preview');
        expect(previewContainer).toHaveTextContent('Akademik');

        // Clearing selection removes badge from preview
        fireEvent.click(combobox);
        fireEvent.click(screen.getByRole('option', { name: /tanpa kategori/i }));
        expect(previewContainer).not.toHaveTextContent('Akademik');
    });

    it('falls back to DEFAULT_KATEGORI_BY_MODUL.prestasi when categories prop is omitted and submits selected kategori', async () => {
        render(<TambahPrestasiForm defaultYear={2026} />);

        const combobox = screen.getByRole('combobox');
        fireEvent.click(combobox);

        for (const cat of DEFAULT_KATEGORI_BY_MODUL.prestasi) {
            expect(screen.getByRole('option', { name: new RegExp(`^${cat.nama}$`, 'i') })).toBeInTheDocument();
        }

        fireEvent.click(screen.getByRole('option', { name: /^Olahraga$/i }));

        fireEvent.change(screen.getByLabelText(/nama santri \/ siswa/i), {
            target: { value: 'Rafi Pratama' },
        });
        fireEvent.change(screen.getByLabelText(/nama prestasi \/ kejuaraan/i), {
            target: { value: 'Juara 1 Atletik' },
        });

        const form = document.querySelector('form') as HTMLFormElement;
        fireEvent.submit(form);

        await waitFor(() => {
            expect(createPrestasiAction).toHaveBeenCalled();
        });

        const submittedFormData = vi.mocked(createPrestasiAction).mock.calls[0][1] as FormData;
        expect(submittedFormData.get('kategori')).toBe('Olahraga');
        expect(submittedFormData.get('tingkat')).toBe('Kabupaten');
    });
});
