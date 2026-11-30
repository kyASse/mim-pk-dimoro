"use client";

import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  MessageCircle,
  Calendar,
  FileCheck,
  GraduationCap,
  Landmark,
  AlertTriangle,
  Copy,
  Check,
  ExternalLink,
  Users,
  CheckCircle2,
  Clock,
} from "lucide-react";
import { SCHOOL_NAME } from "@/lib/school-config";
import {
  DEFAULT_REKENING_PPDB,
  formatPendaftarWhatsAppMessage,
  getActiveRekeningAccounts,
  isNominalOverrideInvalid,
  resolveNominalByGender,
  type BiayaSummary,
  type RekeningPpdbContent,
  type WhatsAppTemplateType,
} from "@/lib/utils/rekening-ppdb";
import { formatRupiah } from "@/app/admin/akademik/edit-biaya/utils";

const DEFAULT_PREVIEW_RECIPIENT: WhatsAppRecipient = {
  id: "sample",
  nama_lengkap: "Ananda Calon Siswa",
  nama_ayah_kandung: "Bapak/Ibu Orang Tua",
  nomor_telepon: "081234567890",
  jenis_kelamin: "L",
  regId: "MIM-2026-001",
};

export interface WhatsAppRecipient {
  id: string;
  nama_lengkap: string | null;
  nama_ayah_kandung?: string | null;
  nomor_telepon?: string | null;
  status_pendaftaran?: string | null;
  jenis_kelamin?: string | null;
  regId?: string;
}

interface PendaftarWhatsAppModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  recipients: WhatsAppRecipient[];
  rekeningPpdb?: RekeningPpdbContent;
  biayaSummary?: BiayaSummary | null;
}

export type TemplateType = WhatsAppTemplateType;

function formatPhoneNumber(phone?: string | null): string {
  if (!phone) return "";
  const cleaned = phone.replace(/\D/g, "");
  if (cleaned.startsWith("0")) {
    return "62" + cleaned.slice(1);
  }
  if (cleaned.startsWith("62")) {
    return cleaned;
  }
  return "62" + cleaned;
}

