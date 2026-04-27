import { expect, test } from "@playwright/test"

import { loginAs } from "../support/auth"

test.describe("management user creation", () => {
  test("super admin can create an admin account from the Management users tab", async ({
    page,
  }) => {
    test.slow()

    const createdEmail = `playwright-admin-${Date.now()}@example.com`
    const createdPassword = "Password123!"
    const createdName = "Playwright Admin"
    const apiOrigin = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000"

    await loginAs(page, "super_admin")
    await page.goto("/dashboard/management?tab=users")

    await expect(page.getByText("User Directory", { exact: true })).toBeVisible({
      timeout: 20_000,
    })

    await page.getByLabel("Create account full name").fill(createdName)
    await page.getByLabel("Create account email").fill(createdEmail)
    await page.getByLabel("Create account temporary password").fill(createdPassword)

    await page.locator('button[aria-label="Create account role"]').click()
    await page.getByRole("option", { name: "Admin", exact: true }).click()

    await page.locator('button[aria-label="Create account company"]').click()
    await page.getByRole("option").first().click()

    await page.getByLabel("Submit create account").click()

    await expect(
      page.getByText(
        "Admin account created. Use the invite helper to send onboarding instructions.",
        {
          exact: true,
        },
      ),
    ).toBeVisible({ timeout: 20_000 })

    const api = page.context().request
    const usersResponse = await api.get(`${apiOrigin}/api/users`)
    expect(usersResponse.ok()).toBeTruthy()

    const usersPayload = (await usersResponse.json()) as {
      data: Array<{
        id?: string
        uuid?: string
        email: string
        role?: string
        privilege?: string
      }>
    }

    const createdUser = usersPayload.data.find((entry) => entry.email === createdEmail)
    expect(createdUser).toBeTruthy()
    expect(createdUser?.role ?? createdUser?.privilege).toBe("admin")

    const createdUserId = createdUser?.id ?? createdUser?.uuid
    expect(createdUserId).toBeTruthy()

    const deleteResponse = await api.delete(`${apiOrigin}/api/users/${createdUserId}`)
    expect(deleteResponse.ok()).toBeTruthy()
  })
})
