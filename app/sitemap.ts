import type { MetadataRoute } from "next";
import { createClient } from "@/lib/supabase/server";
import { SCHOOL_DOMAIN } from "@/lib/school-config";
import { normalizeBeritaStatus } from "@/lib/utils/berita-archive";

interface SitemapBeritaRow {
  id: number | string;
  updated_at?: string | null;
  tanggal_terbit?: string | null;
  status?: string | null;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || SCHOOL_DOMAIN;

  const routes = [
    "",
    "/berita",
    "/program",
    "/galeri",
    "/kalender-akademik",
    "/kontak",
    "/pendaftaran",
    "/tentang-kami",
    "/struktur-organisasi",
  ];

  const now = new Date();
  const staticEntries: MetadataRoute.Sitemap = routes.map((path) => ({
    url: `${siteUrl}${path}`,
    lastModified: now,
    changeFrequency: "weekly",
    priority: path === "" ? 1 : 0.7,
  }));

  // Dynamic entries: published and archived berita
  try {
    const supabase = await createClient();
    const { data: berita } = await supabase
      .from('berita')
      .select('id, updated_at, tanggal_terbit, status')
      .in('status', ['terbit', 'arsip'])
      .order('tanggal_terbit', { ascending: false });

    const rows = (berita ?? []) as SitemapBeritaRow[];
    const beritaEntries: MetadataRoute.Sitemap = rows.map((b) => {
      const normalized = normalizeBeritaStatus(b.status);
      return {
        url: `${siteUrl}/berita/${b.id}`,
        lastModified: b.updated_at
          ? new Date(b.updated_at)
          : b.tanggal_terbit
            ? new Date(b.tanggal_terbit)
            : now,
        changeFrequency: normalized === 'arsip' ? 'monthly' : 'weekly',
        priority: normalized === 'arsip' ? 0.4 : 0.6,
      };
    });

    return [...staticEntries, ...beritaEntries];
  } catch {
    // If any error (e.g., env missing), fall back to static only
    return staticEntries;
  }
}
