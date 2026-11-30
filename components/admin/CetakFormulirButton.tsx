"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PendaftarPrintData } from "@/lib/utils/formulir-print";

export type { PendaftarPrintData } from "@/lib/utils/formulir-print";

interface CetakFormulirButtonProps {
  pendaftar: PendaftarPrintData;
  className?: string;
}

export default function CetakFormulirButton({
  pendaftar,
  className,
}: CetakFormulirButtonProps) {
  const router = useRouter();

  const handleOpenPrint = () => {
    if (!pendaftar.id) return;
    const targetUrl = `/admin/pendaftar/detail/${pendaftar.id}/cetak`;
    const popup = window.open(targetUrl, "_blank");
    if (popup) {
      popup.opener = null;
    } else {
      router.push(targetUrl);
    }
  };

  return (
    <Button
      type="button"
      variant="outline"
      disabled={!pendaftar.id}
      onClick={handleOpenPrint}
      className={`flex items-center gap-2 bg-white text-gray-800 border-gray-300 hover:bg-gray-50 shadow-sm ${className || ""}`}
    >
      <Printer className="w-4 h-4 text-gray-700" />
      <span>Cetak Formulir Resmi</span>
    </Button>
  );
}
