import { redirect } from "next/navigation"

export default function LegacyCamerasPage() {
  redirect("/dashboard/management?tab=cameras")
}
