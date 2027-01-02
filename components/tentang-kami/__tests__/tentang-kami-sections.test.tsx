import { render, screen, act } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import VisionMission from "../VisionMission";
import EducatorsSection from "../EducatorsSection";
import Achievements from "../Achievements";
import AboutUs from "@/app/tentang-kami/page";
import { getCategoriesByModul } from "@/lib/services/kategori";
import type { MasterKategoriRecord } from "@/lib/utils/kategori";
import { HEADMASTER_WELCOME, VISION_MISSION, COMPETENT_EDUCATORS, EXCELLENT_PROGRAMS } from "@/lib/school-data";

// Setup global mocks for test environment
global.IntersectionObserver = vi.fn().mockImplementation(() => ({
  observe: vi.fn(),
  unobserve: vi.fn(),
  disconnect: vi.fn(),
}));

const mockSelect = vi.fn().mockImplementation(() => Promise.resolve({ data: [], error: null }));

// Mock Supabase client to avoid environment variable errors when rendering child components like Achievements
vi.mock("@/lib/supabase/client", () => ({
  createClient: vi.fn(() => ({
    from: vi.fn(() => ({
      select: mockSelect,
      order: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue({ data: [], error: null }),
    })),
  })),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({ data: [], error: null }),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    })),
  })),
}));

vi.mock("@/lib/services/kategori", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/services/kategori")>();
  return {
    ...actual,
    getCategoriesByModul: vi.fn(actual.getCategoriesByModul),
  };
});

// Mock framer-motion & motion/react to avoid IntersectionObserver errors in test environment
vi.mock("framer-motion", () => ({
  motion: {
    div: ({ children, ...props }: any) => <div {...props}>{children}</div>,
    h2: ({ children, ...props }: any) => <h2 {...props}>{children}</h2>,
    p: ({ children, ...props }: any) => <p {...props}>{children}</p>,
  },
  AnimatePresence: ({ children }: any) => <>{children}</>,
  useReducedMotion: () => false,
}));

vi.mock("motion/react", () => ({
  motion: {
    div: ({ children, ...props }: any) => <div {...props}>{children}</div>,
    h2: ({ children, ...props }: any) => <h2 {...props}>{children}</h2>,
    p: ({ children, ...props }: any) => <p {...props}>{children}</p>,
  },
  AnimatePresence: ({ children }: any) => <>{children}</>,
  useReducedMotion: () => false,
}));

