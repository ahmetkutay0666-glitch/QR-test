"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function DeleteScoreButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function onClick() {
    if (!confirm(`"${name}" skor kaydı silinsin mi? Bu kişi teste tekrar girdiğinde ad/sınıf bilgisi yeniden istenecek.`)) return;
    setBusy(true);
    const res = await fetch(`/api/admin/accounts/${encodeURIComponent(id)}`, { method: "DELETE" });
    setBusy(false);
    if (!res.ok) {
      alert("Silinemedi");
      return;
    }
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className="text-neutral-500 transition hover:text-red-400 disabled:opacity-50"
    >
      {busy ? "Siliniyor..." : "Sil"}
    </button>
  );
}
