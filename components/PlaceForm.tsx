"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type TestQuestion = {
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
};

export type PlaceFormInitial = {
  id: string;
  name: string;
  test?: { questions: [TestQuestion, TestQuestion] } | null;
};

type Props = {
  maxMb?: number;
  initial?: PlaceFormInitial;
};

const emptyQuestion = (): TestQuestion => ({
  question: "",
  options: ["", "", "", ""],
  correctIndex: 0,
});

function normalizeInitialTest(test?: { questions: [TestQuestion, TestQuestion] } | null): [TestQuestion, TestQuestion] {
  if (!test || !Array.isArray(test.questions) || test.questions.length !== 2) {
    return [emptyQuestion(), emptyQuestion()];
  }
  return test.questions.map((q) => ({
    question: q?.question ?? "",
    options: [
      q?.options?.[0] ?? "",
      q?.options?.[1] ?? "",
      q?.options?.[2] ?? "",
      q?.options?.[3] ?? "",
    ] as [string, string, string, string],
    correctIndex:
      typeof q?.correctIndex === "number" && q.correctIndex >= 0 && q.correctIndex <= 3 ? q.correctIndex : 0,
  })) as [TestQuestion, TestQuestion];
}

export default function PlaceForm({ initial }: Props) {
  const router = useRouter();
  const [name, setName] = useState(initial?.name ?? "");
  const [questions, setQuestions] = useState<[TestQuestion, TestQuestion]>(
    normalizeInitialTest(initial?.test)
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function setQuestionText(index: number, value: string) {
    setQuestions((prev) => {
      const next = [...prev] as [TestQuestion, TestQuestion];
      next[index] = { ...next[index], question: value };
      return next;
    });
  }

  function setOption(qIndex: number, oIndex: number, value: string) {
    setQuestions((prev) => {
      const next = [...prev] as [TestQuestion, TestQuestion];
      const options = [...next[qIndex].options] as [string, string, string, string];
      options[oIndex] = value;
      next[qIndex] = { ...next[qIndex], options };
      return next;
    });
  }

  function setCorrect(qIndex: number, correctIndex: number) {
    setQuestions((prev) => {
      const next = [...prev] as [TestQuestion, TestQuestion];
      next[qIndex] = { ...next[qIndex], correctIndex };
      return next;
    });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");

    const trimmed = name.trim();
    if (!trimmed) {
      setError("Mekan adı zorunlu.");
      return;
    }

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.question.trim()) {
        setError(`${i + 1}. soru boş olamaz.`);
        return;
      }
      for (let j = 0; j < q.options.length; j++) {
        if (!q.options[j].trim()) {
          setError(`${i + 1}. soru için ${j + 1}. şık boş olamaz.`);
          return;
        }
      }
    }

    const test = {
      questions: questions.map((q) => ({
        question: q.question.trim(),
        options: q.options.map((o) => o.trim()) as [string, string, string, string],
        correctIndex: q.correctIndex,
      })) as [TestQuestion, TestQuestion],
    };

    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("name", trimmed);
      fd.append("summary", "");
      fd.append("description", "");
      fd.append("history", "");
      fd.append("videoUrl", "");
      fd.append("test", JSON.stringify(test));
      fd.append("removeIds", "[]");

      const id = initial?.id;
      const res = await fetch(id ? `/api/places/${id}` : "/api/places", {
        method: id ? "PUT" : "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Kaydedilemedi");

      if (id) {
        router.refresh();
      } else {
        router.push(`/admin/${data.id}`);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6 rounded-2xl border border-neutral-800 bg-neutral-900 p-6">
      <div>
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-neutral-500">
          {initial ? "Mekan" : "Yeni mekan"}
        </p>
        <h2 className="mt-2 text-xl font-semibold text-neutral-100">
          {initial ? "Mekanı düzenle" : "Mekan oluştur"}
        </h2>
        <p className="mt-1 text-sm text-neutral-400">
          Mekan adını girin ve 2 soruluk testi hazırlayın.
        </p>
      </div>

      <label className="block space-y-2">
        <span className="text-sm text-neutral-300">Mekan adı *</span>
        <input
          name="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={100}
          placeholder="Örn. Giriş Holü"
          className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2.5 text-neutral-100 placeholder:text-neutral-600 outline-none focus:border-neutral-500"
        />
      </label>

      <div className="space-y-5">
        <div>
          <p className="text-sm font-medium text-neutral-200">Test soruları</p>
          <p className="mt-1 text-xs text-neutral-500">Her soru için 4 şık girin ve doğru olanı işaretleyin.</p>
        </div>

        {questions.map((q, qIndex) => (
          <div key={qIndex} className="space-y-4 rounded-xl border border-neutral-800 bg-neutral-950/40 p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-medium text-neutral-200">Soru {qIndex + 1}</p>
              <span className="text-xs text-neutral-500">4 şık / 1 doğru</span>
            </div>

            <label className="block space-y-2">
              <span className="text-xs text-neutral-400">Soru metni</span>
              <input
                value={q.question}
                onChange={(e) => setQuestionText(qIndex, e.target.value)}
                placeholder={`Soru ${qIndex + 1}`}
                className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2.5 text-sm text-neutral-100 placeholder:text-neutral-600 outline-none focus:border-neutral-500"
              />
            </label>

            <div className="space-y-2">
              <p className="text-xs text-neutral-400">Şıklar (doğru olanı seçin)</p>
              {q.options.map((opt, oIndex) => (
                <label
                  key={oIndex}
                  className={`flex items-center gap-3 rounded-lg border px-3 py-2 ${
                    q.correctIndex === oIndex
                      ? "border-emerald-700 bg-emerald-950/20"
                      : "border-neutral-800 bg-neutral-950"
                  }`}
                >
                  <input
                    type="radio"
                    name={`correct-${qIndex}`}
                    checked={q.correctIndex === oIndex}
                    onChange={() => setCorrect(qIndex, oIndex)}
                    className="h-4 w-4 accent-emerald-500"
                  />
                  <span className="w-6 text-xs text-neutral-500">{String.fromCharCode(65 + oIndex)}</span>
                  <input
                    value={opt}
                    onChange={(e) => setOption(qIndex, oIndex, e.target.value)}
                    placeholder={`${String.fromCharCode(65 + oIndex)} şıkkı`}
                    className="w-full bg-transparent text-sm text-neutral-100 placeholder:text-neutral-600 outline-none"
                  />
                  {q.correctIndex === oIndex && (
                    <span className="shrink-0 text-[11px] text-emerald-400">Doğru</span>
                  )}
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}

      <button
        disabled={busy}
        className="rounded-lg bg-neutral-100 px-5 py-2.5 text-sm font-medium text-neutral-900 transition hover:bg-white disabled:opacity-50"
      >
        {busy ? "Kaydediliyor..." : "Kaydet"}
      </button>
    </form>
  );
}
