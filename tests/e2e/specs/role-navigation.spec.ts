import { expect, test } from "@playwright/test"

import { expectSidebarVisibility, loginAs } from "../support/auth"

test.describe("role-based dashboard workflows", () => {
  test("super admin can reach management and sees the full operational navigation", async ({
    page,
  }) => {
    await loginAs(page, "super_admin")

    await expectSidebarVisibility(page, {
      visible: ["Jobsites", "Management", "Pending", "Inspect", "New Project"],
      hidden: [],
    })

    await page.goto("/dashboard/management?tab=users")

    await expect(page.getByRole("heading", { name: "Management" })).toBeVisible()
    await expect(page.getByText("User Directory", { exact: true })).toBeVisible({
      timeout: 20_000,
    })
    await expect(page.getByPlaceholder("Full name")).toBeVisible()
  })

  test("super admin keeps an authenticated session after reload on a protected route", async ({
    page,
  }) => {
    await loginAs(page, "super_admin")

    await expectSidebarVisibility(page, {
      visible: ["Jobsites", "Management", "Pending", "Inspect", "New Project"],
      hidden: [],
    })

    await page.goto("/dashboard/management?tab=users")
    await expect(page.getByRole("heading", { name: "Management" })).toBeVisible()

    await page.reload()

    await expect(page).toHaveURL(/\/dashboard\/management(?:\?.*)?$/)
    await expect(page.getByRole("heading", { name: "Management" })).toBeVisible()
    await expect(page.getByText("User Directory", { exact: true })).toBeVisible({
      timeout: 20_000,
    })
  })

  test("super admin can log in even when a recent logout marker exists", async ({ page }) => {
    await page.goto("/login")
    await page.evaluate(() => {
      window.localStorage.setItem("jt-swppp.client-logout-requested-at", String(Date.now()))
    })

    await loginAs(page, "super_admin")

    await expect(page).toHaveURL(/\/dashboard(?:\/.*)?$/, { timeout: 20_000 })
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible({
      timeout: 20_000,
    })
  })

  test("inspector sees inspection workflows and is blocked from management", async ({
    page,
  }) => {
    await loginAs(page, "inspector")

    await expectSidebarVisibility(page, {
      visible: ["Jobsites", "Inspect"],
      hidden: ["Management", "Pending", "New Project"],
    })

    await page.goto("/dashboard/inspect")
    await expect(page.getByRole("heading", { name: "Inspect" })).toBeVisible()
    await expect(page.getByText("Initiate Inspection Report", { exact: true })).toBeVisible()

    await page.goto("/dashboard/management")
    await expect(page).toHaveURL(/\/dashboard$/)
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible()
  })

  test("general contractor sees project intake and is blocked from pending approvals", async ({
    page,
  }) => {
    await loginAs(page, "general_contractor")

    await expectSidebarVisibility(page, {
      visible: ["Jobsites", "New Project"],
      hidden: ["Management", "Pending", "Inspect"],
    })

    await page.goto("/dashboard/new-project")
    await expect(
      page.getByText("Create a pending jobsite project with the minimum contractor intake fields.")
    ).toBeVisible()
    await expect(page.getByRole("button", { name: "Create Project" })).toBeVisible()

    await page.goto("/dashboard/pending")
    await expect(page).toHaveURL(/\/dashboard$/)
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible()
  })
})
