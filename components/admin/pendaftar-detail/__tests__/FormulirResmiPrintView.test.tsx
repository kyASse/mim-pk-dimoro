import React from "react";
import "@testing-library/jest-dom";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import FormulirResmiPrintView from "../FormulirResmiPrintView";
import PrintFormulirToolbar from "../PrintFormulirToolbar";
import type { PendaftarPrintData } from "@/lib/utils/formulir-print";

const samplePendaftar: PendaftarPrintData = {
  id: "p-1",
  nama_lengkap: "Muhammad Al-Fatih",
  nama_panggilan: "Fatih",
  jenis_kelamin: "Laki-laki",
  tempat_lahir: "Sukoharjo",
  tanggal_lahir: "2019-05-12",
  anak_ke: 1,
  jumlah_saudara_kandung: 0,
  nama_ayah_kandung: "Bambang Sutrisno",
  nama_ibu_kandung: "Siti Aminah",
  memiliki_kebutuhan_khusus: true,
  jenis_kebutuhan_khusus: '["Disleksia"]',
  deskripsi_kebutuhan_khusus: "Perlu pendampingan membaca",
  diterima_di_kelas: "Kelas 1A",
  created_at: "2026-08-01T10:00:00Z",
};

describe("FormulirResmiPrintView", () => {
  it("renders Kop Surat, 27-point sections, numeric zero values, special needs, and forced white paper classes", () => {
    const { container } = render(
      <FormulirResmiPrintView
        pendaftar={samplePendaftar}
        referenceDate={new Date("2026-11-30T00:00:00Z")}
      />
    );

    const root = container.querySelector("#print-formulir-mim");
    expect(root).toBeInTheDocument();
    expect(root).toHaveClass("bg-white", "text-black");
    expect(screen.getByText(/MADRASAH IBTIDAIYAH MUHAMMADIYAH \( MIM \) DIMORO/i)).toBeInTheDocument();
    expect(screen.getByText(/Tahun Pelajaran 2026\/2027/i)).toBeInTheDocument();
    expect(screen.getByText("Muhammad Al-Fatih")).toBeInTheDocument();
    expect(screen.getByText("0")).toBeInTheDocument();
    expect(screen.getByText(/D\. KEBUTUHAN KHUSUS/i)).toBeInTheDocument();
    expect(screen.getByText("Disleksia")).toBeInTheDocument();
    expect(screen.getAllByText(/Bambang Sutrisno/)).toHaveLength(2);

    // Ensure signature block has break-inside-avoid so it doesn't split awkwardly across pages
    const signatureBlock = container.querySelector("[data-print-section='signature']");
    expect(signatureBlock).toHaveClass("break-inside-avoid");
  });

  it("renders '-' instead of blank when anak_ke or jumlah_saudara_kandung are empty strings, while preserving 0", () => {
    render(
      <FormulirResmiPrintView
        pendaftar={{
          ...samplePendaftar,
          anak_ke: 0,
          jumlah_saudara_kandung: "",
        }}
        referenceDate={new Date("2026-11-30T00:00:00Z")}
      />
    );

    const anakKeRow = screen.getByText("Anak ke").closest("tr");
    expect(anakKeRow).toHaveTextContent("0");

    const saudaraRow = screen.getByText("Jumlah Saudara Kandung").closest("tr");
    expect(saudaraRow).toHaveTextContent(":-");
  });
});

describe("PrintFormulirToolbar", () => {
  it("renders print:hidden toolbar with back link and print button triggering window.print()", () => {
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});
    const { container } = render(
      <PrintFormulirToolbar pendaftarId="p-1" namaLengkap="Muhammad Al-Fatih" />
    );

    expect(container.firstChild).toHaveClass("print:hidden");
    const backLink = screen.getByRole("link", { name: /kembali/i });
    expect(backLink).toHaveAttribute("href", "/admin/pendaftar/detail/p-1");

    const printBtn = screen.getByRole("button", { name: /cetak/i });
    fireEvent.click(printBtn);
    expect(printSpy).toHaveBeenCalledTimes(1);
    printSpy.mockRestore();
  });

  it("triggers window.print automatically once when autoPrint is true", () => {
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});
    render(<PrintFormulirToolbar pendaftarId="p-1" autoPrint={true} />);
    expect(printSpy).toHaveBeenCalledTimes(1);
    printSpy.mockRestore();
  });
});
