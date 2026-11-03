/** Presentation data only. This timeline never drives a real fax or payment. */
export const FAX_DEMO_BEATS = [
  { scene: "upload", duration: 1800, caption: "בוחרים מסמך לשליחה" },
  { scene: "uploading", duration: 1800, caption: "המסמך עולה ומוכן לשליחה" },
  { scene: "recipient", duration: 2400, caption: "מזינים את מספר הפקס של הנמען" },
  { scene: "confirmation", duration: 2200, caption: "בודקים את הפרטים ומאשרים תשלום לאחר המסירה" },
  { scene: "checked", duration: 1400, caption: "מאשרים ושולחים" },
  { scene: "send", duration: 700, caption: "מאשרים ושולחים" },
  { scene: "queued", duration: 1600, caption: "עוקבים אחר השליחה בזמן אמת" },
  { scene: "sending", duration: 1800, caption: "כל עדכון מופיע ביומן השידור" },
  { scene: "page-sent", duration: 1800, caption: "כל עדכון מופיע ביומן השידור" },
  { scene: "delivered", duration: 2600, caption: "הפקס נמסר — אפשר לקבל אישור מסירה" },
  { scene: "checkout", duration: 2400, caption: "רק לאחר המסירה עוברים לתשלום" },
  { scene: "wallet", duration: 1800, caption: "בוחרים אמצעי תשלום ומשלמים" },
  { scene: "paid", duration: 2800, caption: "הפקס נמסר והתשלום הושלם" },
] as const

export type FaxDemoScene = typeof FAX_DEMO_BEATS[number]["scene"]
export const FAX_DEMO_DURATION = FAX_DEMO_BEATS.reduce((sum, beat) => sum + beat.duration, 0)

export function getFaxDemoFrame(elapsed: number) {
  let time = ((elapsed % FAX_DEMO_DURATION) + FAX_DEMO_DURATION) % FAX_DEMO_DURATION
  for (const [index, beat] of FAX_DEMO_BEATS.entries()) {
    if (time < beat.duration) return { ...beat, index, progress: time / beat.duration }
    time -= beat.duration
  }
  return { ...FAX_DEMO_BEATS[0], index: 0, progress: 0 }
}

export const FAX_DEMO_CHAPTERS = [
  { label: "מסמך", beat: 0 },
  { label: "מספר פקס", beat: 2 },
  { label: "אישור", beat: 3 },
  { label: "שליחה", beat: 6 },
  { label: "תשלום", beat: 10 },
] as const

export function getFaxDemoBeatStart(index: number) {
  return FAX_DEMO_BEATS.slice(0, index).reduce((sum, beat) => sum + beat.duration, 0)
}
