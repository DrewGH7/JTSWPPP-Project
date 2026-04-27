import { redirect } from "next/navigation"

export default function LegacyCompliancePage() {
  redirect("/dashboard/reports?tab=compliance-docs")
}
