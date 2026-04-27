import { redirect } from "next/navigation"

export default function LegacySecurityLogsPage() {
  redirect("/dashboard/management?tab=cameras")
}
