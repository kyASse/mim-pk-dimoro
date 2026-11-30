import { redirect } from "next/navigation";
import { requireAdminSession } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";
import FormulirResmiPrintView from "@/components/admin/pendaftar-detail/FormulirResmiPrintView";
import PrintFormulirToolbar from "@/components/admin/pendaftar-detail/PrintFormulirToolbar";

type CetakFormulirPageProps = {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ autoprint?: string }>;
};

export default async function CetakFormulirPage({
  params,
  searchParams,
}: CetakFormulirPageProps) {
  try {
    await requireAdminSession();
  } catch {
    return redirect("/auth/login");
  }

  const { id } = await params;
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const autoPrint = resolvedSearchParams?.autoprint === "1";

  const supabase = await createClient();
  const { data: pendaftar, error } = await supabase
    .from("pendaftar")
    .select("*")
    .eq("id", id)
    .single();

  if (error || !pendaftar) {
    return redirect("/admin/pendaftar");
  }

  return (
    <div className="py-2 print:py-0">
      <PrintFormulirToolbar
        pendaftarId={pendaftar.id}
        namaLengkap={pendaftar.nama_lengkap}
        autoPrint={autoPrint}
      />
      <FormulirResmiPrintView pendaftar={pendaftar} />
    </div>
  );
}
