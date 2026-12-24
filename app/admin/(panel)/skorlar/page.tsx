import { scoreAnswers, listAccountsForTest } from "@/lib/account-service";
import { getPlace } from "@/lib/place-service";
import { listTests } from "@/lib/test-service";
import DeleteScoreButton from "@/components/DeleteScoreButton";

export const dynamic = "force-dynamic";

export default async function AdminScoresPage() {
  const tests = await listTests();

  const sections = await Promise.all(
    tests.map(async (test) => {
      const places = (await Promise.all(test.venueIds.map((vid) => getPlace(vid)))).filter(
        (p): p is NonNullable<typeof p> => p !== null
      );
      const placeQuestions = places.map((p) => ({
        id: p.id,
        questions: (p.data.test?.questions ?? []).slice(0, 2).map((q) => ({ correctIndex: q.correctIndex })),
      }));
      const accounts = await listAccountsForTest(test.id);
      const rows = accounts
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
      return { test, rows };
    })
  );

  return (
    <main className="mx-auto max-w-5xl p-6">
      <div className="mb-8">
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-neutral-500">Yönetim</p>
        <h1 className="mt-2 text-2xl font-semibold text-neutral-100">Skor Tablosu</h1>
        <p className="mt-1 text-sm text-neutral-400">
          Test bazlı sonuçlar. Bir kaydı sildiğinizde o kişi teste tekrar girdiğinde ad ve sınıfını yeniden girer.
        </p>
      </div>

      <div className="space-y-8">
        {sections.map(({ test, rows }) => (
          <section key={test.id}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-medium uppercase tracking-[0.16em] text-neutral-400">{test.name}</h2>
              <span className="text-xs text-neutral-500">{rows.length} kayıt</span>
            </div>

            <div className="overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900">
              <div className="grid grid-cols-[40px_1fr_80px_80px_70px] items-center gap-2 bg-neutral-950 px-4 py-2.5 text-[11px] uppercase tracking-[0.12em] text-neutral-500">
                <span>#</span>
                <span>Öğrenci</span>
                <span className="text-right">Puan</span>
                <span className="text-right">D/Y/B</span>
                <span className="text-right">İşlem</span>
              </div>
              {rows.map((row, i) => (
                <div
                  key={row.id}
                  className="grid grid-cols-[40px_1fr_80px_80px_70px] items-center gap-2 border-t border-neutral-800 px-4 py-3 text-sm"
                >
                  <span className="text-neutral-500">{i + 1}</span>
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-neutral-100">{row.name}</span>
                    <span className="block truncate text-xs text-neutral-500">{row.className}</span>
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
              {rows.length === 0 && (
                <p className="p-8 text-sm text-neutral-500">Bu testte henüz skor kaydı yok.</p>
              )}
            </div>
          </section>
        ))}

        {sections.length === 0 && (
          <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-8 text-sm text-neutral-500">
            Henüz test yok.
          </div>
        )}
      </div>
    </main>
  );
}
