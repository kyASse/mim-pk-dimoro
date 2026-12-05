'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Loader2,
  Pencil,
  Power,
  PowerOff,
  Search,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  listCategoriesAction,
  updateCategoryAction,
  toggleCategoryActiveAction,
  deleteCategoryAction,
} from '@/app/admin/actions/kategori';
import {
  KATEGORI_COLOR_TOKENS,
  KATEGORI_COLOR_TOKEN_KEYS,
  MODUL_TABLE_MAP,
  type KategoriColorToken,
  type KategoriModul,
} from '@/lib/constants/kategori';
import {
  getKategoriColorStyle,
  isKategoriActive,
  sortKategoriItems,
  type MasterKategoriRecord,
} from '@/lib/utils/kategori';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

export interface ManageKategoriDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  modul: KategoriModul;
  initialCategories?: MasterKategoriRecord[];
  showColorPicker?: boolean;
  onCategoriesUpdated?: (next: MasterKategoriRecord[]) => void;
  onCategoryRenamed?: (oldName: string, newName: string) => void;
}

export interface ColorTokenPickerProps {
  value: KategoriColorToken;
  onChange: (token: KategoriColorToken) => void;
  disabled?: boolean;
  label?: string;
}

/**
 * Renders the 13-token preset color selector for master category colors.
 */
