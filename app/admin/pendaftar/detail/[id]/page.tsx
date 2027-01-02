import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import DetailPendaftarClient from "@/components/admin/pendaftar-detail/DetailPendaftarClient";
import { parseRekeningPpdb } from "@/lib/utils/rekening-ppdb";
import { calculateTotals } from "@/app/admin/akademik/edit-biaya/utils";

type DetailPageProps = { params: Promise<{ id: string }> };

export default async function DetailPendaftarPage({ params }: DetailPageProps) {
  const { id } = await params;
  const supabase = await createClient();

  const pendaftarPromise = supabase
    .from("pendaftar")
    .select("*")
    .eq("id", id)
    .single();

  const rekeningPromise = supabase
    .from("konten_halaman")
    .select("isi")
    .eq("slug", "rekening-ppdb")
    .maybeSingle();

  const biayaPromise = supabase
    .from("biaya_pendaftaran")
    .select("id, komponen_biaya, biaya_putra, biaya_putri");

  const [
    { data: pendaftar, error },
    { data: rekeningRow },
    { data: biayaRows },
  ] = await Promise.all([pendaftarPromise, rekeningPromise, biayaPromise]);

  if (error || !pendaftar) {
    console.error("Gagal menemukan pendaftar:", error);
    return redirect("/admin/pendaftar");
  }

  const rekeningPpdb = parseRekeningPpdb(rekeningRow?.isi);
  const totals = calculateTotals(biayaRows || []);
  const biayaSummary = {
    totalPutra: totals.totalPutra,
    totalPutri: totals.totalPutri,
  };

  const regYear = pendaftar.created_at
    ? new Date(pendaftar.created_at).getFullYear()
    : new Date().getFullYear();

  const idSuffix = pendaftar.id ? pendaftar.id.slice(0, 4).toUpperCase() : "0001";
  const regId = `MIM-${regYear}-${idSuffix}`;

  return (
    <DetailPendaftarClient
      pendaftar={pendaftar}
      regId={regId}
      rekeningPpdb={rekeningPpdb}
      biayaSummary={biayaSummary}
    />
  );
}