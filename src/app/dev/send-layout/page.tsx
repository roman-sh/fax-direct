import marketConfig from "../../../../config/market.il.json"

import { SendLayoutShell } from "@/components/fax-flow/send-layout-shell"

import { SendLayoutForm } from "./send-layout-form"

export default function SendLayoutPreview() {
  return (
    <SendLayoutShell price={{ amount: marketConfig.price.amount, currency: "ILS" }} {...marketConfig.fax}>
      <span hidden data-fax-form-shown="" />
      <SendLayoutForm />
    </SendLayoutShell>
  )
}
