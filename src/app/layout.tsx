import type { Metadata, Viewport } from "next"
import { Geist_Mono, Noto_Sans_Hebrew } from "next/font/google"
import Script from "next/script"
import type { CSSProperties } from "react"
import "./globals.css"

const CLARITY_PROJECT_ID = "yiv1jo1r8b"
const GOOGLE_ADS_TAG_ID = "AW-18341849674"

const notoHebrew = Noto_Sans_Hebrew({
  variable: "--font-noto-hebrew",
  subsets: ["hebrew"],
  display: "swap",
})

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
})

// For mixed filenames, use the loaded Hebrew face before Next's system fallback.
const documentNameFont = `${geistMono.style.fontFamily.split(",")[0]}, var(--font-noto-hebrew), monospace`

export const metadata: Metadata = {
  title: "שליחת פקס אונליין ללא הרשמה | פקס דיירקט",
  description:
    "פקס דיירקט — שליחת פקס אונליין בישראל מהמחשב או מהנייד, ללא הרשמה ומנוי. יומן שידור המתעדכן בזמן אמת ותשלום חד־פעמי רק לאחר אישור מסירה.",
  applicationName: "פקס דיירקט",
  openGraph: {
    title: "שליחת פקס אונליין ללא הרשמה | פקס דיירקט",
    description:
      "שליחת פקס חד־פעמית מהדפדפן: קובץ PDF, מספר נמען ומעקב אחרי המסירה.",
    locale: "he_IL",
    type: "website",
  },
}

export const viewport: Viewport = {
  themeColor: "#ffffff",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="he"
      dir="rtl"
      className={`${notoHebrew.variable} ${geistMono.variable}`}
      style={{ "--font-document-name": documentNameFont } as CSSProperties}
    >
      <head>
        <link rel="icon" href="/symbol.png" type="image/png" sizes="96x96" />
        <link rel="icon" href="/symbol.svg" type="image/svg+xml" sizes="any" />
        {process.env.NODE_ENV === "production" ? (
          <>
            {/* Track public production pages only. Owner dashboard visits stay
                out of advertising and session recordings. */}
            <Script id="google-ads" strategy="afterInteractive">
              {`(function(){
                if (window.location.hostname !== "fax.direct") return;
                if (window.location.pathname.split("/")[1] === "dashboard") return;
                if (document.getElementById("google-ads-library")) return;
                window.dataLayer = window.dataLayer || [];
                window.gtag = window.gtag || function(){window.dataLayer.push(arguments);};
                window.gtag('js', new Date());
                window.gtag('config', '${GOOGLE_ADS_TAG_ID}');
                var script = document.createElement('script');
                script.id = "google-ads-library";
                script.async = true;
                script.src = "https://www.googletagmanager.com/gtag/js?id=${GOOGLE_ADS_TAG_ID}";
                document.head.appendChild(script);
              })();`}
            </Script>
            <Script id="microsoft-clarity" strategy="afterInteractive">
              {`(function(c,l,a,r,i,t,y){
                if (c.location.hostname !== "fax.direct") return;
                if (c.location.pathname.split("/")[1] === "dashboard") return;
                c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
                t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
                y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
              })(window,document,"clarity","script","${CLARITY_PROJECT_ID}");`}
            </Script>
          </>
        ) : null}
      </head>
      <body className="antialiased">{children}</body>
    </html>
  )
}
