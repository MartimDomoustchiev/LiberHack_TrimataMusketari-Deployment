import Link from "next/link";
import { Compass } from "lucide-react";
import { IconTile, btn, btnGhost } from "@/components/ui";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-16 text-center">
      <IconTile icon={Compass} tone="lagoon" size="lg" />
      <p className="mt-6 font-heading text-7xl font-bold text-gradient">404</p>
      <h1 className="mt-2 text-3xl font-bold">This page took a different path</h1>
      <p className="mt-2 text-muted">The page doesn&apos;t exist, or you don&apos;t have access to it.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/dashboard" className={btn}>
          Go to my home
        </Link>
        <Link href="/" className={btnGhost}>
          Start page
        </Link>
      </div>
    </div>
  );
}