export default function PendaftarWhatsAppModal({
  open,
  onOpenChange,
  recipients,
  rekeningPpdb = DEFAULT_REKENING_PPDB,
  biayaSummary = null,
}: PendaftarWhatsAppModalProps) {
  const [selectedTemplate, setSelectedTemplate] = useState<TemplateType>("observasi");
  const [copied, setCopied] = useState(false);
  const [sentIds, setSentIds] = useState<Set<string>>(new Set());

  // Template form states
  const [tanggalTes, setTanggalTes] = useState("Sabtu, 28 Agustus 2026");
  const [waktuTes, setWaktuTes] = useState("08.00 - 10.30 WIB");
  const [lokasiTes, setLokasiTes] = useState(`Kampus ${SCHOOL_NAME}`);
  const [catatanBerkas, setCatatanBerkas] = useState(
    "Fotokopi Akta Kelahiran dan Kartu Keluarga belum terunggah dengan jelas."
  );

  // Payment & rekening states
  const [includeRekeningInKelulusan, setIncludeRekeningInKelulusan] = useState(true);
  const [includeNominal, setIncludeNominal] = useState(true);
  const [nominalOverride, setNominalOverride] = useState("");

  const recipientsKey = useMemo(
    () => recipients.map((r) => r.id).join(","),
    [recipients]
  );

  // Reset per-session state when modal opens or recipient selection changes
  useEffect(() => {
    setSentIds(new Set());
    setNominalOverride("");
    setIncludeNominal(true);
    setIncludeRekeningInKelulusan(true);
    setCopied(false);
  }, [open, recipientsKey]);

  const activeAccounts = useMemo(
    () => getActiveRekeningAccounts(rekeningPpdb),
    [rekeningPpdb]
  );

  // Active recipient for preview
  const primaryRecipient: WhatsAppRecipient = useMemo(
    () => recipients[0] || DEFAULT_PREVIEW_RECIPIENT,
    [recipients]
  );

  const resolvedPreviewNominal = useMemo(
    () => resolveNominalByGender(primaryRecipient.jenis_kelamin, biayaSummary),
    [primaryRecipient.jenis_kelamin, biayaSummary]
  );

  const overrideInvalid = useMemo(
    () => isNominalOverrideInvalid(nominalOverride),
    [nominalOverride]
  );

  // Generate message text based on template
  const generateMessage = (recipient: WhatsAppRecipient): string => {
    return formatPendaftarWhatsAppMessage({
      template: selectedTemplate,
      recipient,
      rekeningPpdb,
      biayaSummary,
      tanggalTes,
      waktuTes,
      lokasiTes,
      catatanBerkas,
      includeNominal,
      nominalOverride,
      includeRekeningInKelulusan,
    });
  };

  const previewMessage = useMemo(() => {
    return formatPendaftarWhatsAppMessage({
      template: selectedTemplate,
      recipient: primaryRecipient,
      rekeningPpdb,
      biayaSummary,
      tanggalTes,
      waktuTes,
      lokasiTes,
      catatanBerkas,
      includeNominal,
      nominalOverride,
      includeRekeningInKelulusan,
    });
  }, [
    selectedTemplate,
    primaryRecipient,
    rekeningPpdb,
    biayaSummary,
    tanggalTes,
    waktuTes,
    lokasiTes,
    catatanBerkas,
    includeNominal,
    nominalOverride,
    includeRekeningInKelulusan,
  ]);

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(previewMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Gagal menyalin pesan:", err);
    }
  };

  const handleSendSingle = (recipient: WhatsAppRecipient) => {
    const rawPhone = recipient.nomor_telepon;
    if (!rawPhone) return;

    const formattedPhone = formatPhoneNumber(rawPhone);
    const message = generateMessage(recipient);
    const encoded = encodeURIComponent(message);
    const isMobile =
      typeof navigator !== "undefined" &&
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    const url = isMobile
      ? `https://wa.me/${formattedPhone}?text=${encoded}`
      : `https://web.whatsapp.com/send?phone=${formattedPhone}&text=${encoded}`;

    const popup = window.open(url, "_blank");
    if (popup) {
      popup.opener = null;
    }

    setSentIds((prev) => {
      const next = new Set(prev);
      next.add(recipient.id);
      return next;
    });
  };

  const showPaymentControls =
    selectedTemplate === "verifikasi_pembayaran" ||
    selectedTemplate === "kelulusan";

  const showPaymentMissingWarning =
    activeAccounts.length === 0 &&
    (selectedTemplate === "verifikasi_pembayaran" ||
      (selectedTemplate === "kelulusan" && includeRekeningInKelulusan));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
            <MessageCircle className="h-5 w-5" aria-hidden="true" />
            <DialogTitle className="text-xl font-bold">
              Kirim Pesan WhatsApp Cepat
            </DialogTitle>
          </div>
          <DialogDescription className="text-sm text-muted-foreground">
            Pilih template pesan resmi untuk {recipients.length} kontak calon siswa baru terpilih.
          </DialogDescription>
        </DialogHeader>

        {/* Template Selector */}
        <div className="space-y-4 pt-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={() => setSelectedTemplate("observasi")}
              className={`flex items-center gap-2 p-3 rounded-lg border text-left transition-all ${
                selectedTemplate === "observasi"
                  ? "border-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-900 dark:text-emerald-300 font-semibold shadow-sm"
                  : "border-border hover:bg-muted/40 text-muted-foreground"
              }`}
            >
              <Calendar className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
              <span className="text-xs sm:text-sm">Jadwal Tes Observasi</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedTemplate("berkas")}
              className={`flex items-center gap-2 p-3 rounded-lg border text-left transition-all ${
                selectedTemplate === "berkas"
                  ? "border-amber-600 bg-amber-50/50 dark:bg-amber-950/20 text-amber-900 dark:text-amber-300 font-semibold shadow-sm"
                  : "border-border hover:bg-muted/40 text-muted-foreground"
              }`}
            >
              <FileCheck className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              <span className="text-xs sm:text-sm">Konfirmasi Berkas</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedTemplate("verifikasi_pembayaran")}
              className={`flex items-center gap-2 p-3 rounded-lg border text-left transition-all ${
                selectedTemplate === "verifikasi_pembayaran"
                  ? "border-teal-600 bg-teal-50/50 dark:bg-teal-950/20 text-teal-900 dark:text-teal-300 font-semibold shadow-sm"
                  : "border-border hover:bg-muted/40 text-muted-foreground"
              }`}
            >
              <Landmark className="h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
              <span className="text-xs sm:text-sm">Verifikasi &amp; Pembayaran</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedTemplate("kelulusan")}
              className={`flex items-center gap-2 p-3 rounded-lg border text-left transition-all ${
                selectedTemplate === "kelulusan"
                  ? "border-blue-600 bg-blue-50/50 dark:bg-blue-950/20 text-blue-900 dark:text-blue-300 font-semibold shadow-sm"
                  : "border-border hover:bg-muted/40 text-muted-foreground"
              }`}
            >
              <GraduationCap className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
              <span className="text-xs sm:text-sm">Pengumuman Kelulusan</span>
            </button>
          </div>

          {/* Template Dynamic Inputs */}
          {selectedTemplate === "observasi" && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-lg border bg-muted/20 text-xs">
              <div className="space-y-1">
                <Label htmlFor="tgl-tes" className="text-xs font-medium">
                  Tanggal Tes
                </Label>
                <Input
                  id="tgl-tes"
                  value={tanggalTes}
                  onChange={(e) => setTanggalTes(e.target.value)}
                  className="h-10 text-sm sm:h-8 sm:text-xs bg-background"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="waktu-tes" className="text-xs font-medium">
                  Waktu Tes
                </Label>
                <Input
                  id="waktu-tes"
                  value={waktuTes}
                  onChange={(e) => setWaktuTes(e.target.value)}
                  className="h-10 text-sm sm:h-8 sm:text-xs bg-background"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="lokasi-tes" className="text-xs font-medium">
                  Lokasi / Tempat
                </Label>
                <Input
                  id="lokasi-tes"
                  value={lokasiTes}
                  onChange={(e) => setLokasiTes(e.target.value)}
                  className="h-10 text-sm sm:h-8 sm:text-xs bg-background"
                />
              </div>
            </div>
          )}

          {selectedTemplate === "berkas" && (
            <div className="p-3.5 rounded-lg border bg-muted/20 text-xs space-y-1">
              <Label htmlFor="catatan-berkas" className="text-xs font-medium">
                Catatan Kelengkapan Berkas
              </Label>
              <Textarea
                id="catatan-berkas"
                value={catatanBerkas}
                onChange={(e) => setCatatanBerkas(e.target.value)}
                rows={2}
                className="text-sm sm:text-xs bg-background resize-none"
              />
            </div>
          )}

          {showPaymentControls && (
            <div className="p-3.5 rounded-lg border bg-muted/20 text-xs space-y-3">
              {showPaymentMissingWarning && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-md border border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/30 p-2.5 text-amber-900 dark:text-amber-200">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      Belum ada rekening pembayaran PPDB aktif. Atur rekening resmi madrasah di halaman Biaya Pendaftaran.
                    </span>
                  </div>
                  <Link
                    href="/admin/akademik/edit-biaya"
                    className="inline-flex items-center justify-center rounded-md border border-amber-600/30 bg-background px-2.5 py-2 sm:py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100/60 shrink-0"
                  >
                    Kelola Rekening
                  </Link>
                </div>
              )}

              {selectedTemplate === "kelulusan" && (
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="include-rekening-kelulusan"
                    checked={includeRekeningInKelulusan}
                    onCheckedChange={(checked) =>
                      setIncludeRekeningInKelulusan(checked === true)
                    }
                  />
                  <Label
                    htmlFor="include-rekening-kelulusan"
                    className="text-xs font-medium cursor-pointer"
                  >
                    Sertakan info rekening pembayaran
                  </Label>
                </div>
              )}

              {(selectedTemplate === "verifikasi_pembayaran" ||
                includeRekeningInKelulusan) && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="include-nominal-biaya"
                      checked={includeNominal}
                      onCheckedChange={(checked) =>
                        setIncludeNominal(checked === true)
                      }
                    />
                    <Label
                      htmlFor="include-nominal-biaya"
                      className="text-xs font-medium cursor-pointer"
                    >
                      Sertakan estimasi nominal biaya
                    </Label>
                  </div>

                  {includeNominal && (
                    <div className="space-y-1">
                      <Label
                        htmlFor="nominal-override"
                        className="text-xs font-medium"
                      >
                        Nominal Biaya (Opsional — kosongkan untuk otomatis Putra/Putri)
                      </Label>
                      <Input
                        id="nominal-override"
                        inputMode="numeric"
                        value={nominalOverride}
                        onChange={(e) => setNominalOverride(e.target.value)}
                        placeholder={
                          resolvedPreviewNominal !== null && resolvedPreviewNominal > 0
                            ? `Otomatis: Rp ${formatRupiah(resolvedPreviewNominal)}`
                            : "Otomatis sesuai total Putra/Putri"
                        }
                        className="h-10 text-sm sm:h-8 sm:text-xs bg-background"
                      />
                      {overrideInvalid && (
                        <p className="text-[11px] text-destructive">
                          Masukkan angka nominal yang valid (contoh: 500000 atau 500.000).
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Preview Card */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Pratinjau Pesan ({primaryRecipient.nama_lengkap || "(Nama Siswa)"})
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleCopyText}
                className="h-7 text-xs gap-1 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{copied ? "Tersalin!" : "Salin Teks Pesan"}</span>
              </Button>
            </div>
            <div
              data-testid="wa-message-preview"
              className="p-3.5 rounded-lg border bg-emerald-50/40 dark:bg-emerald-950/20 text-emerald-950 dark:text-emerald-200 font-mono text-xs whitespace-pre-wrap leading-relaxed"
            >
              {previewMessage}
            </div>
          </div>

          {/* Recipient Queue Table */}
          <div className="space-y-2 pt-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <span className="text-xs font-semibold text-foreground">
                  Antrean Pengiriman ({recipients.length} Kontak)
                </span>
              </div>
              <span className="text-xs text-muted-foreground">
                Terkirim:{" "}
                <span className="font-semibold text-emerald-600">
                  {sentIds.size}
                </span>{" "}
                / {recipients.length}
              </span>
            </div>

            <div className="border rounded-lg overflow-hidden max-h-48 overflow-y-auto divide-y divide-border">
              {recipients.map((recipient) => {
                const isSent = sentIds.has(recipient.id);
                const hasPhone = Boolean(
                  recipient.nomor_telepon && /\d/.test(recipient.nomor_telepon)
                );

                return (
                  <div
                    key={recipient.id}
                    className="p-2.5 flex items-center justify-between gap-3 text-xs hover:bg-muted/30 transition-colors"
                  >
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-foreground truncate">
                          {recipient.nama_lengkap || "Nama tidak tersedia"}
                        </span>
                        {recipient.regId && (
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {recipient.regId}
                          </span>
                        )}
                      </div>
                      <span className="text-muted-foreground text-[11px]">
                        {hasPhone
                          ? recipient.nomor_telepon
                          : "Nomor telepon tidak tersedia"}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isSent ? (
                        <Badge className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20 text-[11px] gap-1">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Terkirim
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="text-muted-foreground text-[11px] gap-1"
                        >
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          Belum
                        </Badge>
                      )}

                      <Button
                        size="sm"
                        disabled={!hasPhone}
                        onClick={() => handleSendSingle(recipient)}
                        className={`h-7 px-2.5 text-xs font-medium gap-1 ${
                          isSent
                            ? "bg-muted text-muted-foreground hover:bg-muted/80"
                            : "bg-emerald-600 hover:bg-emerald-700 text-white"
                        }`}
                      >
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Kirim WA
                        <ExternalLink className="h-3 w-3 opacity-70" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <DialogFooter className="pt-3 border-t">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="text-xs"
          >
            Tutup
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
