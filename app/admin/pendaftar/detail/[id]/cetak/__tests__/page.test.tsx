import React from "react";
import "@testing-library/jest-dom";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

const mockRedirect = vi.fn(() => {
  throw new Error("NEXT_REDIRECT");
});
vi.mock("next/navigation", () => ({
  redirect: (...args: unknown[]) => mockRedirect(...args),
}));

const mockRequireAdminSession = vi.fn();
vi.mock("@/lib/auth/guard", () => ({
  requireAdminSession: () => mockRequireAdminSession(),
}));

const mockSingle = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          single: () => mockSingle(),
        }),
      }),
    }),
  }),
}));

import CetakFormulirPage from "../page";

describe("CetakFormulirPage (/admin/pendaftar/detail/[id]/cetak)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects to /auth/login when admin session check throws", async () => {
    mockRequireAdminSession.mockRejectedValueOnce(new Error("UNAUTHORIZED"));
    await expect(
      CetakFormulirPage({ params: Promise.resolve({ id: "p-1" }) })
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mockRedirect).toHaveBeenCalledWith("/auth/login");
  });

  it("redirects to /admin/pendaftar when pendaftar is not found", async () => {
    mockRequireAdminSession.mockResolvedValueOnce({ user: { id: "u-1" }, role: "admin" });
    mockSingle.mockResolvedValueOnce({ data: null, error: { message: "Not found" } });
    await expect(
      CetakFormulirPage({ params: Promise.resolve({ id: "missing" }) })
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mockRedirect).toHaveBeenCalledWith("/admin/pendaftar");
  });

  it("renders PrintFormulirToolbar and FormulirResmiPrintView for valid admin and pendaftar", async () => {
    mockRequireAdminSession.mockResolvedValueOnce({ user: { id: "u-1" }, role: "admin" });
    mockSingle.mockResolvedValueOnce({
      data: { id: "p-1", nama_lengkap: "Muhammad Al-Fatih", created_at: "2026-08-01T00:00:00Z" },
      error: null,
    });

    const ui = await CetakFormulirPage({
      params: Promise.resolve({ id: "p-1" }),
      searchParams: Promise.resolve({}),
    });
    render(ui);

    expect(screen.getByText(/MADRASAH IBTIDAIYAH MUHAMMADIYAH \( MIM \) DIMORO/i)).toBeInTheDocument();
    expect(screen.getAllByText("Muhammad Al-Fatih")).toHaveLength(2);
    expect(screen.getByRole("link", { name: /kembali/i })).toHaveAttribute(
      "href",
      "/admin/pendaftar/detail/p-1"
    );
  });
});
