import React from "react";
import "@testing-library/jest-dom";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

const mockPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

import CetakFormulirButton from "../CetakFormulirButton";

describe("CetakFormulirButton", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("opens dedicated print route in a new tab without noopener windowFeatures and severs opener", () => {
    const mockPopup = { opener: window } as unknown as Window;
    const openSpy = vi.spyOn(window, "open").mockReturnValue(mockPopup);
    const { container } = render(
      <CetakFormulirButton pendaftar={{ id: "p-123", nama_lengkap: "Fatih" }} />
    );

    expect(container.querySelector("#print-formulir-mim")).toBeNull();
    expect(container.querySelector("style")).toBeNull();

    const btn = screen.getByRole("button", { name: /cetak formulir resmi/i });
    fireEvent.click(btn);

    expect(openSpy).toHaveBeenCalledWith(
      "/admin/pendaftar/detail/p-123/cetak",
      "_blank"
    );
    expect(mockPopup.opener).toBeNull();
    expect(mockPush).not.toHaveBeenCalled();
    openSpy.mockRestore();
  });

  it("falls back to router.push when popup is blocked", () => {
    const openSpy = vi.spyOn(window, "open").mockReturnValue(null);
    render(<CetakFormulirButton pendaftar={{ id: "p-123" }} />);

    fireEvent.click(screen.getByRole("button", { name: /cetak formulir resmi/i }));
    expect(mockPush).toHaveBeenCalledWith("/admin/pendaftar/detail/p-123/cetak");
    openSpy.mockRestore();
  });

  it("is disabled when pendaftar.id is missing", () => {
    render(<CetakFormulirButton pendaftar={{ nama_lengkap: "Tanpa ID" }} />);
    expect(screen.getByRole("button", { name: /cetak formulir resmi/i })).toBeDisabled();
  });
});
