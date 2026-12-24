"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export default function TestAccountGate({ testId, testName }: { testId: string; testName: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [className, setClassName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!name.trim() || !className.trim()) {
      setError("Ad ve sınıf zorunlu.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/tests/${testId}/account`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), className: className.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Hesap oluşturulamadı");
      // Silinen/önceki oturumun cevapları yeni hesaba taşınmasın
      try {
        window.localStorage.removeItem(`test_answers_${testId}`);
      } catch {}
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#0f0f10] text-neutral-200">
      <div className="mx-auto flex min-h-screen max-w-md items-center px-6 py-16">
        <form onSubmit={onSubmit} className="w-full space-y-5 rounded-2xl border border-neutral-800 bg-neutral-900 p-8">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-neutral-500">{testName}</p>
            <h1 className="mt-2 text-xl font-semibold text-neutral-100">Teste başlamak için hesap oluştur</h1>
            <p className="mt-2 text-sm text-neutral-400">Şifre gerekmez. Sadece adını ve sınıfını gir.</p>
          </div>

          <label className="block space-y-2">
            <span className="text-sm text-neutral-300">Ad Soyad</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Adınız"
              className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2.5 text-neutral-100 placeholder:text-neutral-600 outline-none focus:border-neutral-500"
            />
          </label>

          <label className="block space-y-2">
            <span className="text-sm text-neutral-300">Sınıf</span>
            <input
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              placeholder="Örn. 10-A"
              className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2.5 text-neutral-100 placeholder:text-neutral-600 outline-none focus:border-neutral-500"
            />
          </label>

          {error && <p className="text-sm text-red-400">{error}</p>}

          <button
            disabled={busy}
            className="w-full rounded-lg bg-neutral-100 py-2.5 text-sm font-medium text-neutral-900 hover:bg-white disabled:opacity-50"
          >
            {busy ? "Açılıyor..." : "Başla"}
          </button>
        </form>
      </div>
    </main>
  );
}
