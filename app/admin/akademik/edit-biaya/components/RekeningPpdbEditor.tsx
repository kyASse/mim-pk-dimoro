"use client";

import React from "react";
import { AlertTriangle, Landmark, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import type {
  RekeningPpdbContent,
  RekeningPpdbItem,
} from "@/lib/utils/rekening-ppdb";

interface RekeningPpdbEditorProps {
  value: RekeningPpdbContent;
  onChange: (nextValue: RekeningPpdbContent) => void;
  disabled?: boolean;
  loadError?: boolean;
}

export function RekeningPpdbEditor({
  value,
  onChange,
  disabled = false,
  loadError = false,
}: RekeningPpdbEditorProps) {
  const accounts = value.accounts || [];
  const isLocked = disabled || loadError;

  const handleAddAccount = () => {
    const newAccount: RekeningPpdbItem = {
      id: `rek-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      nama_bank: "",
      nomor_rekening: "",
      atas_nama: "",
      keterangan: "",
      is_active: true,
    };
    onChange({
      ...value,
      accounts: [...accounts, newAccount],
    });
  };

  const handleUpdateAccount = (
    id: string,
    patch: Partial<RekeningPpdbItem>
  ) => {
    onChange({
      ...value,
      accounts: accounts.map((acc) =>
        acc.id === id ? { ...acc, ...patch } : acc
      ),
    });
  };

  const handleDeleteAccount = (id: string) => {
    onChange({
      ...value,
      accounts: accounts.filter((acc) => acc.id !== id),
    });
  };

  return (
    <div className="rounded-xl border border-border/80 bg-card p-4 sm:p-5 space-y-4 shadow-2xs">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border/40 pb-3">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 rounded-lg bg-primary/10 p-2 text-primary shrink-0">
            <Landmark className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Rekening Pembayaran PPDB
            </h2>
            <p className="text-xs text-muted-foreground">
              Dikelola untuk pesan verifikasi & kelulusan WhatsApp (tidak ditampilkan di halaman pendaftaran publik).
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || loadError}
          onClick={handleAddAccount}
          className="h-9 sm:h-8 px-3 text-xs gap-1.5 shrink-0 self-start sm:self-auto"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Tambah Rekening</span>
        </Button>
      </div>

      {loadError && (
        <div className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Gagal memuat data rekening PPDB dari server. Pengeditan dan penyimpanan rekening dikunci sementara agar data yang tersimpan tidak tertimpa. Muat ulang halaman untuk mencoba kembali.
          </span>
        </div>
      )}

      <fieldset disabled={isLocked} className="space-y-4 disabled:opacity-60">

      {accounts.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border/80 bg-muted/20 p-5 text-center space-y-2">
          <p className="text-xs text-muted-foreground">
            Belum ada rekening pembayaran resmi yang ditambahkan.
          </p>
          <p className="text-[11px] text-muted-foreground">
            Klik tombol <strong>Tambah Rekening</strong> di atas untuk menambahkan rekening bank madrasah.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {accounts.map((acc, index) => (
            <div
              key={acc.id}
              className="rounded-lg border border-border/70 bg-muted/20 p-3.5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-foreground">
                    Rekening #{index + 1}
                  </span>
                  <Badge
                    variant="outline"
                    className={
                      acc.is_active
                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20 text-[10px]"
                        : "text-muted-foreground text-[10px]"
                    }
                  >
                    {acc.is_active ? "Aktif" : "Nonaktif"}
                  </Badge>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    <Switch
                      id={`rek-active-${acc.id}`}
                      checked={acc.is_active}
                      disabled={isLocked}
                      onCheckedChange={(checked) =>
                        handleUpdateAccount(acc.id, { is_active: checked })
                      }
                      aria-label={`Status aktif rekening ${acc.nama_bank || index + 1}`}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => handleDeleteAccount(acc.id)}
                    aria-label={`Hapus rekening ${acc.nama_bank || index + 1}`}
                    title="Hapus rekening ini"
                    className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label
                    htmlFor={`rek-bank-${acc.id}`}
                    className="text-xs font-medium"
                  >
                    Nama Bank
                  </Label>
                  <Input
                    id={`rek-bank-${acc.id}`}
                    value={acc.nama_bank}
                    onChange={(e) =>
                      handleUpdateAccount(acc.id, { nama_bank: e.target.value })
                    }
                    placeholder="Contoh: BSI (Bank Syariah Indonesia)"
                    className="h-10 text-sm sm:h-8 sm:text-xs bg-background"
                  />
                </div>

                <div className="space-y-1">
                  <Label
                    htmlFor={`rek-nomor-${acc.id}`}
                    className="text-xs font-medium"
                  >
                    Nomor Rekening
                  </Label>
                  <Input
                    id={`rek-nomor-${acc.id}`}
                    value={acc.nomor_rekening}
                    onChange={(e) =>
                      handleUpdateAccount(acc.id, {
                        nomor_rekening: e.target.value,
                      })
                    }
                    placeholder="Contoh: 7123456789"
                    className="h-10 text-sm sm:h-8 sm:text-xs bg-background font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <Label
                    htmlFor={`rek-atas-nama-${acc.id}`}
                    className="text-xs font-medium"
                  >
                    Atas Nama
                  </Label>
                  <Input
                    id={`rek-atas-nama-${acc.id}`}
                    value={acc.atas_nama}
                    onChange={(e) =>
                      handleUpdateAccount(acc.id, { atas_nama: e.target.value })
                    }
                    placeholder="Contoh: MIM PK Dimoro"
                    className="h-10 text-sm sm:h-8 sm:text-xs bg-background"
                  />
                </div>

                <div className="space-y-1">
                  <Label
                    htmlFor={`rek-keterangan-${acc.id}`}
                    className="text-xs font-medium"
                  >
                    Keterangan (Opsional)
                  </Label>
                  <Input
                    id={`rek-keterangan-${acc.id}`}
                    value={acc.keterangan || ""}
                    onChange={(e) =>
                      handleUpdateAccount(acc.id, {
                        keterangan: e.target.value,
                      })
                    }
                    placeholder="Contoh: Pembayaran Daftar Ulang & Infaq PPDB"
                    className="h-10 text-sm sm:h-8 sm:text-xs bg-background"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-border/40">
        <div className="space-y-1.5">
          <Label htmlFor="wa-konfirmasi-ppdb" className="text-xs font-medium">
            Nomor WA Konfirmasi Bukti Transfer
          </Label>
          <Input
            id="wa-konfirmasi-ppdb"
            value={value.wa_konfirmasi}
            onChange={(e) =>
              onChange({ ...value, wa_konfirmasi: e.target.value })
            }
            placeholder="Kosongkan untuk pakai WA utama sekolah"
            className="h-10 text-sm sm:h-8 sm:text-xs bg-background"
          />
        </div>

        <div className="space-y-1.5">
          <Label
            htmlFor="catatan-pembayaran-ppdb"
            className="text-xs font-medium"
          >
            Catatan Pembayaran
          </Label>
          <Textarea
            id="catatan-pembayaran-ppdb"
            value={value.catatan_pembayaran}
            onChange={(e) =>
              onChange({ ...value, catatan_pembayaran: e.target.value })
            }
            placeholder="Contoh: Cantumkan nama calon siswa pada berita transfer."
            rows={2}
            className="min-h-[68px] text-sm sm:text-xs bg-background resize-y"
          />
        </div>
      </div>
      </fieldset>
    </div>
  );
}
