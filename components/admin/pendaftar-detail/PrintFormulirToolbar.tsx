"use client";

import React, { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface PrintFormulirToolbarProps {
  pendaftarId: string;
  namaLengkap?: string | null;
  autoPrint?: boolean;
}

export default function PrintFormulirToolbar({
  pendaftarId,
  namaLengkap,
  autoPrint = false,
}: PrintFormulirToolbarProps) {
  const hasTriggeredAutoPrint = useRef(false);

  useEffect(() => {
    if (autoPrint && !hasTriggeredAutoPrint.current) {
      hasTriggeredAutoPrint.current = true;
      window.print();
    }
  }, [autoPrint]);

  return (
    <div className="print:hidden sticky top-0 z-20 mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-xs max-w-[210mm] mx-auto">
      <div className="flex items-center gap-3 min-w-0">
        <Link
          href={`/admin/pendaftar/detail/${pendaftarId}`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted transition-colors shrink-0"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Kembali</span>
        </Link>
        {namaLengkap && (
          <span className="text-xs font-medium text-muted-foreground truncate">
            Formulir: <strong className="text-foreground">{namaLengkap}</strong>
          </span>
        )}
      </div>

      <Button
        type="button"
        onClick={() => window.print()}
        className="gap-2 h-9 text-xs font-semibold shrink-0"
      >
        <Printer className="h-4 w-4" />
        <span>Cetak / Simpan PDF</span>
      </Button>
    </div>
  );
}
