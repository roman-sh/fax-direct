import type { MetadataRoute } from "next"

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: "https://fax.direct/" },
    { url: "https://fax.direct/privacy" },
    { url: "https://fax.direct/terms" },
  ]
}
