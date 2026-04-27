import { redirect } from "next/navigation"

export default function LegacyTeamPage() {
  redirect("/dashboard/management?tab=users")
}
