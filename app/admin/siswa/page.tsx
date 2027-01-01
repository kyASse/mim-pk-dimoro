import { createClient } from "@/lib/supabase/server";
export const dynamic = "force-dynamic";
import { redirect } from "next/navigation";
import KelolaSiswaClient from "@/components/admin/siswa/KelolaSiswaClient";
import type { SiswaItem } from "@/components/admin/siswa/SiswaTable";
import type { AcceptedApplicant } from "@/components/admin/siswa/ImportPendaftarList";
import {
  countSiswaInRombel,
  sortRombels,
  type RombelRecord,
} from "@/lib/utils/rombel";
import type { StatusSiswa } from "@/lib/validations/siswa";

interface RawParentProfile {
  id: string;
  nama_lengkap: string | null;
  email?: string | null;
}

interface RawSiswaRombel {
  id: string;
  nama: string;
  tingkat?: number | null;
  wali_kelas_nama?: string | null;
}

interface RawSiswaRow {
  id: string;
  nama_lengkap: string;
  tanggal_lahir: string | null;
  kelompok: string | null;
  rombel_id: string | null;
  profile_orang_tua_id: string | null;
  pendaftar_asli_id: string | null;
  nisn: string | null;
  nik: string | null;
  nis_lokal: string | null;
  jenis_kelamin: "L" | "P" | null;
  tempat_lahir: string | null;
  nama_ayah: string | null;
  nama_ibu: string | null;
  nomor_telepon_ortu: string | null;
  alamat: string | null;
  status_siswa: StatusSiswa | null;
  tahun_masuk: number | null;
  parentProfile: RawParentProfile | RawParentProfile[] | null;
  rombel: RawSiswaRombel | RawSiswaRombel[] | null;
}

interface SiswaPageItem extends SiswaItem {
  pendaftar_asli_id: string | null;
  nisn: string | null;
  nik: string | null;
  nis_lokal: string | null;
  jenis_kelamin: "L" | "P" | null;
  tempat_lahir: string | null;
  nama_ayah: string | null;
  nama_ibu: string | null;
  nomor_telepon_ortu: string | null;
  alamat: string | null;
  status_siswa: StatusSiswa;
  tahun_masuk: number | null;
}

interface RawRombelRow {
  id: string;
  nama: string;
  tingkat: number | null;
  tahun_ajaran: string | null;
  wali_kelas_nama: string | null;
  kapasitas: number | null;
  is_active?: boolean | null;
  urutan?: number | null;
}

interface RawPendaftarRow {
  id: string;
  nama_lengkap: string;
  status_pendaftaran: string;
  created_at: string;
  diterima_di_kelas: string | null;
}

export default async function KelolaSiswaPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return redirect("/auth/login");

  // 1. Fetch Master Rombel
  const { data: rombelData, error: rErr } = await supabase
    .from("rombel")
    .select("*")
    .order("tingkat", { ascending: true })
    .order("urutan", { ascending: true })
    .order("nama", { ascending: true });

  if (rErr) {
    console.error("Gagal memuat rombel:", rErr);
  }

  // 2. Fetch Siswa with parent profile & rombel relations
  const { data: siswaData, error: sErr } = await supabase
    .from("siswa")
    .select(
      `
      id, 
      nama_lengkap, 
      tanggal_lahir, 
      kelompok, 
      rombel_id, 
      profile_orang_tua_id, 
      pendaftar_asli_id,
      nisn,
      nik,
      nis_lokal,
      jenis_kelamin,
      tempat_lahir,
      nama_ayah,
      nama_ibu,
      nomor_telepon_ortu,
      alamat,
      status_siswa,
      tahun_masuk,
      parentProfile:profiles!profile_orang_tua_id(id, nama_lengkap, email),
      rombel:rombel(id, nama, tingkat, wali_kelas_nama)
    `
    )
    .order("created_at", { ascending: false });

  if (sErr) {
    console.error("Gagal memuat siswa:", sErr);
  }

  const siswaList: SiswaPageItem[] = ((siswaData || []) as RawSiswaRow[]).map((s) => ({
    id: s.id,
    nama_lengkap: s.nama_lengkap,
    tanggal_lahir: s.tanggal_lahir,
    kelompok: s.kelompok,
    rombel_id: s.rombel_id,
    profile_orang_tua_id: s.profile_orang_tua_id,
    pendaftar_asli_id: s.pendaftar_asli_id,
    nisn: s.nisn ?? null,
    nik: s.nik ?? null,
    nis_lokal: s.nis_lokal ?? null,
    jenis_kelamin: s.jenis_kelamin ?? null,
    tempat_lahir: s.tempat_lahir ?? null,
    nama_ayah: s.nama_ayah ?? null,
    nama_ibu: s.nama_ibu ?? null,
    nomor_telepon_ortu: s.nomor_telepon_ortu ?? null,
    alamat: s.alamat ?? null,
    status_siswa: s.status_siswa ?? "aktif",
    tahun_masuk: s.tahun_masuk ?? null,
    parentProfile: Array.isArray(s.parentProfile)
      ? s.parentProfile[0] || null
      : s.parentProfile || null,
    rombel: Array.isArray(s.rombel) ? s.rombel[0] || null : s.rombel || null,
  }));

  const rawRombels: RombelRecord[] = ((rombelData || []) as RawRombelRow[]).map((r) => ({
    id: r.id,
    nama: r.nama,
    tingkat: r.tingkat ?? 0,
    tahun_ajaran: r.tahun_ajaran ?? "",
    wali_kelas_nama: r.wali_kelas_nama ?? null,
    kapasitas: r.kapasitas ?? 28,
    is_active: r.is_active !== false,
    urutan: r.urutan ?? 0,
  }));

  const rombels: RombelRecord[] = sortRombels(rawRombels).map((r) => ({
    ...r,
    siswaCount: countSiswaInRombel(r, siswaList, rawRombels),
  }));

  // 3. Fetch Accepted Applicants not yet imported
  const { data: acceptedApplicants } = await supabase
    .from("pendaftar")
    .select("id, nama_lengkap, status_pendaftaran, created_at, diterima_di_kelas")
    .in("status_pendaftaran", ["Diterima", "Akun Dibuat"])
    .order("created_at", { ascending: false });

  const acceptedApplicantsToImport: AcceptedApplicant[] = (
    (acceptedApplicants || []) as RawPendaftarRow[]
  ).filter((p) => !siswaList.some((s) => s.pendaftar_asli_id === p.id));

  return (
    <div className="p-4 sm:p-6">
      <KelolaSiswaClient
        siswaList={siswaList}
        rombels={rombels}
        acceptedApplicants={acceptedApplicantsToImport}
      />
    </div>
  );
}
