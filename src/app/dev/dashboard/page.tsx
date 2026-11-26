import { FaxDashboard } from "@/components/dashboard/fax-dashboard"
import { createSampleDashboard } from "./sample-data"
import "@/app/dashboard/dashboard.css"

// Refresh regenerates sample timestamps without reading application storage.
export const dynamic = "force-dynamic"

export default function DashboardPreviewPage() {
  return <FaxDashboard data={createSampleDashboard()} />
}
