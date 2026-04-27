import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test"

import { getSeedAccount, loginAs } from "../support/auth"

async function openRolePage(
  browser: Browser,
  role: Parameters<typeof loginAs>[1]
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext()
  const page = await context.newPage()
  await loginAs(page, role)
  return { context, page }
}

test.describe("cross-role happy path", () => {
  test("contractor creates a pending site, super admin activates it, and inspector sees it in Inspect", async ({
    browser,
  }) => {
    test.slow()

    const createdContexts: BrowserContext[] = []
    const siteName = `E2E Happy Path ${Date.now()}`
    const siteLocation = "123 Playwright Field Office"
    const projectManager = "Pat Project Manager"

    try {
      const superAdminSession = await openRolePage(browser, "super_admin")
      createdContexts.push(superAdminSession.context)
      const apiOrigin = new URL(superAdminSession.page.url()).origin
      const api = superAdminSession.context.request
      const usersResponse = await api.get(`${apiOrigin}/api/users`)
      expect(usersResponse.ok()).toBeTruthy()

      const usersPayload = (await usersResponse.json()) as {
        data: Array<{
          id?: string
          uuid?: string
          email: string
          companyId?: string
          company_id?: string
          assignedSiteIds?: string[]
          sites_assigned?: string[]
        }>
      }
      const users = usersPayload.data.map((entry) => ({
        id: entry.id ?? entry.uuid ?? "",
        email: entry.email,
        companyId: entry.companyId ?? entry.company_id ?? undefined,
        assignedSiteIds: entry.assignedSiteIds ?? entry.sites_assigned ?? [],
      }))
      const inspectorAccount = getSeedAccount("inspector")
      const contractorAccount = getSeedAccount("general_contractor")
      const inspectorUser = users.find((entry) => entry.email === inspectorAccount.email)
      const contractorUser = users.find((entry) => entry.email === contractorAccount.email)

      expect(inspectorUser).toBeTruthy()
      expect(contractorUser).toBeTruthy()
      expect(inspectorUser?.companyId).toBeTruthy()

      // Local seeded users can drift. Align the seeded contractor to the seeded inspector's
      // company before the browser happy path so the contractor can create a site that can later
      // be activated with same-company personnel and camera inventory.
      if (contractorUser && inspectorUser?.companyId && contractorUser.companyId !== inspectorUser.companyId) {
        const alignResponse = await api.put(`${apiOrigin}/api/users/${contractorUser.id}`, {
          data: {
            company_id: inspectorUser.companyId,
          },
        })
        expect(alignResponse.ok()).toBeTruthy()
      }

      const contractorSession = await openRolePage(browser, "general_contractor")
      createdContexts.push(contractorSession.context)

      await contractorSession.page.goto("/dashboard/new-project")
      await contractorSession.page.locator("input#siteName").fill(siteName)
      await contractorSession.page.getByRole("button", { name: "Create Project" }).click()

      await expect(contractorSession.page).toHaveURL(
        /\/dashboard\/jobsites\/[^/?]+(?:\?created=1)?$/,
        { timeout: 20_000 }
      )
      const createdSiteId =
        /\/dashboard\/jobsites\/([^/?]+)(?:\?created=1)?$/.exec(contractorSession.page.url())?.[1] ??
        null
      expect(createdSiteId).toBeTruthy()
      await expect(contractorSession.page.getByText(siteName, { exact: true })).toBeVisible({
        timeout: 20_000,
      })

      const camerasResponse = await api.get(`${apiOrigin}/api/cameras`)
      expect(camerasResponse.ok()).toBeTruthy()
      const camerasPayload = (await camerasResponse.json()) as {
        data: Array<{
          id: string
          site_id?: string
        }>
      }
      const cameraToAttach = camerasPayload.data[0]
      expect(cameraToAttach).toBeTruthy()

      const assignInspectorResponse = await api.put(`${apiOrigin}/api/users/${inspectorUser?.id}`, {
        data: {
          sites_assigned: Array.from(
            new Set([...(inspectorUser?.assignedSiteIds ?? []), createdSiteId]),
          ),
        },
      })
      expect(assignInspectorResponse.ok()).toBeTruthy()

      const attachCameraResponse = await api.put(`${apiOrigin}/api/cameras/${cameraToAttach?.id}`, {
        data: {
          site_id: createdSiteId,
        },
      })
      expect(attachCameraResponse.ok()).toBeTruthy()

      await superAdminSession.page.goto("/dashboard/pending")
      await expect(
        superAdminSession.page.locator("button").filter({ hasText: siteName }).first()
      ).toBeVisible({ timeout: 20_000 })
      await superAdminSession.page
        .locator("button")
        .filter({ hasText: siteName })
        .first()
        .click()

      await superAdminSession.page.locator("input#pending-location").fill(siteLocation)
      await superAdminSession.page
        .locator("input#pending-project-manager")
        .fill(projectManager)

      await superAdminSession.page
        .getByRole("button", { name: "Approve and Activate Jobsite" })
        .click()

      await expect(
        superAdminSession.page.getByText("Jobsite finalized and activated.", { exact: true })
      ).toBeVisible({ timeout: 20_000 })

      const inspectorSession = await openRolePage(browser, "inspector")
      createdContexts.push(inspectorSession.context)

      await inspectorSession.page.goto("/dashboard/inspect")
      await expect(inspectorSession.page.getByRole("heading", { name: "Inspect" })).toBeVisible()

      const pendingSiteCard = inspectorSession.page
        .locator("div.rounded-lg.border.border-border.p-4")
        .filter({ has: inspectorSession.page.getByText(siteName, { exact: true }) })
        .first()

      await expect(pendingSiteCard).toBeVisible({ timeout: 20_000 })
      await expect(pendingSiteCard.getByText(siteName, { exact: true })).toBeVisible()
      await expect(pendingSiteCard.getByText("Inspection pending", { exact: true })).toBeVisible()
    } finally {
      await Promise.allSettled(createdContexts.map((context) => context.close()))
    }
  })
})
