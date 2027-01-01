import { createClient } from "@/lib/supabase/server";
import { notFound } from "next/navigation";
import Image from "next/image";
import {
    CalendarIcon,
    UserIcon,
    ArrowLeft,
    Archive,
} from "lucide-react";
import Link from "next/link";
import PageHeader from "@/components/shared/PageHeader";
import ShareSection from "@/components/berita/ShareSection";
import { Badge } from "@/components/ui/badge";
import { SCHOOL_NAME } from "@/lib/school-config";
import { sanitizeHtml } from "@/lib/utils/sanitize-html";
import {
    buildBeritaUrl,
    normalizeBeritaStatus,
} from "@/lib/utils/berita-archive";
import { getCategoriesByModul } from "@/lib/services/kategori";
import { getKategoriBadgeClasses } from "@/lib/utils/kategori";
import { cn } from "@/lib/utils";

interface PageProps {
    params: Promise<{ id: string }>;
}

export default async function BeritaDetailPage({ params }: PageProps) {
    const { id } = await params;
    const supabase = await createClient();

    // Ambil data berita terbit/arsip dan master kategori secara paralel
    const [beritaResult, categories] = await Promise.all([
        supabase
            .from('berita')
            .select('*')
            .eq('id', id)
            .in('status', ['terbit', 'arsip'])
            .single(),
        getCategoriesByModul('berita', { includeInactive: true }),
    ]);

    const { data: berita, error } = beritaResult;

    // Jika berita tidak ditemukan atau error
    if (error || !berita) {
        notFound();
    }

    const isArchived = normalizeBeritaStatus(berita.status) === 'arsip';
    const trimmedKategori =
        typeof berita.kategori === 'string' ? berita.kategori.trim() : '';

    const { data: penulis } = await supabase
        .from('profiles')
        .select('id, role')
        .eq('id', berita.penulis_id)
        .single();

    // Format tanggal ke bahasa Indonesia
    const formatTanggal = (tanggal: string) => {
        const date = new Date(tanggal);
        return date.toLocaleDateString('id-ID', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });
    };

    return (
        <div className="min-h-screen bg-background text-foreground">
            {/* Page Header */}
            <PageHeader
                title={isArchived ? "Arsip Berita" : "Detail Berita"}
                description={`Informasi ${isArchived ? 'dokumentasi kegiatan' : 'terkini'} dari ${SCHOOL_NAME}`}
                background="bg-primary/10"
            />

            {/* Back Button */}
            <div className="container mx-auto px-4 py-6">
                <Link 
                    href={isArchived ? "/berita?tab=arsip" : "/berita"} 
                    className="inline-flex items-center text-sm font-medium text-muted-foreground hover:text-primary transition-colors"
                >
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    {isArchived ? "Kembali ke Arsip Berita" : "Kembali ke Berita"}
                </Link>
            </div>

            {/* Main Content */}
            <div className="container mx-auto px-4 pb-16">
                <div className="max-w-4xl mx-auto">
                    {/* Hero Image */}
                    <div className="relative w-full h-[240px] sm:h-[380px] md:h-[480px] lg:h-[560px] mb-6 sm:mb-8 rounded-xl sm:rounded-2xl overflow-hidden shadow-md bg-muted border border-border/40">
                        <Image
                            src={berita.image_url || '/placeholder-news.jpg'}
                            alt={berita.judul}
                            fill
                            className="object-cover"
                            priority
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />
                    </div>

                    {/* Content Wrapper */}
                    <div className="bg-card text-card-foreground rounded-xl sm:rounded-2xl shadow-xs border border-border/60 p-5 sm:p-8 md:p-12">
                        {isArchived && (
                            <div className="mb-5 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-muted/40 px-3.5 py-2.5 text-xs text-muted-foreground">
                                <Badge
                                    variant="secondary"
                                    className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-0.5 text-[11px] font-semibold text-foreground"
                                >
                                    <Archive className="w-3 h-3" />
                                    <span>Arsip Berita</span>
                                </Badge>
                                <span>
                                    Artikel ini berada di arsip berita madrasah sebagai dokumentasi kegiatan terdahulu.
                                </span>
                            </div>
                        )}

                        {/* Category Badge */}
                        {trimmedKategori && (
                            <div className="mb-3 sm:mb-4">
                                <Link
                                    href={buildBeritaUrl({
                                        tab: isArchived ? 'arsip' : 'terbaru',
                                        kategori: trimmedKategori,
                                    })}
                                    className="inline-flex rounded-full hover:opacity-85 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                                >
                                    <Badge
                                        variant="outline"
                                        className={cn(
                                            "text-xs font-semibold px-3 py-1 rounded-full border",
                                            getKategoriBadgeClasses(trimmedKategori, categories)
                                        )}
                                    >
                                        {trimmedKategori}
                                    </Badge>
                                </Link>
                            </div>
                        )}

                        {/* Article Title */}
                        <h1 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-bold text-foreground tracking-tight leading-tight mb-4 sm:mb-6">
                            {berita.judul}
                        </h1>

                        {/* Article Subtitle/Summary */}
                        {berita.ringkasan && (
                            <p className="text-base sm:text-lg md:text-xl text-foreground/80 font-medium leading-relaxed mb-6 sm:mb-8 border-l-4 border-primary pl-4 sm:pl-6 bg-muted/40 dark:bg-muted/20 py-2.5 rounded-r-lg">
                                {berita.ringkasan}
                            </p>
                        )}

                        {/* Meta Information */}
                        <div className="flex flex-wrap items-center gap-3 sm:gap-6 mb-6 sm:mb-8 pb-6 sm:pb-8 border-b border-border/60 text-xs sm:text-sm">
                            <div className="flex items-center text-muted-foreground">
                                <UserIcon className="h-4 w-4 mr-1.5 text-primary" />
                                <span className="font-semibold text-foreground">
                                    {penulis?.role === 'admin'
                                        ? 'Tim Redaksi'
                                        : (penulis?.role ? `Penulis (${penulis.role})` : 'Tim Redaksi')
                                    }
                                </span>
                            </div>
                            <div className="flex items-center text-muted-foreground">
                                <CalendarIcon className="h-4 w-4 mr-1.5 text-primary" />
                                <span>{formatTanggal(berita.tanggal_terbit)}</span>
                            </div>
                        </div>

                        {/* Article Content */}
                        {/<[a-z][\s\S]*>/i.test(berita.isi_lengkap || '') ? (
                            <div 
                                className="prose prose-base sm:prose-lg prose-emerald dark:prose-invert max-w-none text-foreground/90 leading-relaxed overflow-hidden prose-headings:text-foreground prose-strong:text-foreground prose-a:text-primary hover:prose-a:underline prose-blockquote:border-primary prose-blockquote:text-muted-foreground prose-img:rounded-xl prose-img:border prose-img:border-border/60 [&_[style*='text-align:center']]:text-center [&_[style*='text-align:right']]:text-right [&_[style*='text-align:justify']]:text-justify [&_[style*='text-align:left']]:text-left"
                                dangerouslySetInnerHTML={{ __html: sanitizeHtml(berita.isi_lengkap || '') }}
                            />
                        ) : (
                            <div className="prose prose-base sm:prose-lg prose-emerald dark:prose-invert max-w-none text-foreground/90 leading-relaxed">
                                <div className="space-y-4 sm:space-y-6">
                                    {/* Split content by paragraphs and render */}
                                    {berita.isi_lengkap.split('\n').map((paragraph: string, index: number) => {
                                        if (paragraph.trim() === '') return null;
                                        return (
                                            <p key={index} className="mb-4 sm:mb-6">
                                                {paragraph.trim()}
                                            </p>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {/* Share Section */}
                        <ShareSection title={berita.judul} />
                    </div>
                </div>
            </div>
        </div>
    );
}

// Generate metadata for SEO
export async function generateMetadata({ params }: PageProps) {
    const { id } = await params;
    const supabase = await createClient();

    const { data: berita } = await supabase
        .from('berita')
        .select('judul, ringkasan, image_url')
        .eq('id', id)
        .in('status', ['terbit', 'arsip'])
        .single();

    if (!berita) {
        return {
            title: `Berita Tidak Ditemukan - ${SCHOOL_NAME}`,
        };
    }

    return {
        title: `${berita.judul} - ${SCHOOL_NAME}`,
        description: berita.ringkasan || `Baca berita terbaru: ${berita.judul}`,
        openGraph: {
            title: berita.judul,
            description: berita.ringkasan || `Baca berita terbaru: ${berita.judul}`,
            images: berita.image_url ? [berita.image_url] : undefined,
        },
    };
}
