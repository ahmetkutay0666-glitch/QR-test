import Link from "next/link";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/auth";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  if (!(await isAdmin())) redirect("/admin/login");

  return (
    <div className="min-h-screen bg-[#0f0f10] text-neutral-200">
      <header className="border-b border-neutral-800 bg-[#141415]">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/admin" className="text-sm font-semibold tracking-wide text-neutral-100">
            Mekan Paneli
          </Link>
          <a
            href="/api/admin/logout"
            className="text-sm text-neutral-400 transition hover:text-neutral-100"
          >
            Çıkış
          </a>
        </div>
        <div className="mx-auto flex max-w-6xl gap-2 px-6 pb-3">
          <Link
            href="/admin"
            className="rounded-md px-3 py-1.5 text-sm text-neutral-300 hover:bg-neutral-800 hover:text-neutral-100"
          >
            Mekanlar & Testler
          </Link>
          <Link
            href="/admin/skorlar"
            className="rounded-md px-3 py-1.5 text-sm text-neutral-300 hover:bg-neutral-800 hover:text-neutral-100"
          >
            Skor Tablosu
          </Link>
        </div>
      </header>
      {children}
    </div>
  );
}
