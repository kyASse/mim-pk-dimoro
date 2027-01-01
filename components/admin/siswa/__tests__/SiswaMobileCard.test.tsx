import { describe, it, expect, vi, beforeAll } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import SiswaMobileCard from '../SiswaMobileCard';

beforeAll(() => {
  class MockResizeObserver {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  }
  global.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;

  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  window.HTMLElement.prototype.hasPointerCapture = vi.fn();
  window.HTMLElement.prototype.releasePointerCapture = vi.fn();
});

describe('SiswaMobileCard Component', () => {
  const mockSiswa = {
    id: 'siswa-1',
    nama_lengkap: 'Muhammad Al-Fatih',
    tanggal_lahir: '2019-08-20',
    kelompok: 'Kelas 1A',
    rombel_id: 'rombel-1a',
    profile_orang_tua_id: 'parent-1',
    parentProfile: {
      id: 'parent-1',
      nama_lengkap: 'Sultan Murad',
      email: 'murad@example.com',
    },
  };

  const mockRombels = [
    { id: 'rombel-1a', nama: 'Kelas 1A' },
    { id: 'rombel-1b', nama: 'Kelas 1B' },
  ];

  it('renders student name, avatar initials, and parent account status', () => {
    render(
      <SiswaMobileCard
        siswa={mockSiswa}
        rombels={mockRombels}
        onOpenLinkModal={vi.fn()}
        onRombelChange={vi.fn()}
        onDelete={vi.fn()}
        isPending={false}
      />
    );

    expect(screen.getByText('Muhammad Al-Fatih')).toBeDefined();
    expect(screen.getByText('MA')).toBeDefined();
    expect(screen.getByText(/Sultan Murad/)).toBeDefined();
  });

  it('triggers onOpenLinkModal when Kelola Akun Wali button is clicked', () => {
    const handleOpenLinkModal = vi.fn();
    render(
      <SiswaMobileCard
        siswa={mockSiswa}
        rombels={mockRombels}
        onOpenLinkModal={handleOpenLinkModal}
        onRombelChange={vi.fn()}
        onDelete={vi.fn()}
        isPending={false}
      />
    );

    const linkBtn = screen.getByRole('button', { name: /kelola akun wali/i });
    fireEvent.click(linkBtn);
    expect(handleOpenLinkModal).toHaveBeenCalledWith(mockSiswa);
  });

  it('keeps archived rombel option selected as Kelas 1 Lama • Arsip instead of Belum Ditetapkan', () => {
    const archivedSiswa = {
      ...mockSiswa,
      id: 'siswa-arsip',
      kelompok: 'Kelas 1 Lama',
      rombel_id: 'rombel-arsip',
    };

    const rombelsWithArchived = [
      { id: 'rombel-1a', nama: 'Kelas 1A', is_active: true, tingkat: 1, urutan: 1 },
      { id: 'rombel-1b', nama: 'Kelas 1B', is_active: true, tingkat: 1, urutan: 2 },
      { id: 'rombel-arsip', nama: 'Kelas 1 Lama', is_active: false, tingkat: 1, urutan: 3 },
      { id: 'rombel-arsip-2', nama: 'Kelas 2 Lama', is_active: false, tingkat: 2, urutan: 1 },
    ];

    render(
      <SiswaMobileCard
        siswa={archivedSiswa}
        rombels={rombelsWithArchived}
        onOpenLinkModal={vi.fn()}
        onRombelChange={vi.fn()}
        onDelete={vi.fn()}
        isPending={false}
      />
    );

    const trigger = screen.getByRole('combobox');
    expect(trigger.textContent).toContain('Kelas 1 Lama • Arsip');
    expect(trigger.textContent).not.toContain('Belum Ditetapkan');

    fireEvent.click(trigger);

    const archivedOption = screen.getByRole('option', { name: 'Kelas 1 Lama • Arsip' });
    expect(archivedOption.getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByRole('option', { name: 'Kelas 1A' })).toBeDefined();
    expect(screen.queryByRole('option', { name: /Kelas 2 Lama/i })).toBeNull();
  });

  it('displays NISN, L/P code, and status badge (defaulting to Aktif when null)', () => {
    const siswaWithEmis = {
      ...mockSiswa,
      nisn: '0123456789',
      jenis_kelamin: 'L' as const,
      status_siswa: 'mutasi' as const,
    };

    const { rerender } = render(
      <SiswaMobileCard
        siswa={siswaWithEmis}
        rombels={mockRombels}
        onOpenLinkModal={vi.fn()}
        onRombelChange={vi.fn()}
        onDelete={vi.fn()}
        isPending={false}
      />
    );

    expect(screen.getByText(/0123456789/)).toBeDefined();
    expect(screen.getByText('L')).toBeDefined();
    expect(screen.getByText('Mutasi')).toBeDefined();

    rerender(
      <SiswaMobileCard
        siswa={{ ...mockSiswa, status_siswa: null }}
        rombels={mockRombels}
        onOpenLinkModal={vi.fn()}
        onRombelChange={vi.fn()}
        onDelete={vi.fn()}
        isPending={false}
      />
    );
    expect(screen.getByText('Aktif')).toBeDefined();
  });

  it('triggers onEditBiodata when Edit Biodata button is clicked', () => {
    const handleEditBiodata = vi.fn();
    render(
      <SiswaMobileCard
        siswa={mockSiswa}
        rombels={mockRombels}
        onOpenLinkModal={vi.fn()}
        onEditBiodata={handleEditBiodata}
        onRombelChange={vi.fn()}
        onDelete={vi.fn()}
        isPending={false}
      />
    );

    const editBtn = screen.getByRole('button', { name: /edit biodata/i });
    fireEvent.click(editBtn);
    expect(handleEditBiodata).toHaveBeenCalledWith(mockSiswa);
  });
});
