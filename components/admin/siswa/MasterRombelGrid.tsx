"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  Calendar,
  GraduationCap,
  Loader2,
  Settings2,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { deleteRombelAction, toggleArchiveRombelAction } from "@/app/admin/siswa/actions";
import {
  formatTingkatLabel,
  getAvailableTahunAjaran,
  getDefaultTahunAjaran,
  isRombelActive,
  sortRombels,
  type RombelRecord,
} from "@/lib/utils/rombel";
import RombelFormDialog from "./RombelFormDialog";

export type RombelItem = RombelRecord;

interface MasterRombelGridProps {
  rombels: RombelItem[];
}

/**
 * Interactive Master Rombel grid supporting year filtering, archive toggling, and CRUD dialogs.
 */
export default function MasterRombelGrid({ rombels }: MasterRombelGridProps) {
  const router = useRouter();
  const [selectedTahunAjaran, setSelectedTahunAjaran] = useState<string>("ALL");
  const [showArchived, setShowArchived] = useState(false);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<"create" | "edit">("create");
  const [editingRombel, setEditingRombel] = useState<RombelItem | null>(null);

  const [archiveTarget, setArchiveTarget] = useState<RombelItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RombelItem | null>(null);
  const [isPending, startTransition] = useTransition();

  const availableYears = getAvailableTahunAjaran(rombels);
  const effectiveTahunAjaran =
    selectedTahunAjaran !== "ALL" && !availableYears.includes(selectedTahunAjaran)
      ? "ALL"
      : selectedTahunAjaran;

  const defaultFormTahunAjaran =
    effectiveTahunAjaran !== "ALL"
      ? effectiveTahunAjaran
      : getDefaultTahunAjaran(rombels) || "2026/2027";

  const yearFilteredRombels =
    effectiveTahunAjaran === "ALL"
      ? rombels
      : rombels.filter((rombel) => rombel.tahun_ajaran === effectiveTahunAjaran);

  const activeCount = yearFilteredRombels.filter((rombel) => isRombelActive(rombel)).length;
  const archivedCount = yearFilteredRombels.filter((rombel) => !isRombelActive(rombel)).length;

  const visibleRombels = sortRombels(
    yearFilteredRombels.filter((rombel) => showArchived || isRombelActive(rombel)),
  );

  const handleOpenCreate = () => {
    setFormMode("create");
    setEditingRombel(null);
    setIsFormOpen(true);
  };

  const handleOpenEdit = (rombel: RombelItem) => {
    setFormMode("edit");
    setEditingRombel(rombel);
    setIsFormOpen(true);
  };

  const handleConfirmArchiveToggle = () => {
    if (!archiveTarget) return;
    const target = archiveTarget;
    const nextIsActive = !isRombelActive(target);

    startTransition(async () => {
      try {
        const res = await toggleArchiveRombelAction(target.id, nextIsActive);
        if (res.success) {
          toast.success(
            nextIsActive
              ? `Rombel ${target.nama} berhasil dipulihkan`
              : `Rombel ${target.nama} berhasil diarsipkan`,
          );
          setArchiveTarget(null);
          router.refresh();
        } else {
          toast.error(res.message || "Gagal mengubah status arsip rombel");
        }
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : "Terjadi kesalahan");
      }
    });
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const target = deleteTarget;

    startTransition(async () => {
      try {
        const res = await deleteRombelAction(target.id);
        if (res.success) {
          toast.success(`Rombel ${target.nama} berhasil dihapus`);
          setDeleteTarget(null);
          router.refresh();
        } else {
          toast.error(res.message || "Gagal menghapus rombel");
        }
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : "Terjadi kesalahan");
      }
    });
  };

  const isTargetActive = archiveTarget ? isRombelActive(archiveTarget) : true;
  const archiveTargetSiswaCount = archiveTarget?.siswaCount || 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-primary shrink-0" />
            <span>Master Rombongan Belajar (Rombel)</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Menampilkan {visibleRombels.length} rombel ({activeCount} aktif
            {archivedCount > 0 ? `, ${archivedCount} arsip` : ""}) beserta penetapan Guru Wali Kelas
            dan kapasitas daya tampung.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
          <Select value={effectiveTahunAjaran} onValueChange={setSelectedTahunAjaran}>
            <SelectTrigger
              aria-label="Filter Tahun Ajaran"
              className="w-full sm:w-[190px] h-10 text-sm sm:h-8 sm:text-xs bg-background"
            >
              <SelectValue placeholder="Semua Tahun Ajaran" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Semua Tahun Ajaran</SelectItem>
              {availableYears.map((year) => (
                <SelectItem key={year} value={year}>
                  {year}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant={showArchived ? "secondary" : "outline"}
            size="sm"
            aria-pressed={showArchived}
            onClick={() => setShowArchived((prev) => !prev)}
            className="h-10 text-sm sm:h-8 sm:text-xs gap-1.5 shrink-0"
          >
            <Archive className="h-3.5 w-3.5" />
            <span>
              {showArchived
                ? `Sembunyikan Arsip (${archivedCount})`
                : `Tampilkan Arsip (${archivedCount})`}
            </span>
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={handleOpenCreate}
            className="h-10 text-sm sm:h-8 sm:text-xs font-semibold shrink-0"
          >
            + Tambah Rombel
          </Button>
        </div>
      </div>

      {visibleRombels.length === 0 ? (
        <Card className="border-dashed border-border bg-muted/20">
          <CardContent className="py-10 text-center space-y-2">
            <p className="text-sm font-medium text-foreground">
              Belum ada rombel yang sesuai dengan filter saat ini.
            </p>
            <p className="text-xs text-muted-foreground">
              Ubah filter tahun ajaran, tampilkan arsip, atau tambahkan rombel baru.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-4">
          {visibleRombels.map((rombel) => {
            const active = isRombelActive(rombel);
            const currentCount = rombel.siswaCount || 0;
            const maxCapacity = rombel.kapasitas || 28;
            const hasSiswa = currentCount > 0;
            const fillPercentage = Math.min(100, Math.round((currentCount / maxCapacity) * 100));
            const isAlmostFull = fillPercentage >= 90;

            return (
              <Card
                key={rombel.id}
                data-testid={`rombel-card-${rombel.id}`}
                className={`border-border shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between ${
                  active ? "" : "opacity-85 bg-muted/25 border-dashed"
                }`}
              >
                <CardHeader className="pb-3 border-b border-border/40 space-y-1.5 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Badge className="font-bold text-xs bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20 truncate">
                        {rombel.nama}
                      </Badge>
                      {!active && (
                        <Badge variant="secondary" className="text-[11px] font-semibold shrink-0">
                          Arsip
                        </Badge>
                      )}
                    </div>
                    <span className="text-[11px] font-mono text-muted-foreground flex items-center gap-1 shrink-0">
                      <Calendar className="h-3 w-3" />
                      {rombel.tahun_ajaran}
                    </span>
                  </div>
                  <CardTitle className="text-sm font-semibold text-foreground flex items-center gap-1.5 pt-1">
                    <UserCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span className="truncate">
                      {rombel.wali_kelas_nama || "Wali Kelas Belum Diatur"}
                    </span>
                  </CardTitle>
                  <CardDescription className="text-[11px]">
                    {formatTingkatLabel(rombel.tingkat)}
                  </CardDescription>
                </CardHeader>

                <CardContent className="p-4 pt-3 pb-3 space-y-3">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-muted-foreground flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" />
                        Siswa Terdaftar
                      </span>
                      <span
                        className={
                          isAlmostFull
                            ? "text-amber-600 font-bold"
                            : "text-foreground font-semibold"
                        }
                      >
                        {currentCount} / {maxCapacity} Siswa
                      </span>
                    </div>
                    <div className="w-full bg-muted rounded-full h-2 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isAlmostFull ? "bg-amber-500" : "bg-primary"
                        }`}
                        style={{ width: `${fillPercentage}%` }}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleOpenEdit(rombel)}
                      className="w-full h-10 text-sm sm:h-8 sm:text-xs gap-1.5 border-border hover:bg-muted/60"
                      aria-label={`Atur Rombel ${rombel.nama}`}
                    >
                      <Settings2 className="h-3.5 w-3.5" />
                      <span>Atur Rombel</span>
                    </Button>

                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setArchiveTarget(rombel)}
                        className="h-10 text-sm sm:h-8 sm:text-xs gap-1.5 border-border hover:bg-muted/60"
                        aria-label={
                          active ? `Arsipkan ${rombel.nama}` : `Pulihkan ${rombel.nama}`
                        }
                      >
                        {active ? (
                          <>
                            <Archive className="h-3.5 w-3.5" />
                            <span>Arsipkan</span>
                          </>
                        ) : (
                          <>
                            <ArchiveRestore className="h-3.5 w-3.5" />
                            <span>Pulihkan</span>
                          </>
                        )}
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={hasSiswa}
                        title={
                          hasSiswa
                            ? `Tidak dapat dihapus karena masih memiliki ${currentCount} siswa`
                            : `Hapus permanen rombel ${rombel.nama}`
                        }
                        onClick={() => setDeleteTarget(rombel)}
                        className="h-10 text-sm sm:h-8 sm:text-xs gap-1.5 border-border text-destructive hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                        aria-label={`Hapus ${rombel.nama}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Hapus</span>
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <RombelFormDialog
        open={isFormOpen}
        onOpenChange={setIsFormOpen}
        mode={formMode}
        initialRombel={editingRombel}
        defaultTahunAjaran={defaultFormTahunAjaran}
      />

      {/* Archive / Restore Confirmation Dialog */}
      <AlertDialog
        open={archiveTarget !== null}
        onOpenChange={(open) => {
          if (!open && !isPending) setArchiveTarget(null);
        }}
      >
        <AlertDialogContent className="max-w-[92vw] sm:max-w-md rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {isTargetActive
                ? `Arsipkan Rombel ${archiveTarget?.nama ?? ""}?`
                : `Pulihkan Rombel ${archiveTarget?.nama ?? ""}?`}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs sm:text-sm">
              {isTargetActive
                ? archiveTargetSiswaCount > 0
                  ? `Rombel ${archiveTarget?.nama} saat ini masih memiliki ${archiveTargetSiswaCount} siswa terdaftar. Data siswa tetap tersimpan, namun rombel arsip tidak dapat dipilih untuk penetapan siswa baru.`
                  : `Rombel ${archiveTarget?.nama} akan dipindahkan ke arsip dan disembunyikan dari daftar rombel aktif.`
                : `Rombel ${archiveTarget?.nama} akan diaktifkan kembali dan dapat digunakan pada penetapan siswa.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={isPending}
              className="h-10 text-sm sm:h-8 sm:text-xs"
            >
              Batal
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleConfirmArchiveToggle();
              }}
              disabled={isPending}
              className="h-10 text-sm sm:h-8 sm:text-xs gap-1.5"
            >
              {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {isTargetActive ? "Ya, Arsipkan" : "Ya, Pulihkan"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Permanent Delete Confirmation Dialog */}
      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !isPending) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent className="max-w-[92vw] sm:max-w-md rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Rombel {deleteTarget?.nama ?? ""}?</AlertDialogTitle>
            <AlertDialogDescription className="text-xs sm:text-sm">
              Rombel {deleteTarget?.nama} ({deleteTarget?.tahun_ajaran}) akan dihapus secara permanen.
              Tindakan ini tidak dapat dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={isPending}
              className="h-10 text-sm sm:h-8 sm:text-xs"
            >
              Batal
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleConfirmDelete();
              }}
              disabled={isPending}
              className="h-10 text-sm sm:h-8 sm:text-xs gap-1.5 bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Ya, Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
