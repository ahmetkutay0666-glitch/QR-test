"use client";

import { useState } from "react";

type Question = {
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  venueName: string;
};

export default function TestRunner({ questions }: { questions: Question[] }) {
  const [answers, setAnswers] = useState<(number | null)[]>(Array(questions.length).fill(null));
  const [checked, setChecked] = useState(false);

  function select(qIndex: number, optionIndex: number) {
    if (checked) return;
    setAnswers((prev) => {
      const next = [...prev];
      next[qIndex] = optionIndex;
      return next;
    });
  }

  const score = answers.reduce<number>((acc, answer, i) => {
    if (answer === null) return acc;
    return acc + (answer === questions[i].correctIndex ? 1 : 0);
  }, 0);

  const allAnswered = answers.length > 0 && answers.every((a) => a !== null);

  return (
    <section className="rounded-2xl border border-neutral-800 bg-neutral-900 p-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-neutral-500">Sorular</p>
          <h2 className="mt-2 text-lg font-semibold text-neutral-100">Testi çöz</h2>
        </div>
        {checked && (
          <p className="text-sm text-neutral-200">
            Sonuç: <span className="font-semibold text-white">{score}/{questions.length}</span>
          </p>
        )}
      </div>

      <div className="mt-6 space-y-6">
        {questions.map((q, qIndex) => (
          <div key={`${q.venueName}-${qIndex}`} className="space-y-3">
            <div>
              <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">{q.venueName}</p>
              <p className="mt-1 text-sm font-medium text-neutral-100">
                {qIndex + 1}. {q.question}
              </p>
            </div>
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

      <div className="mt-6 flex items-center gap-3">
        <button
          type="button"
          onClick={() => setChecked(true)}
          disabled={!allAnswered || checked}
          className="rounded-lg bg-neutral-100 px-4 py-2 text-sm font-medium text-neutral-900 hover:bg-white disabled:opacity-40"
        >
          Kontrol et
        </button>
        {checked && (
          <button
            type="button"
            onClick={() => {
              setAnswers(Array(questions.length).fill(null));
              setChecked(false);
            }}
            className="rounded-lg border border-neutral-700 px-4 py-2 text-sm text-neutral-200 hover:bg-neutral-800"
          >
            Tekrar dene
          </button>
        )}
      </div>
    </section>
  );
}
