import { redirect } from "next/navigation"

export default function AlertsPage() {
  redirect("/dashboard/jobsites?tab=alerts")
}
