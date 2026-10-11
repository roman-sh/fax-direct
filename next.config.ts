import type { NextConfig } from "next"

const nextConfig: NextConfig = {/* config options here */}

export default nextConfig

// Enable calling `getCloudflareContext()` in `next dev`.
// Deployment builds do not need the local emulator, which warns about our
// same-Worker Workflow bindings because it cannot run those Workflow classes.
// See https://opennext.js.org/cloudflare/bindings#local-access-to-bindings.
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare"
if (process.env.NODE_ENV === "development") {
  initOpenNextCloudflareForDev()
}
