"use client";

import { useEffect, useRef, useState } from "react";
import { answersKey, hasBothAnswers, setPageCompleted } from "@/lib/page-progress";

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

type Score = { score: number; correct: number; wrong: number; blank: number };

type ScoreRow = {
  id: string;
  name: string;
  className: string;
  score: number;
  correct: number;
  wrong: number;
  blank: number;
  completedAt: string | null;
  isMe: boolean;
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

function readStandaloneAnswers(placeId?: string): number[] | null {
  if (!placeId || typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(answersKey(placeId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return [0, 1].map((i) =>
      typeof parsed[i] === "number" ? (parsed[i] as number) : -1
    );
  } catch {
    return null;
  }
}

function writeStandaloneAnswers(placeId: string, selected: number[]) {
  try {
    window.localStorage.setItem(answersKey(placeId), JSON.stringify(selected));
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
    return [
      typeof initialSelected?.[0] === "number" && initialSelected[0] >= 0 ? initialSelected[0] : null,
      typeof initialSelected?.[1] === "number" && initialSelected[1] >= 0 ? initialSelected[1] : null,
    ] as (number | null)[];
  });
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");
  const [finishing, setFinishing] = useState(false);
  const [results, setResults] = useState<Result[] | null>(null);
  const [myScore, setMyScore] = useState<Score | null>(null);
  const [scoreboard, setScoreboard] = useState<ScoreRow[] | null>(null);
  const [finishInfo, setFinishInfo] = useState<{ name: string; className: string } | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const canSave = Boolean(testId && placeId);

  // Yerel onbellekten geri yukle (sayfa yenilenirse hizli doldurma)
  useEffect(() => {
    if (!placeId) return;
    const local = testId ? readLocalAnswers(testId)[placeId] : readStandaloneAnswers(placeId);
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
    if (!placeId) return;
    const selected = answers.map((a) => (typeof a === "number" ? a : -1));

    if (testId) {
      writeLocalAnswers(testId, placeId, selected);
    } else {
      writeStandaloneAnswers(placeId, selected);
    }
    setPageCompleted(placeId, hasBothAnswers(selected));

    // Bağımsız sayfa: sunucu hesabı yok, cevaplar tarayıcıda saklanır.
    if (!testId) {
      if (showMessage) {
        setSaveMsg("Cevaplar kaydedildi.");
        setTimeout(() => setSaveMsg(""), 2000);
      }
      return;
    }

    if (showMessage) setSaving(true);
    try {
      const res = await fetch(`/api/tests/${testId}/answers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ placeId, selected }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as { error?: string }).error ?? "Kaydedilemedi");
      if (showMessage) {
        setSaveMsg("Cevaplar kaydedildi.");
        setTimeout(() => setSaveMsg(""), 2000);
      }
    } catch (err) {
      if (showMessage) setSaveMsg((err as Error).message || "Kaydedilemedi");
    } finally {
      if (showMessage) setSaving(false);
    }
  }

  function select(qIndex: number, optionIndex: number) {
    if (results) return;
    if (checked && !canSave) return;
    setAnswers((prev) => {
      const next = [...prev];
      // Aynı seçeneğe tekrar basınca seçimi kaldır (boş bırakılabilir)
      next[qIndex] = next[qIndex] === optionIndex ? null : optionIndex;
      if (testId && placeId) {
        writeLocalAnswers(testId, placeId, next.map((a) => (typeof a === "number" ? a : -1)));
      }
      return next;
    });
  }

  // Arka planda otomatik kaydet (Discord rate limit'e takılmamak için 10 sn)
  useEffect(() => {
    if (!placeId) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      const selected = answers.map((a) => (typeof a === "number" ? a : -1));
      if (testId) {
        writeLocalAnswers(testId, placeId, selected);
        fetch(`/api/tests/${testId}/answers`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ placeId, selected }),
        }).catch(() => {});
      } else {
        writeStandaloneAnswers(placeId, selected);
      }
      setPageCompleted(placeId, hasBothAnswers(selected));
    }, 10000);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [answers, placeId, testId]);

  async function finishTest() {
    if (!testId || !placeId) return;
    setFinishing(true);
    setSaveMsg("");
    try {
      const selected = answers.map((a) => (typeof a === "number" ? a : -1));
      writeLocalAnswers(testId, placeId, selected);
      setPageCompleted(placeId, hasBothAnswers(selected));
      const allAnswers = readLocalAnswers(testId);
      allAnswers[placeId] = selected;

      const res = await fetch(`/api/tests/${testId}/finish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: allAnswers }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as { error?: string }).error ?? "Test bitirilemedi");
      const payload = data as {
        results: Result[];
        score?: Score;
        scoreboard?: ScoreRow[];
        name?: string;
        className?: string;
      };
      setResults(payload.results);
      setMyScore(payload.score ?? null);
      setScoreboard(payload.scoreboard ?? null);
      setFinishInfo({ name: payload.name ?? "", className: payload.className ?? "" });
    } catch (err) {
      setSaveMsg((err as Error).message);
    } finally {
      setFinishing(false);
    }
  }

  const allAnswered = answers.every((a) => a !== null);
  const localScore = answers.reduce<number>((acc, answer, i) => {
    if (answer === null) return acc;
    return acc + (answer === questions[i].correctIndex ? 1 : 0);
  }, 0);

  return (
    <section className="rounded-2xl border border-neutral-800 bg-neutral-900 p-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-sm font-medium uppercase tracking-[0.16em] text-neutral-400">Test</h2>
          <p className="mt-2 text-sm text-neutral-500">2 soruyu cevaplayın. Seçimi kaldırmak için işaretli şıkkın üzerine tekrar basın.</p>
        </div>
        {!canSave && checked && (
          <p className="text-sm text-neutral-200">
            Sonuç: <span className="font-semibold text-white">{localScore}/2</span>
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
                const showCorrect = !canSave && checked && isCorrect;
                const showWrong = !canSave && checked && selected && !isCorrect;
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

        <button
          type="button"
          onClick={() => saveAnswers(true)}
          disabled={saving || !placeId}
          className="rounded-lg bg-neutral-100 px-4 py-2 text-sm font-medium text-neutral-900 hover:bg-white disabled:opacity-40"
        >
          {saving ? "Kaydediliyor..." : "Cevapları kaydet"}
        </button>

        {showFinish && canSave && (
          <button
            type="button"
            onClick={finishTest}
            disabled={finishing}
            className="rounded-lg border border-emerald-700 px-4 py-2 text-sm text-emerald-300 hover:bg-emerald-950/30 disabled:opacity-40"
          >
            {finishing ? "Bitiriliyor..." : results ? "Skor tablosunu yenile" : "Testi bitir"}
          </button>
        )}

        {saveMsg && <p className="text-sm text-neutral-400">{saveMsg}</p>}
      </div>

      {results && (
        <div className="mt-8 border-t border-neutral-800 pt-6 space-y-8">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-neutral-500">Test sonucu</p>
            <h3 className="mt-2 text-lg font-semibold text-neutral-100">Test bitti</h3>
            {finishInfo && (
              <p className="mt-1 text-sm text-neutral-400">
                {finishInfo.name} {finishInfo.className ? `(${finishInfo.className})` : ""}
              </p>
            )}

            {myScore && (
              <div className="mt-4 flex flex-wrap gap-3">
                <div className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-3">
                  <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">Toplam Puan</p>
                  <p className="mt-1 text-2xl font-semibold text-neutral-100">{myScore.score}</p>
                </div>
                <div className="rounded-lg border border-neutral-800 bg-neutral-950 px-4 py-3 text-sm text-neutral-300">
                  <p><span className="text-emerald-400">Doğru:</span> {myScore.correct} (+30)</p>
                  <p><span className="text-red-400">Yanlış:</span> {myScore.wrong} (-10)</p>
                  <p><span className="text-neutral-400">Boş:</span> {myScore.blank} (0)</p>
                </div>
              </div>
            )}
          </div>

          {scoreboard && scoreboard.length > 0 && (
            <div>
              <h4 className="text-sm font-medium uppercase tracking-[0.16em] text-neutral-400">Skor Tablosu</h4>
              <div className="mt-3 overflow-hidden rounded-xl border border-neutral-800">
                <div className="grid grid-cols-[40px_1fr_90px_70px] gap-2 bg-neutral-950 px-3 py-2 text-[11px] uppercase tracking-[0.12em] text-neutral-500">
                  <span>#</span>
                  <span>Öğrenci</span>
                  <span className="text-right">Puan</span>
                  <span className="text-right">D/Y/B</span>
                </div>
                {scoreboard.map((row, i) => (
                  <div
                    key={row.id}
                    className={`grid grid-cols-[40px_1fr_90px_70px] gap-2 border-t border-neutral-800 px-3 py-2.5 text-sm ${
                      row.isMe ? "bg-neutral-800/60 text-neutral-100" : "bg-neutral-900 text-neutral-300"
                    }`}
                  >
                    <span className="text-neutral-500">{i + 1}</span>
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {row.name} {row.isMe ? <span className="text-neutral-400">(sen)</span> : null}
                      </span>
                      <span className="block truncate text-xs text-neutral-500">{row.className}</span>
                    </span>
                    <span className="text-right font-semibold text-neutral-100">{row.score}</span>
                    <span className="text-right text-xs text-neutral-400">
                      {row.correct}/{row.wrong}/{row.blank}
                    </span>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-xs text-neutral-500">Puanlama: Doğru +30, Yanlış -10, Boş 0.</p>
            </div>
          )}

          <div>
            <h4 className="text-sm font-medium uppercase tracking-[0.16em] text-neutral-400">Cevapların</h4>
            <div className="mt-3 space-y-4">
              {results.map((r, i) => {
                const isCorrect = r.selectedIndex === r.correctIndex;
                const answered = r.selectedIndex >= 0;
                return (
                  <div key={i} className="rounded-lg border border-neutral-800 bg-neutral-950 p-4">
                    <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">{r.venueName}</p>
                    <p className="mt-1 text-sm text-neutral-100">{r.question}</p>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                      <span className={isCorrect ? "text-emerald-400" : answered ? "text-red-400" : "text-neutral-400"}>
                        {isCorrect ? "Doğru (+30)" : answered ? "Yanlış (-10)" : "Boş (0)"}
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
        </div>
      )}
    </section>
  );
}
