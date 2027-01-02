"use client";

import React, { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { UserPlus, UserPen } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createSiswaAction, updateSiswaAction } from "@/app/admin/siswa/actions";
import { STATUS_SISWA_VALUES, type StatusSiswa } from "@/lib/validations/siswa";
import {
  formatRombelOptionLabel,
  hasMultipleTahunAjaran,
  isRombelActive,
  resolveActiveRombelId,
  sortRombels,
  type RombelOption,
} from "@/lib/utils/rombel";
import type { SiswaItem } from "./SiswaTable";

export interface SiswaFormDialogProps {
  mode: "create" | "edit";
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rombels: RombelOption[];
  initialSiswa?: SiswaItem | null;
  onSuccess?: () => void;
}

const STATUS_LABELS: Record<StatusSiswa, string> = {
  aktif: "Aktif",
  lulus: "Lulus",
  mutasi: "Mutasi",
  nonaktif: "Nonaktif",
};

function normalizeDateInput(value: string | null | undefined): string {
  if (!value) return "";
  return value.trim().slice(0, 10);
}

export default function SiswaFormDialog({
  mode,
  open,
  onOpenChange,
  rombels,
  initialSiswa,
  onSuccess,
}: SiswaFormDialogProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [namaLengkap, setNamaLengkap] = useState("");
  const [nisn, setNisn] = useState("");
  const [nik, setNik] = useState("");
  const [nisLokal, setNisLokal] = useState("");
  const [jenisKelamin, setJenisKelamin] = useState<"L" | "P" | "NONE">("NONE");
  const [tempatLahir, setTempatLahir] = useState("");
  const [tanggalLahir, setTanggalLahir] = useState("");
  const [rombelId, setRombelId] = useState("NONE");
  const [statusSiswa, setStatusSiswa] = useState<StatusSiswa>("aktif");
  const [tahunMasuk, setTahunMasuk] = useState("");
  const [namaAyah, setNamaAyah] = useState("");
  const [namaIbu, setNamaIbu] = useState("");
  const [nomorTeleponOrtu, setNomorTeleponOrtu] = useState("");
  const [alamat, setAlamat] = useState("");

  const activeRombels = useMemo(
    () => sortRombels(rombels.filter(isRombelActive)),
    [rombels]
  );

  const showTahunAjaran = useMemo(
    () => hasMultipleTahunAjaran(rombels),
    [rombels]
  );

  const archivedAssignedRombel = useMemo(() => {
    if (mode !== "edit" || rombelId === "NONE") return null;
    const matched = rombels.find((r) => r.id === rombelId);
    return matched && !isRombelActive(matched) ? matched : null;
  }, [mode, rombelId, rombels]);

  useEffect(() => {
    if (!open) return;

    if (mode === "edit" && initialSiswa) {
      setNamaLengkap(initialSiswa.nama_lengkap ?? "");
      setNisn(initialSiswa.nisn ?? "");
      setNik(initialSiswa.nik ?? "");
      setNisLokal(initialSiswa.nis_lokal ?? "");
      setJenisKelamin(initialSiswa.jenis_kelamin ?? "NONE");
      setTempatLahir(initialSiswa.tempat_lahir ?? "");
      setTanggalLahir(normalizeDateInput(initialSiswa.tanggal_lahir));
      setRombelId(resolveActiveRombelId(initialSiswa, rombels));
      setStatusSiswa(initialSiswa.status_siswa ?? "aktif");
      setTahunMasuk(
        initialSiswa.tahun_masuk !== null && initialSiswa.tahun_masuk !== undefined
          ? String(initialSiswa.tahun_masuk)
          : ""
      );
      setNamaAyah(initialSiswa.nama_ayah ?? "");
      setNamaIbu(initialSiswa.nama_ibu ?? "");
      setNomorTeleponOrtu(initialSiswa.nomor_telepon_ortu ?? "");
      setAlamat(initialSiswa.alamat ?? "");
      return;
    }

    setNamaLengkap("");
    setNisn("");
    setNik("");
    setNisLokal("");
    setJenisKelamin("NONE");
    setTempatLahir("");
    setTanggalLahir("");
    setRombelId("NONE");
    setStatusSiswa("aktif");
    setTahunMasuk("");
    setNamaAyah("");
    setNamaIbu("");
    setNomorTeleponOrtu("");
    setAlamat("");
  }, [open, mode, initialSiswa, rombels]);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleanNama = namaLengkap.trim();
    if (!cleanNama) return;

    if (mode === "edit" && !initialSiswa?.id) {
      toast.error("Data siswa tidak ditemukan.");
      return;
    }

    startTransition(async () => {
      try {
        const fd = new FormData();
        fd.append("nama_lengkap", cleanNama);
        fd.append("nisn", nisn.trim());
        fd.append("nik", nik.trim());
        fd.append("nis_lokal", nisLokal.trim());
        fd.append("jenis_kelamin", jenisKelamin === "NONE" ? "" : jenisKelamin);
        fd.append("tempat_lahir", tempatLahir.trim());
        fd.append("tanggal_lahir", tanggalLahir.trim());
        fd.append("rombel_id", rombelId === "NONE" ? "" : rombelId);
        fd.append("status_siswa", statusSiswa);
        fd.append("tahun_masuk", tahunMasuk.trim());
        fd.append("nama_ayah", namaAyah.trim());
        fd.append("nama_ibu", namaIbu.trim());
        fd.append("nomor_telepon_ortu", nomorTeleponOrtu.trim());
        fd.append("alamat", alamat.trim());

        const res =
          mode === "edit" && initialSiswa
            ? await updateSiswaAction(initialSiswa.id, fd)
            : await createSiswaAction(fd);

        if (res.success) {
          toast.success(
            mode === "edit"
              ? `Biodata ${cleanNama} berhasil diperbarui`
              : `Siswa ${cleanNama} berhasil ditambahkan`
          );
          onOpenChange(false);
          onSuccess?.();
          router.refresh();
        } else {
          toast.error(
            res.message ||
              (mode === "edit"
                ? "Gagal memperbarui data siswa"
                : "Gagal menambahkan siswa")
          );
        }
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : "Terjadi kesalahan");
      }
    });
  };

  const isEdit = mode === "edit";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[95vw] sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-card border-border text-foreground">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base text-foreground">
            {isEdit ? (
              <UserPen className="h-4 w-4 text-primary" />
            ) : (
              <UserPlus className="h-4 w-4 text-primary" />
            )}
            {isEdit ? "Edit Biodata Siswa" : "Tambah Data Siswa Baru"}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {isEdit
              ? "Perbarui identitas EMIS, rombel, status keaktifan, serta kontak orang tua siswa."
              : "Masukkan identitas siswa beserta informasi orang tua/wali untuk buku induk madrasah."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5 pt-2">
          {/* Bagian 1: Identitas Siswa */}
          <section className="space-y-3.5 rounded-xl border border-border bg-muted/20 p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-foreground">
              Identitas Siswa
            </h3>

            <div className="space-y-1">
              <Label htmlFor="siswa-nama-lengkap" className="text-xs text-foreground">
                Nama Lengkap <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="siswa-nama-lengkap"
                required
                maxLength={160}
                placeholder="Contoh: Muhammad Al-Fatih"
                value={namaLengkap}
                onChange={(e) => setNamaLengkap(e.target.value)}
                className="h-10 text-sm sm:h-9 sm:text-xs bg-background border-border"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label htmlFor="siswa-nisn" className="text-xs text-foreground">
                  NISN (10 digit)
                </Label>
                <Input
                  id="siswa-nisn"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="0123456789"
                  value={nisn}
                  onChange={(e) => setNisn(e.target.value)}
                  className="h-10 text-sm sm:h-9 sm:text-xs bg-background border-border font-mono"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="siswa-nik" className="text-xs text-foreground">
                  NIK (16 digit)
                </Label>
                <Input
                  id="siswa-nik"
                  inputMode="numeric"
                  maxLength={16}
                  placeholder="3309011201180001"
                  value={nik}
                  onChange={(e) => setNik(e.target.value)}
                  className="h-10 text-sm sm:h-9 sm:text-xs bg-background border-border font-mono"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="siswa-nis-lokal" className="text-xs text-foreground">
                  NIS Lokal
                </Label>
                <Input
                  id="siswa-nis-lokal"
                  maxLength={40}
                  placeholder="2026-001"
                  value={nisLokal}
                  onChange={(e) => setNisLokal(e.target.value)}
                  className="h-10 text-sm sm:h-9 sm:text-xs bg-background border-border"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label htmlFor="siswa-jenis-kelamin" className="text-xs text-foreground">
                  Jenis Kelamin
                </Label>
                <Select
                  value={jenisKelamin}
                  onValueChange={(value) => setJenisKelamin(value as "L" | "P" | "NONE")}
                >
                  <SelectTrigger
                    id="siswa-jenis-kelamin"
                    aria-label="Jenis Kelamin"
                    className="h-10 text-sm sm:h-9 sm:text-xs bg-background border-border"
                  >
                    <SelectValue placeholder="Pilih JK" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">
                      <em>Tidak Diisi</em>
                    </SelectItem>
                    <SelectItem value="L">Laki-laki (L)</SelectItem>
                    <SelectItem value="P">Perempuan (P)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="siswa-tempat-lahir" className="text-xs text-foreground">
                  Tempat Lahir
                </Label>
                <Input
                  id="siswa-tempat-lahir"
                  maxLength={100}
                  placeholder="Contoh: Boyolali"
                  value={tempatLahir}
                  onChange={(e) => setTempatLahir(e.target.value)}
                  className="h-10 text-sm sm:h-9 sm:text-xs bg-background border-border"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="siswa-tanggal-lahir" className="text-xs text-foreground">
                  Tanggal Lahir
                </Label>
                <Input
                  id="siswa-tanggal-lahir"
                  type="date"
                  value={tanggalLahir}
                  onChange={(e) => setTanggalLahir(e.target.value)}
                  className="h-10 text-sm sm:h-9 sm:text-xs bg-background border-border"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label htmlFor="siswa-rombel" className="text-xs text-foreground">
                  Rombel / Kelas
                </Label>
                <Select value={rombelId} onValueChange={setRombelId}>
                  <SelectTrigger
                    id="siswa-rombel"
                    aria-label="Rombel / Kelas"
                    className="h-10 text-sm sm:h-9 sm:text-xs bg-background border-border"
                  >
                    <SelectValue placeholder="Pilih Kelas" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">
                      <em>Belum Ditentukan</em>
                    </SelectItem>
                    {archivedAssignedRombel ? (
                      <SelectItem
                        key={archivedAssignedRombel.id}
                        value={archivedAssignedRombel.id}
                        disabled
                      >
                        {formatRombelOptionLabel(archivedAssignedRombel, showTahunAjaran)}
                      </SelectItem>
                    ) : null}
                    {activeRombels.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {formatRombelOptionLabel(r, showTahunAjaran)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="siswa-status" className="text-xs text-foreground">
                  Status Siswa
                </Label>
                <Select
                  value={statusSiswa}
                  onValueChange={(value) => setStatusSiswa(value as StatusSiswa)}
                >
                  <SelectTrigger
                    id="siswa-status"
                    aria-label="Status Siswa"
                    className="h-10 text-sm sm:h-9 sm:text-xs bg-background border-border"
                  >
                    <SelectValue placeholder="Pilih Status" />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUS_SISWA_VALUES.map((status) => (
                      <SelectItem key={status} value={status}>
                        {STATUS_LABELS[status]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="siswa-tahun-masuk" className="text-xs text-foreground">
                  Tahun Masuk
                </Label>
                <Input
                  id="siswa-tahun-masuk"
                  type="number"
                  min={1990}
                  max={2100}
                  placeholder="2026"
                  value={tahunMasuk}
                  onChange={(e) => setTahunMasuk(e.target.value)}
                  className="h-10 text-sm sm:h-9 sm:text-xs bg-background border-border"
                />
              </div>
            </div>
          </section>

          {/* Bagian 2: Orang Tua & Alamat */}
          <section className="space-y-3.5 rounded-xl border border-border bg-muted/20 p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-foreground">
              Orang Tua &amp; Alamat
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="siswa-nama-ayah" className="text-xs text-foreground">
                  Nama Ayah
                </Label>
                <Input
                  id="siswa-nama-ayah"
                  maxLength={160}
                  placeholder="Contoh: Budi Santoso"
                  value={namaAyah}
                  onChange={(e) => setNamaAyah(e.target.value)}
                  className="h-10 text-sm sm:h-9 sm:text-xs bg-background border-border"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="siswa-nama-ibu" className="text-xs text-foreground">
                  Nama Ibu
                </Label>
                <Input
                  id="siswa-nama-ibu"
                  maxLength={160}
                  placeholder="Contoh: Siti Aminah"
                  value={namaIbu}
                  onChange={(e) => setNamaIbu(e.target.value)}
                  className="h-10 text-sm sm:h-9 sm:text-xs bg-background border-border"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="siswa-telepon-ortu" className="text-xs text-foreground">
                No. HP / Telepon Orang Tua
              </Label>
              <Input
                id="siswa-telepon-ortu"
                type="tel"
                maxLength={30}
                placeholder="081234567890"
                value={nomorTeleponOrtu}
                onChange={(e) => setNomorTeleponOrtu(e.target.value)}
                className="h-10 text-sm sm:h-9 sm:text-xs bg-background border-border"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="siswa-alamat" className="text-xs text-foreground">
                Alamat Lengkap
              </Label>
              <Textarea
                id="siswa-alamat"
                rows={3}
                maxLength={500}
                placeholder="Dk. Dimoro RT 01/RW 02, Karanggede"
                value={alamat}
                onChange={(e) => setAlamat(e.target.value)}
                className="text-sm sm:text-xs bg-background border-border min-h-[76px]"
              />
            </div>
          </section>

          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
              className="h-10 text-sm sm:h-9 sm:text-xs"
            >
              Batal
            </Button>
            <Button
              type="submit"
              disabled={isPending || !namaLengkap.trim()}
              className="h-10 text-sm sm:h-9 sm:text-xs font-semibold"
            >
              {isEdit ? "Simpan Perubahan" : "Simpan Siswa"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
