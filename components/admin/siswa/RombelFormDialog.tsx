"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { GraduationCap, Loader2, Settings2 } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { createRombelAction, updateRombelAction } from "@/app/admin/siswa/actions";
import { formatTingkatLabel, type RombelRecord } from "@/lib/utils/rombel";

export interface RombelFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "edit";
  initialRombel?: RombelRecord | null;
  defaultTahunAjaran: string;
  onSuccess?: () => void;
}

const TINGKAT_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "1", label: "Tingkat 1" },
  { value: "2", label: "Tingkat 2" },
  { value: "3", label: "Tingkat 3" },
  { value: "4", label: "Tingkat 4" },
  { value: "5", label: "Tingkat 5" },
  { value: "6", label: "Tingkat 6" },
  { value: "0", label: formatTingkatLabel(0) },
];

/**
 * Shared create/edit modal dialog for Master Rombel records.
 */
export default function RombelFormDialog({
  open,
  onOpenChange,
  mode,
  initialRombel,
  defaultTahunAjaran,
  onSuccess,
}: RombelFormDialogProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [nama, setNama] = useState("");
  const [tingkat, setTingkat] = useState("1");
  const [tahunAjaran, setTahunAjaran] = useState(defaultTahunAjaran || "2026/2027");
  const [waliKelasNama, setWaliKelasNama] = useState("");
  const [kapasitas, setKapasitas] = useState("28");
  const [urutan, setUrutan] = useState("0");

  useEffect(() => {
    if (!open) return;

    if (mode === "edit" && initialRombel) {
      setNama(initialRombel.nama ?? "");
      setTingkat(String(initialRombel.tingkat ?? 1));
      setTahunAjaran(initialRombel.tahun_ajaran || defaultTahunAjaran || "2026/2027");
      setWaliKelasNama(initialRombel.wali_kelas_nama ?? "");
      setKapasitas(String(initialRombel.kapasitas ?? 28));
      setUrutan(String(initialRombel.urutan ?? 0));
      return;
    }

    setNama("");
    setTingkat("1");
    setTahunAjaran(defaultTahunAjaran || "2026/2027");
    setWaliKelasNama("");
    setKapasitas("28");
    setUrutan("0");
  }, [open, mode, initialRombel, defaultTahunAjaran]);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (mode === "edit" && !initialRombel) return;

    startTransition(async () => {
      try {
        const trimmedNama = nama.trim();
        const fd = new FormData();
        fd.append("nama", trimmedNama);
        fd.append("tingkat", tingkat);
        fd.append("tahun_ajaran", tahunAjaran.trim());
        fd.append("wali_kelas_nama", waliKelasNama.trim());
        fd.append("kapasitas", kapasitas.trim() || "28");
        fd.append("urutan", urutan.trim() || "0");

        const res =
          mode === "create"
            ? await createRombelAction(fd)
            : await updateRombelAction(initialRombel!.id, fd);

        if (res.success) {
          toast.success(
            mode === "create"
              ? `Rombel ${trimmedNama} berhasil ditambahkan`
              : `Data rombel ${trimmedNama} berhasil diperbarui`,
          );
          onOpenChange(false);
          onSuccess?.();
          router.refresh();
        } else {
          toast.error(
            res.message ||
              (mode === "create" ? "Gagal menambahkan rombel" : "Gagal memperbarui rombel"),
          );
        }
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : "Terjadi kesalahan");
      }
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && isPending) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="max-w-[92vw] sm:max-w-md rounded-2xl max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            {mode === "create" ? (
              <GraduationCap className="h-4 w-4 text-primary shrink-0" />
            ) : (
              <Settings2 className="h-4 w-4 text-primary shrink-0" />
            )}
            <span>
              {mode === "create"
                ? "Tambah Rombel Baru"
                : `Atur Rombel (${initialRombel?.nama ?? ""})`}
            </span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            {mode === "create"
              ? "Buat rombongan belajar baru beserta tingkat, tahun ajaran, wali kelas, dan kapasitas daya tampung."
              : "Perbarui nama rombel, tingkat, tahun ajaran, wali kelas, kapasitas, atau urutan tampilan."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="space-y-1">
            <Label htmlFor="rombel-nama" className="text-xs">
              Nama Rombel <span className="text-rose-500">*</span>
            </Label>
            <Input
              id="rombel-nama"
              name="nama"
              required
              placeholder="Contoh: Kelas 1C atau Tahfidz"
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              className="h-10 text-sm sm:h-8 sm:text-xs"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="rombel-tingkat" className="text-xs">
                Tingkat <span className="text-rose-500">*</span>
              </Label>
              <Select value={tingkat} onValueChange={setTingkat}>
                <SelectTrigger
                  id="rombel-tingkat"
                  aria-label="Tingkat"
                  className="h-10 text-sm sm:h-8 sm:text-xs"
                >
                  <SelectValue placeholder="Pilih Tingkat" />
                </SelectTrigger>
                <SelectContent>
                  {TINGKAT_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="rombel-tahun-ajaran" className="text-xs">
                Tahun Ajaran <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="rombel-tahun-ajaran"
                name="tahun_ajaran"
                required
                placeholder="2026/2027"
                value={tahunAjaran}
                onChange={(e) => setTahunAjaran(e.target.value)}
                className="h-10 text-sm sm:h-8 sm:text-xs"
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="rombel-wali-kelas" className="text-xs">
              Nama Guru Wali Kelas
            </Label>
            <Input
              id="rombel-wali-kelas"
              name="wali_kelas_nama"
              placeholder="Contoh: Ustz. Siti Rahmawati, S.Pd.I"
              value={waliKelasNama}
              onChange={(e) => setWaliKelasNama(e.target.value)}
              className="h-10 text-sm sm:h-8 sm:text-xs"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="rombel-kapasitas" className="text-xs">
                Kapasitas (Maks. Siswa)
              </Label>
              <Input
                id="rombel-kapasitas"
                name="kapasitas"
                type="number"
                min={1}
                max={100}
                value={kapasitas}
                onChange={(e) => setKapasitas(e.target.value)}
                className="h-10 text-sm sm:h-8 sm:text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="rombel-urutan" className="text-xs">
                Urutan
              </Label>
              <Input
                id="rombel-urutan"
                name="urutan"
                type="number"
                min={0}
                max={999}
                value={urutan}
                onChange={(e) => setUrutan(e.target.value)}
                className="h-10 text-sm sm:h-8 sm:text-xs"
              />
            </div>
          </div>

          <div className="pt-2 flex flex-col-reverse sm:flex-row justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isPending}
              onClick={() => onOpenChange(false)}
              className="h-10 text-sm sm:h-8 sm:text-xs"
            >
              Batal
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isPending}
              className="h-10 text-sm sm:h-8 sm:text-xs gap-1.5"
            >
              {isPending && <Loader2 className="h-3 w-3 animate-spin" />}
              {mode === "create" ? "Simpan Rombel" : "Simpan Perubahan"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
