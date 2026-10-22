/**
 * Paste this whole file into Google Ads > Tools > Bulk actions > Scripts.
 * Authorize it, then set its frequency to Hourly. It runs on Google's servers,
 * not with the website. Script history contains the logs from each run.
 *
 * You control the CAMPAIGN pause button; the script controls only this AD GROUP.
 * Outside Shabbat/Yom Tov it enables the group, even if it was paused manually.
 * To keep advertising off yourself, pause the campaign: this script never
 * changes its status, bids, budgets, ads, or schedules.
 *
 * Checks Jerusalem now and one hour ahead. Weekday Chol Hamoed is allowed.
 * Hebcal uses sunset (not candle-lighting) through 8.5° nightfall. Hourly runs
 * give an approximate margin, not a guarantee, especially if Google runs late.
 * Calendar source: Hebcal.com, https://www.hebcal.com (CC BY 4.0).
 *
 * Emails go out on status changes and errors, not on every successful run.
 * Use Google's Run button for normal execution. There is no test mode here;
 * Google's own Preview button still simulates ad changes, but sends real emails.
 */
const AD_GROUP_ID = "200410680198"
const CAMPAIGN_ID = "24165645084"
const EMAIL = "shmigelsky@gmail.com"

function main() {
  let adGroup

  try {
    adGroup = AdsApp.adGroups()
      .withIds([AD_GROUP_ID])
      .withCondition(`campaign.id = ${CAMPAIGN_ID}`)
      .get()
      .next()

    // Google runs this hourly. Checking only "now" could leave ads running
    // until the next run after Shabbat/Yom Tov starts. The second check looks
    // one hour ahead so we can pause on the preceding run instead.
    const now = new Date()
    const later = new Date(now.getTime() + 3600000)
    const responses = UrlFetchApp.fetchAll([now, later].map((time) => ({
      url: hebcalUrl(time),
      muteHttpExceptions: true,
    })))
    const [forbiddenNow, forbiddenLater] = responses.map(readHebcalStatus)
    // true means work is prohibited (Shabbat or Yom Tov); false means allowed.
    //
    // Now    In one hour    Action
    // false  false          Enable: neither time is prohibited.
    // false  true           Pause: the prohibited period is approaching.
    // true   true           Pause: the prohibited period is ongoing.
    // true   false          Pause: it has NOT ended yet, even if it will soon.
    //
    // Thus the current-time check prevents an early restart, while the
    // lookahead check allows an early stop. Weekday Chol Hamoed returns false.
    const shouldPause = forbiddenNow || forbiddenLater

    console.log(`${Utilities.formatDate(now, "Asia/Jerusalem", "yyyy-MM-dd HH:mm:ss Z")}: ` +
      `forbidden now=${forbiddenNow}, in one hour=${forbiddenLater}; ` +
      `ad group currently ${adGroup.isPaused() ? "paused" : "enabled"}.`)

    // Only change status when necessary, so hourly runs do not repeat changes
    // or send another email when the group is already in the desired state.
    if (shouldPause && adGroup.isEnabled()) {
      adGroup.pause()
      console.log("Ad group paused.")
      notify("Ad group paused", "Shabbat/Yom Tov is current or approaching.")
    } else if (!shouldPause && adGroup.isPaused()) {
      // This enables only the ad group. A manually paused campaign stays off.
      adGroup.enable()
      console.log("Ad group enabled.")
      notify("Ad group enabled", "Both Hebcal checks allow advertising.")
    } else {
      console.log("No change needed.")
    }
  } catch (error) {
    // A failed API request must never enable advertising. Try to pause, then
    // report the error even if Google also rejects the pause itself.
    let message = String(error)
    try {
      if (adGroup && adGroup.isEnabled()) adGroup.pause()
      message += adGroup ? "\nAd group is paused." : "\nAd group could not be found."
    } catch (pauseError) {
      message += `\nCould not pause the ad group: ${String(pauseError)}`
    }
    console.error(message)
    notify("ERROR — check advertising", message)
    throw error
  }
}

function hebcalUrl(time) {
  // Explicit UTC avoids Google Ads Scripts' default JavaScript timezone.
  return "https://www.hebcal.com/zmanim?cfg=json&im=1&geonameid=281184&dt=" +
    encodeURIComponent(time.toISOString())
}

function readHebcalStatus(response) {
  if (response.getResponseCode() !== 200) {
    throw new Error(`Hebcal HTTP ${response.getResponseCode()}`)
  }
  const data = JSON.parse(response.getContentText())
  const status = data && data.status && data.status.isAssurBemlacha
  if (typeof status !== "boolean") throw new Error("Hebcal returned no valid status.")
  return status
}

function notify(subject, message) {
  try {
    MailApp.sendEmail(EMAIL, `[Fax Direct Shabbat] ${subject}`,
      `${Utilities.formatDate(new Date(), "Asia/Jerusalem", "yyyy-MM-dd HH:mm:ss Z")}\n` +
      `Ad group: ${AD_GROUP_ID}\n${message}\n\nCampaign status was not changed.\n` +
      "To keep advertising off manually, pause the campaign.")
  } catch (error) {
    // Email failure must not undo the pause. The error stays in Script history.
    console.error(`Email failed: ${String(error)}`)
  }
}
