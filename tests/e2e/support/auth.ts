import { expect, type Page } from "@playwright/test"

export type SeedRole =
  | "super_admin"
  | "admin"
  | "inspector"
  | "general_contractor"

interface SeedAccount {
  email: string
  password: string
}

const DEFAULT_SEEDED_ACCOUNTS: Record<SeedRole, SeedAccount> = {
  super_admin: {
    email: "superadmin@jtswppp.com",
    password: "Password123!",
  },
  admin: {
    email: "admin@jtswppp.com",
    password: "Password123!",
  },
  inspector: {
    email: "inspector@jtswppp.com",
    password: "Password123!",
  },
  general_contractor: {
    email: "gc@jtswppp.com",
    password: "Password123!",
  },
}

export function getSeedAccount(role: SeedRole): SeedAccount {
  const defaultAccount = DEFAULT_SEEDED_ACCOUNTS[role]
  const envPrefix = role.toUpperCase()

  return {
    email: process.env[`${envPrefix}_EMAIL`] ?? defaultAccount.email,
    password: process.env[`${envPrefix}_PASSWORD`] ?? defaultAccount.password,
  }
}

export async function loginAs(page: Page, role: SeedRole): Promise<void> {
  const account = getSeedAccount(role)
  const emailInput = page.locator("input#email")
  const passwordInput = page.locator("input#password")

  await page.goto("/login")
  await expect(emailInput).toBeVisible()
  await emailInput.fill(account.email)
  await passwordInput.fill(account.password)
  await page.getByRole("button", { name: "Sign in" }).click()

  await expect(page).toHaveURL(/\/dashboard(?:\/.*)?$/, { timeout: 20_000 })
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible({
    timeout: 20_000,
  })
}

export async function expectSidebarVisibility(
  page: Page,
  expectations: {
    visible: string[]
    hidden: string[]
  }
): Promise<void> {
  const sidebar = page.locator("aside")

  for (const label of expectations.visible) {
    await expect(sidebar.getByRole("link", { name: label, exact: true })).toBeVisible()
  }

  for (const label of expectations.hidden) {
    await expect(sidebar.getByRole("link", { name: label, exact: true })).toHaveCount(0)
  }
}
