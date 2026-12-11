import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { AppError } from "@/lib/errors";
import { accountCookieName, listAccountsForTest, mergeAndFinishAccount, scoreAnswers } from "@/lib/account-service";
import { getPlace } from "@/lib/place-service";
import { getTest } from "@/lib/test-service";

type Props = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Props) {
  try {
    const { id } = await params;
    const store = await cookies();
    const raw = store.get(accountCookieName())?.value;
    if (!raw) return NextResponse.json({ error: "Hesap bulunamadi" }, { status: 401 });

    let ref: { id?: string; testId?: string } | null = null;
    try { ref = JSON.parse(raw); } catch { ref = null; }
    if (!ref?.id || ref.testId !== id) {
      return NextResponse.json({ error: "Hesap bulunamadi" }, { status: 401 });
    }

    const test = await getTest(id);
    if (!test) return NextResponse.json({ error: "Test bulunamadi" }, { status: 404 });

    const body = (await req.json().catch(() => ({}))) as { answers?: Record<string, number[]> };
    const extraAnswers = body.answers && typeof body.answers === "object" ? body.answers : {};

    const account = await mergeAndFinishAccount(ref.id, id, extraAnswers);

    const places = (await Promise.all(test.venueIds.map((vid) => getPlace(vid)))).filter(
      (p): p is NonNullable<typeof p> => p !== null
    );

    const placeQuestions = places.map((p) => ({
      id: p.id,
      questions: (p.data.test?.questions ?? []).slice(0, 2).map((q) => ({ correctIndex: q.correctIndex })),
    }));

    const results = places.flatMap((p) => {
      const qs = p.data.test?.questions ?? [];
      const selected = account?.answers?.[p.id] ?? [-1, -1];
      return qs.slice(0, 2).map((q, qi) => ({
        venueName: p.data.name,
        question: q.question,
        options: q.options,
        correctIndex: q.correctIndex,
        selectedIndex: typeof selected[qi] === "number" ? selected[qi] : -1,
      }));
    });

    const myScore = scoreAnswers(account?.answers ?? {}, placeQuestions);

    const allAccounts = await listAccountsForTest(id);
    const scoreboard = allAccounts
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
          isMe: a.id === account?.id,
        };
      })
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, "tr"));

    return NextResponse.json({
      ok: true,
      name: account?.name ?? "",
      className: account?.className ?? "",
      score: myScore,
      results,
      scoreboard,
    });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Test bitirilemedi" }, { status: 500 });
  }
}
