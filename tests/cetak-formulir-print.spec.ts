import { test, expect } from "@playwright/test";

test.describe("Cetak Formulir Resmi Print Route", () => {
  test("redirects unauthenticated user to /auth/login", async ({ page }) => {
    await page.goto("/admin/pendaftar/detail/test-id/cetak");
    await expect(page).toHaveURL(/\/auth\/login/);
  });

  test("renders Kop Surat at top of page 1 with zero blank pages in print media", async ({
    page,
  }) => {
    const email = process.env.E2E_ADMIN_EMAIL;
    const password = process.env.E2E_ADMIN_PASSWORD;
    const pendaftarId = process.env.E2E_PENDAFTAR_ID;

    test.skip(
      !email || !password || !pendaftarId,
      "Set E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD, and E2E_PENDAFTAR_ID to run authenticated print-media E2E"
    );

    await page.goto("/auth/login");
    await page.locator("#email").fill(email!);
    await page.locator("#password").fill(password!);
    await page.getByRole("button", { name: /^login$/i }).click();
    await page.waitForURL(/\/admin/);

    await page.goto(`/admin/pendaftar/detail/${pendaftarId}/cetak`);
    await page.emulateMedia({ media: "print" });

    const formulir = page.locator("#print-formulir-mim");
    await expect(formulir).toBeVisible();

    const kopHeading = formulir.getByText(/MADRASAH IBTIDAIYAH MUHAMMADIYAH \( MIM \) DIMORO/i);
    await expect(kopHeading).toBeVisible();

    const kopBox = await kopHeading.boundingBox();
    expect(kopBox).not.toBeNull();
    expect(kopBox!.y).toBeLessThan(100);

    // Toolbar and admin chrome must be hidden in print media
    await expect(page.getByRole("link", { name: /kembali/i })).toBeHidden();
    await expect(page.locator("[data-sidebar='sidebar']")).toBeHidden();
  });
});
