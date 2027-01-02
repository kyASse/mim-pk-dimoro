import React from "react";
import "@testing-library/jest-dom";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("next-themes", () => ({
  ThemeProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("@/components/ui/sidebar", () => ({
  SidebarProvider: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div data-testid="sidebar-provider" className={className}>{children}</div>
  ),
  SidebarTrigger: () => <button type="button">Toggle</button>,
}));
vi.mock("@/components/app-sidebar", () => ({
  AppSidebar: () => <aside data-testid="app-sidebar">Sidebar</aside>,
}));
vi.mock("@/components/theme-switcher", () => ({
  ThemeSwitcher: () => <div data-testid="theme-switcher" />,
}));
vi.mock("@/components/admin/navigation/AdminMobileHeader", () => ({
  AdminMobileHeader: ({ className }: { className?: string }) => (
    <div data-testid="admin-mobile-header" className={className} />
  ),
}));
vi.mock("@/components/admin/navigation/AdminNavigationWrapper", () => ({
  AdminNavigationWrapper: ({ className }: { className?: string }) => (
    <div data-testid="admin-nav-wrapper" className={className} />
  ),
}));

import AdminLayout from "../layout";

describe("AdminLayout print isolation", () => {
  it("marks all admin chrome as print:hidden and resets layout containers for print", () => {
    const { container } = render(
      <AdminLayout>
        <div data-testid="page-content">Print Content</div>
      </AdminLayout>
    );

    expect(screen.getByTestId("sidebar-provider")).toHaveClass("print:block", "print:min-h-0");
    expect(screen.getByTestId("app-sidebar").parentElement).toHaveClass("contents", "print:hidden");
    expect(screen.getByTestId("admin-mobile-header")).toHaveClass("print:hidden");
    expect(screen.getByTestId("admin-nav-wrapper")).toHaveClass("print:hidden");

    const desktopHeader = container.querySelector("header");
    expect(desktopHeader).toHaveClass("print:hidden");

    const mainEl = container.querySelector("main");
    expect(mainEl).toHaveClass("print:p-0", "print:pb-0", "print:bg-white");
  });
});
