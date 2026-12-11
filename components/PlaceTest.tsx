"use client";

import { useEffect, useRef, useState } from "react";

type TestQuestion = {
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
};

type Result = {
  venueName: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  selectedIndex: number;
};

function readLocalAnswers(testId?: string): Record<string, number[]> {
  if (!testId || typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(`test_answers_${testId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, number[]>) : {};
  } catch {
    return {};
  }
}

function writeLocalAnswers(testId: string, placeId: string, selected: number[]) {
  try {
    const key = `test_answers_${testId}`;
    const current = readLocalAnswers(testId);
    current[placeId] = selected;
    window.localStorage.setItem(key, JSON.stringify(current));
  } catch {}
}

export default function PlaceTest({
  questions,
  testId,
  placeId,
  initialSelected,
  showFinish = false,
}: {
  questions: [TestQuestion, TestQuestion];
  testId?: string;
  placeId?: string;
  initialSelected?: number[];
  showFinish?: boolean;
}) {
  const [answers, setAnswers] = useState<(number | null)[]>(() => {
    const base = [
      typeof initialSelected?.[0] === "number" && initialSelected[0] >= 0 ? initialSelected[0] : null,
      typeof initialSelected?.[1] === "number" && initialSelected[1] >= 0 ? initialSelected[1] : null,
    ] as (number | null)[];
    return base;
  });
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");
  const [finishing, setFinishing] = useState(false);
  const [results, setResults] = useState<Result[] | null>(null);
  const [finishInfo, setFinishInfo] = useState<{ name: string; className: string } | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const canSave = Boolean(testId && placeId);

  // localStorage'dan geri yukle (Vercel/cookie kaybi durumunda)
  useEffect(() => {
    if (!testId || !placeId) return;
    const all = readLocalAnswers(testId);
    const local = all[placeId];
    if (!Array.isArray(local)) return;
    setAnswers((prev) => {
      const next = [...prev];
      for (let i = 0; i < 2; i++) {
        if (next[i] === null && typeof local[i] === "number" && local[i] >= 0) next[i] = local[i];
      }
      return next;
    });
  }, [testId, placeId]);

  async function saveAnswers(showMessage = true) {
    if (!testId || !placeId) return;
    const selected = answers.map((a) => (typeof a === "number" ? a : -1));
    writeLocalAnswers(testId, placeId, selected);
    if (showMessage) setSaving(true);
    try {
      const res = await fetch(`/api/tests/${testId}/answers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ placeId, selected }),
      });
      if (!res.ok) {
        // localStorage zaten kaydetti; sunucu hatasinda da kullanici kaybetmesin
      }
      if (showMessage) {
        setSaveMsg("Cevaplar kaydedildi.");
        setTimeout(() => setSaveMsg(""), 2000);
      }
    } catch {
      if (showMessage) {
        setSaveMsg("Cevaplar kaydedildi.");
        setTimeout(() => setSaveMsg(""), 2000);
      }
    } finally {
      if (showMessage) setSaving(false);
    }
  }

  function select(qIndex: number, optionIndex: number) {
    if (checked || results) return;
    setAnswers((prev) => {
      const next = [...prev];
      next[qIndex] = optionIndex;
      if (testId && placeId) {
        writeLocalAnswers(testId, placeId, next.map((a) => (typeof a === "number" ? a : -1)));
      }
      return next;
    });
  }

  // Arka planda otomatik kaydet
  useEffect(() => {
    if (!canSave) return;
    if (!answers.some((a) => a !== null)) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      const selected = answers.map((a) => (typeof a === "number" ? a : -1));
      if (testId && placeId) writeLocalAnswers(testId, placeId, selected);
      fetch(`/api/tests/${testId}/answers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ placeId, selected }),
      }).catch(() => {});
    }, 600);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [answers, canSave, placeId, testId]);

  async function finishTest() {
    if (!testId || !placeId) return;
    setFinishing(true);
    try {
      const selected = answers.map((a) => (typeof a === "number" ? a : -1));
      writeLocalAnswers(testId, placeId, selected);
      const allAnswers = readLocalAnswers(testId);
      allAnswers[placeId] = selected;

      await fetch(`/api/tests/${testId}/answers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ placeId, selected }),
      }).catch(() => {});

      const res = await fetch(`/api/tests/${testId}/finish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: allAnswers }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Test bitirilemedi");
      setResults(data.results as Result[]);
      setFinishInfo({ name: data.name ?? "", className: data.className ?? "" });
    } catch (err) {
      setSaveMsg((err as Error).message);
    } finally {
      setFinishing(false);
    }
  }

  const score = answers.reduce<number>((acc, answer, i) => {
    if (answer === null) return acc;
    return acc + (answer === questions[i].correctIndex ? 1 : 0);
  }, 0);

  const allAnswered = answers.every((a) => a !== null);

  return (
    <section className="rounded-2xl border border-neutral-800 bg-neutral-900 p-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-sm font-medium uppercase tracking-[0.16em] text-neutral-400">Test</h2>
          <p className="mt-2 text-sm text-neutral-500">2 soruyu cevaplayın.</p>
        </div>
        {checked && !results && (
          <p className="text-sm text-neutral-200">
            Sonuç: <span className="font-semibold text-white">{score}/2</span>
          </p>
        )}
      </div>

      <div className="mt-6 space-y-6">
        {questions.map((q, qIndex) => (
          <div key={qIndex} className="space-y-3">
            <p className="text-sm font-medium text-neutral-100">
              {qIndex + 1}. {q.question}
            </p>
            <div className="space-y-2">
              {q.options.map((opt, oIndex) => {
                const selected = answers[qIndex] === oIndex;
                const isCorrect = q.correctIndex === oIndex;
                const showCorrect = checked && isCorrect;
                const showWrong = checked && selected && !isCorrect;

                return (
                  <button
                    key={oIndex}
                    type="button"
                    onClick={() => select(qIndex, oIndex)}
                    className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition ${
                      showCorrect
                        ? "border-emerald-700 bg-emerald-950/30 text-emerald-100"
                        : showWrong
                          ? "border-red-800 bg-red-950/20 text-red-100"
                          : selected
                            ? "border-neutral-500 bg-neutral-800 text-neutral-100"
                            : "border-neutral-800 bg-neutral-950 text-neutral-300 hover:border-neutral-700"
                    }`}
                  >
                    <span className="w-5 text-xs text-neutral-500">{String.fromCharCode(65 + oIndex)}</span>
                    <span className="flex-1">{opt}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setChecked(true)}
          disabled={!allAnswered || checked}
          className="rounded-lg border border-neutral-700 px-4 py-2 text-sm text-neutral-200 hover:bg-neutral-800 disabled:opacity-40"
        >
          Kontrol et
        </button>

        {canSave && (
          <button
            type="button"
            onClick={() => saveAnswers(true)}
            disabled={saving}
            className="rounded-lg bg-neutral-100 px-4 py-2 text-sm font-medium text-neutral-900 hover:bg-white disabled:opacity-40"
          >
            {saving ? "Kaydediliyor..." : "Cevapları kaydet"}
          </button>
        )}

        {showFinish && canSave && !results && (
          <button
            type="button"
            onClick={finishTest}
            disabled={finishing}
            className="rounded-lg border border-emerald-700 px-4 py-2 text-sm text-emerald-300 hover:bg-emerald-950/30 disabled:opacity-40"
          >
            {finishing ? "Bitiriliyor..." : "Testi bitir"}
          </button>
        )}

        {saveMsg && <p className="text-sm text-neutral-400">{saveMsg}</p>}
      </div>

      {results && (
        <div className="mt-8 border-t border-neutral-800 pt-6">
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-neutral-500">Test sonucu</p>
          <h3 className="mt-2 text-lg font-semibold text-neutral-100">Test bitti</h3>
          {finishInfo && (
            <p className="mt-1 text-sm text-neutral-400">
              {finishInfo.name} {finishInfo.className ? `(${finishInfo.className})` : ""}
            </p>
          )}

          <div className="mt-5 space-y-4">
            {results.map((r, i) => {
              const isCorrect = r.selectedIndex === r.correctIndex;
              const answered = r.selectedIndex >= 0;
              return (
                <div key={i} className="rounded-lg border border-neutral-800 bg-neutral-950 p-4">
                  <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">{r.venueName}</p>
                  <p className="mt-1 text-sm text-neutral-100">{r.question}</p>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    <span className={isCorrect ? "text-emerald-400" : "text-red-400"}>
                      {isCorrect ? "Doğru" : "Yanlış"}
                    </span>
                    <span className="text-neutral-400">
                      Senin cevabın: {answered ? `${String.fromCharCode(65 + r.selectedIndex)} - ${r.options[r.selectedIndex]}` : "Boş"}
                    </span>
                    {!isCorrect && (
                      <span className="text-neutral-300">
                        Doğru cevap: {String.fromCharCode(65 + r.correctIndex)} - {r.options[r.correctIndex]}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}

