import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { parseCatatanSpp, parseRekeningPpdb } from "../../konten/edit/[slug]/utils";
import EditBiayaClient from "./EditBiayaClient";

export const dynamic = "force-dynamic";

export default async function EditBiayaPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return redirect("/auth/login");

  const biayaPromise = supabase
    .from("biaya_pendaftaran")
    .select("*")
    .order("id");
  const sppPromise = supabase
    .from("konten_halaman")
    .select("isi")
    .eq("slug", "catatan-spp")
    .single();
  const rekeningPromise = supabase
    .from("konten_halaman")
    .select("isi")
    .eq("slug", "rekening-ppdb")
    .maybeSingle();

  const [
    { data: biaya, error: biayaError },
    { data: catatanSpp },
    { data: rekeningData, error: rekeningError },
  ] = await Promise.all([biayaPromise, sppPromise, rekeningPromise]);

  if (biayaError) {
    console.error("Gagal mengambil data biaya_pendaftaran:", biayaError);
    return redirect("/admin/akademik");
  }

  if (rekeningError) {
    console.error("Gagal mengambil data rekening-ppdb:", rekeningError);
  }

  const defaultSppText = parseCatatanSpp(catatanSpp?.isi).catatan || "";
  const initialRekeningPpdb = parseRekeningPpdb(rekeningData?.isi);

  return (
    <EditBiayaClient
      initialBiaya={biaya || []}
      initialCatatanSpp={defaultSppText}
      initialRekeningPpdb={initialRekeningPpdb}
      rekeningLoadError={Boolean(rekeningError)}
    />
  );
}
