"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Users,
  GraduationCap,
  ArrowLeft,
  UserCheck,
  UserX,
  Download,
  Plus,
  FileSpreadsheet,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { isRombelActive, sortRombels } from "@/lib/utils/rombel";
import SiswaTable, { SiswaItem } from "./SiswaTable";
import MasterRombelGrid, { RombelItem } from "./MasterRombelGrid";
import ImportPendaftarList, { AcceptedApplicant } from "./ImportPendaftarList";
import SiswaFormDialog from "./SiswaFormDialog";
import SiswaEmisImportPanel from "./SiswaEmisImportPanel";

interface KelolaSiswaClientProps {
  siswaList: SiswaItem[];
  rombels: RombelItem[];
  acceptedApplicants: AcceptedApplicant[];
  defaultTab?: string;
}

export default function KelolaSiswaClient({
  siswaList,
  rombels,
  acceptedApplicants,
  defaultTab = "siswa",
}: KelolaSiswaClientProps) {
  const [activeTab, setActiveTab] = useState(defaultTab);
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);

  const activeRombels = sortRombels(rombels.filter(isRombelActive));

  // Metrics
  const totalSiswa = siswaList.length;
  const linkedCount = siswaList.filter((s) => Boolean(s.profile_orang_tua_id)).length;
  const unlinkedCount = totalSiswa - linkedCount;
  const totalRombel = activeRombels.length;

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Header with Breadcrumb & Action Toolbar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="space-y-1.5 w-full sm:w-auto">
          {/* Breadcrumb Navigation */}
          <div className="flex items-center gap-2 text-xs sm:text-sm text-muted-foreground">
            <Link
              href="/admin"
              className="hover:text-foreground transition-colors flex items-center gap-1 font-medium group"
            >
              <ArrowLeft className="h-3.5 w-3.5 group-hover:-translate-x-0.5 transition-transform" />
              <span>Dasbor Admin</span>
            </Link>
            <span className="opacity-50">/</span>
            <span className="text-foreground font-semibold">Kelola Siswa</span>
          </div>

          <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-foreground flex items-center gap-2.5">
            <Users className="h-6 w-6 sm:h-7 sm:w-7 text-primary shrink-0" />
            <span>Kelola Siswa & Master Rombel</span>
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Manajemen buku induk siswa madrasah, penetapan rombongan belajar, dan penautan akun wali murid.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => setActiveTab("import-emis")}
            className="w-full sm:w-auto h-10 text-sm sm:h-9 sm:text-xs gap-1.5 font-semibold border-border"
          >
            <FileSpreadsheet className="h-4 w-4 text-primary" />
            Import EMIS
          </Button>
          <Button
            type="button"
            onClick={() => setIsAddDialogOpen(true)}
            className="w-full sm:w-auto h-10 text-sm sm:h-9 sm:text-xs gap-1.5 font-semibold shadow-sm"
          >
            <Plus className="h-4 w-4" />
            Tambah Siswa Baru
          </Button>
        </div>
      </div>

      {/* Add Student Dialog */}
      <SiswaFormDialog
        mode="create"
        open={isAddDialogOpen}
        onOpenChange={setIsAddDialogOpen}
        rombels={rombels}
      />

      {/* Metrics Banner */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card className="border-border shadow-sm bg-card">
          <CardContent className="p-3.5 sm:p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Total Siswa</p>
              <p className="text-xl sm:text-2xl font-bold text-foreground mt-0.5">{totalSiswa}</p>
            </div>
            <div className="p-2 sm:p-2.5 rounded-xl bg-primary/10 text-primary">
              <Users className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-border shadow-sm bg-card">
          <CardContent className="p-3.5 sm:p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Akun Wali Terhubung</p>
              <p className="text-xl sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                {linkedCount}
              </p>
            </div>
            <div className="p-2 sm:p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600">
              <UserCheck className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-border shadow-sm bg-card">
          <CardContent className="p-3.5 sm:p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Belum Terhubung</p>
              <p className="text-xl sm:text-2xl font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                {unlinkedCount}
              </p>
            </div>
            <div className="p-2 sm:p-2.5 rounded-xl bg-amber-500/10 text-amber-600">
              <UserX className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-border shadow-sm bg-card">
          <CardContent className="p-3.5 sm:p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Rombel Aktif</p>
              <p className="text-xl sm:text-2xl font-bold text-foreground mt-0.5">{totalRombel}</p>
            </div>
            <div className="p-2 sm:p-2.5 rounded-xl bg-indigo-500/10 text-indigo-600">
              <GraduationCap className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Tabs: Mobile-First horizontal swipeable pill bar */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-4">
        <div className="w-full overflow-x-auto no-scrollbar pb-1">
          <TabsList className="flex w-max p-1 bg-muted/60 rounded-xl border border-border/60 gap-1.5 h-auto">
            <TabsTrigger
              value="siswa"
              className="shrink-0 whitespace-nowrap min-w-max px-4 h-10 text-sm sm:h-8 sm:text-xs font-semibold rounded-lg data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm"
            >
              <Users className="h-4 w-4 mr-1.5" />
              Data Siswa ({totalSiswa})
            </TabsTrigger>
            <TabsTrigger
              value="rombel"
              className="shrink-0 whitespace-nowrap min-w-max px-4 h-10 text-sm sm:h-8 sm:text-xs font-semibold rounded-lg data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm"
            >
              <GraduationCap className="h-4 w-4 mr-1.5" />
              Master Rombel ({totalRombel})
            </TabsTrigger>
            <TabsTrigger
              value="import"
              className="shrink-0 whitespace-nowrap min-w-max px-4 h-10 text-sm sm:h-8 sm:text-xs font-semibold rounded-lg data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm"
            >
              <Download className="h-4 w-4 mr-1.5" />
              Import PPDB ({acceptedApplicants.length})
            </TabsTrigger>
            <TabsTrigger
              value="import-emis"
              className="shrink-0 whitespace-nowrap min-w-max px-4 h-10 text-sm sm:h-8 sm:text-xs font-semibold rounded-lg data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm"
            >
              <FileSpreadsheet className="h-4 w-4 mr-1.5" />
              Import Excel / EMIS
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="siswa" className="space-y-4">
          <SiswaTable siswaList={siswaList} rombels={rombels} />
        </TabsContent>

        <TabsContent value="rombel" className="space-y-4">
          <MasterRombelGrid rombels={rombels} />
        </TabsContent>

        <TabsContent value="import" className="space-y-4">
          <ImportPendaftarList
            applicants={acceptedApplicants}
            rombels={rombels}
          />
        </TabsContent>

        <TabsContent value="import-emis" className="space-y-4">
          <SiswaEmisImportPanel
            rombels={rombels}
            onComplete={() => setActiveTab("siswa")}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
