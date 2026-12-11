"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

type Venue = {
  id: string;
  name: string;
  questionCount: number;
};

export default function CombinedTest({ venues }: { venues: Venue[] }) {
  const router = useRouter();
  const [selectedIds, setSelectedIds] = useState<string[]>(venues.map((v) => v.id));
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const selectedVenues = useMemo(
    () => venues.filter((v) => selectedIds.includes(v.id)),
    [venues, selectedIds]
  );

  const totalQuestions = selectedVenues.reduce((sum, v) => sum + v.questionCount, 0);

  function toggleVenue(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function create() {
    setError("");
    if (selectedIds.length === 0) {
      setError("En az bir sayfa seçin.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/tests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), venueIds: selectedIds }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Test oluşturulamadı");
      router.push(`/test/${data.id}`);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-neutral-800 bg-neutral-900 p-6">
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-neutral-500">Sayfa seçimi</p>
        <h2 className="mt-2 text-lg font-semibold text-neutral-100">Teste dahil edilecek sayfalar</h2>
        <p className="mt-1 text-sm text-neutral-400">
          Seçtiğiniz sayfalar bu teste bağlanır ve sayfalar listesinden ayrılır.
        </p>

        <label className="mt-5 block space-y-2">
          <span className="text-sm text-neutral-300">Test adı (opsiyonel)</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Örn. Genel Değerlendirme"
            className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2.5 text-neutral-100 placeholder:text-neutral-600 outline-none focus:border-neutral-500"
          />
        </label>

        <div className="mt-5 grid gap-2 sm:grid-cols-2">
          {venues.map((v) => {
            const selected = selectedIds.includes(v.id);
            return (
              <label
                key={v.id}
                className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-3 text-sm ${
                  selected ? "border-neutral-600 bg-neutral-800 text-neutral-100" : "border-neutral-800 bg-neutral-950 text-neutral-400"
                }`}
              >
                <input
                  type="checkbox"
                  checked={selected}
                  onChange={() => toggleVenue(v.id)}
                  className="h-4 w-4 accent-neutral-200"
                />
                <span className="flex-1">{v.name}</span>
                <span className="text-xs text-neutral-500">{v.questionCount} soru</span>
              </label>
            );
          })}
        </div>

        {error && <p className="mt-4 text-sm text-red-400">{error}</p>}

        <div className="mt-5 flex items-center gap-4">
          <button
            type="button"
            onClick={create}
            disabled={busy || selectedIds.length === 0}
            className="rounded-lg bg-neutral-100 px-5 py-2.5 text-sm font-medium text-neutral-900 hover:bg-white disabled:opacity-40"
          >
            {busy ? "Oluşturuluyor..." : "Testi başlat"}
          </button>
          <p className="text-sm text-neutral-500">
            {selectedVenues.length} sayfa / {totalQuestions} soru
          </p>
        </div>
      </section>
    </div>
  );
}
