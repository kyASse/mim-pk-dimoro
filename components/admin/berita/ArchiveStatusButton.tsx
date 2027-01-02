'use client';

import React, { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Archive, ArchiveRestore, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { updateBeritaStatusAction } from '@/app/admin/berita/actions';
import { normalizeBeritaStatus, type BeritaStatus } from '@/lib/utils/berita-archive';

interface ArchiveStatusButtonProps {
  beritaId: number;
  currentStatus: string;
  compact?: boolean;
}

export default function ArchiveStatusButton({
  beritaId,
  currentStatus,
  compact = false,
}: ArchiveStatusButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const normalized = normalizeBeritaStatus(currentStatus);
  const isArchived = normalized === 'arsip';
  const targetStatus: BeritaStatus = isArchived ? 'terbit' : 'arsip';

  const handleToggle = () => {
    startTransition(async () => {
      try {
        const result = await updateBeritaStatusAction(beritaId, targetStatus);
        if (!result.success) {
          toast.error(result.message || 'Gagal memperbarui status berita');
          return;
        }
        toast.success(
          result.message ||
            (isArchived ? 'Berita berhasil diterbitkan kembali.' : 'Berita berhasil diarsipkan.')
        );
        router.refresh();
      } catch (err) {
        console.error('Error toggling berita archive status:', err);
        toast.error('Terjadi kesalahan saat memperbarui status berita');
      }
    });
  };

  const label = isArchived ? 'Terbitkan' : 'Arsipkan';
  const title = isArchived ? 'Terbitkan Kembali' : 'Arsipkan Berita';
  const ariaLabel = isArchived ? 'Terbitkan kembali berita' : 'Arsipkan berita';
  const Icon = isArchived ? ArchiveRestore : Archive;

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={isPending}
      onClick={handleToggle}
      title={title}
      aria-label={ariaLabel}
      className={
        compact
          ? 'h-8 w-8 p-0 hover:bg-muted'
          : 'h-9 px-3 text-xs gap-1.5 hover:bg-muted/80'
      }
    >
      {isPending ? (
        <Loader2 className={compact ? 'h-4 w-4 animate-spin' : 'w-3.5 h-3.5 animate-spin'} />
      ) : (
        <Icon
          className={
            compact
              ? isArchived
                ? 'h-4 w-4 text-emerald-600 dark:text-emerald-400'
                : 'h-4 w-4 text-slate-600 dark:text-slate-300'
              : isArchived
                ? 'w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400'
                : 'w-3.5 h-3.5 text-slate-600 dark:text-slate-300'
          }
        />
      )}
      {!compact && <span>{label}</span>}
    </Button>
  );
}
