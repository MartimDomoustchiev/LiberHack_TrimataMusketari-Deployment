import type { Metadata, Viewport } from "next";
import { Onest } from "next/font/google";
import "./globals.css";
import { Nav } from "@/components/nav";
import { isV3Enabled } from "@/lib/contracts/flags";
import { getT } from "@/lib/i18n/server";
import { getTheme } from "@/lib/theme";
import { siteUrl } from "@/lib/site-url";

// One rounded geometric sans for headings and text, with Cyrillic.
const onest = Onest({ variable: "--font-onest", subsets: ["latin", "cyrillic"] });

// Colours the phone's browser bar to match the page; lets content use the full screen on iPhone.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#16141f" },
  ],
  viewportFit: "cover",
};

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
    metadataBase: new URL(siteUrl()),
    title: { default: `OneForAll — ${t.common.appTagline}`, template: "%s · OneForAll" },
    description: t.landing.sub,
    appleWebApp: { capable: true, title: "OneForAll", statusBarStyle: "default" },
  };
}

/** Render the shared layout with the request's locale, theme and feature settings. */
export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [{ lang, t }, theme] = await Promise.all([getT(), getTheme()]);
  return (
    <html lang={lang} data-theme={theme === "system" ? undefined : theme} className={`${onest.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col overflow-x-clip">
        <a
          href="#main"
          className="sr-only z-50 rounded-full bg-brand px-4 py-2 font-bold text-brand-fg focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          {t.nav.skip}
        </a>
        <Nav v3Enabled={isV3Enabled()} />
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 scroll-mt-20 px-4 pb-12 pt-8 outline-none sm:px-6 sm:pb-16 [--page-bottom-padding:3rem] sm:[--page-bottom-padding:4rem]">
          {children}
        </main>
      </body>
    </html>
  );
}
