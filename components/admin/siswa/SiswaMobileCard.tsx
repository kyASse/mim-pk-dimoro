"use client";

import React from "react";
import { 
  Calendar, 
  UserCheck, 
  UserX, 
  Trash2, 
  Link as LinkIcon,
  Pencil
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import type { StatusSiswa } from "@/lib/validations/siswa";
import {
  formatRombelOptionLabel,
  hasMultipleTahunAjaran,
  isRombelActive,
  resolveActiveRombelId,
  sortRombels,
  type RombelOption,
} from "@/lib/utils/rombel";
import type { SiswaItem } from "./SiswaTable";

export const STATUS_SISWA_BADGE_MAP: Record<
  StatusSiswa,
  { label: string; className: string }
> = {
  aktif: {
    label: "Aktif",
    className:
      "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30",
  },
  lulus: {
    label: "Lulus",
    className:
      "bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border border-indigo-500/30",
  },
  mutasi: {
    label: "Mutasi",
    className:
      "bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/30",
  },
  nonaktif: {
    label: "Nonaktif",
    className:
      "bg-slate-500/10 text-slate-700 dark:text-slate-300 border border-slate-500/30",
  },
};

export function getStatusSiswaBadge(status: StatusSiswa | null | undefined) {
  return STATUS_SISWA_BADGE_MAP[status ?? "aktif"] ?? STATUS_SISWA_BADGE_MAP.aktif;
}

interface SiswaMobileCardProps {
  siswa: SiswaItem;
  rombels: RombelOption[];
  onOpenLinkModal: (siswa: SiswaItem) => void;
  onEditBiodata?: (siswa: SiswaItem) => void;
  onRombelChange: (siswaId: string, rombelId: string) => void;
  onDelete: (siswaId: string, nama: string) => void;
  isPending: boolean;
}

export default function SiswaMobileCard({
  siswa,
  rombels,
  onOpenLinkModal,
  onEditBiodata,
  onRombelChange,
  onDelete,
  isPending,
}: SiswaMobileCardProps) {
  const initials = (siswa.nama_lengkap || "S")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

  const activeRombels = sortRombels(rombels.filter(isRombelActive));
  const showTahunAjaran = hasMultipleTahunAjaran(rombels);
  const activeRombelId = resolveActiveRombelId(siswa, rombels);
  const matchedRombel =
    activeRombelId !== "NONE"
      ? rombels.find((r) => r.id === activeRombelId)
      : undefined;
  const archivedAssignedRombel =
    matchedRombel && !isRombelActive(matchedRombel) ? matchedRombel : null;
  const statusBadge = getStatusSiswaBadge(siswa.status_siswa);

  return (
    <Card className="bg-card border-border shadow-sm hover:shadow-md transition-shadow overflow-hidden">
      <CardContent className="p-4 space-y-3.5">
        {/* Header: Avatar, Name, DOB, Delete */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center font-bold text-sm shrink-0">
              {initials}
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="font-semibold text-foreground text-sm truncate">
                  {siswa.nama_lengkap}
                </h3>
                {siswa.jenis_kelamin ? (
                  <span className="inline-flex items-center rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-foreground">
                    {siswa.jenis_kelamin}
                  </span>
                ) : null}
                <Badge
                  variant="outline"
                  className={`${statusBadge.className} text-[10px] px-1.5 py-0 font-medium`}
                >
                  {statusBadge.label}
                </Badge>
              </div>
              {siswa.nisn ? (
                <p className="text-[11px] font-mono text-muted-foreground">
                  NISN: {siswa.nisn}
                </p>
              ) : null}
              {siswa.tanggal_lahir && (
                <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                  <Calendar className="h-3 w-3 shrink-0" />
                  Lahir:{" "}
                  {new Date(siswa.tanggal_lahir).toLocaleDateString("id-ID", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </p>
              )}
            </div>
          </div>

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                size="sm"
                variant="ghost"
                className="h-9 w-9 p-0 text-muted-foreground hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 shrink-0"
                title="Hapus Siswa"
                aria-label={`Hapus Siswa ${siswa.nama_lengkap}`}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="max-w-[90vw] sm:max-w-md rounded-2xl bg-card border-border">
              <AlertDialogHeader>
                <AlertDialogTitle>Hapus Data Siswa</AlertDialogTitle>
                <AlertDialogDescription className="text-xs text-muted-foreground">
                  Apakah Anda yakin ingin menghapus data siswa{" "}
                  <strong>{siswa.nama_lengkap}</strong>? Tindakan ini tidak dapat dibatalkan.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="h-10 text-sm">Batal</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => onDelete(siswa.id, siswa.nama_lengkap)}
                  className="h-10 text-sm bg-rose-600 hover:bg-rose-700 text-white"
                >
                  Ya, Hapus
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>

        {/* Status Section */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 border-t border-border/50">
          {/* Rombel Selector */}
          <div className="space-y-1">
            <span className="text-[11px] font-medium text-muted-foreground">
              Rombel / Kelas
            </span>
            <Select
              value={activeRombelId}
              onValueChange={(val) => onRombelChange(siswa.id, val)}
              disabled={isPending}
            >
              <SelectTrigger
                aria-label={`Pilih Rombel ${siswa.nama_lengkap}`}
                className="w-full h-10 text-sm bg-background border-border"
              >
                <SelectValue placeholder="Pilih Rombel" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE">
                  <em>Belum Ditetapkan</em>
                </SelectItem>
                {archivedAssignedRombel && (
                  <SelectItem
                    key={archivedAssignedRombel.id}
                    value={archivedAssignedRombel.id}
                    disabled
                  >
                    {formatRombelOptionLabel(archivedAssignedRombel, showTahunAjaran)}
                  </SelectItem>
                )}
                {activeRombels.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {formatRombelOptionLabel(r, showTahunAjaran)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Parent Account Badge */}
          <div className="space-y-1">
            <span className="text-[11px] font-medium text-muted-foreground">
              Akun Wali Murid
            </span>
            <div className="h-10 flex items-center">
              {siswa.profile_orang_tua_id ? (
                <Badge className="w-full justify-start py-1.5 px-2.5 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-xs gap-1.5 font-medium truncate">
                  <UserCheck className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    {siswa.parentProfile?.nama_lengkap ||
                      siswa.parentProfile?.email ||
                      "Akun Terhubung"}
                  </span>
                </Badge>
              ) : (
                <Badge
                  variant="outline"
                  className="w-full justify-start py-1.5 px-2.5 text-muted-foreground border-dashed text-xs gap-1.5"
                >
                  <UserX className="h-3.5 w-3.5 shrink-0" />
                  Belum Ada Akun
                </Badge>
              )}
            </div>
          </div>
        </div>

        {/* Action Buttons: Full-width for thumb zone reach */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
          {onEditBiodata ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => onEditBiodata(siswa)}
              className="w-full h-10 text-sm gap-2 font-medium border-border hover:bg-muted/60"
              aria-label={`Edit Biodata ${siswa.nama_lengkap}`}
            >
              <Pencil className="h-4 w-4 text-primary shrink-0" />
              Edit Biodata
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenLinkModal(siswa)}
            className={`w-full h-10 text-sm gap-2 font-medium border-border hover:bg-muted/60 ${
              onEditBiodata ? "" : "sm:col-span-2"
            }`}
            aria-label={`Kelola Akun Wali ${siswa.nama_lengkap}`}
          >
            <LinkIcon className="h-4 w-4 text-primary shrink-0" />
            Kelola Akun Wali
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
