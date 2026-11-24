# Manual receipts

## Final receipt 0027

`receipt-0027.pdf` is the final signed receipt generated at the owner's
explicit request for מנחם אדרי, ILS 25.00 via Bit, PayMe sale `111852326`.
Its displayed date is `19/11/2026`, labelled simply `תאריך`, as requested.
It contains no draft wording and is marked `מקור` and `מסמך ממוחשב`.
The actual PDF creation and signature times remain 20 November 2026.

`receipt-0027-record.json` records the payment reference, actual signing time,
and final PDF hash. Preserve this PDF unchanged and do not reuse number 0027.
Resend the same signed PDF if another copy is needed. No email has been sent.
Earlier numbered payments remain proposed allocations, not generated receipts.
The self-signed certificate and bookkeeping limitations below still apply.

`receipt-0027.html` is the rendering source. Send the signed PDF, since printing
the HTML does not produce its cryptographic signature. Keep the earlier draft
files for reference; they are superseded by the final signed PDF.

## Earlier drafts

Open `receipt-0027-draft.html` directly in a browser. Use its print button to
print or save an A4 PDF. The draft notice is deliberately included in print.
No server, installation, or production integration is required.

## Local signing demonstration

`receipt-0027-signed-draft-v3.pdf` is the current signed PDF demonstration.
It restores the original olive circular seal, with the website text removed.
The seal is the clickable appearance of the embedded PDF signature.
The older grey v2 seal used Heroicons (MIT; `seal-license.txt` is retained).
It does not claim certification or endorsement by a third party.
The HTML remains an unsigned layout preview; printing it does not reproduce
the cryptographic signature.

The signing identity was generated locally for רומן שמיגלסקי / Fax Direct,
using RSA-4096 and SHA-256, with a three-year certificate. It is self-signed,
not independently identity-verified or a qualified/approved certificate.
PDF readers may show an unknown/untrusted signer until the certificate is
independently checked and trusted. A valid cryptographic signature does not
establish compliance of the full bookkeeping process. No external trusted
timestamp service is used; the signature records the computer's signing time.

- Public certificate: `signing-certificate.pem` (no private key).
- Encrypted private identity: `.private/receipt-signing-identity.p12`.
- Generated password: `.private/signing-password.txt` (never printed in chat).

The private folder is restricted to the current user and excluded from Git.
The password is stored locally alongside the encrypted identity for this
manual setup, so protect and back up the entire folder privately. Do not send
either private file to customers, commit them, or replace the identity casually.
The PDF contains the public certificate only. Generated PDFs are also ignored.

Signing uses the free pyHanko library, not the JSignPdf desktop application;
both support certificate-based PDF signatures. With Google Chrome, Poppler's
`pdfsig`, and `uv` installed, sign another draft with:

```sh
uv run receipts/sign-receipt.py --input receipts/receipt-0027-draft.html --output receipts/receipt-0027-signed-draft-v4.pdf
```

`--create-identity` is only for the first run. Existing signed outputs and
signing identities are never overwritten. Preserve the actual signed PDF;
editing or printing it to a new PDF does not preserve its signature. This
demonstration does not issue historical receipts or change the draft mapping.

## Numbering

- At the owner's request, the 27 completed sales in the supplied export have
  proposed numbers `0001`–`0027`, ordered by payment timestamp, oldest first.
  Sale `111852326` is payment 27 and its draft uses `0027`.
- The mapping below allocates draft numbers only. No receipt has been issued
  by creating this mapping. Confirm the sequence and treatment of historic
  payments with the bookkeeper before official issuance, including whether
  receipts already exist elsewhere. Draft payment-order numbering does not
  establish that issuing older numbers later is a compliant issuance sequence.
- Continue sequentially: `0001`, `0002`, `0003`. Leading zeroes are formatting;
  `1` and `0001` must not be treated as different receipt numbers.
- Maintain one issuance register with the number, issue date, payment date,
  customer, amount, payment reference, document location, and status. A folder
  of editable drafts is not a substitute for bookkeeping records.
- Once issued, preserve the receipt. Do not overwrite it, reuse its number, or
  silently delete it. Keep cancellations and corrections documented with the
  appropriate bookkeeping procedure. A copy retains the original number.
- When introducing automation, continue from the next unused number, or agree
  a distinct series with the bookkeeper. Do not start a duplicate sequence.
- If this proposed sequence is adopted unchanged, the next allocation after
  this export is `0028`. Preserve the sale-to-number mapping and append new
  payments; do not regenerate the numbers from a filtered or newer export.

## Proposed payment-to-receipt mapping

Source: `/Users/shmigi/Downloads/transactions (1).xlsx`, `Sheet1`, rows 2–64.
The source contains 63 records: 27 completed sales, 19 failed sales,
16 completed authorizations, and one settlement transfer. Only completed
sales (`Type=מכירה`, `Status=הושלם`) receive proposed numbers. The 27 sale
references are unique; their gross amounts total **ILS 516.05**. Credit/net
amounts are not used as the customer payment amounts.

All entries below are **draft allocations, not issued receipts**. Dates and
times are shown as exported without assuming a timezone. Buyer names are
preserved from the export; `לקוח מזדמן` is a generic value, not a verified name.

