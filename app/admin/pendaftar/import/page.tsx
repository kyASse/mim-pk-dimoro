import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, ChevronRight, FileSpreadsheet, Home } from 'lucide-react';
import { Button } from '@/components/ui/button';
import PendaftarOfflineImportPanel from '@/components/admin/pendaftar/PendaftarOfflineImportPanel';
import { createClient } from '@/lib/supabase/server';
import { SCHOOL_NAME } from '@/lib/school-config';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Import Pendaftar PPDB Offline | Admin MIM PK Dimoro',
  description:
    'Unggah data calon siswa baru jalur offline secara massal dari file Excel atau CSV.',
};

export default async function ImportPendaftarOfflinePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return redirect('/auth/login');

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Top Breadcrumbs & Back Navigation */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-x-1.5 gap-y-1 rounded-xl border border-border/60 bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground"
        >
          <Link
            href="/admin"
            className="flex items-center gap-1 whitespace-nowrap transition-colors hover:text-foreground"
          >
            <Home className="h-3.5 w-3.5 shrink-0" />
            <span>Dasbor Admin</span>
          </Link>
          <ChevronRight className="h-3 w-3 shrink-0 text-muted-foreground/60" />
          <Link
            href="/admin/pendaftar"
            className="whitespace-nowrap transition-colors hover:text-foreground"
          >
            Kelola Pendaftaran
          </Link>
          <ChevronRight className="h-3 w-3 shrink-0 text-muted-foreground/60" />
          <span className="whitespace-nowrap font-semibold text-foreground">
            Import Offline
          </span>
        </nav>

        <Button
          variant="outline"
          size="sm"
          asChild
          className="h-10 w-full gap-1.5 shadow-sm sm:h-9 sm:w-auto"
        >
          <Link href="/admin/pendaftar">
            <ArrowLeft className="h-4 w-4" />
            <span>Kembali ke Pendaftar</span>
          </Link>
        </Button>
      </div>

      {/* Header Section */}
      <div className="space-y-1 border-b border-border/60 pb-3">
        <div className="mb-1 flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <FileSpreadsheet className="h-4 w-4" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Import Pendaftar PPDB Offline
          </h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Unggah file Excel atau CSV untuk menambahkan maupun memperbarui data
          calon siswa baru {SCHOOL_NAME} secara massal.
        </p>
      </div>

      {/* Import Wizard */}
      <PendaftarOfflineImportPanel />
    </div>
  );
}
