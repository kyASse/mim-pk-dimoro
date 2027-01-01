"use client";

import React from "react";
import { AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  KATEGORI_COLOR_TOKENS,
  KATEGORI_COLOR_TOKEN_KEYS,
  MODUL_TABLE_MAP,
  type KategoriColorToken,
  type KategoriModul,
} from "@/lib/constants/kategori";
import {
  isCategoryResolutionComplete,
  type ActiveCategoryMatchCandidate,
  type CategoryResolutionChoice,
  type UnresolvedCategorySummary,
} from "@/lib/import/category-resolution";

export interface CategoryResolutionCardProps {
  modul: KategoriModul;
  title?: string;
  unresolvedCategories: UnresolvedCategorySummary[];
  activeCategories: ActiveCategoryMatchCandidate[];
  resolutions: Record<string, CategoryResolutionChoice>;
  allowEmpty: boolean;
  showColorPicker: boolean;
  disabled?: boolean;
  onChangeResolution: (
    normalizedKey: string,
    choice: CategoryResolutionChoice,
  ) => void;
}

export default function CategoryResolutionCard({
  modul,
  title = "Resolusi Kategori Belum Terdaftar",
  unresolvedCategories,
  activeCategories,
  resolutions,
  allowEmpty,
  showColorPicker,
  disabled = false,
  onChangeResolution,
}: CategoryResolutionCardProps) {
  if (unresolvedCategories.length === 0) {
    return null;
  }

  const activeOnly = activeCategories.filter((cat) => cat.is_active);
  const modulLabel = MODUL_TABLE_MAP[modul].label;

  const handleSelectMode = (
    item: UnresolvedCategorySummary,
    mode: CategoryResolutionChoice["mode"],
  ) => {
    if (mode === "empty") {
      onChangeResolution(item.normalizedKey, { mode: "empty" });
      return;
    }

    if (mode === "create") {
      const current = resolutions[item.normalizedKey];
      onChangeResolution(item.normalizedKey, {
        mode: "create",
        nama: current?.mode === "create" ? current.nama : item.rawName,
        color_token: current?.mode === "create" ? current.color_token : "slate",
      });
      return;
    }

    onChangeResolution(item.normalizedKey, {
      mode: "map",
      categoryName: "",
    });
  };

  return (
    <Card className="border-amber-500/40 bg-card">
      <CardHeader className="space-y-1 pb-3">
        <CardTitle className="flex items-center gap-2 text-base text-foreground">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          {title}
        </CardTitle>
        <CardDescription className="text-muted-foreground">
          Ditemukan {unresolvedCategories.length} nama kategori yang belum terdaftar
          aktif pada modul {modulLabel}. Tentukan tindakan untuk setiap kategori
          sebelum memulai import.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-3">
        {unresolvedCategories.map((item) => {
          const choice = resolutions[item.normalizedKey];
          const complete = isCategoryResolutionComplete(
            choice,
            activeOnly,
            allowEmpty,
          );

          return (
            <div
              key={item.normalizedKey}
              data-testid={`unresolved-category-${item.normalizedKey}`}
              className={`space-y-3 rounded-lg border p-3.5 ${
                complete
                  ? "border-emerald-500/30 bg-emerald-500/5"
                  : "border-border bg-muted/20"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-foreground">
                    {item.rawName}
                  </span>
                  <Badge
                    variant="outline"
                    className="border-border text-[11px] text-muted-foreground"
                  >
                    {item.rowCount} baris
                  </Badge>
                </div>

                <Badge
                  variant="outline"
                  className={
                    complete
                      ? "border-emerald-500/30 bg-emerald-500/10 text-[11px] text-emerald-700 dark:text-emerald-300"
                      : "border-amber-500/30 bg-amber-500/10 text-[11px] text-amber-700 dark:text-amber-300"
                  }
                >
                  {complete ? "Selesai dipilih" : "Perlu dipilih"}
                </Badge>
              </div>

              {item.isArchivedMatch ? (
                <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                  <p>
                    Kategori{" "}
                    <span className="font-semibold">
                      &ldquo;{item.archivedName || item.rawName}&rdquo;
                    </span>{" "}
                    sudah ada dalam status arsip. Aktifkan kembali di Kelola
                    Kategori atau petakan ke kategori aktif lain.
                  </p>
                </div>
              ) : null}

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={choice?.mode === "map" ? "default" : "outline"}
                  disabled={disabled}
                  onClick={() => handleSelectMode(item, "map")}
                  className="h-10 text-sm sm:h-9 sm:text-xs"
                >
                  Petakan ke Kategori Aktif
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={choice?.mode === "create" ? "default" : "outline"}
                  disabled={disabled}
                  onClick={() => handleSelectMode(item, "create")}
                  className="h-10 text-sm sm:h-9 sm:text-xs"
                >
                  Buat Kategori Baru
                </Button>
                {allowEmpty ? (
                  <Button
                    type="button"
                    size="sm"
                    variant={choice?.mode === "empty" ? "default" : "outline"}
                    disabled={disabled}
                    onClick={() => handleSelectMode(item, "empty")}
                    className="h-10 text-sm sm:h-9 sm:text-xs"
                  >
                    Kosongkan
                  </Button>
                ) : null}
              </div>

              {choice?.mode === "map" ? (
                <div className="space-y-1 pt-1">
                  <Label className="text-xs text-muted-foreground">
                    Pilih kategori aktif tujuan
                  </Label>
                  <Select
                    value={choice.categoryName}
                    disabled={disabled}
                    onValueChange={(value) =>
                      onChangeResolution(item.normalizedKey, {
                        mode: "map",
                        categoryName: value,
                      })
                    }
                  >
                    <SelectTrigger
                      aria-label={`Pilih kategori tujuan ${item.rawName}`}
                      className="h-10 w-full border-border bg-background text-sm sm:h-9 sm:max-w-xs sm:text-xs"
                    >
                      <SelectValue placeholder="Pilih kategori aktif" />
                    </SelectTrigger>
                    <SelectContent>
                      {activeOnly.map((cat) => (
                        <SelectItem key={cat.id} value={cat.nama}>
                          <span className="flex items-center gap-2">
                            <span
                              className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: cat.warna }}
                              aria-hidden="true"
                            />
                            <span>{cat.nama}</span>
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null}

              {choice?.mode === "create" ? (
                <div
                  className={`grid grid-cols-1 gap-3 pt-1 ${
                    showColorPicker ? "sm:grid-cols-2" : ""
                  }`}
                >
                  <div className="space-y-1">
                    <Label
                      htmlFor={`kategori-new-nama-${item.normalizedKey}`}
                      className="text-xs text-muted-foreground"
                    >
                      Nama Kategori Baru
                    </Label>
                    <Input
                      id={`kategori-new-nama-${item.normalizedKey}`}
                      value={choice.nama}
                      disabled={disabled}
                      onChange={(e) =>
                        onChangeResolution(item.normalizedKey, {
                          mode: "create",
                          nama: e.target.value,
                          color_token: choice.color_token,
                        })
                      }
                      className="h-10 border-border bg-background text-sm sm:h-9 sm:text-xs"
                    />
                  </div>

                  {showColorPicker ? (
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">
                        Warna Kategori
                      </Label>
                      <Select
                        value={choice.color_token}
                        disabled={disabled}
                        onValueChange={(value) =>
                          onChangeResolution(item.normalizedKey, {
                            mode: "create",
                            nama: choice.nama,
                            color_token: value as KategoriColorToken,
                          })
                        }
                      >
                        <SelectTrigger
                          aria-label={`Warna kategori ${item.rawName}`}
                          className="h-10 w-full border-border bg-background text-sm sm:h-9 sm:text-xs"
                        >
                          <SelectValue placeholder="Pilih warna" />
                        </SelectTrigger>
                        <SelectContent>
                          {KATEGORI_COLOR_TOKEN_KEYS.map((token) => {
                            const config = KATEGORI_COLOR_TOKENS[token];
                            return (
                              <SelectItem key={token} value={token}>
                                <span className="flex items-center gap-2">
                                  <span
                                    className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                                    style={{ backgroundColor: config.dotColor }}
                                    aria-hidden="true"
                                  />
                                  <span>{config.label}</span>
                                </span>
                              </SelectItem>
                            );
                          })}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
