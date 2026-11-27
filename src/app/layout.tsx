import type { Metadata } from "next";
import { Lora, Nunito_Sans } from "next/font/google";
import "./globals.css";
import { Nav } from "@/components/nav";

// Sunset Boulevard theme: serif headings, sans-serif body. Both include Cyrillic for a Bulgarian UI.
const heading = Lora({ variable: "--font-heading", subsets: ["latin", "cyrillic"], weight: ["600", "700"] });
const body = Nunito_Sans({ variable: "--font-body", subsets: ["latin", "cyrillic"] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: { default: "OneForAll — build your career path, prove it, get found", template: "%s · OneForAll" },
  description:
    "Pick a dream career, follow a step-by-step path, log what you actually do, and get discovered by employers who see real progress.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${heading.variable} ${body.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col overflow-x-clip">
        <a
          href="#main"
          className="sr-only z-50 rounded-full bg-brand px-4 py-2 font-bold text-brand-fg focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          Skip to content
        </a>
        <Nav />
        <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 pb-28 pt-8 md:pb-12">
          {children}
        </main>
        <footer className="no-print hidden border-t border-border py-6 text-center text-sm text-muted md:block">
          <span className="font-heading font-semibold">OneForAll</span> · All for one, one for all
        </footer>
      </body>
    </html>
  );
}