| Proposed number | Payment date (export) | PayMe sale | Buyer name (export) | Gross amount (ILS) | Method | Source row |
| --- | --- | --- | --- | ---: | --- | ---: |
| 0001 | 2026-10-20 06:20:18 | 110247022 | Not provided | 5.55 | bit | 62 |
| 0002 | 2026-10-20 06:54:04 | 110247387 | Not provided | 5.50 | bit | 60 |
| 0003 | 2026-10-20 12:29:39 | 110267658 | Not provided | 25.00 | bit | 55 |
| 0004 | 2026-10-21 09:40:13 | 110262591 | Not provided | 25.00 | bit | 53 |
| 0005 | 2026-10-25 11:05:10 | 110511668 | Not provided | 25.00 | bit | 50 |
| 0006 | 2026-10-27 20:43:19 | 110638458 | Not provided | 25.00 | bit | 46 |
| 0007 | 2026-10-28 12:44:29 | 110673762 | לקוח מזדמן | 5.00 | bit | 44 |
| 0008 | 2026-11-03 00:10:20 | 110951868 | לקוח מזדמן | 5.00 | bit | 42 |
| 0009 | 2026-11-03 00:15:28 | 110952064 | Roman Shmigelsky | 5.00 | google-pay | 41 |
| 0010 | 2026-11-09 09:44:18 | 111266434 | לקוח מזדמן | 25.00 | bit | 39 |
| 0011 | 2026-11-09 11:16:42 | 111271177 | דניאל ביוך | 25.00 | bit | 37 |
| 0012 | 2026-11-09 11:43:01 | 111272499 | לקוח מזדמן | 25.00 | credit-card | 36 |
| 0013 | 2026-11-09 14:07:07 | 111280308 | אריאל דלאל | 25.00 | bit | 34 |
| 0014 | 2026-11-09 17:39:52 | 111290712 | נועה כהן | 25.00 | google-pay | 33 |
| 0015 | 2026-11-09 17:43:34 | 111290929 | נועה כהן | 25.00 | google-pay | 32 |
| 0016 | 2026-11-10 09:12:02 | 111330855 | Niv Gueta | 25.00 | google-pay | 30 |
| 0017 | 2026-11-11 12:03:11 | 111417603 | Roman Shmigelsky | 5.00 | google-pay | 28 |
| 0018 | 2026-11-12 09:52:20 | 111480846 | Anna Eirikh Rose | 25.00 | google-pay | 24 |
| 0019 | 2026-11-12 16:40:34 | 111505616 | Marina Astina | 25.00 | bit | 21 |
| 0020 | 2026-11-12 17:04:38 | 111507204 | Yoni Sabag | 25.00 | google-pay | 20 |
| 0021 | 2026-11-15 05:19:36 | 111602413 | לקוח מזדמן | 5.00 | bit | 15 |
| 0022 | 2026-11-15 16:33:41 | 111635909 | יובל וייס | 25.00 | google-pay | 13 |
| 0023 | 2026-11-15 23:08:39 | 111653268 | לקוח מזדמן | 25.00 | credit-card | 12 |
| 0024 | 2026-11-16 11:02:02 | 111675141 | אסף פנחסי | 25.00 | credit-card | 10 |
| 0025 | 2026-11-16 15:20:21 | 111688280 | לקוח מזדמן | 25.00 | bit | 8 |
| 0026 | 2026-11-17 07:08:24 | 111717113 | לקוח מזדמן | 5.00 | bit | 6 |
| 0027 | 2026-11-19 15:36:00 | 111852326 | מנחם אדרי | 25.00 | bit | 2 |

## Before issuing this draft

The customer is מנחם אדרי. The application records ₪25 paid for session
`76P9-WTHG-VVZZ`, PayMe sale code `111852326`. The supplied PayMe export
independently confirms his Hebrew name, a completed Bit sale for ILS 25.00,
and a transaction timestamp of 19 November 2026 at 15:36:00 as exported.
Its completed authorization and two failed Apple Pay attempts are not extra
payments. The draft preparation date is not a receipt issuance date.

Verify the payment evidence and payer details, resolve the missing address
where required, and confirm the numbering before issuance. Do not backdate the
issue date. HTML-to-PDF export does not provide the electronic signature or
recordkeeping needed for issuing an official electronic receipt. Complete
issuance through an appropriate bookkeeping process, or use a properly
numbered paper receipt book. This file is a draft layout, not a complete
receipt-issuing system.

Receipts are generally required for payments, not only when a customer asks.
Have the bookkeeper reconcile earlier payments and any applicable exceptions.

Keep customer documents local; do not commit or publish completed receipts.
Nothing in this folder sends email or changes production.

References:

- [Bookkeeping instructions, section 5: sequential receipt number and receipt details](https://he.wikisource.org/wiki/הוראות_מס_הכנסה_(ניהול_פנקסי_חשבונות)/מס_ערך_מוסף)
- [Tax Authority guidance on computerized documents and electronic signatures](https://www.gov.il/BlobFolder/policy/income-tax-professional-inst-24-2004/he/Policy_IncomeTaxInst_hoz24-2004.pdf)
