import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import { NextIntlClientProvider } from "next-intl";
import { notFound } from "next/navigation";
import "../globals.css";
import AppChrome from "@/components/AppChrome";
import { buildLocalizedPathname, routing, type AppLocale } from "@/i18n/routing";
import { SITE_BRAND } from "@/lib/site-brand";

// Next segment config must stay statically analyzable; do not replace this literal with an imported constant.
export const revalidate = 900;

type LocaleLayoutProps = Readonly<{
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}>;

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: Pick<LocaleLayoutProps, "params">): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale = hasLocale(routing.locales, rawLocale) ? rawLocale : routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: "metadata.root" });
  const manifestPath = buildLocalizedPathname("/manifest.webmanifest", locale as AppLocale);

  return {
    title: {
      default: SITE_BRAND,
      template: `%s - ${SITE_BRAND}`,
    },
    applicationName: SITE_BRAND,
    description: t("description"),
    manifest: manifestPath,
    icons: {
      icon: [
        { url: "/favicon/icon-192.png", sizes: "192x192", type: "image/png" },
        { url: "/favicon/icon-512.png", sizes: "512x512", type: "image/png" },
        { url: "/favicon.ico", sizes: "any", type: "image/x-icon" },
      ],
      shortcut: [{ url: "/favicon.ico", type: "image/x-icon" }],
      apple: [{ url: "/apple-icon.png?v=3", sizes: "180x180", type: "image/png" }],
    },
  };
}

export default async function LocaleLayout({ children, params }: LocaleLayoutProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);
  const messages = await getMessages();

  return (
    <html lang={locale} data-visual-theme="pastel-quintet">
      <body className="min-h-screen min-h-svh overflow-x-hidden text-[var(--theme-color-text-default)]">
        <div className="pastel-canvas" aria-hidden="true">
          {[
            { left: "11%", top: "32%", width: 26, rotate: "13deg", white: true },
            { left: "24%", top: "68%", width: 17, rotate: "-21deg" },
            { left: "46%", top: "18%", width: 22, rotate: "32deg" },
            { left: "68%", top: "78%", width: 30, rotate: "-8deg", white: true },
            { left: "94%", top: "17%", width: 20, rotate: "-26deg" },
            { left: "89%", top: "83%", width: 33, rotate: "9deg", white: true },
            { left: "10%", top: "72%", width: 19, rotate: "24deg", white: true },
            { left: "17%", top: "13%", width: 22, rotate: "-11deg" },
            { left: "22%", top: "46%", width: 30, rotate: "36deg", white: true },
            { left: "12%", top: "94%", width: 23, rotate: "-33deg" },
            { left: "56%", top: "52%", width: 19, rotate: "15deg", white: true },
            { left: "89.5%", top: "51%", width: 24, rotate: "27deg" },
            { left: "98%", top: "40%", width: 29, rotate: "-17deg", white: true },
            { left: "96%", top: "94%", width: 18, rotate: "8deg" },
          ].map(({ white, ...style }) => (
            <i key={style.left} className="pastel-small-mark" data-ink={white ? "white" : "original"} style={style} />
          ))}
          {["aya", "hina", "chisato", "maya", "eve"].map(member => <i key={member} data-member={member} />)}
        </div>
        <NextIntlClientProvider messages={messages}>
          <AppChrome>{children}</AppChrome>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
