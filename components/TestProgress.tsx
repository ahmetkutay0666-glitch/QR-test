"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { isPageCompleted } from "@/lib/page-progress";

type Page = { id: string; name: string };

export default function TestProgress({
  testId,
  testName,
  pages,
  currentId,
  serverCompletedIds,
}: {
  testId: string;
  testName: string;
  pages: Page[];
  currentId: string;
  serverCompletedIds: string[];
}) {
  const [localDone, setLocalDone] = useState<string[]>([]);
  const pageKey = pages.map((p) => p.id).join(",");

  useEffect(() => {
    setLocalDone(pageKey ? pageKey.split(",").filter((id) => isPageCompleted(id)) : []);

    function onChange() {
      setLocalDone(pageKey ? pageKey.split(",").filter((id) => isPageCompleted(id)) : []);
    }

    window.addEventListener("page-completed-change", onChange);
    return () => window.removeEventListener("page-completed-change", onChange);
  }, [pageKey]);

  const done = new Set([...serverCompletedIds, ...localDone]);
  const currentIndex = pages.findIndex((p) => p.id === currentId);

  return (
    <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.16em] text-neutral-500">{testName}</p>
          <p className="mt-1 text-sm text-neutral-300">
            Sayfa {currentIndex + 1} / {pages.length}
          </p>
        </div>
        {done.has(currentId) && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-800 bg-emerald-950/40 px-2.5 py-1 text-xs font-medium text-emerald-300">
            <span aria-hidden="true">✓</span> Tamamlandı
          </span>
        )}
      </div>

      {pages.length > 0 && (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {pages.map((p, i) => {
            const complete = done.has(p.id);
            const current = p.id === currentId;
            return (
              <Link
                key={p.id}
                href={`/m/${p.id}?test=${testId}`}
                className={`flex min-w-0 items-center gap-2 rounded-lg border px-2.5 py-2 text-xs transition ${
                  current
                    ? "border-neutral-600 bg-neutral-800 text-neutral-100"
                    : "border-neutral-800 bg-neutral-950 text-neutral-400 hover:border-neutral-700"
                }`}
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-neutral-800 text-[10px] text-neutral-400">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                {complete && (
                  <span className="shrink-0 text-sm text-emerald-400" aria-label="Tamamlandı">
                    ✓
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
