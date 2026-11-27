import type { Metadata, Viewport } from "next";
import { Lora, Nunito_Sans } from "next/font/google";
import "./globals.css";
import { Nav } from "@/components/nav";
import { getT } from "@/lib/i18n/server";

// Sunset Boulevard theme: serif headings, sans-serif body. Both include Cyrillic.
const heading = Lora({ variable: "--font-heading", subsets: ["latin", "cyrillic"], weight: ["600", "700"] });
const body = Nunito_Sans({ variable: "--font-body", subsets: ["latin", "cyrillic"] });

// Colours the phone's browser bar to match the page; lets content use the full screen on iPhone.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbf6ec" },
    { media: "(prefers-color-scheme: dark)", color: "#0f2229" },
  ],
  viewportFit: "cover",
};

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
    title: { default: `OneForAll — ${t.auth.shellTitle}`, template: "%s · OneForAll" },
    description: t.landing.sub,
    appleWebApp: { capable: true, title: "OneForAll", statusBarStyle: "default" },
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const { lang, t } = await getT();
  return (
    <html lang={lang} className={`${heading.variable} ${body.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col overflow-x-clip">
        <a
          href="#main"
          className="sr-only z-50 rounded-full bg-brand px-4 py-2 font-bold text-brand-fg focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          {t.nav.skip}
        </a>
        <Nav />
        <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 pb-10 pt-8 sm:pb-12">
          {children}
        </main>
        <footer className="no-print border-t border-border px-4 py-5 text-center text-sm text-muted sm:py-6">
          <span className="font-heading font-semibold">OneForAll</span> · {t.common.appTagline} ·{" "}
          <a href="/pricing" className="font-semibold hover:text-brand">
            {t.nav.pricing}
          </a>
        </footer>
      </body>
    </html>
  );
}
