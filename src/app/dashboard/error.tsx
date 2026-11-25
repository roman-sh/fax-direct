"use client"

import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"

export default function DashboardError({ reset }: { reset: () => void }) {
  const router = useRouter()
  return (
    <main
      dir="ltr"
      className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-white p-8 text-center text-neutral-800"
    >
      <h1 className="text-xl font-semibold">Could not load the dashboard</h1>
      <p className="max-w-md text-sm text-neutral-500">
        The records could not be loaded. Please try again.
      </p>
      <Button
        onClick={() => {
          router.refresh()
          reset()
        }}
      >
        Try again
      </Button>
    </main>
  )
}
