'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronsUpDown,
  Loader2,
  Search,
  Settings,
} from 'lucide-react';
import { toast } from 'sonner';
import { createCategoryAction } from '@/app/admin/actions/kategori';
import {
  DEFAULT_KATEGORI_BY_MODUL,
  KATEGORI_COLOR_TOKENS,
  type KategoriColorToken,
  type KategoriModul,
} from '@/lib/constants/kategori';
import {
  getKategoriColorStyle,
  isKategoriActive,
  slugifyKategori,
  sortKategoriItems,
  type MasterKategoriRecord,
} from '@/lib/utils/kategori';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  ColorTokenPicker,
  ManageKategoriDialog,
} from '@/components/admin/shared/ManageKategoriDialog';

export interface DynamicCategoryComboboxProps {
  modul: KategoriModul;
  value: string;
  onChange: (value: string) => void;
  categories?: MasterKategoriRecord[];
  onCategoriesChange?: (next: MasterKategoriRecord[]) => void;
  showColorPicker?: boolean;
  allowClear?: boolean;
  placeholder?: string;
  disabled?: boolean;
  name?: string;
  id?: string;
  showManageButton?: boolean;
}

function buildFallbackCategories(modul: KategoriModul): MasterKategoriRecord[] {
  const defaults = DEFAULT_KATEGORI_BY_MODUL[modul] ?? [];
  return sortKategoriItems(
    defaults.map((item) => {
      const slug = slugifyKategori(item.nama);
      return {
        id: `default-${modul}-${slug}`,
        modul,
        nama: item.nama,
        slug,
        warna: KATEGORI_COLOR_TOKENS[item.color_token].dotColor,
        color_token: item.color_token,
        urutan: item.urutan,
        is_active: true,
      };
    }),
  );
}

/**
 * Reusable searchable category combobox with inline category creation,
 * legacy/inactive selection preservation, and integrated ManageKategoriDialog.
 */
