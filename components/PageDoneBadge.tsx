"use client";

import { useEffect, useState } from "react";
import { isPageCompleted } from "@/lib/page-progress";

export default function PageDoneBadge({
  placeId,
  serverDone = false,
}: {
  placeId: string;
  serverDone?: boolean;
}) {
  const [done, setDone] = useState(serverDone);

  useEffect(() => {
    setDone(serverDone || isPageCompleted(placeId));

    function onChange(event: Event) {
      const detail = (event as CustomEvent<{ placeId: string; completed: boolean }>).detail;
      if (detail?.placeId === placeId) setDone(detail.completed);
    }

    window.addEventListener("page-completed-change", onChange);
    return () => window.removeEventListener("page-completed-change", onChange);
  }, [placeId, serverDone]);

  if (!done) return null;

  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-800 bg-emerald-950/40 px-2.5 py-1 text-xs font-medium text-emerald-300">
      <span aria-hidden="true">✓</span> Tamamlandı
    </span>
  );
}
