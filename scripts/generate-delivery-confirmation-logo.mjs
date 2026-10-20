import { readFile, writeFile } from "node:fs/promises"

// Run by predev/prebuild, not inside the Worker. Both Next.js and Wrangler
// import the generated TypeScript string without needing an image loader.
const logo = await readFile(new URL("../public/fax-direct-logo.png", import.meta.url))
const dataUrl = `data:image/png;base64,${logo.toString("base64")}`

await writeFile(
  new URL("../src/server/fax/delivery-confirmation-logo.generated.ts", import.meta.url),
  `// Generated from public/fax-direct-logo.png. Do not edit.\nexport const deliveryConfirmationLogo = ${JSON.stringify(dataUrl)}\n`
)
