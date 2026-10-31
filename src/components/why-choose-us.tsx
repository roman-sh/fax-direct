const benefits = [
  {
    id: "infrastructure",
    title: "תשתית פקס ותיקה",
    description: (
      <>
        מאחורי פקס דיירקט פועלת תשתית <bdi dir="ltr">InterFAX</bdi>,
        ספקית פקס בענן הפועלת מאז 1996. ניסיון של שלושה עשורים בשליחת
        מסמכים עבור עסקים וארגונים ברחבי העולם.
      </>
    ),
  },
  {
    id: "resolution",
    title: <>רזולוציית <bdi dir="ltr">Fine</bdi></>,
    description: (
      <>
        שולחים ברזולוציית <bdi dir="ltr">Fine</bdi> של{" "}
        <bdi dir="ltr" className="whitespace-nowrap">204×196 DPI</bdi>, לעומת{" "}
        <bdi dir="ltr" className="whitespace-nowrap">204×98 DPI</bdi> ב־
        <bdi dir="ltr">Standard</bdi>. פי שניים שורות סריקה לאורך העמוד,
        לייצוג מפורט יותר של אותיות קטנות וקווים דקים.
      </>
    ),
  },
  {
    id: "live-log",
    title: "יומן שידור המתעדכן בזמן אמת",
    description: (
      <>
        רואים את התקדמות הפקס ישירות באתר: מצב השליחה, מספר העמודים
        שנשלחו ותוצאת המסירה. העדכונים מוצגים ביומן שידור שמתעדכן
        אוטומטית, בלי לרענן את העמוד.
      </>
    ),
  },
  {
    id: "cloud",
    title: "תשתית ענן אמינה",
    description: (
      <>
        פקס דיירקט מבוסס על תשתית הענן העולמית של{" "}
        <bdi dir="ltr">Cloudflare</bdi>, לשירות מהיר ויציב. השליחה נמשכת
        גם אם החיבור מתנתק — וכשחוזרים לאתר באותו דפדפן, מצב השליחה
        העדכני מופיע אוטומטית.
      </>
    ),
  },
]

export function WhyChooseUs() {
  return (
    <section
      id="why-us"
      aria-labelledby="why-us-title"
      className="scroll-mt-8 bg-[#e4e2de] px-4 pt-10 pb-8 sm:px-6 sm:pt-12 sm:pb-10"
    >
      <div className="mx-auto grid w-full max-w-6xl gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-12 lg:gap-16">
        <h2
          id="why-us-title"
          className="text-2xl leading-tight font-semibold text-balance sm:text-3xl"
        >
          למה פקס דיירקט?
        </h2>
        <div className="grid gap-6 sm:grid-cols-2 sm:gap-x-8 sm:gap-y-7">
          {benefits.map(({ id, title, description }) => (
            <div key={id}>
              <h3 className="text-base leading-6 font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
