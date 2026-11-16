/** Estimates submission-to-delivery time for a fax with at least one page. */
export function formatFaxDeliveryEstimate(pageCount: number): string {
  // Production deliveries suggest one minute for the first page and half a
  // minute for each additional page.
  const minutes = Math.ceil(1 + (pageCount - 1) / 2)
  return minutes === 1 ? "כדקה" : `כ־${minutes} דקות`
}