describe("Tentang Kami Sections", () => {
  it("renders VisionMission component with vision, indicators, and missions", () => {
    render(<VisionMission />);

    expect(screen.getByText("Visi & Misi Madrasah")).toBeDefined();
    expect(screen.getByText(`"${VISION_MISSION.motto}"`)).toBeDefined();
    expect(screen.getByText(VISION_MISSION.vision)).toBeDefined();
    expect(screen.getByText("7 Indikator Visi")).toBeDefined();
    expect(screen.getByText("8 Misi Utama")).toBeDefined();

    // Check first vision indicator and first mission
    expect(screen.getByText(VISION_MISSION.visionIndicators[0])).toBeDefined();
    expect(screen.getByText(VISION_MISSION.missions[0])).toBeDefined();
  });

  it("renders EducatorsSection component with programs and commitments", () => {
    render(<EducatorsSection />);

    expect(screen.getByText(COMPETENT_EDUCATORS.title)).toBeDefined();
    expect(screen.getByText(COMPETENT_EDUCATORS.description)).toBeDefined();
    expect(screen.getByText("Program Pengembangan & Peningkatan Kualitas Guru")).toBeDefined();
    expect(screen.getByText("Komitmen Pendidik MIM PK Dimoro")).toBeDefined();

    // Check first program and first commitment
    expect(screen.getByText(COMPETENT_EDUCATORS.programs[0])).toBeDefined();
    expect(screen.getByText(COMPETENT_EDUCATORS.commitments[0])).toBeDefined();

    // Check CTA link to Struktur Organisasi
    const strukturLink = screen.getByRole("link", { name: /struktur organisasi/i });
    expect(strukturLink.getAttribute("href")).toBe("/struktur-organisasi");
  });

  it("renders AboutUs page with Headmaster Welcome, Graduate Profiles, and child sections", async () => {
    const page = await AboutUs();
    render(page);

    // Headmaster Welcome
    expect(screen.getByText(HEADMASTER_WELCOME.name)).toBeDefined();
    expect(screen.getByText(HEADMASTER_WELCOME.title)).toBeDefined();
    expect(screen.getByText(HEADMASTER_WELCOME.paragraphs[0])).toBeDefined();
    expect(screen.getByText(HEADMASTER_WELCOME.paragraphs[1])).toBeDefined();

    // Graduate profiles
    expect(screen.getByText("Profil Lulusan")).toBeDefined();
    expect(screen.getByText(EXCELLENT_PROGRAMS.graduateProfiles[0])).toBeDefined();

    // Sub-components presence
    expect(screen.getByText("Visi Utama")).toBeDefined();
    expect(screen.getByText(COMPETENT_EDUCATORS.title)).toBeDefined();

    // Wait for Achievements async state updates to finish (empty state default)
    await screen.findByText("Belum ada data prestasi yang ditampilkan.");
  });

  it("wires getCategoriesByModul('prestasi') from AboutUs page through TentangKamiContent to Achievements", async () => {
    const customPrestasiCategories: MasterKategoriRecord[] = [
      {
        id: "cat-akademik",
        modul: "prestasi",
        nama: "Akademik",
        slug: "akademik",
        warna: "#e11d48",
        color_token: "rose",
        urutan: 1,
        is_active: true,
      },
    ];
    vi.mocked(getCategoriesByModul).mockResolvedValueOnce(customPrestasiCategories);
    mockSelect.mockResolvedValueOnce({
      data: [
        {
          nama_prestasi: "Juara 1 KSM Matematika",
          tingkat: "Nasional",
          tahun: 2026,
          kategori: "Akademik",
        },
      ],
      error: null,
    });

    const page = await AboutUs();
    render(page);

    expect(getCategoriesByModul).toHaveBeenCalledWith("prestasi");
    await screen.findByText("Juara 1 KSM Matematika");
    const akademikBadges = screen.getAllByText("Akademik");
    const badgeWithRose = akademikBadges.find((el) => el.className.includes("bg-rose-50"));
    expect(badgeWithRose).toBeDefined();
  });
});

describe("Achievements Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders skeleton loader when loading", async () => {
    // Mock select to return a pending promise
    let resolveSelect: any;
    const pendingPromise = new Promise((resolve) => {
      resolveSelect = resolve;
    });
    mockSelect.mockReturnValueOnce(pendingPromise);

    render(<Achievements />);

    // Verify skeleton loader is visible
    const skeleton = screen.getByTestId("achievements-skeleton");
    expect(skeleton).toBeDefined();
    
    // Resolve the promise to clean up and wait for state updates
    await act(async () => {
      resolveSelect({ data: [], error: null });
    });
  });

  it("renders achievements list after loading completes", async () => {
    const mockData = [
      {
        nama_prestasi: "Juara 1 Lomba Matematika",
        tingkat: "Nasional",
        tahun: 2026,
        deskripsi: "Kompetisi Matematika Nasional",
      },
    ];
    mockSelect.mockResolvedValueOnce({ data: mockData, error: null });

    render(<Achievements />);

    // Wait for achievements to load and display
    const achievementTitle = await screen.findByText("Juara 1 Lomba Matematika");
    expect(achievementTitle).toBeDefined();
    expect(screen.getByText("Tingkat Nasional")).toBeDefined();
    expect(screen.getByText("Tahun 2026")).toBeDefined();

    // Verify skeleton is gone
    expect(screen.queryByTestId("achievements-skeleton")).toBeNull();
  });

  it("renders student name on achievement card when nama_siswa is provided", async () => {
    const mockData = [
      {
        nama_prestasi: "Juara 1 Lomba Tahfidz",
        tingkat: "Nasional",
        tahun: 2026,
        nama_siswa: "Ahmad Fauzi",
        deskripsi: "Lomba Tahfidz Al-Qur'an",
      },
    ];
    mockSelect.mockResolvedValueOnce({ data: mockData, error: null });

    render(<Achievements />);

    const studentName = await screen.findByText(/Ahmad Fauzi/);
    expect(studentName).toBeDefined();
  });

  it("renders empty state if no achievements found", async () => {
    mockSelect.mockResolvedValueOnce({ data: [], error: null });

    render(<Achievements />);

    const emptyMessage = await screen.findByText("Belum ada data prestasi yang ditampilkan.");
    expect(emptyMessage).toBeDefined();
    expect(screen.queryByTestId("achievements-skeleton")).toBeNull();
  });
});
