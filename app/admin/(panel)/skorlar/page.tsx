import Link from "next/link";
import DeleteScoreButton from "@/components/DeleteScoreButton";
import { getPlace } from "@/lib/place-service";
import { listTests } from "@/lib/test-service";
import { listAccountsForTest, scoreAnswers } from "@/lib/account-service";

export const dynamic = "force-dynamic";

export default async function AdminScoresPage() {
  const tests = await listTests();

  const rows = await Promise.all(
    tests.map(async (test) => {
      const [places, accounts] = await Promise.all([
        Promise.all(test.venueIds.map((vid) => getPlace(vid))),
        listAccountsForTest(test.id),
      ]);
      const placeQuestions = places
        .filter((p): p is NonNullable<typeof p> => p !== null)
        .map((p) => ({
          id: p.id,
          questions: (p.data.test?.questions ?? []).slice(0, 2).map((q) => ({ correctIndex: q.correctIndex })),
        }));

      const scoreboard = accounts
        .map((a) => {
          const s = scoreAnswers(a.answers ?? {}, placeQuestions);
          return {
            id: a.id,
            name: a.name,
            className: a.className,
            score: s.score,
            correct: s.correct,
            wrong: s.wrong,
            blank: s.blank,
            completedAt: a.completedAt ?? null,
          };
        })
        .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, "tr"));

      return { test, scoreboard };
    })
  );

  return (
    <main className="mx-auto max-w-5xl p-6">
      <div className="mb-8">
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-neutral-500">Yönetim</p>
        <h1 className="mt-2 text-2xl font-semibold text-neutral-100">Skor Tablosu</h1>
        <p className="mt-1 text-sm text-neutral-400">
          Her test için ayrı skor tablosu. Doğru +30, Yanlış -10, Boş 0.
        </p>
      </div>

      <div className="space-y-6">
        {rows.map(({ test, scoreboard }) => (
          <section key={test.id} className="rounded-2xl border border-neutral-800 bg-neutral-900 p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-base font-semibold text-neutral-100">{test.name}</p>
                <p className="mt-1 text-xs text-neutral-500">{scoreboard.length} kayıt</p>
              </div>
              <Link href={`/test/${test.id}`} className="text-sm text-neutral-300 hover:text-white">
                Testi aç
              </Link>
            </div>

            {scoreboard.length > 0 ? (
              <div className="mt-4 overflow-hidden rounded-xl border border-neutral-800">
                <div className="grid grid-cols-[40px_1fr_100px_90px_70px] gap-2 bg-neutral-950 px-3 py-2 text-[11px] uppercase tracking-[0.12em] text-neutral-500">
                  <span>#</span>
                  <span>Öğrenci</span>
                  <span className="text-right">Puan</span>
                  <span className="text-right">D/Y/B</span>
                  <span className="text-right">İşlem</span>
                </div>
                {scoreboard.map((row, i) => (
                  <div
                    key={row.id}
                    className="grid grid-cols-[40px_1fr_100px_90px_70px] items-center gap-2 border-t border-neutral-800 bg-neutral-900 px-3 py-2.5 text-sm text-neutral-300"
                  >
                    <span className="text-neutral-500">{i + 1}</span>
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-neutral-100">{row.name}</span>
                      <span className="block truncate text-xs text-neutral-500">
                        {row.className}
                        {row.completedAt ? "" : " · bitirmedi"}
                      </span>
                    </span>
                    <span className="text-right font-semibold text-neutral-100">{row.score}</span>
                    <span className="text-right text-xs text-neutral-400">
                      {row.correct}/{row.wrong}/{row.blank}
                    </span>
                    <span className="text-right">
                      <DeleteScoreButton id={row.id} name={`${row.name} (${row.className})`} />
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-4 rounded-lg border border-neutral-800 bg-neutral-950 px-4 py-6 text-sm text-neutral-500">
                Bu test için henüz kayıt yok.
              </p>
            )}
          </section>
        ))}

        {rows.length === 0 && (
          <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-8 text-sm text-neutral-500">
            Henüz test yok.{" "}
            <Link href="/test" className="text-neutral-200 underline underline-offset-4">
              Test oluştur
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
