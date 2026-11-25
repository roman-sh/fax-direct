import type { Metadata } from "next"

import { FaxDashboard } from "@/components/dashboard/fax-dashboard"
import { loadDashboard } from "@/server/dashboard/dashboard.service"
import "./dashboard.css"

export const metadata: Metadata = {
  title: "Fax Direct — dashboard",
  robots: { index: false, follow: false },
}

// Private records must be read for each request, never prerendered or shared
// through Next.js's page cache. Cloudflare Access protects this route.
export const dynamic = "force-dynamic"

export default async function DashboardPage() {
  try {
    return <FaxDashboard data={await loadDashboard()} />
  } catch (error) {
    console.error("dashboard_load_failed", error)
    throw error
  }
}
