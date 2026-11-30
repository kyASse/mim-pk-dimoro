import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
  redirect: vi.fn(),
}));

import DetailPendaftarClient from "../DetailPendaftarClient";
import type { BiayaSummary, RekeningPpdbContent } from "@/lib/utils/rekening-ppdb";

const mockPendaftar = {
  id: "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  nama_lengkap: "Muhammad Al-Fatih",
  nama_ayah_kandung: "Sultan Murad",
  jenis_kelamin: "L",
  nomor_telepon: "081234567890",
  status_pendaftaran: "Menunggu Persetujuan",
  created_at: "2026-08-01T10:00:00Z",
};

const mockRekening: RekeningPpdbContent = {
  accounts: [
    {
      id: "rek-1",
      nama_bank: "BSI",
      nomor_rekening: "7123456789",
      atas_nama: "MIM PK Dimoro",
      is_active: true,
    },
  ],
  catatan_pembayaran: "Mohon cantumkan nama pendaftar.",
  wa_konfirmasi: "081234500000",
};

const mockBiaya: BiayaSummary = {
  totalPutra: 1200000,
  totalPutri: 1350000,
};

describe("DetailPendaftarClient WhatsApp Integration", () => {
  it("passes rekeningPpdb and biayaSummary into PendaftarWhatsAppModal", () => {
    render(
      <DetailPendaftarClient
        pendaftar={mockPendaftar}
        regId="MIM-2026-A1B2"
        rekeningPpdb={mockRekening}
        biayaSummary={mockBiaya}
      />
    );

    const waButtons = screen.getAllByRole("button", {
      name: /kirim pesan whatsapp/i,
    });
    fireEvent.click(waButtons[0]);

    fireEvent.click(
      screen.getByRole("button", { name: /verifikasi & pembayaran/i })
    );

    const preview = screen.getByTestId("wa-message-preview");
    expect(preview).toHaveTextContent("BSI");
    expect(preview).toHaveTextContent("7123456789");
    expect(preview).toHaveTextContent("Rp 1.200.000");
    expect(preview).toHaveTextContent("081234500000");
  });
});
