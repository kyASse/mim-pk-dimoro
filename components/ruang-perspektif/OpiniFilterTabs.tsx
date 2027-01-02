"use client";

import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { KATEGORI_OPINI_LIST } from "@/lib/validations/ruang-perspektif";
import { cn } from "@/lib/utils";

export const PERAN_FILTER_OPTIONS = [
  { value: "semua", label: "Semua Peran" },
  { value: "guru", label: "Guru & Tendik" },
  { value: "wali_murid", label: "Wali Murid" },
  { value: "alumni", label: "Alumni" },
  { value: "umum", label: "Pemerhati Umum" },
];

export interface OpiniFilterTabsProps {
  kategoriList?: string[];
}

export default function OpiniFilterTabs({
  kategoriList,
}: OpiniFilterTabsProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const currentPeran = searchParams.get("peran") || "semua";
  const currentKategori = searchParams.get("kategori") || "semua";
  const categories =
    kategoriList !== undefined
      ? kategoriList.map((item) => item.trim()).filter(Boolean)
      : [...KATEGORI_OPINI_LIST];

  const updateFilterParam = (key: "peran" | "kategori", val: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (val === "semua") {
      params.delete(key);
    } else {
      params.set(key, val);
    }
    router.push(`${pathname}?${params.toString()}#koleksi-opini`);
  };

  return (
    <div className="flex flex-col gap-2.5 w-full">
      <div
        role="group"
        aria-label="Filter peran penulis"
        className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none"
      >
        {PERAN_FILTER_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => updateFilterParam("peran", opt.value)}
            className={cn(
              "shrink-0 whitespace-nowrap min-w-max px-4 py-2 rounded-full text-xs sm:text-sm font-medium transition-all duration-200 border",
              currentPeran === opt.value
                ? "bg-primary text-primary-foreground border-primary shadow-sm"
                : "bg-muted/40 text-muted-foreground border-border/50 hover:bg-muted hover:text-foreground",
            )}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <div
        role="group"
        aria-label="Filter kategori opini"
        className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none"
      >
        <button
          type="button"
          onClick={() => updateFilterParam("kategori", "semua")}
          className={cn(
            "shrink-0 whitespace-nowrap min-w-max px-4 py-2 rounded-full text-xs sm:text-sm font-medium transition-all duration-200 border",
            currentKategori === "semua"
              ? "bg-primary text-primary-foreground border-primary shadow-sm"
              : "bg-muted/40 text-muted-foreground border-border/50 hover:bg-muted hover:text-foreground",
          )}
        >
          Semua Kategori
        </button>
        {categories.map((kat) => (
          <button
            key={kat}
            type="button"
            onClick={() => updateFilterParam("kategori", kat)}
            className={cn(
              "shrink-0 whitespace-nowrap min-w-max px-4 py-2 rounded-full text-xs sm:text-sm font-medium transition-all duration-200 border",
              currentKategori === kat
                ? "bg-primary text-primary-foreground border-primary shadow-sm"
                : "bg-muted/40 text-muted-foreground border-border/50 hover:bg-muted hover:text-foreground",
            )}
          >
            {kat}
          </button>
        ))}
      </div>
    </div>
  );
}