export function ColorTokenPicker({
  value,
  onChange,
  disabled = false,
  label = 'Pilih warna kategori',
}: ColorTokenPickerProps) {
  return (
    <div
      className="flex flex-wrap items-center gap-1.5"
      role="group"
      aria-label={label}
    >
      {KATEGORI_COLOR_TOKEN_KEYS.map((tokenKey) => {
        const config = KATEGORI_COLOR_TOKENS[tokenKey];
        const isSelected = value === tokenKey;
        return (
          <button
            key={tokenKey}
            type="button"
            disabled={disabled}
            onClick={() => onChange(tokenKey)}
            aria-label={`Pilih warna ${config.label}`}
            aria-pressed={isSelected}
            title={config.label}
            className={cn(
              'h-6 w-6 rounded-full border transition-all flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50',
              isSelected
                ? 'ring-2 ring-primary ring-offset-2 ring-offset-background scale-110 border-foreground/40'
                : 'border-black/15 dark:border-white/20 hover:scale-105 opacity-85 hover:opacity-100',
            )}
            style={{ backgroundColor: config.dotColor }}
          >
            {isSelected && (
              <Check className="h-3 w-3 text-white drop-shadow-sm" aria-hidden="true" />
            )}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Administrative modal dialog for inspecting usage counts, renaming, recoloring,
 * reordering, toggling active status, and safely deleting module categories.
 */
export function ManageKategoriDialog({
  open,
  onOpenChange,
  modul,
  initialCategories,
  showColorPicker = false,
  onCategoriesUpdated,
  onCategoryRenamed,
}: ManageKategoriDialogProps) {
  const [categories, setCategories] = useState<MasterKategoriRecord[]>(() =>
    sortKategoriItems(initialCategories ?? []),
  );
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showInactive, setShowInactive] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editNama, setEditNama] = useState('');
  const [editUrutan, setEditUrutan] = useState('0');
  const [editColorToken, setEditColorToken] = useState<KategoriColorToken>('slate');

  const [pendingActionId, setPendingActionId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MasterKategoriRecord | null>(null);

  useEffect(() => {
    if (!open && initialCategories) {
      setCategories(sortKategoriItems(initialCategories));
    }
  }, [open, initialCategories]);

  useEffect(() => {
    if (!open) {
      setEditingId(null);
      setDeleteTarget(null);
      setSearchQuery('');
      setShowInactive(false);
      return;
    }

    let cancelled = false;
    setIsLoading(true);

    void listCategoriesAction(modul, {
      includeInactive: true,
      withUsageCount: true,
    })
      .then((res) => {
        if (cancelled) return;
        if (res.success && Array.isArray(res.data)) {
          setCategories(sortKategoriItems(res.data));
        } else if (!res.success) {
          toast.error(res.message || 'Gagal memuat daftar kategori.');
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        toast.error(
          err instanceof Error ? err.message : 'Gagal memuat daftar kategori.',
        );
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, modul]);

  const sortedCategories = useMemo(
    () => sortKategoriItems(categories),
    [categories],
  );

  const inactiveCount = useMemo(
    () => sortedCategories.filter((item) => !isKategoriActive(item)).length,
    [sortedCategories],
  );

  const visibleCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedCategories.filter((item) => {
      if (!showInactive && !isKategoriActive(item)) {
        return false;
      }
      if (!q) return true;
      return item.nama.toLowerCase().includes(q);
    });
  }, [sortedCategories, showInactive, searchQuery]);

  const handleStartEdit = (item: MasterKategoriRecord) => {
    setEditingId(item.id);
    setEditNama(item.nama);
    setEditUrutan(String(item.urutan ?? 0));
    setEditColorToken(item.color_token ?? 'slate');
  };

  const handleCancelEdit = () => {
    setEditingId(null);
  };

  const handleSaveEdit = async (item: MasterKategoriRecord) => {
    const trimmedNama = editNama.trim();
    if (trimmedNama.length < 2) {
      toast.error('Nama kategori minimal 2 karakter.');
      return;
    }

    const parsedUrutan = Number.parseInt(editUrutan, 10);
    const safeUrutan = Number.isNaN(parsedUrutan) ? 0 : parsedUrutan;

    setPendingActionId(item.id);
    try {
      const res = await updateCategoryAction({
        id: item.id,
        modul,
        nama: trimmedNama,
        color_token: editColorToken,
        urutan: safeUrutan,
      });

      if (!res.success) {
        toast.error(res.message || 'Gagal memperbarui kategori.');
        return;
      }

      const fallbackUpdated: MasterKategoriRecord = {
        ...item,
        nama: trimmedNama,
        color_token: editColorToken,
        warna: KATEGORI_COLOR_TOKENS[editColorToken].dotColor,
        urutan: safeUrutan,
      };
      const updatedRecord: MasterKategoriRecord = {
        ...(res.data ?? fallbackUpdated),
        usageCount: item.usageCount,
      };

      const nextList = sortKategoriItems(
        categories.map((cat) => (cat.id === item.id ? updatedRecord : cat)),
      );
      setCategories(nextList);
      setEditingId(null);

      if (item.nama.trim() !== updatedRecord.nama.trim()) {
        onCategoryRenamed?.(item.nama, updatedRecord.nama);
      }
      onCategoriesUpdated?.(nextList);
      toast.success(`Kategori "${updatedRecord.nama}" berhasil diperbarui.`);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Gagal memperbarui kategori.',
      );
    } finally {
      setPendingActionId(null);
    }
  };

  const handleToggleActive = async (item: MasterKategoriRecord) => {
    const nextIsActive = !isKategoriActive(item);
    setPendingActionId(item.id);

    try {
      const res = await toggleCategoryActiveAction({
        id: item.id,
        modul,
        is_active: nextIsActive,
      });

      if (!res.success) {
        toast.error(res.message || 'Gagal mengubah status kategori.');
        return;
      }

      const updatedRecord: MasterKategoriRecord = {
        ...(res.data ?? { ...item, is_active: nextIsActive }),
        usageCount: item.usageCount,
      };

      const nextList = sortKategoriItems(
        categories.map((cat) => (cat.id === item.id ? updatedRecord : cat)),
      );
      setCategories(nextList);
      onCategoriesUpdated?.(nextList);
      toast.success(
        nextIsActive
          ? `Kategori "${updatedRecord.nama}" berhasil diaktifkan.`
          : `Kategori "${updatedRecord.nama}" dinonaktifkan.`,
      );
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Gagal mengubah status kategori.',
      );
    } finally {
      setPendingActionId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setPendingActionId(target.id);

    try {
      const res = await deleteCategoryAction({
        id: target.id,
        modul,
      });

      if (!res.success) {
        toast.error(res.message || 'Gagal menghapus kategori.');
        setDeleteTarget(null);
        return;
      }

      const nextList = sortKategoriItems(
        categories.filter((cat) => cat.id !== target.id),
      );
      setCategories(nextList);
      setDeleteTarget(null);
      onCategoriesUpdated?.(nextList);
      toast.success(`Kategori "${target.nama}" berhasil dihapus.`);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Gagal menghapus kategori.',
      );
      setDeleteTarget(null);
    } finally {
      setPendingActionId(null);
    }
  };

  const modulLabel = MODUL_TABLE_MAP[modul]?.label ?? modul;

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && pendingActionId) return;
          onOpenChange(nextOpen);
        }}
      >
        <DialogContent
          className="sm:max-w-2xl max-h-[90vh] flex flex-col"
          onEscapeKeyDown={(e) => {
            if (pendingActionId) e.preventDefault();
          }}
          onPointerDownOutside={(e) => {
            if (pendingActionId) e.preventDefault();
          }}
        >
          <DialogHeader>
            <DialogTitle>Kelola Kategori — {modulLabel}</DialogTitle>
            <DialogDescription>
              Atur nama, warna, urutan, dan status aktif kategori. Kategori yang masih
              dipakai dapat dinonaktifkan atau diganti namanya secara otomatis.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                  }
                }}
                placeholder="Cari kategori..."
                aria-label="Cari kategori"
                className="h-10 text-sm sm:h-9 sm:text-xs pl-8"
              />
            </div>

            <Button
              type="button"
              variant={showInactive ? 'secondary' : 'outline'}
              size="sm"
              aria-pressed={showInactive}
              onClick={() => setShowInactive((prev) => !prev)}
              className="h-10 text-sm sm:h-9 sm:text-xs shrink-0 whitespace-nowrap"
            >
              {showInactive
                ? `Sembunyikan Nonaktif (${inactiveCount})`
                : `Tampilkan Nonaktif (${inactiveCount})`}
            </Button>
          </div>

          <div className="flex-1 overflow-y-auto max-h-[52vh] space-y-2 pr-1">
            {isLoading && categories.length === 0 ? (
              <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Memuat daftar kategori...</span>
              </div>
            ) : visibleCategories.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border bg-muted/20 py-8 px-4 text-center text-sm text-muted-foreground">
                {searchQuery.trim()
                  ? 'Tidak ada kategori yang cocok dengan pencarian.'
                  : 'Belum ada kategori aktif pada modul ini.'}
              </div>
            ) : (
              visibleCategories.map((item) => {
                const active = isKategoriActive(item);
                const isUsageLoading = isLoading || item.usageCount === undefined;
                const usageCount = item.usageCount ?? 0;
                const isInUse = !isUsageLoading && usageCount > 0;
                const isEditing = editingId === item.id;
                const isBusy = pendingActionId === item.id;
                const colorStyle = getKategoriColorStyle(
                  item.color_token,
                  item.warna,
                );

                return (
                  <div
                    key={item.id}
                    data-testid={`manage-kategori-row-${item.id}`}
                    className={cn(
                      'rounded-lg border border-border bg-card p-3 transition-colors',
                      !active && 'bg-muted/30 border-dashed opacity-85',
                    )}
                  >
                    {isEditing ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                          <div className="sm:col-span-3 space-y-1.5">
                            <Label
                              htmlFor={`edit-nama-${item.id}`}
                              className="text-xs font-semibold"
                            >
                              Nama Kategori
                            </Label>
                            <Input
                              id={`edit-nama-${item.id}`}
                              type="text"
                              value={editNama}
                              onChange={(e) => setEditNama(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  void handleSaveEdit(item);
                                }
                              }}
                              disabled={isBusy}
                              className="h-10 text-sm sm:h-9 sm:text-xs"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <Label
                              htmlFor={`edit-urutan-${item.id}`}
                              className="text-xs font-semibold"
                            >
                              Urutan
                            </Label>
                            <Input
                              id={`edit-urutan-${item.id}`}
                              type="number"
                              min={0}
                              max={999}
                              value={editUrutan}
                              onChange={(e) => setEditUrutan(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  void handleSaveEdit(item);
                                }
                              }}
                              disabled={isBusy}
                              className="h-10 text-sm sm:h-9 sm:text-xs"
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <span className="block text-xs font-semibold text-foreground">
                            {showColorPicker ? 'Warna Kategori' : 'Warna Badge'}
                          </span>
                          <ColorTokenPicker
                            value={editColorToken}
                            onChange={setEditColorToken}
                            disabled={isBusy}
                            label={`Pilih warna untuk ${item.nama}`}
                          />
                        </div>

                        {isInUse && (
                          <p className="rounded-md bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-xs text-amber-900 dark:bg-amber-950/40 dark:border-amber-900/60 dark:text-amber-200">
                            Mengubah nama akan otomatis memperbarui {usageCount} data terkait
                          </p>
                        )}

                        <div className="flex items-center justify-end gap-2 pt-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isBusy}
                            onClick={handleCancelEdit}
                            className="h-10 text-sm sm:h-9 sm:text-xs"
                          >
                            Batal
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => void handleSaveEdit(item)}
                            className="h-10 text-sm sm:h-9 sm:text-xs gap-1.5"
                          >
                            {isBusy && (
                              <Loader2
                                className="h-3.5 w-3.5 animate-spin"
                                aria-hidden="true"
                              />
                            )}
                            <span>Simpan</span>
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2 min-w-0 flex-wrap">
                          <span
                            className="h-3 w-3 rounded-full shrink-0 border border-black/10 dark:border-white/15"
                            style={{ backgroundColor: colorStyle.dotColor }}
                            aria-hidden="true"
                          />
                          <span className="font-medium text-sm text-foreground truncate">
                            {item.nama}
                          </span>
                          <Badge
                            variant="secondary"
                            className="text-xs font-normal shrink-0"
                          >
                            {isUsageLoading ? 'Memeriksa...' : `${usageCount} dipakai`}
                          </Badge>
                          {!active && (
                            <Badge
                              variant="outline"
                              className="text-xs text-muted-foreground shrink-0"
                            >
                              Nonaktif
                            </Badge>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isUsageLoading || Boolean(pendingActionId)}
                            onClick={() => handleStartEdit(item)}
                            aria-label={`Edit ${item.nama}`}
                            className="h-10 text-sm sm:h-9 sm:text-xs gap-1"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Edit</span>
                          </Button>

                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isUsageLoading || Boolean(pendingActionId)}
                            onClick={() => void handleToggleActive(item)}
                            aria-label={
                              active
                                ? `Nonaktifkan ${item.nama}`
                                : `Aktifkan ${item.nama}`
                            }
                            className="h-10 text-sm sm:h-9 sm:text-xs gap-1"
                          >
                            {active ? (
                              <>
                                <PowerOff
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                <span>Nonaktifkan</span>
                              </>
                            ) : (
                              <>
                                <Power
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                <span>Aktifkan</span>
                              </>
                            )}
                          </Button>

                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isUsageLoading || isInUse || Boolean(pendingActionId)}
                            title={
                              isUsageLoading
                                ? 'Memeriksa penggunaan kategori...'
                                : isInUse
                                  ? `Tidak dapat dihapus karena masih dipakai oleh ${usageCount} data`
                                  : `Hapus kategori ${item.nama}`
                            }
                            onClick={() => setDeleteTarget(item)}
                            aria-label={`Hapus ${item.nama}`}
                            className="h-10 text-sm sm:h-9 sm:text-xs gap-1 text-destructive hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Hapus</span>
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !pendingActionId) {
            setDeleteTarget(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Kategori</AlertDialogTitle>
            <AlertDialogDescription>
              Apakah Anda yakin ingin menghapus kategori &ldquo;{deleteTarget?.nama}
              &rdquo;? Tindakan ini tidak dapat dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={Boolean(pendingActionId)}
              className="h-10 text-sm sm:h-9 sm:text-xs"
            >
              Batal
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={Boolean(pendingActionId)}
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmDelete();
              }}
              className="h-10 text-sm sm:h-9 sm:text-xs bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {pendingActionId === deleteTarget?.id ? 'Menghapus...' : 'Ya, Hapus'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export default ManageKategoriDialog;
