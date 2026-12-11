"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function DeleteScoreButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function onClick() {
    if (!confirm(`"${name}" adlı kişinin skorunu silmek istiyor musun?`)) return;
    setBusy(true);
    const res = await fetch(`/api/admin/accounts/${id}`, { method: "DELETE" });
    setBusy(false);
    if (!res.ok) {
      alert("Silinemedi");
      return;
    }
    router.refresh();
  }

  return (
    <button
      onClick={onClick}
      disabled={busy}
      className="text-xs text-neutral-500 transition hover:text-red-400 disabled:opacity-50"
    >
      {busy ? "Siliniyor..." : "Sil"}
    </button>
  );
}
