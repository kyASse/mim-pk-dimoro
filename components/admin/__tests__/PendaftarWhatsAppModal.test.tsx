import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import PendaftarWhatsAppModal, {
  type WhatsAppRecipient,
} from "../PendaftarWhatsAppModal";
import type { BiayaSummary, RekeningPpdbContent } from "@/lib/utils/rekening-ppdb";

const sampleRekening: RekeningPpdbContent = {
  accounts: [
    {
      id: "rek-1",
      nama_bank: "BSI",
      nomor_rekening: "7123456789",
      atas_nama: "MIM PK Dimoro",
      keterangan: "Daftar Ulang",
      is_active: true,
    },
    {
      id: "rek-2",
      nama_bank: "BRI",
      nomor_rekening: "9999999999",
      atas_nama: "Nonaktif",
      is_active: false,
    },
  ],
  catatan_pembayaran: "Cantumkan nama ananda saat transfer.",
  wa_konfirmasi: "081234500000",
};

const sampleBiaya: BiayaSummary = {
  totalPutra: 1200000,
  totalPutri: 1350000,
};

const recipients: WhatsAppRecipient[] = [
  {
    id: "p1",
    nama_lengkap: "Muhammad Fatih",
    nama_ayah_kandung: "Sultan Murad",
    nomor_telepon: "081234567890",
    jenis_kelamin: "L",
    regId: "MIM-2026-0001",
  },
  {
    id: "p2",
    nama_lengkap: "Aisyah Putri",
    nama_ayah_kandung: "Ahmad",
    nomor_telepon: "081298765432",
    jenis_kelamin: "Perempuan",
    regId: "MIM-2026-0002",
  },
];

