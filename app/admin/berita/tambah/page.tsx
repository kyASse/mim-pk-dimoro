import TambahBeritaForm from "./TambahBeritaForm";
import { getCategoriesByModul } from "@/lib/services/kategori";

export const dynamic = "force-dynamic";

export default async function TambahBeritaPage() {
  const categories = await getCategoriesByModul('berita', { includeInactive: true });
  return <TambahBeritaForm categories={categories} />;
}
