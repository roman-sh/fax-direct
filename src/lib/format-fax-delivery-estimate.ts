/** Estimated send time for the next page, indexed by confirmed pages sent. */
export function estimateFaxPageSeconds(pagesSent: number): number {
  return pagesSent === 0 ? 90 : 30
}

/** Estimates submission-to-delivery time for a fax with at least one page. */
export function formatFaxDeliveryEstimate(pageCount: number): string {
  // The displayed duration is based on typical deliveries. The progress bar
  // uses a slower first-page estimate to leave room for dialing retries.
  const minutes = Math.ceil(1 + (pageCount - 1) / 2)
  return minutes === 1 ? "כדקה" : `כ־${minutes} דקות`
}
