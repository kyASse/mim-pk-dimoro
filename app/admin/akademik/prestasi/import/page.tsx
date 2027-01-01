import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ChevronRight, FileSpreadsheet, Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import PrestasiImportPanel from "@/components/admin/akademik/prestasi/PrestasiImportPanel";
import { createClient } from "@/lib/supabase/server";
import { SCHOOL_NAME } from "@/lib/school-config";

export const dynamic = "force-dynamic";

export const metadata = {
  title: `Import Prestasi Siswa | Admin ${SCHOOL_NAME}`,
  description:
    "Unggah rekam jejak prestasi dan kejuaraan siswa secara massal dari file Excel atau CSV.",
};

export default async function ImportPrestasiPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return redirect("/auth/login");

  return (
    <div className="max-w-7xl mx-auto py-6 px-4 sm:px-6 space-y-6">
      {/* Top Breadcrumbs & Back Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav
          aria-label="Breadcrumb"
          className="inline-flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground bg-muted/40 px-3 py-1.5 rounded-2xl sm:rounded-full border border-border/60"
        >
          <Link
            href="/admin"
            className="hover:text-foreground transition-colors flex items-center gap-1"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Dasbor</span>
          </Link>
          <ChevronRight className="w-3 h-3 text-muted-foreground/60 shrink-0" />
          <span className="text-muted-foreground">Akademik</span>
          <ChevronRight className="w-3 h-3 text-muted-foreground/60 shrink-0" />
          <Link
            href="/admin/akademik/prestasi"
            className="hover:text-foreground transition-colors"
          >
            Prestasi Siswa
          </Link>
          <ChevronRight className="w-3 h-3 text-muted-foreground/60 shrink-0" />
          <span className="font-semibold text-foreground">Import Excel</span>
        </nav>

        <Button
          variant="ghost"
          size="sm"
          asChild
          className="h-10 sm:h-9 px-3 text-xs text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
        >
          <Link
            href="/admin/akademik/prestasi"
            className="flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Prestasi</span>
          </Link>
        </Button>
      </div>

      {/* Header Section */}
      <div className="space-y-1 pb-3 border-b border-border/60">
        <div className="flex items-center gap-2.5 mb-1">
          <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-4 h-4" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
            Import Prestasi Siswa
          </h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Unggah file Excel atau CSV untuk menambahkan maupun memperbarui rekam
          jejak prestasi dan kejuaraan siswa {SCHOOL_NAME} secara massal.
        </p>
      </div>

      {/* Import Wizard */}
      <PrestasiImportPanel />
    </div>
  );
}
