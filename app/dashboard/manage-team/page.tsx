import { redirect } from "next/navigation"

export default function LegacyManageTeamPage() {
  redirect("/dashboard/management?tab=users")
}