export function DynamicCategoryCombobox({
  modul,
  value,
  onChange,
  categories,
  onCategoriesChange,
  showColorPicker = false,
  allowClear = false,
  placeholder = 'Pilih kategori...',
  disabled = false,
  name,
  id,
  showManageButton = true,
}: DynamicCategoryComboboxProps) {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);

  const [localCategories, setLocalCategories] = useState<MasterKategoriRecord[]>(
    () =>
      categories !== undefined
        ? sortKategoriItems(categories)
        : buildFallbackCategories(modul),
  );
  const [isOpen, setIsOpen] = useState(false);
  const [isManageOpen, setIsManageOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newColorToken, setNewColorToken] =
    useState<KategoriColorToken>('slate');
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    if (categories !== undefined) {
      setLocalCategories(sortKategoriItems(categories));
      return;
    }
    setLocalCategories(buildFallbackCategories(modul));
  }, [categories, modul]);

  useEffect(() => {
    if (!isOpen) {
      setSearchQuery('');
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isOpen && event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setIsOpen(false);
      }
    };

    const handleOutsideEvent = (event: MouseEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        target.isConnected &&
        containerRef.current &&
        !containerRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('mousedown', handleOutsideEvent);
    document.addEventListener('click', handleOutsideEvent);

    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('mousedown', handleOutsideEvent);
      document.removeEventListener('click', handleOutsideEvent);
    };
  }, [isOpen]);

  const trimmedValue = value.trim();

  const matchedCurrent = useMemo(() => {
    if (!trimmedValue) return undefined;
    const lowerTarget = trimmedValue.toLowerCase();
    return localCategories.find(
      (item) => item.nama.trim().toLowerCase() === lowerTarget,
    );
  }, [localCategories, trimmedValue]);

  const hasInactiveOrUnknownCurrent = Boolean(
    trimmedValue && (!matchedCurrent || !isKategoriActive(matchedCurrent)),
  );

  const currentColorStyle = getKategoriColorStyle(
    matchedCurrent?.color_token,
    matchedCurrent?.warna,
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredActiveCategories = useMemo(() => {
    const activeSorted = sortKategoriItems(
      localCategories.filter(isKategoriActive),
    );
    if (!normalizedQuery) return activeSorted;
    return activeSorted.filter((item) =>
      item.nama.toLowerCase().includes(normalizedQuery),
    );
  }, [localCategories, normalizedQuery]);

  const showClearOption =
    allowClear &&
    (!normalizedQuery || 'tanpa kategori'.includes(normalizedQuery));

  const showInactiveCurrentOption =
    hasInactiveOrUnknownCurrent &&
    (!normalizedQuery || trimmedValue.toLowerCase().includes(normalizedQuery));

  const handleSelectValue = (nextValue: string) => {
    onChange(nextValue);
    setIsOpen(false);
  };

  const handleCreateCategory = async () => {
    const trimmedName = newCategoryName.trim();
    if (trimmedName.length < 2) {
      toast.error('Nama kategori minimal 2 karakter.');
      return;
    }

    setIsCreating(true);
    try {
      const selectedToken: KategoriColorToken = showColorPicker
        ? newColorToken
        : 'slate';
      const res = await createCategoryAction({
        modul,
        nama: trimmedName,
        color_token: selectedToken,
      });

      if (!res.success || !res.data) {
        toast.error(res.message || 'Gagal menambahkan kategori.');
        return;
      }

      const created = res.data;
      const alreadyExists = localCategories.some(
        (item) =>
          item.id === created.id ||
          item.nama.trim().toLowerCase() === created.nama.trim().toLowerCase(),
      );
      const nextList = sortKategoriItems(
        alreadyExists
          ? localCategories.map((item) =>
              item.id === created.id ||
              item.nama.trim().toLowerCase() ===
                created.nama.trim().toLowerCase()
                ? created
                : item,
            )
          : [...localCategories, created],
      );

      setLocalCategories(nextList);
      onCategoriesChange?.(nextList);
      onChange(created.nama);
      setNewCategoryName('');
      setNewColorToken('slate');
      setIsOpen(false);
      toast.success(`Kategori "${created.nama}" berhasil ditambahkan.`);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Gagal menambahkan kategori.',
      );
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      {name ? <input type="hidden" name={name} value={value} /> : null}

      <div className="flex items-center gap-2">
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          aria-controls={isOpen ? listboxId : undefined}
          disabled={disabled}
          onClick={() => {
            if (!disabled) {
              setIsOpen((prev) => !prev);
            }
          }}
          className={cn(
            'flex h-10 text-sm sm:h-9 sm:text-xs w-full min-w-0 flex-1 items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-1.5 text-left shadow-sm transition-colors',
            'hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
            'disabled:cursor-not-allowed disabled:opacity-50',
            !trimmedValue && 'text-muted-foreground',
          )}
        >
          <span className="flex items-center gap-2 min-w-0 truncate">
            {trimmedValue ? (
              <>
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0 border border-black/10 dark:border-white/15"
                  style={{ backgroundColor: currentColorStyle.dotColor }}
                  aria-hidden="true"
                />
                <span className="truncate font-medium text-foreground">
                  {matchedCurrent?.nama ?? trimmedValue}
                </span>
              </>
            ) : (
              <span className="truncate">{placeholder}</span>
            )}
          </span>
          <ChevronsUpDown
            className="h-4 w-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
        </button>

        {showManageButton && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => {
              setIsOpen(false);
              setIsManageOpen(true);
            }}
            title="Kelola daftar kategori"
            className="h-10 text-sm sm:h-9 sm:text-xs gap-1.5 shrink-0"
          >
            <Settings className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Kelola</span>
          </Button>
        )}
      </div>

      {isOpen && (
        <div className="absolute left-0 right-0 z-50 mt-1.5 rounded-md border border-border bg-popover p-2.5 text-popover-foreground shadow-md">
          <div className="relative mb-2">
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

          <div
            id={listboxId}
            role="listbox"
            className="max-h-52 overflow-y-auto space-y-1 pr-0.5"
          >
            {showClearOption && (
              <button
                type="button"
                role="option"
                aria-selected={trimmedValue === ''}
                onClick={() => handleSelectValue('')}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-sm px-2.5 py-2 text-left text-sm sm:text-xs transition-colors hover:bg-accent hover:text-accent-foreground',
                  trimmedValue === ''
                    ? 'bg-accent/60 font-medium text-foreground'
                    : 'text-muted-foreground',
                )}
              >
                <span className="truncate">Tanpa Kategori</span>
                {trimmedValue === '' && (
                  <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
              </button>
            )}

            {showInactiveCurrentOption && (
              <button
                type="button"
                role="option"
                disabled
                aria-selected={true}
                className="flex w-full items-center justify-between gap-2 rounded-sm px-2.5 py-2 text-left text-sm sm:text-xs bg-muted/50 text-muted-foreground opacity-75 cursor-not-allowed"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0 border border-black/10 dark:border-white/15"
                    style={{ backgroundColor: currentColorStyle.dotColor }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{`${matchedCurrent?.nama ?? trimmedValue} • Nonaktif`}</span>
                </span>
                <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>
            )}

            {filteredActiveCategories.map((cat) => {
              const isSelected =
                cat.nama.trim().toLowerCase() === trimmedValue.toLowerCase();
              const colorStyle = getKategoriColorStyle(
                cat.color_token,
                cat.warna,
              );

              return (
                <button
                  key={cat.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleSelectValue(cat.nama)}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-sm px-2.5 py-2 text-left text-sm sm:text-xs transition-colors hover:bg-accent hover:text-accent-foreground',
                    isSelected && 'bg-accent/60 font-medium',
                  )}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0 border border-black/10 dark:border-white/15"
                      style={{ backgroundColor: colorStyle.dotColor }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{cat.nama}</span>
                  </span>
                  {isSelected && (
                    <Check
                      className="h-3.5 w-3.5 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}

            {filteredActiveCategories.length === 0 &&
              !showClearOption &&
              !showInactiveCurrentOption && (
                <p className="py-3 px-2 text-center text-xs text-muted-foreground">
                  Kategori tidak ditemukan.
                </p>
              )}
          </div>

          <div className="border-t border-border pt-2.5 mt-2 space-y-2">
            <p className="text-xs font-semibold text-muted-foreground">
              + Tambah Kategori Baru
            </p>

            {showColorPicker && (
              <ColorTokenPicker
                value={newColorToken}
                onChange={setNewColorToken}
                disabled={isCreating}
                label="Pilih warna kategori baru"
              />
            )}

            <div className="flex items-center gap-2">
              <Input
                type="text"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    e.stopPropagation();
                    void handleCreateCategory();
                  }
                }}
                placeholder="Nama kategori baru..."
                aria-label="Nama kategori baru"
                disabled={isCreating}
                className="h-10 text-sm sm:h-9 sm:text-xs flex-1"
              />
              <Button
                type="button"
                size="sm"
                disabled={isCreating || newCategoryName.trim().length === 0}
                onClick={() => void handleCreateCategory()}
                className="h-10 text-sm sm:h-9 sm:text-xs shrink-0"
              >
                {isCreating ? (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  'Tambah'
                )}
              </Button>
            </div>
          </div>
        </div>
      )}

      {showManageButton && (
        <ManageKategoriDialog
          open={isManageOpen}
          onOpenChange={setIsManageOpen}
          modul={modul}
          initialCategories={localCategories}
          showColorPicker={showColorPicker}
          onCategoriesUpdated={(next) => {
            const sorted = sortKategoriItems(next);
            setLocalCategories(sorted);
            onCategoriesChange?.(sorted);
          }}
          onCategoryRenamed={(oldName, newName) => {
            if (trimmedValue.toLowerCase() === oldName.trim().toLowerCase()) {
              onChange(newName);
            }
          }}
        />
      )}
    </div>
  );
}

export default DynamicCategoryCombobox;
