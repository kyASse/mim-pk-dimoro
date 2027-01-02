import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { RekeningPpdbEditor } from "../components/RekeningPpdbEditor";
import { DEFAULT_REKENING_PPDB, type RekeningPpdbContent } from "@/lib/utils/rekening-ppdb";

describe("RekeningPpdbEditor", () => {
  it("renders empty state and triggers onChange when adding an account", () => {
    const onChange = vi.fn();
    render(<RekeningPpdbEditor value={DEFAULT_REKENING_PPDB} onChange={onChange} />);

    const addButton = screen.getByRole("button", { name: /tambah rekening/i });
    fireEvent.click(addButton);

    expect(onChange).toHaveBeenCalledTimes(1);
    const updated = onChange.mock.calls[0][0] as RekeningPpdbContent;
    expect(updated.accounts).toHaveLength(1);
    expect(updated.accounts[0].is_active).toBe(true);
  });

  it("edits fields, toggles active status, deletes account, and uses mobile-safe inputs", () => {
    const initial: RekeningPpdbContent = {
      accounts: [
        {
          id: "rek-1",
          nama_bank: "BSI",
          nomor_rekening: "7123456789",
          atas_nama: "MIM PK Dimoro",
          keterangan: "Daftar Ulang",
          is_active: true,
        },
      ],
      catatan_pembayaran: "Catatan awal",
      wa_konfirmasi: "08123456789",
    };
    const onChange = vi.fn();
    render(<RekeningPpdbEditor value={initial} onChange={onChange} />);

    const bankInput = screen.getByDisplayValue("BSI");
    expect(bankInput.className).toContain("h-10");
    fireEvent.change(bankInput, { target: { value: "BRI" } });
    expect((onChange.mock.calls[0][0] as RekeningPpdbContent).accounts[0].nama_bank).toBe("BRI");

    const toggle = screen.getByRole("switch", { name: /status aktif rekening/i });
    fireEvent.click(toggle);
    expect((onChange.mock.calls[1][0] as RekeningPpdbContent).accounts[0].is_active).toBe(false);

    const waInput = screen.getByDisplayValue("08123456789");
    expect(waInput.className).toContain("h-10");
    fireEvent.change(waInput, { target: { value: "08999999999" } });
    expect((onChange.mock.calls[2][0] as RekeningPpdbContent).wa_konfirmasi).toBe("08999999999");

    const catatanInput = screen.getByDisplayValue("Catatan awal");
    fireEvent.change(catatanInput, { target: { value: "Catatan baru" } });
    expect((onChange.mock.calls[3][0] as RekeningPpdbContent).catatan_pembayaran).toBe("Catatan baru");

    const deleteButton = screen.getByRole("button", { name: /hapus rekening/i });
    fireEvent.click(deleteButton);
    expect((onChange.mock.calls[4][0] as RekeningPpdbContent).accounts).toHaveLength(0);
  });
});
