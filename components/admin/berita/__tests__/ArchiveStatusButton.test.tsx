import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ArchiveStatusButton from '../ArchiveStatusButton';
import { updateBeritaStatusAction } from '@/app/admin/berita/actions';
import { toast } from 'sonner';

const mockRefresh = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: mockRefresh,
  }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@/app/admin/berita/actions', () => ({
  updateBeritaStatusAction: vi.fn(),
}));

describe('ArchiveStatusButton', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('archives a published article and refreshes router on success', async () => {
    vi.mocked(updateBeritaStatusAction).mockResolvedValue({
      success: true,
      message: 'Berita berhasil diarsipkan.',
    });

    render(<ArchiveStatusButton beritaId={10} currentStatus="terbit" />);

    const button = screen.getByRole('button', { name: /Arsipkan berita/i });
    expect(button.textContent).toContain('Arsipkan');
    fireEvent.click(button);

    await waitFor(() => {
      expect(updateBeritaStatusAction).toHaveBeenCalledWith(10, 'arsip');
      expect(toast.success).toHaveBeenCalledWith('Berita berhasil diarsipkan.');
      expect(mockRefresh).toHaveBeenCalled();
    });
  });

  it('restores an archived article back to terbit', async () => {
    vi.mocked(updateBeritaStatusAction).mockResolvedValue({
      success: true,
      message: 'Berita berhasil diterbitkan kembali.',
    });

    render(<ArchiveStatusButton beritaId={25} currentStatus="arsip" />);

    const button = screen.getByRole('button', { name: /Terbitkan kembali berita/i });
    expect(button.textContent).toContain('Terbitkan');
    fireEvent.click(button);

    await waitFor(() => {
      expect(updateBeritaStatusAction).toHaveBeenCalledWith(25, 'terbit');
      expect(toast.success).toHaveBeenCalledWith('Berita berhasil diterbitkan kembali.');
      expect(mockRefresh).toHaveBeenCalled();
    });
  });

  it('renders compact icon-only button when compact=true and shows error toast on failure', async () => {
    vi.mocked(updateBeritaStatusAction).mockResolvedValue({
      success: false,
      message: 'Gagal memperbarui status',
    });

    render(<ArchiveStatusButton beritaId={7} currentStatus="draft" compact />);

    const button = screen.getByRole('button', { name: /Arsipkan berita/i });
    expect(button.textContent?.trim()).toBe('');
    fireEvent.click(button);

    await waitFor(() => {
      expect(updateBeritaStatusAction).toHaveBeenCalledWith(7, 'arsip');
      expect(toast.error).toHaveBeenCalledWith('Gagal memperbarui status');
      expect(mockRefresh).not.toHaveBeenCalled();
    });
  });
});