describe("PendaftarWhatsAppModal", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("supports Verifikasi & Pembayaran template with active accounts, Putra nominal, override, and toggle", () => {
    render(
      <PendaftarWhatsAppModal
        open={true}
        onOpenChange={vi.fn()}
        recipients={[recipients[0]]}
        rekeningPpdb={sampleRekening}
        biayaSummary={sampleBiaya}
      />
    );

    const verifBtn = screen.getByRole("button", {
      name: /verifikasi & pembayaran/i,
    });
    fireEvent.click(verifBtn);

    const preview = screen.getByTestId("wa-message-preview");
    expect(preview).toHaveTextContent("BSI");
    expect(preview).toHaveTextContent("7123456789");
    expect(preview).not.toHaveTextContent("9999999999");
    expect(preview).toHaveTextContent("Rp 1.200.000");
    expect(preview).toHaveTextContent("081234500000");

    // Override nominal
    const overrideInput = screen.getByRole("textbox", { name: /nominal biaya/i });
    expect(overrideInput.className).toContain("h-10");
    fireEvent.change(overrideInput, { target: { value: "500.000" } });
    expect(preview).toHaveTextContent("Rp 500.000");
    expect(preview).not.toHaveTextContent("Rp 1.200.000");

    // Toggle OFF nominal
    const nominalCheckbox = screen.getByRole("checkbox", {
      name: /sertakan estimasi nominal biaya/i,
    });
    fireEvent.click(nominalCheckbox);
    expect(preview).not.toHaveTextContent("Rp ");
  });

  it("resolves Putra vs Putri nominal per recipient in bulk queue when override is blank", () => {
    const openSpy = vi
      .spyOn(window, "open")
      .mockImplementation(() => ({ opener: window }) as unknown as Window);

    render(
      <PendaftarWhatsAppModal
        open={true}
        onOpenChange={vi.fn()}
        recipients={recipients}
        rekeningPpdb={sampleRekening}
        biayaSummary={sampleBiaya}
      />
    );

    fireEvent.click(
      screen.getByRole("button", { name: /verifikasi & pembayaran/i })
    );

    const sendButtons = screen.getAllByRole("button", { name: /kirim wa/i });
    fireEvent.click(sendButtons[0]);
    fireEvent.click(sendButtons[1]);

    const firstUrl = decodeURIComponent(String(openSpy.mock.calls[0][0]));
    const secondUrl = decodeURIComponent(String(openSpy.mock.calls[1][0]));

    expect(firstUrl).toContain("Rp 1.200.000");
    expect(secondUrl).toContain("Rp 1.350.000");
    expect(openSpy.mock.calls[0][1]).toBe("_blank");
    expect(openSpy.mock.calls[0][2]).toBeUndefined();
  });

  it("removes portal wali murid placeholder from kelulusan and toggles bank info", () => {
    render(
      <PendaftarWhatsAppModal
        open={true}
        onOpenChange={vi.fn()}
        recipients={[recipients[0]]}
        rekeningPpdb={sampleRekening}
        biayaSummary={sampleBiaya}
      />
    );

    fireEvent.click(
      screen.getByRole("button", { name: /pengumuman kelulusan/i })
    );

    const preview = screen.getByTestId("wa-message-preview");
    expect(preview).not.toHaveTextContent(/portal wali murid/i);
    expect(preview).toHaveTextContent("7123456789");

    const includeBankCheckbox = screen.getByRole("checkbox", {
      name: /sertakan info rekening pembayaran/i,
    });
    fireEvent.click(includeBankCheckbox);
    expect(preview).not.toHaveTextContent("7123456789");
  });

  it("shows warning banner with link to edit-biaya when zero active accounts exist", () => {
    render(
      <PendaftarWhatsAppModal
        open={true}
        onOpenChange={vi.fn()}
        recipients={[recipients[0]]}
        rekeningPpdb={{ accounts: [], catatan_pembayaran: "", wa_konfirmasi: "" }}
        biayaSummary={sampleBiaya}
      />
    );

    fireEvent.click(
      screen.getByRole("button", { name: /verifikasi & pembayaran/i })
    );

    const setupLink = screen.getByRole("link", { name: /edit-biaya|kelola rekening/i });
    expect(setupLink).toHaveAttribute("href", "/admin/akademik/edit-biaya");
    const preview = screen.getByTestId("wa-message-preview");
    expect(preview).not.toHaveTextContent("No. Rek");
  });

  it("handles copy text, terkirim badge, unknown gender in bulk queue, digitless phones, and cross-recipient reset", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    vi.spyOn(window, "open").mockImplementation(
      () => ({ opener: window }) as unknown as Window
    );

    const mixedRecipients: WhatsAppRecipient[] = [
      recipients[0],
      {
        id: "p3",
        nama_lengkap: "Budi Santoso",
        nomor_telepon: "-",
        jenis_kelamin: null,
      },
    ];

    const { rerender } = render(
      <PendaftarWhatsAppModal
        open={true}
        onOpenChange={vi.fn()}
        recipients={mixedRecipients}
        rekeningPpdb={sampleRekening}
        biayaSummary={{ totalPutra: 0, totalPutri: 0 }}
      />
    );

    fireEvent.click(
      screen.getByRole("button", { name: /verifikasi & pembayaran/i })
    );

    // Zero totalPutra should not show "Otomatis: Rp 0" placeholder
    const overrideInput = screen.getByRole("textbox", { name: /nominal biaya/i });
    expect(overrideInput).not.toHaveAttribute("placeholder", "Otomatis: Rp 0");

    // Digitless phone disables Send WA button
    const sendButtons = screen.getAllByRole("button", { name: /kirim wa/i });
    expect(sendButtons[0]).not.toBeDisabled();
    expect(sendButtons[1]).toBeDisabled();

    // Invalid non-numeric override shows inline warning
    fireEvent.change(overrideInput, { target: { value: "gratis" } });
    expect(screen.getByText(/masukkan angka nominal yang valid/i)).toBeInTheDocument();

    // Send WA updates sent counter & badge
    fireEvent.click(sendButtons[0]);
    expect(screen.getByText("Terkirim")).toBeInTheDocument();

    // Copy button invokes clipboard API
    fireEvent.click(screen.getByRole("button", { name: /salin teks pesan/i }));
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Tersalin!")).toBeInTheDocument();

    // Switching recipients resets override and sent status
    rerender(
      <PendaftarWhatsAppModal
        open={true}
        onOpenChange={vi.fn()}
        recipients={[recipients[1]]}
        rekeningPpdb={sampleRekening}
        biayaSummary={sampleBiaya}
      />
    );
    expect(
      screen.getByRole("textbox", { name: /nominal biaya/i })
    ).toHaveValue("");
    expect(screen.queryByText("Terkirim")).not.toBeInTheDocument();
  });
});
